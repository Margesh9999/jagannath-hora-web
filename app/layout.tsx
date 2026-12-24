import './globals.css'
import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { AppProvider, LanguageProvider } from '@/lib/providers'
import Navbar from '@/components/Navbar'
import ServiceWorkerRegister from '@/components/ServiceWorkerRegister'
import Link from 'next/link'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: '🪐 Jagannath Hora Web - Free Vedic Astrology Platform',
  description: 'Complete free Vedic astrology software with charts, dashas, panchang, match making, and all features of Jagannath Hora desktop software.',
  keywords: 'vedic astrology, jyotish, birth chart, horoscope, dasha, panchang, match making, kundali, free astrology',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: 'data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>🪐</text></svg>',
  },
}

export const viewport: Viewport = {
  themeColor: '#FF8F00',
  width: 'device-width',
  initialScale: 1,
}

const FOOT_LINKS = [
  { label: 'Birth Chart', href: '/charts' },
  { label: 'Panchang', href: '/panchang' },
  { label: 'Match Making', href: '/matching' },
  { label: 'Dashas', href: '/dashas' },
  { label: 'Transits', href: '/transit' },
  { label: 'Muhurta', href: '/muhurta' },
]

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={`${inter.className} min-h-screen bg-gradient-to-br from-saffron-50 to-sacred-blue-50`}>
        <AppProvider>
          <LanguageProvider>
            <ServiceWorkerRegister />
            <div className="min-h-screen flex flex-col">
              <Navbar />

              {/* Main Content */}
              <main className="flex-1 container mx-auto px-4 py-8">
                {children}
              </main>

              {/* Footer */}
              <footer className="bg-vedic-dark text-white py-8">
                <div className="container mx-auto px-4">
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
                    {/* About */}
                    <div>
                      <h3 className="text-lg font-semibold mb-4">About</h3>
                      <p className="text-sacred-blue-100">
                        Jagannath Hora Web brings the complete power of professional Vedic astrology software to your browser, 100% free.
                      </p>
                    </div>

                    {/* Quick Links */}
                    <div>
                      <h3 className="text-lg font-semibold mb-4">Quick Links</h3>
                      <ul className="space-y-2">
                        {FOOT_LINKS.map((link) => (
                          <li key={link.href}>
                            <Link href={link.href} className="text-sacred-blue-100 hover:text-saffron-300 transition-colors">
                              {link.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Languages */}
                    <div>
                      <h3 className="text-lg font-semibold mb-4">Languages</h3>
                      <div className="flex flex-wrap gap-2">
                        {['English', 'हिंदी', 'தமிழ்', 'తెలుగు', 'ಕನ್ನಡ', 'മലയാളം', 'বাংলা', 'मराठी', 'ગુજરાતી'].map((lang) => (
                          <span
                            key={lang}
                            className="px-3 py-1 bg-sacred-blue-900 text-sacred-blue-100 rounded-full text-sm"
                          >
                            {lang}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Disclaimer */}
                    <div>
                      <h3 className="text-lg font-semibold mb-4">Disclaimer</h3>
                      <p className="text-sacred-blue-100 text-sm">
                        This software is for educational purposes only. Results are based on Vedic astrology principles and should not be considered financial, medical, or legal advice.
                      </p>
                    </div>
                  </div>

                  <div className="mt-8 pt-8 border-t border-sacred-blue-800 text-center text-sacred-blue-300">
                    <p>
                      🪐 Jagannath Hora Web • Made with ❤️ for Vedic astrology enthusiasts • MIT License • Open Source
                    </p>
                    <p className="mt-2 text-sm">
                      Replicating Jagannath Hora desktop software for the modern web
                    </p>
                  </div>
                </div>
              </footer>
            </div>
          </LanguageProvider>
        </AppProvider>
      </body>
    </html>
  )
}
