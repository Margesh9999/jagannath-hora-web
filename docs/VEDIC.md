# 🔢 Vedic Calculation Notes

How each result is computed, and where we knowingly simplify. Classical references
are Brihat Parashara Hora Shastra (BPHS) unless noted.

## Ephemeris & ayanamsa

- Planetary longitudes: geocentric apparent positions from `astronomy-engine`
  (`GeoVector` + `Ecliptic`), retrograde via 1-day delta. Rahu/Ketu: mean lunar
  node formula (Meeus), Ketu = Rahu + 180°.
- Lagna from sidereal time (RAMC) with the standard ascendant formula.
- Ayanamsa modes: **Lahiri** `23.85° + 50.25″/yr` since J2000 (default),
  **KP** = Lahiri − 6′, or **custom** absolute value. Selectable in the birth form.

## Vargas (Shodasha, D1–D60)

Standard Parashari mapping (movable from self, fixed +8, dual +4), with special
Hora (D2) and Trimshamsa (D30, unequal) rules per BPHS.

## Dashas

- **Vimshottari** (120y), **Ashtottari** (108y, Ketu-start → Sun), **Yogini**
  (36y) with balance-at-birth from Moon's nakshatra pada position; maha/antar/
  pratyantar proportional.
- **Chara** (Jaimini, simplified): zodiacal order from Lagna; movable signs count
  forward to lord, fixed count lord→sign, dual forward; lord in own sign = 12y;
  Scorpio/Aquarius use Mars/Saturn. Labeled simplified in the UI.

## Panchang

Tithi (12° arcs of Moon−Sun), nakshatra, yoga (Sun+Moon), karana, vaara from the
local date. Sunrise/sunset via the NOAA solar algorithm (~1 min accuracy).
Festivals: tithi + sidereal-Sun-sign rules (e.g. Kartika Amavasya → Diwali).

## Yogas (9)

Gaja Kesari, Chandra-Mangal, Budha-Aditya, Amala, Rajya (1st/10th-lord link),
Dhana (2nd/11th-lord link), Kemadruma, Kaal Sarp, Neecha Bhanga (Sun-focused,
simplified). House-based on equal houses from Lagna.

## Shadbala (simplified)

Seven approximate components (Uccha, Sthana, Dig, Kala, Chesta, Naisargika, Drik)
summed to a relative score for planet-to-planet comparison. Labeled
"approximate" in the UI — not a substitute for full BPHS shadbala in virupas.

## Ashtakavarga

Unreduced Bhinnashtakavarga per published BPHS bindu tables (7 planets + Lagna
rows; Rahu/Ketu excluded). Fixed totals: Sun 48, Moon 49, Mars 39, Mercury 54,
Jupiter 56, Venus 52, Saturn 39; Sarvashtakavarga Σ = **337** (asserted in tests).

## Aspects

Parashari graha-drishti (7th for all; Mars 4/8, Jupiter 5/9, Saturn 3/10,
nodes 5/9) plus Jaimini rashi-drishti (movable↔fixed skipping adjacent,
dual↔dual).

## Matching

Ashta-koota (Varna, Vashya-simplified, Tara, Yoni, Graha-Maitri, Gana, Bhakoot,
Nadi) /36 with Mangal-dosha check (Mars in 1/4/7/8/12).

## Muhurta

Day score 0–100: Rikta tithi −20, Amavasya −15, favorable nakshatra (per-event
lists) +15, benefic vaara +5, malefic yoga −10, bad Tara −15. Top days get
30-minute lagna windows scored on lagna-lord dignity, Moon in 6/8/12, and
kendric malefics.

## Varshaphala (Tajika, simplified)

Solar return found by hourly scan + bisection on tropical Sun longitude.
Muntha = natal lagna sign + completed years; Varshesh = weekday lord of return;
Mudda dasha = Vimshottari order from natal Moon lord scaled to the exact solar
year. Panchavargeeya bala / sahams not yet implemented.

## KP & Jaimini

KP sub-lords: nakshatra split proportional to Vimshottari years (KP ayanamsa
recommended). Jaimini: 8 chara karakas by sign-degree order (Rahu/Ketu included
by degree, matching common software practice).
