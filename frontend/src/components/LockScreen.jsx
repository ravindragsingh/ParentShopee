import { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { api } from '../api.js'

// Rendered over whatever's currently on screen (see App.jsx) once
// AuthContext's inactivity timer flips `locked` -- the session/token
// underneath are untouched, so re-entering the PIN below just dismisses
// this overlay and picks back up exactly where the user left off, instead
// of the old behavior of fully signing out and losing the current screen.
export default function LockScreen() {
  const { user, enterProfile, logout } = useAuth()
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (!/^\d{6}$/.test(pin)) {
      setError('Enter the 6-digit PIN.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      // Re-entering this exact same profile's own PIN -- same call
      // ProfilePicker's "Switch Profile" PIN form makes, just aimed at the
      // profile that was already active. enterProfile (from context) both
      // refreshes the token and clears `locked`.
      const data = await api.enterProfile(user.id, pin)
      enterProfile(data.user, data.token)
    } catch (err) {
      setError(err.message)
      setPin('')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(15, 23, 42, 0.92)', padding: 16,
    }}>
      <div className="login-card" style={{ textAlign: 'center', maxWidth: 360, width: '100%' }}>
        <div style={{ fontSize: '2.2rem', marginBottom: 6 }}>{user?.avatar || '🔒'}</div>
        <h1 className="login-title" style={{ fontSize: '1.3rem' }}>Welcome back{user?.name ? `, ${user.name}` : ''}</h1>
        <p className="login-subtitle">You were away for a bit -- enter your PIN to keep going.</p>
        <form onSubmit={handleSubmit}>
          {error && <div className="error-msg">{error}</div>}
          <input
            autoFocus
            inputMode="numeric"
            maxLength={6}
            value={pin}
            onChange={e => { setPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setError('') }}
            style={{ width: '100%', textAlign: 'center', fontSize: '1.4rem', letterSpacing: 8, padding: '12px', border: '1.5px solid #e5e7eb', borderRadius: 12, boxSizing: 'border-box', marginTop: 10 }}
          />
          <button type="submit" className="login-btn" disabled={submitting} style={{ marginTop: 14 }}>
            {submitting ? 'Checking…' : 'Unlock'}
          </button>
        </form>
        <button type="button" className="forgot-link" style={{ marginTop: 14 }} onClick={logout}>
          Not you? Sign out
        </button>
      </div>
    </div>
  )
}
