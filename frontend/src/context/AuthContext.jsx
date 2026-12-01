import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react'

const AuthContext = createContext(null)

const INACTIVITY_LIMIT_MS = 30 * 60 * 1000  // 30 minutes
const ACTIVITY_EVENTS = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart']

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(null)
  const [deviceToken, setDeviceToken] = useState(null)
  const [profileEntered, setProfileEntered] = useState(false)
  const [loading, setLoading] = useState(true)
  const [locked, setLocked] = useState(false)
  const lastActivityRef = useRef(Date.now())

  useEffect(() => {
    const savedToken = localStorage.getItem('token')
    const savedUser = localStorage.getItem('user')
    const savedDeviceToken = localStorage.getItem('device_token')
    const savedProfileEntered = localStorage.getItem('profile_entered') === '1'
    if (savedToken && savedUser) {
      setToken(savedToken)
      setUser(JSON.parse(savedUser))
    }
    if (savedDeviceToken) setDeviceToken(savedDeviceToken)
    setProfileEntered(savedProfileEntered)
    setLoading(false)

    function handleExpired() {
      setUser(null)
      setToken(null)
      setDeviceToken(null)
      setProfileEntered(false)
      setLocked(false)
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      localStorage.removeItem('device_token')
      localStorage.removeItem('profile_entered')
      localStorage.setItem('session_expired', '1')
    }

    window.addEventListener('auth:expired', handleExpired)
    return () => window.removeEventListener('auth:expired', handleExpired)
  }, [])

  // Step 1: the family's real username+password login. Establishes the
  // "device" session (used only to list/enter profiles) and, until a profile
  // is explicitly chosen, also acts as the provisional active identity.
  function login(userData, authToken) {
    setUser(userData)
    setToken(authToken)
    setDeviceToken(authToken)
    setProfileEntered(false)
    localStorage.setItem('token', authToken)
    localStorage.setItem('user', JSON.stringify(userData))
    localStorage.setItem('device_token', authToken)
    localStorage.removeItem('profile_entered')
  }

  // Step 2: a profile was picked from the Netflix-style picker — either the
  // guardian's own ("continue as me", no PIN) or a kid/co-guardian after a
  // correct PIN. Replaces the active identity; deviceToken is untouched so
  // "Switch Profile" can come back here without re-entering the password.
  // Also doubles as the "unlock" call (see LockScreen.jsx) -- re-entering the
  // SAME profile's PIN after an inactivity lock hits this exact function,
  // which is why it clears `locked` too rather than just the lock screen
  // clearing it on its own.
  function enterProfile(userData, authToken) {
    setUser(userData)
    setToken(authToken)
    setProfileEntered(true)
    setLocked(false)
    localStorage.setItem('token', authToken)
    localStorage.setItem('user', JSON.stringify(userData))
    localStorage.setItem('profile_entered', '1')
  }

  // Return to the profile picker without a full sign-out — the device stays
  // authenticated to the family, only the active profile is cleared.
  const switchProfile = useCallback(() => {
    setUser(null)
    setToken(null)
    setProfileEntered(false)
    setLocked(false)
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    localStorage.removeItem('profile_entered')
  }, [])

  // Patches the cached user object in place -- same session, same profile,
  // just refreshed fields (e.g. after a co-guardian sets up email sign-in
  // and the backend hands back an updated safe_user with hasPasswordAuth
  // now true, so Settings can show the Change Password/PIN cards right away
  // without a full sign-out/sign-in).
  const updateUser = useCallback(userData => {
    setUser(userData)
    localStorage.setItem('user', JSON.stringify(userData))
  }, [])

  const logout = useCallback(() => {
    setUser(null)
    setToken(null)
    setDeviceToken(null)
    setProfileEntered(false)
    setLocked(false)
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    localStorage.removeItem('device_token')
    localStorage.removeItem('profile_entered')
  }, [])

  // Lock (not log out) after INACTIVITY_LIMIT_MS with no mouse/keyboard/
  // scroll/touch activity -- the session/token stay exactly as they are,
  // only `locked` flips, which makes App.jsx render LockScreen.jsx over top
  // of whatever's currently on screen. Re-entering the same profile's PIN
  // there (see enterProfile above) is what actually clears it, same
  // endpoint ProfilePicker's own "Switch Profile" PIN form already uses.
  // Skipped entirely for admins: they have no PIN to unlock with (this
  // whole feature exists for a shared family device, which doesn't apply
  // to an admin's own account anyway), and for anyone who hasn't actually
  // entered a profile yet (nothing on screen worth locking).
  useEffect(() => {
    if (!deviceToken || !profileEntered || user?.role === 'admin') return
    lastActivityRef.current = Date.now()
    function markActive() { lastActivityRef.current = Date.now() }
    ACTIVITY_EVENTS.forEach(evt => window.addEventListener(evt, markActive))
    const interval = setInterval(() => {
      if (Date.now() - lastActivityRef.current > INACTIVITY_LIMIT_MS) {
        setLocked(true)
      }
    }, 30000)
    return () => {
      ACTIVITY_EVENTS.forEach(evt => window.removeEventListener(evt, markActive))
      clearInterval(interval)
    }
  }, [deviceToken, profileEntered, user?.role])

  return (
    <AuthContext.Provider value={{
      user, token, deviceToken, profileEntered, loading, locked,
      login, enterProfile, switchProfile, logout, updateUser,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
