// Native-app-only "is a newer version available?" check -- compares the
// installed app's own version (via @capacitor/app's App.getInfo()) against
// whatever the backend says is the latest for this platform (see
// api.getAppVersion / routers/app_version.py, admin-editable). No-op on
// web: there's no installed app version to compare there, and the web app
// is always the latest version by definition.

import { Capacitor } from '@capacitor/core'

export function isNativeVersionCheckAvailable() {
  return Capacitor.isNativePlatform()
}

// Returns the installed app's own semantic version string (matches
// versionName on Android / MARKETING_VERSION on iOS), or null if
// unavailable (web, or the plugin call fails for any reason).
export async function getInstalledAppVersion() {
  if (!isNativeVersionCheckAvailable()) return null
  try {
    const { App } = await import('@capacitor/app')
    const info = await App.getInfo()
    return info.version || null
  } catch {
    return null
  }
}

// Plain MAJOR.MINOR.PATCH comparison -- true if `current` is strictly
// older than `latest`. Missing/non-numeric segments count as 0, so "1.13"
// and "1.13.0" compare equal instead of throwing.
export function isOlderVersion(current, latest) {
  if (!current || !latest) return false
  const a = current.split('.').map(n => parseInt(n, 10) || 0)
  const b = latest.split('.').map(n => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] || 0
    const y = b[i] || 0
    if (x < y) return true
    if (x > y) return false
  }
  return false
}
