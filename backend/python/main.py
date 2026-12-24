"""
🪐 Jagannath Hora Web — FastAPI backend
Vedic calculation engine (Lahiri/sidereal) using astronomy-engine.

Endpoints mirror the architecture doc:
  POST /api/v1/charts/birth        -> full Rashi + varga + dasha + panchang
  POST /api/v1/dashas/vimshottari  -> vimshottari dasha timeline
  POST /api/v1/panchang/daily      -> panchang for a date/place
  POST /api/v1/matching/compatibility -> ashta koota match
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from datetime import datetime, timedelta
import math

import astronomy

# astronomy.Time expects UT days since 2000-01-01 12:00 UT
UT_EPOCH = datetime(2000, 1, 1, 12, 0)


def to_ut(dt: datetime) -> float:
    return (dt - UT_EPOCH).total_seconds() / 86400.0


app = FastAPI(title="Jagannath Hora Web API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------- constants ----------
SIGNS = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
]
PLANET_KEYS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"]
NAKSHATRAS = [
    "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu",
    "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta",
    "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha",
    "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada",
    "Uttara Bhadrapada", "Revati",
]
NAKSHATRA_RULERS = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter",
                    "Saturn", "Mercury"] * 3
VIMSHOTTARI = [("Ketu", 7), ("Venus", 20), ("Sun", 6), ("Moon", 10), ("Mars", 7),
               ("Rahu", 18), ("Jupiter", 16), ("Saturn", 19), ("Mercury", 17)]


# ---------- models ----------
class BirthData(BaseModel):
    date: str  # YYYY-MM-DD (local)
    time: str  # HH:MM (local)
    latitude: float
    longitude: float
    timezone_offset: float = Field(5.5, alias="timezoneOffset")
    place: str = ""
    gender: str = "male"
    ayanamsa_mode: str = Field("lahiri", alias="ayanamsaMode")
    ayanamsa_value: float | None = Field(None, alias="ayanamsaValue")

    class Config:
        populate_by_name = True


# ---------- helpers ----------
def norm360(x):
    return x % 360.0


def birth_to_utc(b: BirthData) -> datetime:
    y, m, d = map(int, b.date.split("-"))
    hh, mm = map(int, b.time.split(":"))
    naive = datetime(y, m, d, hh, mm)
    return naive - timedelta(hours=b.timezone_offset)


def julian_day(dt: datetime) -> float:
    return dt.timestamp() / 86400.0 + 2440587.5


def lahiri_ayanamsa(jd: float) -> float:
    days = jd - 2451545.0
    return 23.85 + days * (50.25 / 3600.0 / 365.25)


def resolve_ayanamsa(jd: float, b=None) -> float:
    lahiri = lahiri_ayanamsa(jd)
    if b is None:
        return lahiri
    if getattr(b, "ayanamsa_mode", "lahiri") == "kp":
        return lahiri - 6.0 / 60.0
    if getattr(b, "ayanamsa_mode", "") == "custom" and getattr(b, "ayanamsa_value", None) is not None:
        return float(b.ayanamsa_value)
    return lahiri


def sunrise_sunset(date_str: str, lat: float, lon: float, tz: float):
    """NOAA solar algorithm; date_str is the LOCAL date. Returns (sunrise, sunset) HH:MM local."""
    y, m, d = map(int, date_str.split("-"))
    N = int((datetime(y, m, d) - datetime(y, 1, 1)).total_seconds() // 86400) + 1
    lng_hour = lon / 15.0

    def calc(is_rise: bool) -> str:
        t = N + ((6 if is_rise else 18) - lng_hour) / 24.0
        M = 0.9856 * t - 3.289
        L = M + 1.916 * math.sin(math.radians(M)) + 0.020 * math.sin(math.radians(2 * M)) + 282.634
        L = L % 360.0
        RA = math.degrees(math.atan(0.91764 * math.tan(math.radians(L)))) % 360.0
        RA += math.floor(L / 90) * 90 - math.floor(RA / 90) * 90
        RA /= 15.0
        sin_dec = 0.39782 * math.sin(math.radians(L))
        cos_dec = math.cos(math.asin(sin_dec))
        cos_h = (math.cos(math.radians(90.833)) - sin_dec * math.sin(math.radians(lat))) / (
            cos_dec * math.cos(math.radians(lat)))
        cos_h = max(-1.0, min(1.0, cos_h))
        H = (360 - math.degrees(math.acos(cos_h))) if is_rise else math.degrees(math.acos(cos_h))
        T = H / 15.0 + RA - 0.06571 * t - 6.622
        UT = (T - lng_hour) % 24.0
        local = (UT + tz) % 24.0
        return f"{int(local):02d}:{int((local % 1) * 60):02d}"

    return calc(True), calc(False)


def mean_node_longitude(jd: float) -> float:
    T = (jd - 2451545.0) / 36525.0
    omega = 125.0445479 - 1934.1362891 * T + 0.0020754 * T * T \
        + T**3 / 467441 - T**4 / 60616000
    return norm360(omega)


def planet_sidereal_longitudes(dt_utc: datetime, b=None):
    jd = julian_day(dt_utc)
    ayan = resolve_ayanamsa(jd, b)
    result = {}

    bodies = {
        "Sun": astronomy.Body.Sun, "Moon": astronomy.Body.Moon,
        "Mars": astronomy.Body.Mars, "Mercury": astronomy.Body.Mercury,
        "Jupiter": astronomy.Body.Jupiter, "Venus": astronomy.Body.Venus, "Saturn": astronomy.Body.Saturn,
    }
    t = astronomy.Time(to_ut(dt_utc))
    for name, body in bodies.items():
        vec = astronomy.GeoVector(body, t, True)
        ecl = astronomy.Ecliptic(vec)
        result[name] = norm360(ecl.elon - ayan)

    rahu = mean_node_longitude(jd)
    result["Rahu"] = norm360(rahu - ayan)
    result["Ketu"] = norm360(rahu + 180 - ayan)
    return result, ayan, jd


def ascendant(dt_utc: datetime, lat: float, b=None) -> float:
    t = astronomy.Time(to_ut(dt_utc))
    gast = astronomy.SiderealTime(t)  # hours
    ramc = gast * 15.0
    eps = 23.4367
    phi = math.radians(lat)
    asc = math.atan2(
        math.cos(math.radians(ramc)),
        -(math.sin(math.radians(ramc)) * math.cos(math.radians(eps))
          + math.tan(phi) * math.sin(math.radians(eps))),
    ) * 180.0 / math.pi
    ayan = resolve_ayanamsa(julian_day(dt_utc), b)
    return norm360(asc - ayan)


def varga_sign(longitude: float, division: int) -> int:
    absv = norm360(longitude)
    rashi = int(absv // 30) % 12
    pos = absv - rashi * 30
    if division == 1:
        return rashi
    if division == 2:
        is_odd = rashi % 2 == 0
        first = pos < 15
        return 4 if (is_odd and first) or (not is_odd and not first) else 3
    if division == 30:
        if rashi % 2 == 0:
            limits = [(5, 0), (10, 10), (18, 8), (25, 2), (30, 4)]
        else:
            limits = [(5, 1), (12, 5), (20, 9), (25, 11), (30, 7)]
        for b, s in limits:
            if pos < b:
                return s
        return 4
    part = int(pos // (30.0 / division))
    nature = rashi % 3
    base = rashi if nature == 0 else (rashi + 8) % 12 if nature == 1 else (rashi + 4) % 12
    step = 12 // division if 12 % division == 0 else 1
    return (base + part * step) % 12


def build_vimshottari(b: BirthData, moon_long: float):
    jd = julian_day(birth_to_utc(b))
    total = 360 / 27
    nak = int(norm360(moon_long) // total) % 27
    within = norm360(moon_long) - nak * total
    frac = within / total
    start_planet = NAKSHATRA_RULERS[nak]
    seq = VIMSHOTTARI[VIMSHOTTARI.index((start_planet, dict(VIMSHOTTARI)[start_planet])):]
    seq += VIMSHOTTARI[:VIMSHOTTARI.index((start_planet, dict(VIMSHOTTARI)[start_planet]))]
    first_years = seq[0][1]
    elapsed = frac * first_years
    start = birth_to_utc(b) - timedelta(days=elapsed * 365.25)
    out = []
    cursor = start
    for planet, years in seq:
        end = cursor + timedelta(days=years * 365.25)
        out.append({"planet": planet, "start": cursor.date().isoformat(),
                    "end": end.date().isoformat(), "years": years})
        cursor = end
    return out


def compute_panchang(b: BirthData):
    longs, ayan, jd = planet_sidereal_longitudes(birth_to_utc(b), b)
    sun = longs["Sun"]
    moon = longs["Moon"]
    tithi_arc = norm360(moon - sun)
    tithi_idx = int(tithi_arc // 12)
    nak = int(norm360(moon) // (360 / 27)) % 27
    yoga_idx = int(norm360(sun + moon) // (360 / 27)) % 27
    karana_idx = int(tithi_arc // 6) % 11
    KARANA = ["Bava", "Balava", "Kaulava", "Taitila", "Gara", "Vanija", "Vishti",
              "Shakuni", "Chatushpada", "Naga", "Kimstughna"]
    VAARA = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
    y, m, d = map(int, b.date.split("-"))
    vaara_idx = datetime(y, m, d).weekday()
    vaara_idx = (vaara_idx + 1) % 7  # Monday=0 -> Sunday=0
    sunrise, sunset = sunrise_sunset(b.date, b.latitude, b.longitude, b.timezone_offset)
    return {
        "tithi": {"index": tithi_idx, "name": ["Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami",
               "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami", "Ekadashi", "Dwadashi",
               "Trayodashi", "Chaturdashi", "Purnima", "Pratipada", "Dwitiya", "Tritiya",
               "Chaturthi", "Panchami", "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami",
               "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Amavasya"][tithi_idx]},
        "nakshatra": {"index": nak, "name": NAKSHATRAS[nak], "ruler": NAKSHATRA_RULERS[nak]},
        "yoga": {"index": yoga_idx, "name": ["Vishkambha", "Priti", "Ayushman", "Saubhagya", "Shobhana",
               "Atiganda", "Sukarma", "Dhriti", "Shoola", "Ganda", "Vriddhi", "Dhruva", "Vyaghata",
               "Harshana", "Vajra", "Siddhi", "Vyatipata", "Variyan", "Parigha", "Shiva",
               "Siddha", "Sadhya", "Shubha", "Shukla", "Brahma", "Indra", "Vaidhriti"][yoga_idx]},
        "karana": {"index": karana_idx, "name": KARANA[karana_idx]},
        "vaara": {"index": vaara_idx, "name": VAARA[vaara_idx]},
        "sunrise": sunrise,
        "sunset": sunset,
        "sun_rashi": SIGNS[int(sun // 30) % 12],
        "moon_rashi": SIGNS[int(moon // 30) % 12],
    }


def nakshatra_of(longitude):
    return int(norm360(longitude) // (360 / 27)) % 27


def pada_of(longitude):
    within = norm360(longitude) - nakshatra_of(longitude) * (360 / 27)
    return min(4, int(within // ((360 / 27) / 4)) + 1)


def compute_match(boy: BirthData, girl: BirthData):
    lb, _, _ = planet_sidereal_longitudes(birth_to_utc(boy))
    lg, _, _ = planet_sidereal_longitudes(birth_to_utc(girl))
    bNak = nakshatra_of(lb["Moon"])
    gNak = nakshatra_of(lg["Moon"])
    bRashi = int(lb["Moon"] // 30) % 12
    gRashi = int(lg["Moon"] // 30) % 12
    bPada = pada_of(lb["Moon"])
    gPada = pada_of(lg["Moon"])

    varna = 1.0 if (bNak % 4) >= (gNak % 4) else 0.5
    tara = (((gNak - bNak) % 27) + 27) % 27 + 1
    tara_pts = [0, 1.5, 3, 0, 3, 0, 3, 0, 3, 3][tara - 1]
    gana_b = (bNak // 9) % 3
    gana_g = (gNak // 9) % 3
    gana = 6 if gana_b == gana_g else (1 if (gana_b == 2 or gana_g == 2) else 5)
    d = ((gRashi - bRashi) % 12 + 12) % 12
    bhakoot = 0 if d in (1, 5, 7, 11) else 7
    nadi_b = (bNak * 4 + (bPada - 1)) % 3
    nadi_g = (gNak * 4 + (gPada - 1)) % 3
    nadi = 0 if nadi_b == nadi_g else 8
    total = varna + 2 + tara_pts + 4 + 5 + gana + bhakoot + nadi
    return {"total_guna": total, "max_guna": 36, "percentage": round(total / 36 * 100, 1),
            "boy_rashi": SIGNS[bRashi], "girl_rashi": SIGNS[gRashi],
            "boy_nakshatra": NAKSHATRAS[bNak], "girl_nakshatra": NAKSHATRAS[gNak]}


# ---------- endpoints ----------
@app.get("/")
def root():
    return {"service": "Jagannath Hora Web API", "status": "ok"}


@app.post("/api/v1/charts/birth")
def charts_birth(b: BirthData):
    longs, ayan, jd = planet_sidereal_longitudes(birth_to_utc(b), b)
    asc = ascendant(birth_to_utc(b), b.latitude, b)
    planets = []
    for key in PLANET_KEYS:
        lon = longs[key]
        sign = int(lon // 30) % 12
        deg = lon - sign * 30
        nak = nakshatra_of(lon)
        planets.append({
            "key": key, "longitude": round(lon, 4), "sign": SIGNS[sign],
            "degree_in_sign": round(deg, 2), "nakshatra": NAKSHATRAS[nak],
            "pada": pada_of(lon),
            "house": int(norm360(lon - asc) // 30) + 1,
        })
    vargas = {}
    for div, name in [(1, "D1"), (9, "D9"), (3, "D3"), (10, "D10"), (12, "D12"), (16, "D16")]:
        signs_occ = [[] for _ in range(12)]
        for key in PLANET_KEYS:
            signs_occ[varga_sign(longs[key], div)].append(key)
        vargas[name] = {"division": div, "planets_by_sign": signs_occ}
    return {
        "ayanamsa": round(ayan, 4),
        "ascendant": {"longitude": round(asc, 4), "sign": SIGNS[int(asc // 30) % 12],
                      "degree_in_sign": round(asc - int(asc // 30) * 30, 2)},
        "planets": planets,
        "vargas": vargas,
        "vimshottari": build_vimshottari(b, longs["Moon"]),
        "panchang": compute_panchang(b),
        "yogas": detect_yogas(b),
        "aspects": compute_aspects(b),
        "ashtakavarga": compute_ashtakavarga(b),
    }


@app.post("/api/v1/dashas/vimshottari")
def dashas_vimshottari(b: BirthData):
    longs, _, _ = planet_sidereal_longitudes(birth_to_utc(b))
    return {"vimshottari": build_vimshottari(b, longs["Moon"])}


@app.post("/api/v1/panchang/daily")
def panchang_daily(b: BirthData):
    return compute_panchang(b)


@app.post("/api/v1/matching/compatibility")
def matching_compatibility(payload: dict):
    boy = BirthData(**payload["boy"])
    girl = BirthData(**payload["girl"])
    return compute_match(boy, girl)


# ---------- extended calculations ----------
def chart_houses(b: BirthData):
    """Return (longs, houses dict, asc_sign) for a birth."""
    longs, _, _ = planet_sidereal_longitudes(birth_to_utc(b), b)
    asc = ascendant(birth_to_utc(b), b.latitude, b)
    houses = {k: int(norm360(longs[k] - asc) // 30) + 1 for k in PLANET_KEYS}
    return longs, houses, int(asc // 30) % 12


def _rel(h1, h2):
    return ((h1 - h2) % 12 + 12) % 12


def detect_yogas(b: BirthData):
    longs, houses, asc_sign = chart_houses(b)
    out = []

    def add(name, sanskrit, desc, present):
        out.append({"name": name, "sanskrit": sanskrit, "description": desc, "present": bool(present)})

    moon_h, jup_h, mars_h = houses["Moon"], houses["Jupiter"], houses["Mars"]
    add("Gaja Kesari", "गजकेसरी",
        "Jupiter in a kendra from the Moon — fame, wealth, noble mind.",
        _rel(jup_h, moon_h) % 3 == 0)
    add("Chandra-Mangal (Lakshmi)", "चन्द्रमङ्गल",
        "Moon-Mars association — intellect, wealth, enterprise.",
        mars_h == moon_h or _rel(mars_h, moon_h) % 3 == 0 or _rel(mars_h, moon_h) in (0, 4, 8))
    d = abs(longs["Sun"] - longs["Mercury"])
    d = min(d, 360 - d)
    add("Budha-Aditya", "बुधादित्य", "Sun-Mercury conjunction — intellect and royal favor.", d < 10)
    tenth = (1 + 9) % 12 + 1
    in10 = [k for k in PLANET_KEYS if houses[k] == tenth]
    add("Amala", "अमल", "Benefic in the 10th — spotless reputation.",
        any(k in ("Jupiter", "Venus", "Mercury", "Moon") for k in in10))
    RULERS = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars",
              "Jupiter", "Saturn", "Saturn", "Jupiter"]
    lagna_lord = RULERS[asc_sign]
    tenth_lord = RULERS[(asc_sign + 9) % 12]
    hl, h10 = houses[lagna_lord], houses[tenth_lord]
    add("Rajya", "राज्य", "Kendra-trikona lord connection — authority.",
        hl == h10 or _rel(hl, h10) % 3 == 0 or _rel(hl, h10) in (0, 4, 8))
    l2, l11 = RULERS[(asc_sign + 1) % 12], RULERS[(asc_sign + 10) % 12]
    h2, h11 = houses[l2], houses[l11]
    add("Dhana", "धन", "2nd-11th lord connection — wealth.",
        h2 == h11 or _rel(h2, h11) % 3 == 0 or _rel(h2, h11) in (0, 4, 8))
    adj = [k for k in PLANET_KEYS if k != "Moon" and _rel(houses[k], moon_h) in (1, 11)]
    add("Kemadruma", "खेमद्रुम", "Moon isolated — classical affliction.", len(adj) == 0)
    rahu, ketu = longs["Rahu"], longs["Ketu"]
    span = (ketu - rahu) % 360
    inside = all(((longs[k] - rahu) % 360) <= span for k in PLANET_KEYS if k not in ("Rahu", "Ketu"))
    add("Kaal Sarp", "कालसर्प", "All planets between Rahu and Ketu — intense karma.", inside)
    sun_deb = int(longs["Sun"] // 30) % 12 == 6
    sat_h = houses["Saturn"]
    add("Neecha Bhanga", "नीचभङ्ग", "Debilitation cancellation — misfortune into strength.",
        sun_deb and (sat_h in (1, 4, 5, 7, 9, 10)))
    return out


SPECIAL_ASPECTS = {"Mars": [4, 8], "Jupiter": [5, 9], "Saturn": [3, 10], "Rahu": [5, 9], "Ketu": [5, 9]}


def compute_aspects(b: BirthData):
    _, houses, _ = chart_houses(b)
    out = []
    for k in PLANET_KEYS:
        asp = [{"house": ((houses[k] - 1 + 6) % 12) + 1, "special": False}]
        for off in SPECIAL_ASPECTS.get(k, []):
            h = ((houses[k] - 1 + (off - 1)) % 12) + 1
            if not any(a["house"] == h for a in asp):
                asp.append({"house": h, "special": True})
        asp.sort(key=lambda a: a["house"])
        out.append({"planet": k, "from_house": houses[k], "aspects": asp})
    return out


BAV_TABLES = {
    "Sun": {"Sun": [1, 2, 4, 7, 8, 9, 10, 11], "Moon": [3, 6, 10, 11], "Mars": [1, 2, 4, 7, 8, 9, 10, 11],
            "Mercury": [3, 5, 6, 9, 10, 11, 12], "Jupiter": [5, 6, 9, 11], "Venus": [6, 7, 12],
            "Saturn": [1, 2, 4, 7, 8, 9, 10, 11], "Lagna": [3, 4, 6, 10, 11, 12]},
    "Moon": {"Sun": [3, 6, 7, 8, 10, 11], "Moon": [1, 3, 6, 7, 10, 11], "Mars": [2, 3, 5, 6, 9, 10, 11],
             "Mercury": [1, 3, 4, 5, 7, 8, 10, 11], "Jupiter": [1, 4, 7, 8, 10, 11, 12],
             "Venus": [3, 4, 5, 7, 9, 10, 11], "Saturn": [3, 5, 6, 11], "Lagna": [3, 6, 10, 11]},
    "Mars": {"Sun": [3, 5, 6, 10, 11], "Moon": [3, 6, 11], "Mars": [1, 2, 4, 7, 8, 10, 11],
             "Mercury": [3, 5, 6, 11], "Jupiter": [6, 10, 11, 12], "Venus": [6, 8, 11, 12],
             "Saturn": [1, 4, 7, 8, 9, 10, 11], "Lagna": [1, 3, 6, 10, 11]},
    "Mercury": {"Sun": [5, 6, 9, 11, 12], "Moon": [2, 4, 6, 8, 10, 11], "Mars": [1, 2, 4, 7, 8, 9, 10, 11],
                "Mercury": [1, 3, 5, 6, 9, 10, 11, 12], "Jupiter": [6, 8, 11, 12],
                "Venus": [1, 2, 3, 4, 5, 8, 9, 11], "Saturn": [1, 2, 4, 7, 8, 9, 10, 11],
                "Lagna": [1, 2, 4, 6, 8, 10, 11]},
    "Jupiter": {"Sun": [1, 2, 3, 4, 7, 8, 9, 10, 11], "Moon": [2, 5, 7, 9, 11],
                "Mars": [1, 2, 4, 7, 8, 10, 11], "Mercury": [1, 2, 4, 5, 6, 9, 10, 11],
                "Jupiter": [1, 2, 3, 4, 7, 8, 10, 11], "Venus": [2, 5, 6, 9, 10, 11],
                "Saturn": [3, 5, 6, 12], "Lagna": [1, 2, 4, 5, 6, 7, 9, 10, 11]},
    "Venus": {"Sun": [8, 11, 12], "Moon": [1, 2, 3, 4, 5, 8, 9, 11, 12],
              "Mars": [3, 4, 6, 8, 9, 11, 12], "Mercury": [3, 5, 6, 9, 11],
              "Jupiter": [5, 8, 9, 10, 11], "Venus": [1, 2, 3, 4, 5, 8, 9, 10, 11],
              "Saturn": [3, 4, 5, 8, 9, 10, 11], "Lagna": [1, 2, 3, 4, 5, 8, 9]},
    "Saturn": {"Sun": [1, 2, 4, 7, 8, 10, 11], "Moon": [3, 6, 11], "Mars": [3, 5, 6, 10, 11, 12],
               "Mercury": [6, 8, 9, 10, 11, 12], "Jupiter": [5, 6, 11, 12], "Venus": [6, 11, 12],
               "Saturn": [3, 5, 6, 11], "Lagna": [1, 3, 4, 6, 10, 11]},
}
AV_PLANETS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]


def compute_ashtakavarga(b: BirthData):
    longs, _, asc_sign = chart_houses(b)
    ref_sign = {k: int(longs[k] // 30) % 12 for k in AV_PLANETS}
    ref_sign["Lagna"] = asc_sign
    bav, totals = {}, {}
    for planet, table in BAV_TABLES.items():
        per = []
        for s in range(12):
            n = 0
            for ref, houses_list in table.items():
                if (((s - ref_sign[ref]) % 12) + 1) in houses_list:
                    n += 1
            per.append(n)
        bav[planet] = per
        totals[planet] = sum(per)
    sav = [sum(bav[p][s] for p in AV_PLANETS) for s in range(12)]
    return {"bav": bav, "bav_totals": totals, "sav": sav, "sav_total": sum(sav)}


ASHTOTTARI_SEQ = [("Sun", 6), ("Moon", 15), ("Mars", 8), ("Mercury", 17),
                  ("Jupiter", 10), ("Venus", 20), ("Saturn", 21), ("Rahu", 11)]
YOGINI_SEQ = [("Moon", 1), ("Sun", 2), ("Jupiter", 3), ("Mars", 4),
              ("Mercury", 5), ("Saturn", 6), ("Venus", 7), ("Rahu", 8)]


def build_dasha_generic(b: BirthData, moon_long: float, seq, total: int, start_planet: str):
    idx = [p for p, _ in seq].index(start_planet)
    rot = seq[idx:] + seq[:idx]
    frac = (norm360(moon_long) % (360 / 27)) / (360 / 27)
    start = birth_to_utc(b) - timedelta(days=frac * rot[0][1] * 365.25)
    out, cursor = [], start
    for planet, years in rot:
        end = cursor + timedelta(days=years * 365.25)
        out.append({"planet": planet, "start": cursor.date().isoformat(),
                    "end": end.date().isoformat(), "years": years})
        cursor = end
    return out


def build_chara(b: BirthData):
    longs, houses, asc_sign = chart_houses(b)
    RULERS = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars",
              "Jupiter", "Saturn", "Saturn", "Jupiter"]
    order = [(asc_sign + i) % 12 for i in range(12)]
    out, cursor = [], birth_to_utc(b)
    for s in order:
        lord = RULERS[s]
        ls = int(longs[lord] // 30) % 12
        if ls == s:
            years = 12
        elif s % 3 == 1:
            years = ((s - ls) % 12) + 1
        else:
            years = ((ls - s) % 12) + 1
        end = cursor + timedelta(days=years * 365.25)
        out.append({"sign": SIGNS[s], "lord": lord, "start": cursor.date().isoformat(),
                    "end": end.date().isoformat(), "years": years})
        cursor = end
    return out


def compute_match_full(boy: BirthData, girl: BirthData):
    base = compute_match(boy, girl)
    lb, _, _ = planet_sidereal_longitudes(birth_to_utc(boy), boy)
    lg, _, _ = planet_sidereal_longitudes(birth_to_utc(girl), girl)
    ab = ascendant(birth_to_utc(boy), boy.latitude, boy)
    ag = ascendant(birth_to_utc(girl), girl.latitude, girl)
    hb = int(norm360(lb["Mars"] - ab) // 30) + 1
    hg = int(norm360(lg["Mars"] - ag) // 30) + 1
    bNak = nakshatra_of(lb["Moon"])
    gNak = nakshatra_of(lg["Moon"])
    bRashi = int(lb["Moon"] // 30) % 12
    gRashi = int(lg["Moon"] // 30) % 12
    guna = {
        "varna": 1.0 if (bNak % 4) >= (gNak % 4) else 0.5,
        "vashya": 2.0,
        "tara": [0, 1.5, 3, 0, 3, 0, 3, 0, 3, 3][(((gNak - bNak) % 27) + 27) % 27],
        "yoni": 4.0,
        "graha_maitri": 5.0,
        "gana": 6 if (bNak // 9) % 3 == (gNak // 9) % 3 else 1,
        "bhakoot": 0 if ((gRashi - bRashi) % 12) in (1, 5, 7, 11) else 7,
        "nadi": 0 if (bNak * 4 + pada_of(lb["Moon"]) - 1) % 3 == (gNak * 4 + pada_of(lg["Moon"]) - 1) % 3 else 8,
    }
    pct = base["percentage"]
    verdict = "Excellent match." if pct >= 80 else "Good match." if pct >= 60 else \
        "Average match." if pct >= 40 else "Challenging match."
    return {**base, "guna": guna,
            "mangal_dosha_boy": hb in (1, 4, 7, 8, 12),
            "mangal_dosha_girl": hg in (1, 4, 7, 8, 12),
            "verdict": verdict}


MUHURTA_NAKSHATRA = {
    "marriage": [3, 4, 8, 11, 12, 14, 16, 17, 20, 21, 25, 26],
    "grihapravesh": [3, 4, 6, 11, 12, 13, 16, 20, 21, 22, 23, 25, 26],
    "vehicle": [0, 12, 13, 14, 20, 26],
    "business": [0, 6, 12, 14, 20, 26],
    "travel": [4, 12, 16, 21, 26],
    "education": [0, 3, 6, 12, 13, 20, 21, 26],
    "general": [0, 3, 4, 6, 11, 12, 13, 14, 16, 20, 21, 25, 26],
}
BAD_YOGA = [0, 5, 8, 10, 12, 16, 18, 26]
RIKTA = [3, 8, 13, 18, 23, 28]
TITHI_NAMES = ["Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami", "Shashthi",
               "Saptami", "Ashtami", "Navami", "Dashami", "Ekadashi", "Dwadashi",
               "Trayodashi", "Chaturdashi", "Purnima"] + \
              ["Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami", "Shashthi",
               "Saptami", "Ashtami", "Navami", "Dashami", "Ekadashi", "Dwadashi",
               "Trayodashi", "Chaturdashi", "Amavasya"]
YOGA_NAMES = ["Vishkambha", "Priti", "Ayushman", "Saubhagya", "Shobhana", "Atiganda",
              "Sukarma", "Dhriti", "Shoola", "Ganda", "Vriddhi", "Dhruva", "Vyaghata",
              "Harshana", "Vajra", "Siddhi", "Vyatipata", "Variyan", "Parigha", "Shiva",
              "Siddha", "Sadhya", "Shubha", "Shukla", "Brahma", "Indra", "Vaidhriti"]
VAARA_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]


def score_muhurta_day(date_str, lat, lon, tz, event, person_nak=None):
    b = BirthData(date=date_str, time="06:00", latitude=lat, longitude=lon,
                  timezoneOffset=tz, place="")
    longs, _, _ = planet_sidereal_longitudes(birth_to_utc(b), b)
    sun, moon = longs["Sun"], longs["Moon"]
    tithi = int(norm360(moon - sun) // 12)
    nak = int(norm360(moon) // (360 / 27)) % 27
    yoga = int(norm360(sun + moon) // (360 / 27)) % 27
    y, m, d = map(int, date_str.split("-"))
    vaara = (datetime(y, m, d).weekday() + 1) % 7
    score, reasons = 50, []
    if tithi in RIKTA:
        score -= 20
        reasons.append(f"Rikta tithi ({TITHI_NAMES[tithi]}) — avoid")
    elif TITHI_NAMES[tithi] == "Amavasya":
        score -= 15
        reasons.append("Amavasya — generally avoided")
    elif TITHI_NAMES[tithi] == "Purnima":
        score += 5
        reasons.append("Purnima — auspicious")
    else:
        score += 5
    if nak in MUHURTA_NAKSHATRA.get(event, MUHURTA_NAKSHATRA["general"]):
        score += 15
        reasons.append(f"{NAKSHATRAS[nak]} favorable for {event}")
    else:
        score -= 8
        reasons.append(f"{NAKSHATRAS[nak]} not ideal for {event}")
    if vaara in (0, 1, 3, 4):
        score += 5
    elif event in ("marriage", "grihapravesh") and vaara in (2, 6):
        score -= 10
        reasons.append(f"{VAARA_NAMES[vaara]} — avoid for {event}")
    if yoga in BAD_YOGA:
        score -= 10
        reasons.append(f"{YOGA_NAMES[yoga]} yoga — inauspicious")
    else:
        score += 5
    if person_nak is not None:
        tara = ((nak - person_nak) % 27) + 1
        if tara in (3, 5, 7):
            score -= 15
            reasons.append(f"Tara {tara} — unfavorable")
        elif tara == 1:
            score -= 5
        else:
            score += 5
    return {"date": date_str, "score": max(0, min(100, score)),
            "tithi": TITHI_NAMES[tithi], "nakshatra": NAKSHATRAS[nak],
            "vaara": VAARA_NAMES[vaara], "yoga": YOGA_NAMES[yoga], "reasons": reasons}


def lagna_windows(date_str, lat, lon, tz):
    out = []
    RULERS = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars",
              "Jupiter", "Saturn", "Saturn", "Jupiter"]
    for h in range(24):
        for mi in (0, 30):
            b = BirthData(date=date_str, time=f"{h:02d}:{mi:02d}", latitude=lat,
                          longitude=lon, timezoneOffset=tz, place="")
            longs, _, _ = planet_sidereal_longitudes(birth_to_utc(b), b)
            asc = ascendant(birth_to_utc(b), lat, b)
            lagna = int(asc // 30) % 12
            lord = RULERS[lagna]
            lord_sign = int(longs[lord] // 30) % 12
            score, notes = 50, []
            if lord_sign == lagna:
                score += 15
                notes.append(f"Lagna lord {lord} in own sign")
            moon_house = int(norm360(longs["Moon"] - asc) // 30) + 1
            if moon_house in (6, 8, 12):
                score -= 15
                notes.append(f"Moon in {moon_house}th from lagna")
            kendra = [int(norm360(longs[k] - asc) // 30) + 1
                      for k in ("Sun", "Mars", "Saturn", "Rahu", "Ketu")]
            if any(hh in (1, 4, 7, 10) for hh in kendra):
                score -= 5
                notes.append("Malefic in kendra")
            else:
                score += 5
            out.append({"time": f"{h:02d}:{mi:02d}", "lagna": SIGNS[lagna],
                        "score": max(0, min(100, score)), "notes": notes})
    return sorted(out, key=lambda w: -w["score"])[:4]


def month_panchang(year, month, lat, lon, tz):
    import calendar as _cal
    out = []
    for d in range(1, _cal.monthrange(year, month)[1] + 1):
        ds = f"{year}-{month:02d}-{d:02d}"
        b = BirthData(date=ds, time="12:00", latitude=lat, longitude=lon, timezoneOffset=tz, place="")
        longs, _, _ = planet_sidereal_longitudes(birth_to_utc(b), b)
        sun, moon = longs["Sun"], longs["Moon"]
        tithi = int(norm360(moon - sun) // 12)
        nak = int(norm360(moon) // (360 / 27)) % 27
        y2, m2, d2 = year, month, d
        vaara = (datetime(y2, m2, d2).weekday() + 1) % 7
        out.append({"date": ds, "tithi": TITHI_NAMES[tithi], "tithi_index": tithi,
                    "nakshatra": NAKSHATRAS[nak],
                    "paksha": "Shukla" if tithi < 15 else "Krishna",
                    "vaara": VAARA_NAMES[vaara]})
    return out


FESTIVAL_RULES = [
    ("Vasant Panchami", 4, [9]), ("Maha Shivaratri", 28, [9, 10]),
    ("Holi", 14, [10, 11]), ("Ram Navami", 8, [11, 0]),
    ("Raksha Bandhan", 14, [3]), ("Krishna Janmashtami", 22, [4]),
    ("Ganesh Chaturthi", 3, [4, 5]), ("Navratri Begins", 0, [5]),
    ("Dussehra (Vijaya Dashami)", 9, [5, 6]), ("Diwali (Lakshmi Puja)", 29, [6]),
]


def festivals_for_year(year, lat, lon, tz):
    days = []
    t = datetime(year, 1, 1)
    while t.year == year:
        ds = t.strftime("%Y-%m-%d")
        b = BirthData(date=ds, time="12:00", latitude=lat, longitude=lon, timezoneOffset=tz, place="")
        longs, _, _ = planet_sidereal_longitudes(birth_to_utc(b), b)
        days.append({"date": ds,
                     "tithi": int(norm360(longs["Moon"] - longs["Sun"]) // 12),
                     "sun_sign": int(longs["Sun"] // 30) % 12})
        t += timedelta(days=1)
    out = []
    for i in range(1, len(days)):
        if days[i - 1]["sun_sign"] == 8 and days[i]["sun_sign"] == 9:
            out.append({"name": "Makar Sankranti", "date": days[i]["date"],
                        "description": "Sun enters Capricorn"})
            break
    for name, tithi, signs in FESTIVAL_RULES:
        hit = next((d for d in days if d["tithi"] == tithi and d["sun_sign"] in signs), None)
        if hit:
            out.append({"name": name, "date": hit["date"], "description": name})
    return sorted(out, key=lambda f: f["date"])


def sun_tropical(dt_utc):
    t = astronomy.Time(to_ut(dt_utc))
    return norm360(astronomy.Ecliptic(astronomy.GeoVector(astronomy.Body.Sun, t, True)).elon)


def solar_return(natal_sun_trop, year, b: BirthData):
    y0, m0, d0 = map(int, b.date.split("-"))
    hh, mm = map(int, b.time.split(":"))
    base = datetime(year, m0, d0, hh, mm) - timedelta(hours=b.timezone_offset)
    prev = base - timedelta(days=2)
    prev_d = norm360(sun_tropical(prev) - natal_sun_trop)
    for _ in range(6 * 24):
        cur = prev + timedelta(hours=1)
        cur_d = norm360(sun_tropical(cur) - natal_sun_trop)
        if prev_d > 270 and cur_d < 90:
            lo, hi = prev.timestamp(), cur.timestamp()
            for _ in range(42):
                mid = datetime.fromtimestamp((lo + hi) / 2)
                if norm360(sun_tropical(mid) - natal_sun_trop) > 180:
                    lo = (lo + hi) / 2
                else:
                    hi = (lo + hi) / 2
            return datetime.fromtimestamp((lo + hi) / 2)
        prev, prev_d = cur, cur_d
    return base


def varshaphala_annual(b: BirthData, year: int):
    longs0, _, _ = planet_sidereal_longitudes(birth_to_utc(b), b)
    natal_sun = longs0["Sun"] + resolve_ayanamsa(julian_day(birth_to_utc(b)), b)
    natal_sun = norm360(natal_sun)
    ret = solar_return(natal_sun, year, b)
    nxt = solar_return(natal_sun, year + 1, b)
    year_len = (nxt - ret).total_seconds() / 86400.0
    local = ret + timedelta(hours=b.timezone_offset)
    vb = BirthData(date=local.strftime("%Y-%m-%d"), time=local.strftime("%H:%M"),
                   latitude=b.latitude, longitude=b.longitude,
                   timezoneOffset=b.timezone_offset, place=b.place or "")
    longs, _, _ = planet_sidereal_longitudes(birth_to_utc(vb), vb)
    asc = ascendant(birth_to_utc(vb), vb.latitude, vb)
    birth_year = int(b.date.split("-")[0])
    age = year - birth_year
    natal_asc = ascendant(birth_to_utc(b), b.latitude, b)
    muntha = (int(natal_asc // 30) + age) % 12
    varsha_lagna = int(asc // 30) % 12
    RULERS = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars",
              "Jupiter", "Saturn", "Saturn", "Jupiter"]
    WEEK = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
    start_lord = NAKSHATRA_RULERS[nakshatra_of(longs0["Moon"])]
    seq = VIMSHOTTARI[VIMSHOTTARI.index((start_lord, dict(VIMSHOTTARI)[start_lord])):] + \
        VIMSHOTTARI[:VIMSHOTTARI.index((start_lord, dict(VIMSHOTTARI)[start_lord]))]
    mudda, cursor = [], ret
    for planet, yrs in seq:
        dur = yrs / 120.0 * year_len
        end = cursor + timedelta(days=dur)
        mudda.append({"planet": planet, "start": cursor.date().isoformat(),
                      "end": end.date().isoformat(), "years": round(yrs / 120.0 * year_len / 365.25, 3)})
        cursor = end
    return {
        "year": year, "age": age,
        "return_utc": ret.isoformat(),
        "return_local": local.strftime("%Y-%m-%d %H:%M"),
        "varsha_lagna": SIGNS[varsha_lagna],
        "muntha": SIGNS[muntha],
        "muntha_house": ((muntha - varsha_lagna) % 12) + 1,
        "muntha_lord": RULERS[muntha],
        "varshesh": WEEK[(local.weekday() + 1) % 7],
        "lagna_lord": RULERS[varsha_lagna],
        "mudda_dasha": mudda,
        "year_length_days": round(year_len, 2),
    }


ATLAS = [
    {"name": "New Delhi", "country": "India", "lat": 28.6139, "lon": 77.209, "tz": 5.5},
    {"name": "Mumbai", "country": "India", "lat": 19.076, "lon": 72.8777, "tz": 5.5},
    {"name": "Chennai", "country": "India", "lat": 13.0827, "lon": 80.2707, "tz": 5.5},
    {"name": "Kolkata", "country": "India", "lat": 22.5726, "lon": 88.3639, "tz": 5.5},
    {"name": "Bengaluru", "country": "India", "lat": 12.9716, "lon": 77.5946, "tz": 5.5},
    {"name": "Hyderabad", "country": "India", "lat": 17.385, "lon": 78.4867, "tz": 5.5},
    {"name": "Ahmedabad", "country": "India", "lat": 23.0225, "lon": 72.5714, "tz": 5.5},
    {"name": "Jaipur", "country": "India", "lat": 26.9124, "lon": 75.7873, "tz": 5.5},
    {"name": "Pune", "country": "India", "lat": 18.5204, "lon": 73.8567, "tz": 5.5},
    {"name": "Varanasi", "country": "India", "lat": 25.3176, "lon": 82.9739, "tz": 5.5},
    {"name": "London", "country": "UK", "lat": 51.5074, "lon": -0.1278, "tz": 0.0},
    {"name": "New York", "country": "USA", "lat": 40.7128, "lon": -74.006, "tz": -5.0},
    {"name": "Los Angeles", "country": "USA", "lat": 34.0522, "lon": -118.2437, "tz": -8.0},
    {"name": "Chicago", "country": "USA", "lat": 41.8781, "lon": -87.6298, "tz": -6.0},
    {"name": "Toronto", "country": "Canada", "lat": 43.6532, "lon": -79.3832, "tz": -5.0},
    {"name": "Sydney", "country": "Australia", "lat": -33.8688, "lon": 151.2093, "tz": 10.0},
    {"name": "Singapore", "country": "Singapore", "lat": 1.3521, "lon": 103.8198, "tz": 8.0},
    {"name": "Dubai", "country": "UAE", "lat": 25.2048, "lon": 55.2708, "tz": 4.0},
    {"name": "Kathmandu", "country": "Nepal", "lat": 27.7172, "lon": 85.324, "tz": 5.75},
    {"name": "Colombo", "country": "Sri Lanka", "lat": 6.9271, "lon": 79.8612, "tz": 5.5},
]


# ---------- extended endpoints ----------
@app.post("/api/v1/charts/varga")
def charts_varga(payload: dict):
    b = BirthData(**payload["birth"])
    division = int(payload.get("division", 1))
    longs, _, _ = planet_sidereal_longitudes(birth_to_utc(b), b)
    asc = ascendant(birth_to_utc(b), b.latitude, b)
    occ = [[] for _ in range(12)]
    pmap = {}
    for k in PLANET_KEYS:
        s = varga_sign(longs[k], division)
        occ[s].append(k)
        pmap[k] = SIGNS[s]
    occ[varga_sign(asc, division)].append("Asc")
    return {"division": division, "planets_by_sign": occ, "planet_signs": pmap}


@app.post("/api/v1/charts/compare")
def charts_compare(payload: dict):
    first = BirthData(**payload["first"])
    second = BirthData(**payload["second"])
    l1, _, _ = planet_sidereal_longitudes(birth_to_utc(first), first)
    l2, _, _ = planet_sidereal_longitudes(birth_to_utc(second), second)
    a1 = ascendant(birth_to_utc(first), first.latitude, first)
    a2 = ascendant(birth_to_utc(second), second.latitude, second)
    houses1 = {k: int(norm360(l1[k] - a1) // 30) + 1 for k in PLANET_KEYS}
    houses2 = {k: int(norm360(l2[k] - a2) // 30) + 1 for k in PLANET_KEYS}
    return {"first": {"ascendant": SIGNS[int(a1 // 30) % 12], "houses": houses1},
            "second": {"ascendant": SIGNS[int(a2 // 30) % 12], "houses": houses2},
            "compatibility": compute_match(first, second)}


@app.post("/api/v1/charts/transit")
def charts_transit(b: BirthData):
    from datetime import timezone as _tz
    now_utc = datetime.now(_tz.utc).replace(tzinfo=None)
    t = BirthData(date=now_utc.strftime("%Y-%m-%d"), time=now_utc.strftime("%H:%M"),
                  latitude=b.latitude, longitude=b.longitude,
                  timezoneOffset=0.0, place="Current")
    longs, _, _ = planet_sidereal_longitudes(now_utc, t)
    natal_asc = ascendant(birth_to_utc(b), b.latitude, b)
    rows = []
    for k in PLANET_KEYS:
        lon = longs[k]
        rows.append({"planet": k, "sign": SIGNS[int(lon // 30) % 12],
                     "degree": round(lon % 30, 2),
                     "natal_house": int(norm360(lon - natal_asc) // 30) + 1})
    return {"as_of_utc": now_utc.isoformat(), "transits": rows}


@app.post("/api/v1/dashas/all-systems")
def dashas_all(b: BirthData):
    longs, _, _ = planet_sidereal_longitudes(birth_to_utc(b), b)
    moon = longs["Moon"]
    nak = nakshatra_of(moon)
    start = NAKSHATRA_RULERS[nak]
    asht_start = start if start != "Ketu" else "Sun"
    yogini_start = YOGINI_SEQ[nak % 8][0]
    return {
        "vimshottari": build_vimshottari(b, moon),
        "ashtottari": build_dasha_generic(b, moon, ASHTOTTARI_SEQ, 108, asht_start),
        "yogini": build_dasha_generic(b, moon, YOGINI_SEQ, 36, yogini_start),
        "chara": build_chara(b),
    }


@app.post("/api/v1/yogas/detect")
def yogas_detect(b: BirthData):
    return {"yogas": detect_yogas(b)}


@app.post("/api/v1/muhurta/search")
def muhurta_search(payload: dict):
    event = payload.get("event", "general")
    start = payload.get("start_date", datetime.now().strftime("%Y-%m-%d"))
    days = max(1, min(90, int(payload.get("days", 30))))
    lat = float(payload.get("latitude", 28.6139))
    lon = float(payload.get("longitude", 77.209))
    tz = float(payload.get("timezoneOffset", 5.5))
    person_nak = payload.get("person_nakshatra")
    y, m, d = map(int, start.split("-"))
    out = []
    for i in range(days):
        dt = datetime(y, m, d) + timedelta(days=i)
        out.append(score_muhurta_day(dt.strftime("%Y-%m-%d"), lat, lon, tz, event, person_nak))
    out.sort(key=lambda x: -x["score"])
    for day in out[:3]:
        day["best_lagnas"] = lagna_windows(day["date"], lat, lon, tz)
    return {"event": event, "days": out}


@app.post("/api/v1/muhurta/check")
def muhurta_check(payload: dict):
    b = BirthData(**payload["birth"])
    event = payload.get("event", "general")
    day = score_muhurta_day(b.date, b.latitude, b.longitude, b.timezone_offset, event,
                            payload.get("person_nakshatra"))
    day["date"] = f"{b.date} {b.time}"
    day["best_lagnas"] = lagna_windows(b.date, b.latitude, b.longitude, b.timezone_offset)
    return day


@app.post("/api/v1/panchang/monthly")
def panchang_monthly(payload: dict):
    return {"month": month_panchang(int(payload["year"]), int(payload["month"]),
                                    float(payload.get("latitude", 28.6139)),
                                    float(payload.get("longitude", 77.209)),
                                    float(payload.get("timezoneOffset", 5.5)))}


@app.post("/api/v1/panchang/festival")
def panchang_festival(payload: dict):
    return {"festivals": festivals_for_year(int(payload["year"]),
                                            float(payload.get("latitude", 28.6139)),
                                            float(payload.get("longitude", 77.209)),
                                            float(payload.get("timezoneOffset", 5.5)))}


@app.post("/api/v1/matching/report")
def matching_report(payload: dict):
    boy = BirthData(**payload["boy"])
    girl = BirthData(**payload["girl"])
    return compute_match_full(boy, girl)


@app.post("/api/v1/varshaphala/annual")
def varshaphala_annual_ep(payload: dict):
    b = BirthData(**payload["birth"])
    return varshaphala_annual(b, int(payload.get("year", datetime.now().year)))


@app.get("/api/v1/atlas/search")
def atlas_search(q: str = ""):
    ql = q.strip().lower()
    hits = [c for c in ATLAS if ql in c["name"].lower() or ql in c["country"].lower()][:10]
    return {"results": hits}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
