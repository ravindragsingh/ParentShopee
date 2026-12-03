import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { api } from '../api.js'
import { getInstalledAppVersion, isNativeVersionCheckAvailable, isOlderVersion } from '../utils/appVersion.js'

// Dismissing is scoped to the exact "latest version" string being offered,
// not time-based -- so it stays dismissed until the admin ships a newer
// version (new value from the backend), at which point it naturally shows
// again instead of staying snoozed forever.
const DISMISSED_KEY = 'updateBannerDismissedForVersion'

const STORE_URLS = {
  android: import.meta.env.VITE_ANDROID_APP_URL,
  ios: import.meta.env.VITE_IOS_APP_URL,
}

export default function UpdateAvailableBanner() {
  const [latestVersion, setLatestVersion] = useState(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    if (!isNativeVersionCheckAvailable()) return
    let active = true

    async function check() {
      const [installed, res] = await Promise.all([
        getInstalledAppVersion(),
        api.getAppVersion().catch(() => null),
      ])
      if (!active || !installed || !res) return
      const platform = Capacitor.getPlatform() // 'android' | 'ios'
      const latest = platform === 'ios' ? res.iosLatestVersion : res.androidLatestVersion
      if (latest && isOlderVersion(installed, latest)) {
        setLatestVersion(latest)
        setDismissed(localStorage.getItem(DISMISSED_KEY) === latest)
      }
    }
    check()

    return () => { active = false }
  }, [])

  if (!latestVersion || dismissed) return null
  const platform = Capacitor.getPlatform()
  const storeUrl = STORE_URLS[platform]

  function dismiss() {
    localStorage.setItem(DISMISSED_KEY, latestVersion)
    setDismissed(true)
  }

  async function updateNow() {
    if (!storeUrl) return
    try {
      const { Browser } = await import('@capacitor/browser')
      await Browser.open({ url: storeUrl })
    } catch {
      // Browser plugin unavailable -- nothing more we can do here.
    }
  }

  return (
    <div className="app-download-banner">
      <div className="app-download-banner-text">
        <strong>A new version is here</strong>
        <span>Update to get the latest features and fixes</span>
      </div>
      {storeUrl && (
        <button type="button" className="app-download-banner-cta" onClick={updateNow}>
          Update
        </button>
      )}
      <button type="button" className="app-download-banner-close" onClick={dismiss} aria-label="Dismiss">
        &times;
      </button>
    </div>
  )
}
