'use client'

import { useEffect } from 'react'

// Registers the offline service worker (no-op on unsupported browsers).
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        /* offline support unavailable — app still works online */
      })
    }
  }, [])
  return null
}
