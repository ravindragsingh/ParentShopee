import { useState, useEffect, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import { useAuth } from '../context/AuthContext.jsx'
import { api } from '../api.js'
import { LOGIN_HELP_CARDS } from './Help.jsx'
import { checkPasswordComplexity, PASSWORD_REQUIREMENTS_HINT } from '../utils/passwordValidator.js'
import { consumePendingAndroidGoogleSignIn, isNativeGoogleSignInAvailable, nativeGoogleSignIn } from '../utils/nativeGoogleAuth.js'
import { checkPinComplexity, PIN_REQUIREMENTS_HINT } from '../utils/pinValidator.js'
import { DEMO_EMAIL, DEMO_PASSWORD, DEMO_PROFILE_PINS } from '../utils/demoAccount.js'
import PasswordField from './PasswordField.jsx'
import { EmojiPicker } from './ChoreCard.jsx'
import { auth, googleProvider } from '../firebase.js'
import {
  confirmPasswordReset, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signInWithPopup, verifyPasswordResetCode,
} from 'firebase/auth'

// Firebase's own error messages are written for developers, not parents --
// this maps the handful of codes our flows can actually hit to copy that
// matches the tone of the rest of the app's error messages.
export function friendlyFirebaseError(err) {
  switch (err?.code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.'
    case 'auth/invalid-email':
      return 'Please enter a valid email address.'
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.'
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid username/email or password.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.'
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return 'Sign-in was cancelled.'
    case 'auth/account-exists-with-different-credential':
      return 'An account with this email already exists. Please sign in with your username and password instead.'
    case 'auth/network-request-failed':
      return 'Network error. Please check your connection and try again.'
    default:
      // Deliberately never falls back to err.message here -- that's Firebase's
      // own internal text ("Firebase: IdP denied access... (auth/foo)."),
      // written for developers reading logs, not a parent trying to sign in.
      // Any auth/* code we haven't explicitly mapped above should still read
      // as a normal, generic failure instead of leaking that.
      return 'Something went wrong signing you in. Please try again.'
  }
}

const COGUARDIAN_INVITE_AVATARS = ['🧑', '👨', '👩', '🧔', '👱', '👨‍🦱', '👩‍🦱', '👨‍🦳', '👩‍🦳', '🧓']

// ── User Agreement content — shared by the in-app modal and the public
// /privacy page (needed as a hosted URL for app store submissions) ────────────

export function LegalAgreementSections() {
  return (
    <>
      <Section title="1. About Reward Ur Kids">
        Reward Ur Kids is a family management app that allows guardians to assign chores to children, award points, let children redeem those points in a family shop, and offer age-appropriate Future-Ready lessons on real-world skills. By creating an account you agree to use the app only for lawful family management purposes.
      </Section>

      <Section title="2. Eligibility">
        Account holders (guardians) must be at least 25 years of age. By registering you confirm that the date of birth you provide is accurate. Children added to the family account do not create their own accounts; their profiles are managed entirely by the guardian.
      </Section>

      <Section title="3. Children's Privacy">
        We take children's privacy seriously. Children's names, avatars, point balances, and birth month/year (used only to show age-appropriate Future-Ready lessons) are stored solely to operate the app for your family. We do not share, sell, or disclose children's data to third parties. Guardians can add or update a child's birth month and year at any time from the Kids tab, and are responsible for keeping their login credentials secure.
      </Section>

      <Section title="4. Account Responsibilities">
        You are responsible for all activity that occurs under your account. Keep your password confidential and notify us immediately if you suspect unauthorised access. You may not share your account with individuals outside your immediate family.
      </Section>

      <Section title="5. Acceptable Use">
        You agree not to use Reward Ur Kids to:
        <ul style={{ marginTop: 6, paddingLeft: 18 }}>
          <li>Post content that is offensive, hateful, or inappropriate for children</li>
          <li>Circumvent the age-appropriate content filters built into the app</li>
          <li>Attempt to gain unauthorised access to other accounts or backend systems</li>
          <li>Use the app for any commercial or non-personal purpose</li>
        </ul>
      </Section>

      <Section title="6. Content Standards">
        Chore names, shop item names, and messages must use age-appropriate language. The app automatically filters restricted words. Content that bypasses or attempts to bypass these filters may result in account suspension.
      </Section>

      <Section title="7. Points & Rewards">
        Points awarded within the app have no monetary value and cannot be exchanged for real money. Guardians retain full discretion over awarding and adjusting points. Reward Ur Kids is not responsible for disputes arising from point adjustments made by guardians.
      </Section>

      <Section title="8. Data Storage">
        Your account data (name, email, username, hashed password, and family records) is stored securely on our servers. We do not sell or share your personal data with advertisers. You may permanently delete your account and all associated data at any time from Admin Panel → Delete Account within the app, or by contacting us via the Contact Us form.
      </Section>

      <Section title="9. Service Availability">
        We strive for high availability but do not guarantee uninterrupted access. We reserve the right to perform maintenance, updates, or to discontinue the service with reasonable notice.
      </Section>

      <Section title="10. Changes to This Agreement">
        We may update this agreement from time to time. Continued use of Reward Ur Kids after changes are posted constitutes acceptance of the revised agreement. We will notify you of significant changes via the email address on your account.
      </Section>

      <Section title="11. Contact">
        If you have questions about this agreement, please use the Contact Us feature within the app after logging in, or email us directly at info@rewardurkids.com.
      </Section>
    </>
  )
}

export function UserAgreementModal({ onClose }) {
  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(15,23,42,0.55)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: '#fff', borderRadius: 14, maxWidth: 560, width: '100%',
          maxHeight: '85vh', display: 'flex', flexDirection: 'column',
          boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
        }}
      >
        {/* Header */}
        <div style={{ padding: '18px 22px 14px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '1.05rem', color: '#1e293b' }}>📋 User Agreement</div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 2 }}>Reward Ur Kids · Effective June 2026</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.3rem', cursor: 'pointer', color: '#94a3b8', lineHeight: 1 }}>✕</button>
        </div>

        {/* Scrollable body */}
        <div style={{ overflowY: 'auto', padding: '18px 22px', fontSize: '0.82rem', color: '#334155', lineHeight: 1.65 }}>
          <LegalAgreementSections />
        </div>

        {/* Footer */}
        <div style={{ padding: '14px 22px', borderTop: '1px solid #e2e8f0', textAlign: 'right' }}>
          <button
            onClick={onClose}
            style={{ background: 'linear-gradient(135deg,#0f766e,#0d9488)', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 24px', fontWeight: 600, cursor: 'pointer', fontSize: '0.9rem' }}
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

function Section({ title, children }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontWeight: 700, color: '#1e293b', marginBottom: 4 }}>{title}</div>
      <div>{children}</div>
    </div>
  )
}

// A plain opt-in checkbox for an email-consent choice -- deliberately separate
// from the User Agreement checkbox (legal acceptance of terms) and from each
// other (product-update consent and marketing consent are tracked and
// revocable independently -- see DBUser.product_updates_opt_in/marketing_opt_in).
// Never pre-checked: both start false, same as the User Agreement checkbox,
// since an opt-in that's already ticked isn't really an opt-in.
function ConsentCheckbox({ checked, onChange, label }) {
  return (
    <div
      style={{
        display: 'flex', alignItems: 'flex-start', gap: 10,
        background: checked ? '#f0fdfa' : '#fafafa',
        border: `1.5px solid ${checked ? '#2dd4bf' : '#e2e8f0'}`,
        borderRadius: 10, padding: '10px 14px', marginBottom: 10,
        transition: 'all 0.2s', cursor: 'pointer',
      }}
      onClick={() => onChange(!checked)}
    >
      <div
        role="checkbox"
        aria-checked={checked}
        tabIndex={0}
        onKeyDown={e => (e.key === ' ' || e.key === 'Enter') && onChange(!checked)}
        style={{
          flexShrink: 0, width: 20, height: 20, borderRadius: 5, marginTop: 1,
          border: `2px solid ${checked ? '#0d9488' : '#cbd5e1'}`,
          background: checked ? '#0d9488' : '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'all 0.15s',
        }}
      >
        {checked && <span style={{ color: '#fff', fontSize: '0.7rem', fontWeight: 900, lineHeight: 1 }}>✓</span>}
      </div>
      <div style={{ fontSize: '0.83rem', color: '#334155', lineHeight: 1.5, userSelect: 'none' }}>{label}</div>
    </div>
  )
}

// ── Register form ─────────────────────────────────────────────────────────────

function RegisterForm({ onBack, referralCode: referralCodeFromLink = '' }) {
  // Pre-filled from a referral link's ?ref= param (see ReferralsTab.jsx and
  // Login()'s searchParams below), but still a plain editable field so
  // someone who got a code verbally (not via the link) can type it in by hand.
  const [form, setForm] = useState({ name: '', email: '', username: '', password: '', confirmPassword: '', dateOfBirth: '', gender: '', referralCode: referralCodeFromLink })
  const [agreed, setAgreed] = useState(false)
  const [productUpdatesOptIn, setProductUpdatesOptIn] = useState(false)
  const [marketingOptIn, setMarketingOptIn] = useState(false)
  const [showAgreement, setShowAgreement] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [registered, setRegistered] = useState(null) // { email, message } once registration succeeds

  function set(field) {
    return e => setForm(f => ({ ...f, [field]: e.target.value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (!form.name.trim() || !form.email.trim() || !form.username.trim() || !form.password || !form.dateOfBirth) {
      setError('All fields are required.')
      return
    }
    if (!form.gender) {
      setError('Please select your gender.')
      return
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    const pwCheck = checkPasswordComplexity(form.password)
    if (!pwCheck.ok) {
      setError(pwCheck.message)
      return
    }
    if (!agreed) {
      setError('You must read and agree to the User Agreement to create an account.')
      return
    }
    setLoading(true)
    try {
      // 1. Validate every business rule BEFORE touching Firebase, so a
      // rejected registration never leaves a dangling Firebase Auth user
      // with no app account behind it.
      await api.registerPrecheck({
        name: form.name.trim(),
        email: form.email.trim(),
        username: form.username.trim(),
        dateOfBirth: form.dateOfBirth,
        gender: form.gender,
      })
      // 2. Create the real credential in Firebase.
      const cred = await createUserWithEmailAndPassword(auth, form.email.trim(), form.password)
      const idToken = await cred.user.getIdToken()
      // 3. Finalize: create the DBUser row, linked to this Firebase uid.
      const data = await api.registerFinalize({
        idToken,
        name: form.name.trim(),
        dateOfBirth: form.dateOfBirth,
        gender: form.gender,
        username: form.username.trim(),
        referralCode: form.referralCode.trim() || undefined,
        productUpdatesOptIn,
        marketingOptIn,
      })
      setRegistered({ email: data.email, message: data.message })
    } catch (err) {
      setError(err.code ? friendlyFirebaseError(err) : err.message)
    } finally {
      setLoading(false)
    }
  }

  if (registered) {
    return (
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '2.5rem', marginBottom: 10 }}>📧</div>
        <h1 className="login-title">Check Your Email</h1>
        <p className="login-subtitle" style={{ marginBottom: 8 }}>{registered.message}</p>
        <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: 22 }}>
          We sent an activation link to <strong>{registered.email}</strong>. Click it to activate your account, then sign in.
        </p>
        <p style={{ fontSize: '0.8rem', color: '#78716c', background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 10, padding: '10px 14px', marginBottom: 22 }}>
          👪 Once you're signed in, you can invite your co-parent to help manage chores and rewards together.
        </p>
        <button onClick={onBack} className="login-btn-outline">
          Back to Sign In <span aria-hidden="true">→</span>
        </button>
      </div>
    )
  }

  return (
    <>
      {showAgreement && <UserAgreementModal onClose={() => setShowAgreement(false)} />}

      <h1 className="login-title">Create Account</h1>
      <p className="login-subtitle">Guardians only · Must be 25 or older</p>

      {error && <div className="error-msg">{error}</div>}

      <form onSubmit={handleSubmit}>
        <div className="form-group" style={{ marginBottom: 12 }}>
          <label>Full Name *</label>
          <input value={form.name} onChange={set('name')} placeholder="e.g. Jane Smith" />
        </div>
        <div className="form-group" style={{ marginBottom: 12 }}>
          <label>Email Address *</label>
          <input type="email" value={form.email} onChange={set('email')} placeholder="jane@example.com" />
        </div>
        <div className="form-group" style={{ marginBottom: 12 }}>
          <label>Date of Birth * <span style={{ fontWeight: 400, color: '#94a3b8' }}>(must be 25+)</span></label>
          <input type="date" value={form.dateOfBirth} onChange={set('dateOfBirth')} />
        </div>
        <div className="form-group" style={{ marginBottom: 12 }}>
          <label>Gender *</label>
          <select value={form.gender} onChange={set('gender')}>
            <option value="">Select gender</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="other">Prefer not to say</option>
          </select>
        </div>
        <div className="form-group" style={{ marginBottom: 12 }}>
          <label>Username *</label>
          <input value={form.username} onChange={set('username')} placeholder="Choose a username" />
        </div>
        <div className="form-group" style={{ marginBottom: 12 }}>
          <label>Password *</label>
          <PasswordField value={form.password} onChange={set('password')} placeholder="e.g. Sunshine24!" />
          <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 2 }}>{PASSWORD_REQUIREMENTS_HINT}</div>
        </div>
        <div className="form-group" style={{ marginBottom: 16 }}>
          <label>Confirm Password *</label>
          <PasswordField value={form.confirmPassword} onChange={set('confirmPassword')} placeholder="Repeat password" />
        </div>
        <div className="form-group" style={{ marginBottom: 16 }}>
          <label>Referral Code <span style={{ fontWeight: 400, color: '#94a3b8' }}>(optional)</span></label>
          <input value={form.referralCode} onChange={set('referralCode')} placeholder="e.g. S7NW55Q" style={{ textTransform: 'uppercase' }} />
        </div>

        {/* User Agreement checkbox */}
        <div
          style={{
            display: 'flex', alignItems: 'flex-start', gap: 10,
            background: agreed ? '#f0fdfa' : '#fafafa',
            border: `1.5px solid ${agreed ? '#2dd4bf' : '#e2e8f0'}`,
            borderRadius: 10, padding: '12px 14px', marginBottom: 20,
            transition: 'all 0.2s', cursor: 'pointer',
          }}
          onClick={() => setAgreed(v => !v)}
        >
          <div
            role="checkbox"
            aria-checked={agreed}
            tabIndex={0}
            onKeyDown={e => (e.key === ' ' || e.key === 'Enter') && setAgreed(v => !v)}
            style={{
              flexShrink: 0, width: 20, height: 20, borderRadius: 5, marginTop: 1,
              border: `2px solid ${agreed ? '#0d9488' : '#cbd5e1'}`,
              background: agreed ? '#0d9488' : '#fff',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transition: 'all 0.15s',
            }}
          >
            {agreed && <span style={{ color: '#fff', fontSize: '0.7rem', fontWeight: 900, lineHeight: 1 }}>✓</span>}
          </div>
          <div style={{ fontSize: '0.83rem', color: '#334155', lineHeight: 1.5, userSelect: 'none' }}>
            I have read and agree to the{' '}
            <span
              onClick={e => { e.stopPropagation(); setShowAgreement(true) }}
              style={{ color: '#0d9488', fontWeight: 600, textDecoration: 'underline', cursor: 'pointer' }}
            >
              User Agreement
            </span>
            . I confirm I am 25 years of age or older and accept responsibility for managing my family's account.
          </div>
        </div>

        <ConsentCheckbox
          checked={productUpdatesOptIn}
          onChange={setProductUpdatesOptIn}
          label="Send me occasional emails about how to get the most out of the app and new features as they launch."
        />
        <ConsentCheckbox
          checked={marketingOptIn}
          onChange={setMarketingOptIn}
          label="Send me marketing emails about Reward Ur Kids."
        />

        <button type="submit" className="login-btn" disabled={loading || !agreed} style={{ opacity: !agreed ? 0.55 : 1, marginTop: 6 }}>
          {loading ? 'Creating account...' : 'Create Account'}
        </button>
      </form>

      <div className="login-divider">or</div>
      <GoogleSignInButton referralCode={form.referralCode} />

      <p style={{ marginTop: 16, textAlign: 'center', fontSize: '0.85rem' }}>
        Already have an account?{' '}
        <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#0d9488', cursor: 'pointer', fontWeight: 600 }}>
          Sign In
        </button>
      </p>
    </>
  )
}

// ── Activation-needed modal ─────────────────────────────────────────────────────

function ActivationNeededModal({ username, onClose }) {
  const [resending, setResending] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function handleResend() {
    setResending(true)
    setError('')
    setMessage('')
    try {
      const data = await api.resendActivation(username)
      setMessage(data.message)
    } catch (err) {
      setError(err.message)
    } finally {
      setResending(false)
    }
  }

  return createPortal(
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 16, maxWidth: 400, width: '100%', padding: '28px 24px', boxShadow: '0 20px 60px rgba(0,0,0,0.25)', textAlign: 'center' }}
      >
        <div style={{ fontSize: '2.2rem', marginBottom: 10 }}>📧</div>
        <div style={{ fontWeight: 800, fontSize: '1.1rem', color: '#1e293b', marginBottom: 8 }}>Activate your account</div>
        <p style={{ fontSize: '0.88rem', color: '#64748b', lineHeight: 1.6, marginBottom: 18 }}>
          You need to activate your account before signing in. Click the link we emailed you when you signed up —
          or resend it below if it's gone or expired.
        </p>
        {message && <div className="success-msg">{message}</div>}
        {error && <div className="error-msg">{error}</div>}
        <button className="login-btn" onClick={handleResend} disabled={resending} style={{ marginBottom: 10 }}>
          {resending ? 'Sending...' : 'Resend Activation Email'}
        </button>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '0.85rem' }}>
          Close
        </button>
      </div>
    </div>,
    document.body
  )
}

// ── Forgot password / username panels ───────────────────────────────────────────

function ForgotPasswordPanel({ onShowUsernameRecovery }) {
  const [fpUsername, setFpUsername] = useState('')
  const [fpEmail, setFpEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit() {
    setError('')
    setMessage('')
    if (!fpUsername.trim() || !fpEmail.trim()) {
      setError('Please enter your username and email.')
      return
    }
    setLoading(true)
    try {
      const data = await api.forgotPassword(fpUsername.trim(), fpEmail.trim())
      setMessage(data.message)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '14px 16px', marginBottom: 16 }}>
      <div style={{ fontSize: '0.82rem', color: '#166534', marginBottom: 10, fontWeight: 600 }}>
        Enter your username and the email on your account — we'll send a password reset link.
      </div>
      {message && <div className="success-msg" style={{ marginBottom: 0 }}>{message}</div>}
      {error && <div className="error-msg" style={{ marginBottom: 8 }}>{error}</div>}
      {!message && (
        <>
          <input
            type="text"
            value={fpUsername}
            onChange={e => setFpUsername(e.target.value)}
            placeholder="Username"
            style={{ width: '100%', padding: '8px 12px', border: '1px solid #bbf7d0', borderRadius: 7, fontSize: '0.85rem', marginBottom: 8, boxSizing: 'border-box' }}
          />
          <input
            type="email"
            value={fpEmail}
            onChange={e => setFpEmail(e.target.value)}
            placeholder="Email on your account"
            style={{ width: '100%', padding: '8px 12px', border: '1px solid #bbf7d0', borderRadius: 7, fontSize: '0.85rem', marginBottom: 10, boxSizing: 'border-box' }}
          />
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading}
            style={{ width: '100%', background: 'linear-gradient(135deg,#0f766e,#0d9488)', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 12px', fontWeight: 700, cursor: 'pointer' }}
          >
            {loading ? 'Sending...' : 'Send Reset Link'}
          </button>
          <button
            type="button"
            onClick={onShowUsernameRecovery}
            style={{ width: '100%', background: 'none', border: 'none', color: '#2563eb', fontWeight: 600, cursor: 'pointer', paddingTop: 8, textAlign: 'center' }}
          >
            Forgot username?
          </button>
        </>
      )}
    </div>
  )
}

function ForgotUsernamePanel({ onShowPasswordRecovery }) {
  const [fuEmail, setFuEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit() {
    setError('')
    setMessage('')
    if (!fuEmail.trim()) {
      setError('Please enter your email.')
      return
    }
    setLoading(true)
    try {
      const data = await api.forgotUsername(fuEmail.trim())
      setMessage(data.message)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '14px 16px', marginBottom: 16 }}>
      <div style={{ fontSize: '0.82rem', color: '#1e40af', marginBottom: 10, fontWeight: 600 }}>
        Enter the email on your account — we'll send you your username.
      </div>
      {message && <div className="success-msg" style={{ marginBottom: 0 }}>{message}</div>}
      {error && <div className="error-msg" style={{ marginBottom: 8 }}>{error}</div>}
      {!message && (
        <>
          <input
            type="email"
            value={fuEmail}
            onChange={e => setFuEmail(e.target.value)}
            placeholder="Email on your account"
            style={{ width: '100%', padding: '8px 12px', border: '1px solid #bfdbfe', borderRadius: 7, fontSize: '0.85rem', marginBottom: 10, boxSizing: 'border-box' }}
          />
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading}
            style={{ width: '100%', background: 'linear-gradient(135deg,#2563eb,#3b82f6)', color: '#fff', border: 'none', borderRadius: 8, padding: '10px 12px', fontWeight: 700, cursor: 'pointer' }}
          >
            {loading ? 'Sending...' : 'Send My Username'}
          </button>
          <button
            type="button"
            onClick={onShowPasswordRecovery}
            style={{ width: '100%', background: 'none', border: 'none', color: '#0f766e', fontWeight: 600, cursor: 'pointer', paddingTop: 8, textAlign: 'center' }}
          >
            Forgot password?
          </button>
        </>
      )}
    </div>
  )
}

// ── Google Sign-In ───────────────────────────────────────────────────────────

// Signs in via Firebase's Google provider (a popup, replacing the old raw
// Google Identity Services widget). A fresh Google identity mints a normal
// device session exactly like password login, so everything downstream
// (profile picker, PIN flow) is unaffected. A first-time Google sign-in has
// no birthdate/gender on file (Google doesn't provide them) -- Firebase
// auto-creates the credential regardless, but /api/auth/firebase-session
// reports back `no_account` since there's no DBUser for it yet, and this
// component asks for just those two fields before finishing via
// register/finalize (same endpoint password sign-up's second step uses).
function GoogleSignInButton({ referralCode }) {
  const { login } = useAuth()
  const [needsProfile, setNeedsProfile] = useState(null) // { email, name } | null
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [gender, setGender] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [productUpdatesOptIn, setProductUpdatesOptIn] = useState(false)
  const [marketingOptIn, setMarketingOptIn] = useState(false)
  const [showAgreement, setShowAgreement] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const isNative = Capacitor.isNativePlatform()
  const nativeAvailable = isNativeGoogleSignInAvailable()

  // Native plugin hands back a raw Google ID token (not a Firebase one --
  // the native Google Sign-In plugin talks to Google directly), verified
  // server-side via /api/auth/google rather than Firebase's session exchange.
  const handleIdToken = useCallback(async (idToken) => {
    setError('')
    setLoading(true)
    try {
      const data = await api.googleLogin(idToken)
      if (data.needsProfile) {
        setNeedsProfile({ credential: idToken, email: data.email, name: data.name })
      } else {
        login(data.user, data.token)
      }
    } catch (err) {
      setError(err.code?.startsWith('auth/') ? friendlyFirebaseError(err) : (err.message || 'Google sign-in failed. Please try again.'))
    } finally {
      setLoading(false)
    }
  }, [login])

  // Web: Firebase's own popup-based Google provider, consistent with the
  // rest of this app's Firebase-based auth (see firebase-session below).
  // Can't be used on native -- a Capacitor WebView can't host the popup
  // reliably, and Google actively blocks it there.
  async function handleGoogleClick() {
    setError('')
    setLoading(true)
    try {
      const cred = await signInWithPopup(auth, googleProvider)
      const idToken = await cred.user.getIdToken()
      try {
        const data = await api.firebaseSession(idToken)
        login(data.user, data.token)
      } catch (err) {
        if (err.code === 'no_account') {
          setNeedsProfile({ email: cred.user.email, name: cred.user.displayName })
        } else {
          throw err
        }
      }
    } catch (err) {
      setError(err.code?.startsWith('auth/') ? friendlyFirebaseError(err) : (err.message || 'Google sign-in failed. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  async function handleNativeClick() {
    setError('')
    setLoading(true)
    try {
      const idToken = await nativeGoogleSignIn()
      await handleIdToken(idToken)
    } catch (err) {
      setError(err.message || 'Google sign-in failed. Please try again.')
      setLoading(false)
    }
  }

  useEffect(() => {
    // Android's browser-based Google Sign-In backgrounds the app, and Android
    // can kill that backgrounded process under memory pressure -- when it
    // does, the redirect back in lands on a freshly-mounted Login screen with
    // no memory of the in-progress sign-in from handleNativeClick() above.
    // This picks up that result (written to localStorage by nativeGoogleAuth.js
    // during the fresh module load) and finishes the sign-in automatically.
    // Resolves to null immediately on every normal page load where no sign-in
    // was in progress.
    if (!isNative) return
    consumePendingAndroidGoogleSignIn()
      .then(idToken => {
        if (idToken) {
          setLoading(true)
          return handleIdToken(idToken)
        }
      })
      .catch(err => setError(err.message || 'Google sign-in failed. Please try again.'))
  }, [isNative, handleIdToken])

  async function handleCompleteProfile(e) {
    e.preventDefault()
    setError('')
    if (!dateOfBirth) { setError('Please enter your date of birth.'); return }
    if (!gender) { setError('Please select a gender.'); return }
    if (!agreed) { setError('Please agree to the User Agreement to continue.'); return }
    setLoading(true)
    try {
      let data
      if (needsProfile.credential) {
        // Native Google Sign-In: `credential` is the raw Google ID token
        // handleIdToken stashed above, not a Firebase one -- verified
        // server-side the same way the original sign-in attempt was.
        data = await api.googleComplete(needsProfile.credential, dateOfBirth, gender, productUpdatesOptIn, marketingOptIn)
      } else {
        // Web: auth.currentUser is already the Google-signed-in user from
        // the popup step -- re-fetch a fresh token rather than reusing the
        // first one, in case filling out this form took a while.
        const idToken = await auth.currentUser.getIdToken()
        data = await api.registerFinalize({
          idToken,
          name: needsProfile.name || needsProfile.email,
          dateOfBirth,
          gender,
          referralCode: referralCode || undefined,
          productUpdatesOptIn,
          marketingOptIn,
        })
      }
      login(data.user, data.token)
    } catch (err) {
      setError(err.message || 'Could not finish creating your account.')
    } finally {
      setLoading(false)
    }
  }

  // Not configured for this platform yet -- hide rather than show a button that would fail.
  if (isNative && !nativeAvailable) return null

  if (needsProfile) {
    return (
      <div style={{ marginTop: 10, padding: 14, border: '1px solid #e2e8f0', borderRadius: 10, background: '#f8fafc' }}>
        {showAgreement && <UserAgreementModal onClose={() => setShowAgreement(false)} />}
        <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#1e293b', marginBottom: 4 }}>
          Welcome, {needsProfile.name || needsProfile.email}!
        </div>
        <div style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: 12 }}>
          Just a couple more details to finish your account — guardians must be 25 or older.
        </div>
        {error && <div className="error-msg" style={{ marginBottom: 10 }}>{error}</div>}
        <form onSubmit={handleCompleteProfile}>
          <div className="input-icon-group">
            <label>Date of birth</label>
            <input type="date" value={dateOfBirth} onChange={e => setDateOfBirth(e.target.value)} />
          </div>
          <div className="input-icon-group">
            <label>Gender</label>
            <select value={gender} onChange={e => setGender(e.target.value)}>
              <option value="">Select...</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div
            style={{
              display: 'flex', alignItems: 'flex-start', gap: 8,
              background: agreed ? '#f0fdfa' : '#fff',
              border: `1.5px solid ${agreed ? '#2dd4bf' : '#e2e8f0'}`,
              borderRadius: 10, padding: '10px 12px', marginTop: 10,
              transition: 'all 0.2s', cursor: 'pointer',
            }}
            onClick={() => setAgreed(v => !v)}
          >
            <div
              role="checkbox"
              aria-checked={agreed}
              tabIndex={0}
              onKeyDown={e => (e.key === ' ' || e.key === 'Enter') && setAgreed(v => !v)}
              style={{
                flexShrink: 0, width: 18, height: 18, borderRadius: 5, marginTop: 1,
                border: `2px solid ${agreed ? '#0d9488' : '#cbd5e1'}`,
                background: agreed ? '#0d9488' : '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'all 0.15s',
              }}
            >
              {agreed && <span style={{ color: '#fff', fontSize: '0.65rem', fontWeight: 900, lineHeight: 1 }}>✓</span>}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#334155', lineHeight: 1.5, userSelect: 'none' }}>
              I have read and agree to the{' '}
              <span
                onClick={e => { e.stopPropagation(); setShowAgreement(true) }}
                style={{ color: '#0d9488', fontWeight: 600, textDecoration: 'underline', cursor: 'pointer' }}
              >
                User Agreement
              </span>
              .
            </div>
          </div>

          <ConsentCheckbox
            checked={productUpdatesOptIn}
            onChange={setProductUpdatesOptIn}
            label="Send me occasional emails about how to get the most out of the app and new features as they launch."
          />
          <ConsentCheckbox
            checked={marketingOptIn}
            onChange={setMarketingOptIn}
            label="Send me marketing emails about Reward Ur Kids."
          />

          <button type="submit" className="login-btn" disabled={loading || !agreed} style={{ marginTop: 6, opacity: !agreed ? 0.55 : 1 }}>
            {loading ? 'Finishing up...' : 'Finish creating account'}
          </button>
        </form>
      </div>
    )
  }

  if (isNative) {
    return (
      <div>
        {error && <div className="error-msg" style={{ marginBottom: 10 }}>{error}</div>}
        <button
          type="button"
          onClick={handleNativeClick}
          disabled={loading}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
            background: '#fff', border: '1px solid #dadce0', borderRadius: 8, padding: '10px 16px',
            fontSize: '0.92rem', fontWeight: 600, color: '#3c4043', cursor: loading ? 'default' : 'pointer',
            opacity: loading ? 0.6 : 1,
          }}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.9c1.7-1.57 2.7-3.87 2.7-6.62z"/>
            <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.26c-.8.54-1.83.86-3.06.86-2.35 0-4.34-1.59-5.05-3.72H.98v2.33A9 9 0 0 0 9 18z"/>
            <path fill="#FBBC05" d="M3.95 10.7A5.4 5.4 0 0 1 3.67 9c0-.59.1-1.17.28-1.7V4.97H.98A9 9 0 0 0 0 9c0 1.45.35 2.83.98 4.03l2.97-2.33z"/>
            <path fill="#EA4335" d="M9 3.58c1.32 0 2.51.46 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .98 4.97l2.97 2.33C4.66 5.17 6.65 3.58 9 3.58z"/>
          </svg>
          {loading ? 'Signing in...' : 'Continue with Google'}
        </button>
      </div>
    )
  }

  return (
    <div>
      {error && <div className="error-msg" style={{ marginBottom: 10 }}>{error}</div>}
      <button
        type="button"
        className="login-btn-outline"
        onClick={handleGoogleClick}
        disabled={loading}
        style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
      >
        <span aria-hidden="true" style={{ fontWeight: 800 }}>G</span>
        {loading ? 'Connecting...' : 'Continue with Google'}
      </button>
    </div>
  )
}

// ── Login form ────────────────────────────────────────────────────────────────

function LoginForm({ onRegister, referralCode }) {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(false)
  const [recoveryMode, setRecoveryMode] = useState(null)
  const [showForgotUsernameInPanel, setShowForgotUsernameInPanel] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showActivationModal, setShowActivationModal] = useState(false)
  const [sessionExpired] = useState(() => localStorage.getItem('session_expired') === '1')

  useEffect(() => {
    localStorage.removeItem('session_expired')
  }, [])

  useEffect(() => {
    const saved = localStorage.getItem('remembered_username')
    if (saved) {
      setUsername(saved)
      setRemember(true)
    }
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (!username.trim() || !password.trim()) {
      setError('Please enter your username or email, and password.')
      return
    }
    setLoading(true)
    try {
      // The form still takes a single "username or email" field -- resolve it
      // to a real email first, since Firebase's client SDK needs one. An
      // unknown identifier resolves to a harmless fake email that Firebase
      // will reject the same way it rejects a wrong password, so this step
      // never reveals whether the identifier exists.
      const { email } = await api.resolveLoginIdentifier(username.trim())
      const cred = await signInWithEmailAndPassword(auth, email, password.trim())
      const idToken = await cred.user.getIdToken()
      const data = await api.firebaseSession(idToken)
      if (remember) localStorage.setItem('remembered_username', username.trim())
      else localStorage.removeItem('remembered_username')
      login(data.user, data.token)
    } catch (err) {
      if (err.code === 'account_not_activated') {
        setShowActivationModal(true)
      } else if (err.code?.startsWith('auth/')) {
        setError(friendlyFirebaseError(err))
      } else {
        setError(err.message || 'Login failed. Please try again.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      {!recoveryMode && (
        <>
          <h1 className="login-title">Welcome back!</h1>
          <p className="login-subtitle">Sign in to continue your family's journey.</p>
        </>
      )}

      {showActivationModal && (
        <ActivationNeededModal username={username.trim()} onClose={() => setShowActivationModal(false)} />
      )}

      {sessionExpired && (
        <div style={{ background: '#fef3c7', border: '1px solid #fbbf24', borderRadius: 8, padding: '10px 14px', marginBottom: 14, fontSize: '0.85rem', color: '#92400e', display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <span>⚠️</span>
          <span>Your session expired. Please sign in again.</span>
        </div>
      )}

      {error && <div className="error-msg">{error}</div>}

      {recoveryMode ? (
        <div>
          {recoveryMode === 'password' ? (
            <ForgotPasswordPanel onShowUsernameRecovery={() => setRecoveryMode('username')} />
          ) : (
            <ForgotUsernamePanel onShowPasswordRecovery={() => setRecoveryMode('password')} />
          )}
          <button
            type="button"
            onClick={() => {
              setRecoveryMode(null)
              setShowForgotUsernameInPanel(false)
            }}
            style={{ width: '100%', background: 'none', border: '1px solid #cbd5e1', color: '#0f766e', borderRadius: 8, padding: '9px 12px', fontWeight: 600, cursor: 'pointer', marginTop: 6 }}
          >
            Back to sign in
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="input-icon-group">
            <label>Username or Email</label>
            <div className="input-icon-wrap">
              <span className="field-icon">👤</span>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="e.g. parent1 or jane@example.com"
                autoFocus
              />
            </div>
          </div>

          <div className="input-icon-group">
            <label>Password</label>
            <div className="input-icon-wrap">
              <span className="field-icon">🔒</span>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Password"
              />
              <button
                type="button"
                className="toggle-visibility"
                onClick={() => setShowPassword(v => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? '🙈' : '👁'}
              </button>
            </div>
          </div>

          <div className="login-options-row">
            <label className="remember-me">
              <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} style={{ display: 'none' }} />
              <span className={`checkbox-box${remember ? ' checked' : ''}`}>{remember && '✓'}</span>
              Remember me
            </label>
            <button
              type="button"
              className="forgot-link"
              onClick={() => setRecoveryMode('password')}
            >
              Forgot password?
            </button>
          </div>

          <button type="submit" className="login-btn" disabled={loading}>
            {loading ? 'Signing in...' : <>Sign In <span aria-hidden="true">→</span></>}
          </button>
        </form>
      )}

      {!recoveryMode && (
        <>
          <div className="login-divider">or</div>
          <GoogleSignInButton referralCode={referralCode} />

          <p style={{ textAlign: 'center', fontSize: '0.85rem', color: '#64748b', marginTop: 16 }}>
            Don't have an account?{' '}
            <button
              type="button"
              onClick={onRegister}
              style={{ background: 'none', border: 'none', color: '#16a34a', fontWeight: 700, cursor: 'pointer', fontSize: 'inherit', padding: 0 }}
            >
              Create one <span aria-hidden="true">→</span>
            </button>
          </p>
        </>
      )}
    </>
  )
}

// ── Try demo link ────────────────────────────────────────────────────────────

// Every profile — including the primary guardian's own — is PIN-gated, so the
// demo signs in as the family then auto-enters the guardian profile with its
// seeded demo PIN, in one click. Switching to a kid profile from here also
// skips the PIN prompt -- see ProfilePicker's isDemo handling.
function TryDemoLink({ align = 'center' }) {
  const { login, enterProfile } = useAuth()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleClick() {
    setError('')
    setLoading(true)
    try {
      const cred = await signInWithEmailAndPassword(auth, DEMO_EMAIL, DEMO_PASSWORD)
      const idToken = await cred.user.getIdToken()
      const data = await api.firebaseSession(idToken)
      login(data.user, data.token)
      const profileData = await api.enterProfile(data.user.id, DEMO_PROFILE_PINS[data.user.id])
      enterProfile(profileData.user, profileData.token)
      navigate('/dashboard')
    } catch (err) {
      setError(err.message || 'Could not start the demo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ textAlign: align, marginTop: 18 }}>
      {error && <div className="error-msg" style={{ marginBottom: 10 }}>{error}</div>}
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        style={{ background: 'none', border: 'none', cursor: loading ? 'default' : 'pointer', fontSize: '0.9rem', color: '#334155', fontWeight: 600 }}
      >
        ⭐ Just exploring?{' '}
        <span style={{ color: '#7c3aed' }}>
          {loading ? 'Launching...' : <>Try Demo <span aria-hidden="true">→</span></>}
        </span>
      </button>
    </div>
  )
}

// ── How It Works modal ───────────────────────────────────────────────────────

export function HowItWorksModal({ onClose }) {
  const navigate = useNavigate()
  return createPortal(
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 20, maxWidth: 480, width: '100%', maxHeight: '85vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 64px rgba(0,0,0,0.3)' }}
      >
        {/* Header */}
        <div style={{ padding: '18px 22px 14px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f766e' }}>🏆 How It Works</div>
            <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: 2 }}>A chore &amp; reward app for the whole family</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.3rem', cursor: 'pointer', color: '#94a3b8', lineHeight: 1 }}>✕</button>
        </div>

        {/* Walkthrough CTA */}
        <div style={{ padding: '14px 22px 0' }}>
          <button
            onClick={() => { onClose(); navigate('/blog/how-to-use-reward-ur-kids') }}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
              width: '100%', boxSizing: 'border-box', padding: '10px 14px',
              background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: 10,
              color: '#0f766e', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', textAlign: 'left',
            }}
          >
            <span>📸 Prefer to see it? Watch the visual walkthrough</span>
            <span>→</span>
          </button>
        </div>

        {/* Cards */}
        <div style={{ overflowY: 'auto', padding: '18px 22px 22px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {LOGIN_HELP_CARDS.map(c => (
            <div key={c.title} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, flexShrink: 0, background: 'linear-gradient(135deg,#f0fdfa,#ccfbf1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem' }}>
                {c.icon}
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#1e293b', marginBottom: 3 }}>{c.title}</div>
                <div style={{ fontSize: '0.82rem', color: '#64748b', lineHeight: 1.55 }}>{c.text}</div>
              </div>
            </div>
          ))}
          <div style={{ marginTop: 6, padding: '10px 14px', background: '#f0fdfa', borderRadius: 10, fontSize: '0.8rem', color: '#115e59' }}>
            👑 <strong>Guardians</strong> register an account · 🔒 <strong>Every profile is PIN-protected</strong> — kids, co-guardian, even the guardian's own — so switching profiles always locks the device
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}

// ── Account activation page (/activate?token=...) ──────────────────────────────

export function ActivatePage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState('loading') // loading | success | error
  const [message, setMessage] = useState('')
  const requested = useRef(false)

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token')
    if (!token) {
      setStatus('error')
      setMessage('This activation link is missing its token.')
      return
    }
    // Guard against firing twice — React StrictMode double-invokes effects in dev,
    // and the token is single-use, so a second call would wrongly report failure.
    if (requested.current) return
    requested.current = true
    api.activateAccount(token)
      .then(data => {
        setStatus('success')
        setMessage(data.message)
      })
      .catch(err => {
        setStatus('error')
        setMessage(err.message)
      })
  }, [])

  return (
    <div className="login-wrapper" style={{ flexDirection: 'column', gap: 0, padding: '24px 16px' }}>
      <div className="login-shell">
        <div className="login-card" style={{ textAlign: 'center' }}>
          {status === 'loading' && (
            <p style={{ fontSize: '0.95rem', color: '#64748b' }}>Activating your account…</p>
          )}
          {status === 'success' && (
            <>
              <div style={{ fontSize: '2.5rem', marginBottom: 10 }}>✅</div>
              <h1 className="login-title">Account Activated!</h1>
              <p className="login-subtitle">{message}</p>
              <button className="login-btn" onClick={() => navigate('/')}>
                Go to Sign In <span aria-hidden="true">→</span>
              </button>
            </>
          )}
          {status === 'error' && (
            <>
              <div style={{ fontSize: '2.5rem', marginBottom: 10 }}>⚠️</div>
              <h1 className="login-title">Activation Failed</h1>
              <p className="login-subtitle">{message}</p>
              <button className="login-btn" onClick={() => navigate('/')}>
                Go to Sign In <span aria-hidden="true">→</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Unsubscribe page (/unsubscribe?token=...&category=product_updates|marketing|all) ──
// Linked from the footer of any future product-update/marketing email (see
// email_utils.build_marketing_footer) -- works with no login, same one-click
// pattern as ActivatePage above.

const _UNSUBSCRIBE_CATEGORY_LABELS = {
  product_updates: 'how-to-use-the-app and new-feature emails',
  marketing: 'marketing emails',
  all: 'product-update and marketing emails',
}

export function UnsubscribePage() {
  const navigate = useNavigate()
  // loading (checking the link) -> confirm (valid, waiting on the button)
  // -> submitting (actually unsubscribing) -> success | error. The GET
  // check never unsubscribes anyone by itself -- email security scanners
  // routinely pre-fetch every link in an incoming email (including this
  // one) to check for phishing, and a link that unsubscribed on page load
  // would get silently triggered by that prefetch, not by the person it
  // was addressed to. Only clicking the button below actually does
  // anything (see api.unsubscribeFromEmails, a POST).
  const [status, setStatus] = useState('loading')
  const [message, setMessage] = useState('')
  const requested = useRef(false)
  const tokenRef = useRef(null)
  const categoryRef = useRef('all')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const token = params.get('token')
    const category = params.get('category') || 'all'
    tokenRef.current = token
    categoryRef.current = category
    if (!token) {
      setStatus('error')
      setMessage('This unsubscribe link is missing its token.')
      return
    }
    if (requested.current) return
    requested.current = true
    api.checkUnsubscribeLink(token, category)
      .then(() => setStatus('confirm'))
      .catch(err => {
        setStatus('error')
        setMessage(err.message)
      })
  }, [])

  function handleConfirm() {
    setStatus('submitting')
    api.unsubscribeFromEmails(tokenRef.current, categoryRef.current)
      .then(data => {
        setStatus('success')
        setMessage(data.message)
      })
      .catch(err => {
        setStatus('error')
        setMessage(err.message)
      })
  }

  const categoryLabel = _UNSUBSCRIBE_CATEGORY_LABELS[categoryRef.current] || _UNSUBSCRIBE_CATEGORY_LABELS.all

  return (
    <div className="login-wrapper" style={{ flexDirection: 'column', gap: 0, padding: '24px 16px' }}>
      <div className="login-shell">
        <div className="login-card" style={{ textAlign: 'center' }}>
          {status === 'loading' && (
            <p style={{ fontSize: '0.95rem', color: '#64748b' }}>Checking your link…</p>
          )}
          {status === 'confirm' && (
            <>
              <div style={{ fontSize: '2.5rem', marginBottom: 10 }}>✉️</div>
              <h1 className="login-title">Unsubscribe?</h1>
              <p className="login-subtitle">You're about to stop receiving {categoryLabel}.</p>
              <button className="login-btn" onClick={handleConfirm}>
                Yes, unsubscribe me
              </button>
            </>
          )}
          {status === 'submitting' && (
            <p style={{ fontSize: '0.95rem', color: '#64748b' }}>Updating your email preferences…</p>
          )}
          {status === 'success' && (
            <>
              <div style={{ fontSize: '2.5rem', marginBottom: 10 }}>✅</div>
              <h1 className="login-title">Unsubscribed</h1>
              <p className="login-subtitle">{message}</p>
              <button className="login-btn" onClick={() => navigate('/')}>
                Go to Reward Ur Kids <span aria-hidden="true">→</span>
              </button>
            </>
          )}
          {status === 'error' && (
            <>
              <div style={{ fontSize: '2.5rem', marginBottom: 10 }}>⚠️</div>
              <h1 className="login-title">Couldn't Unsubscribe</h1>
              <p className="login-subtitle">{message}</p>
              <button className="login-btn" onClick={() => navigate('/')}>
                Go to Reward Ur Kids <span aria-hidden="true">→</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Password reset page (/reset-password?token=...) ────────────────────────────

export function ResetPasswordPage() {
  const navigate = useNavigate()
  // Firebase's own link shape (see generate_password_reset_link's
  // action_code_settings in backend/routers/auth.py) -- the token/expiry are
  // entirely Firebase's concern now, this page just completes the reset
  // client-side via the SDK, no backend call involved.
  const oobCode = new URLSearchParams(window.location.search).get('oobCode')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [status, setStatus] = useState(oobCode ? 'checking' : 'error') // checking | form | success | error
  const [message, setMessage] = useState(oobCode ? '' : 'This password reset link is missing its code.')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!oobCode) return
    verifyPasswordResetCode(auth, oobCode)
      .then(() => setStatus('form'))
      .catch(() => {
        setStatus('error')
        setMessage('This password reset link is invalid or has expired. Please request a new one.')
      })
  }, [oobCode])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    const pwCheck = checkPasswordComplexity(password)
    if (!pwCheck.ok) {
      setError(pwCheck.message)
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setLoading(true)
    try {
      await confirmPasswordReset(auth, oobCode, password)
      setStatus('success')
      setMessage('Your password has been reset. You can sign in with your new password now.')
    } catch (err) {
      setError(err.code?.startsWith('auth/') ? friendlyFirebaseError(err) : err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-wrapper" style={{ flexDirection: 'column', gap: 0, padding: '24px 16px' }}>
      <div className="login-shell">
        <div className="login-card" style={{ textAlign: status === 'form' ? 'left' : 'center' }}>
          {status === 'checking' && (
            <p className="login-subtitle">Checking your reset link...</p>
          )}
          {status === 'form' && (
            <>
              <h1 className="login-title">Reset Password</h1>
              <p className="login-subtitle">Choose a new password for your account.</p>
              {error && <div className="error-msg">{error}</div>}
              <form onSubmit={handleSubmit}>
                <div className="form-group" style={{ marginBottom: 12 }}>
                  <label>New Password *</label>
                  <PasswordField value={password} onChange={e => setPassword(e.target.value)} placeholder="e.g. Sunshine24!" />
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 2 }}>{PASSWORD_REQUIREMENTS_HINT}</div>
                </div>
                <div className="form-group" style={{ marginBottom: 16 }}>
                  <label>Confirm Password *</label>
                  <PasswordField value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Repeat password" />
                </div>
                <button type="submit" className="login-btn" disabled={loading}>
                  {loading ? 'Resetting...' : 'Reset Password'}
                </button>
              </form>
            </>
          )}
          {status === 'success' && (
            <>
              <div style={{ fontSize: '2.5rem', marginBottom: 10 }}>✅</div>
              <h1 className="login-title">Password Reset!</h1>
              <p className="login-subtitle">{message}</p>
              <button className="login-btn" onClick={() => navigate('/')}>
                Go to Sign In <span aria-hidden="true">→</span>
              </button>
            </>
          )}
          {status === 'error' && (
            <>
              <div style={{ fontSize: '2.5rem', marginBottom: 10 }}>⚠️</div>
              <h1 className="login-title">Something Went Wrong</h1>
              <p className="login-subtitle">{message}</p>
              <button className="login-btn" onClick={() => navigate('/')}>
                Go to Sign In <span aria-hidden="true">→</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Co-guardian invite accept page (/coguardian-invite?token=...) ──────────────
// Reached from the email a guardian sends via "Invite by email" in the Admin
// Panel -- an alternative to them typing in a name+PIN directly. Submitting
// logs this device in the same way a real username/password login would
// (see routers/family.py's accept_coguardian_invite), so the co-parent never
// needs the family's own credentials to use their own phone going forward.

export function CoGuardianInvitePage() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const token = new URLSearchParams(window.location.search).get('token')
  const [status, setStatus] = useState(token ? 'loading' : 'error')
  const [message, setMessage] = useState(token ? '' : 'This invite link is missing its token.')
  const [guardianName, setGuardianName] = useState('')
  const [kind, setKind] = useState('new') // 'new' | 'recovery'
  const [inviteEmail, setInviteEmail] = useState('')

  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState('🧑')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!token) return
    api.previewCoGuardianInvite(token)
      .then(data => {
        setGuardianName(data.guardianName)
        setKind(data.kind)
        setInviteEmail(data.email || '')
        setStatus('form')
      })
      .catch(err => {
        setStatus('error')
        setMessage(err.message)
      })
  }, [token])

  // Shared by both credential methods below -- name and PIN are collected
  // once and apply either way; only how the email+password credential itself
  // gets created differs.
  function validateCommonFields() {
    if (!name.trim()) return 'Name is required.'
    const pinCheck = checkPinComplexity(pin)
    if (!pinCheck.ok) return pinCheck.message
    if (pin !== confirmPin) return 'PINs do not match.'
    return ''
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (kind === 'new') {
      const commonError = validateCommonFields()
      if (commonError) { setError(commonError); return }
      const pwCheck = checkPasswordComplexity(password)
      if (!pwCheck.ok) { setError(pwCheck.message); return }
      if (password !== confirmPassword) { setError('Passwords do not match.'); return }
    }
    setSubmitting(true)
    try {
      let idToken
      if (kind === 'new') {
        // Real email sign-in from day one, same as a primary guardian's own
        // registration -- the PIN below is still collected for quick
        // profile-switching on a shared family device, but it's no longer
        // the only way in.
        const cred = await createUserWithEmailAndPassword(auth, inviteEmail, password)
        idToken = await cred.user.getIdToken()
      }
      const data = await api.acceptCoGuardianInvite(
        kind === 'new' ? { token, name: name.trim(), pin, avatar, idToken } : { token }
      )
      login(data.user, data.token)
      navigate('/profiles')
    } catch (err) {
      setError(err.code ? friendlyFirebaseError(err) : err.message)
      setSubmitting(false)
    }
  }

  async function handleGoogleJoin() {
    setError('')
    const commonError = validateCommonFields()
    if (commonError) { setError(commonError); return }
    setSubmitting(true)
    try {
      const cred = await signInWithPopup(auth, googleProvider)
      const idToken = await cred.user.getIdToken()
      const data = await api.acceptCoGuardianInvite({ token, name: name.trim(), pin, avatar, idToken })
      login(data.user, data.token)
      navigate('/profiles')
    } catch (err) {
      setError(err.code ? friendlyFirebaseError(err) : err.message)
      setSubmitting(false)
    }
  }

  return (
    <div className="login-wrapper" style={{ flexDirection: 'column', gap: 0, padding: '24px 16px' }}>
      <div className="login-shell">
        <div className="login-card" style={{ textAlign: status === 'form' ? 'left' : 'center' }}>
          {status === 'loading' && (
            <p style={{ fontSize: '0.95rem', color: '#64748b' }}>Checking your invite…</p>
          )}
          {status === 'form' && kind === 'recovery' && (
            <form onSubmit={handleSubmit} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '2.2rem', marginBottom: 10 }}>👋</div>
              <h1 className="login-title">Welcome Back</h1>
              <p className="login-subtitle">
                This gets your existing co-guardian profile working again on this device — your name, PIN and access are unchanged.
              </p>
              {error && <div className="error-msg">{error}</div>}
              <button type="submit" className="login-btn" disabled={submitting}>
                {submitting ? 'Restoring access...' : 'Continue'}
              </button>
            </form>
          )}
          {status === 'form' && kind === 'new' && (
            <form onSubmit={handleSubmit}>
              <h1 className="login-title">Join {guardianName}'s Family</h1>
              <p className="login-subtitle">
                Set up your co-guardian profile — you'll get the same access as {guardianName}.
              </p>
              {error && <div className="error-msg">{error}</div>}
              <div className="form-group" style={{ marginBottom: 10 }}>
                <label>Full Name *</label>
                <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. John Smith" />
              </div>
              <div className="form-group" style={{ marginBottom: 10 }}>
                <label>Avatar <span style={{ fontWeight: 400, color: '#94a3b8' }}>— selected: {avatar}</span></label>
                <EmojiPicker emojis={COGUARDIAN_INVITE_AVATARS} value={avatar} onChange={setAvatar} />
              </div>
              {inviteEmail && (
                <div className="form-group" style={{ marginBottom: 10 }}>
                  <label>Email</label>
                  <input value={inviteEmail} disabled style={{ opacity: 0.7 }} />
                </div>
              )}
              <div className="form-row" style={{ marginBottom: 6 }}>
                <div className="form-group">
                  <label>6-digit PIN *</label>
                  <input inputMode="numeric" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="e.g. 482910" />
                </div>
                <div className="form-group">
                  <label>Confirm PIN *</label>
                  <input inputMode="numeric" maxLength={6} value={confirmPin} onChange={e => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="Repeat PIN" />
                </div>
              </div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginBottom: 16 }}>
                {PIN_REQUIREMENTS_HINT} Your PIN is just for quickly switching profiles on a shared family device — your password (or Google sign-in) is how you sign in on your own.
              </div>

              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: 10 }}>Sign in with a password</div>
              <div className="form-row" style={{ marginBottom: 6 }}>
                <div className="form-group">
                  <label>Password *</label>
                  <PasswordField value={password} onChange={e => setPassword(e.target.value)} placeholder="Choose a password" />
                </div>
                <div className="form-group">
                  <label>Confirm Password *</label>
                  <PasswordField value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Repeat password" />
                </div>
              </div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginBottom: 16 }}>{PASSWORD_REQUIREMENTS_HINT}</div>
              <button type="submit" className="login-btn" disabled={submitting}>
                {submitting ? 'Joining...' : 'Join Family'}
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '18px 0' }}>
                <div style={{ flex: 1, height: 1, background: '#e2e8f0' }} />
                <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 600 }}>OR</span>
                <div style={{ flex: 1, height: 1, background: '#e2e8f0' }} />
              </div>
              <button
                type="button"
                className="login-btn-outline"
                onClick={handleGoogleJoin}
                disabled={submitting}
                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
              >
                <span aria-hidden="true" style={{ fontWeight: 800 }}>G</span>
                {submitting ? 'Connecting...' : `Continue with Google${inviteEmail ? ` (${inviteEmail})` : ''}`}
              </button>
            </form>
          )}
          {status === 'error' && (
            <>
              <div style={{ fontSize: '2.5rem', marginBottom: 10 }}>⚠️</div>
              <h1 className="login-title">Invite Not Available</h1>
              <p className="login-subtitle">{message}</p>
              <button className="login-btn" onClick={() => navigate('/')}>
                Go to Sign In <span aria-hidden="true">→</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Shell ─────────────────────────────────────────────────────────────────────

// ── Landing hero — the first thing a visitor sees at "/", before any login
// form. A short, visual pitch for what's actually in the app, with
// Future-Ready called out specifically since it's the thing that sets this
// apart from a plain chore chart. Sign In / Create Account are the only two
// ways forward from here; the actual form only renders once one is picked. ──

const CORE_FEATURES = [
  { icon: '✅', title: 'Chores',  text: 'Turn daily tasks into points',  color: '#ccec13', bg: '#f0fdf4', border: '#bbf7d0' },
  { icon: '🎁', title: 'Rewards', text: 'Save points for bigger goals',  color: '#994cf0', bg: '#fdf2f8', border: '#fbcfe8' },
  { icon: '🧸', title: 'Family Activities', text: 'Hands-on things to try together', color: '#0d9488', bg: '#f0fdfa', border: '#99f6e4' },
]

const FUTURE_READY_FEATURES = [
  { icon: '💰', title: 'Investing',      text: 'Learn money skills early',         color: '#2572ed', bg: '#f0fdfa', border: '#99f6e4' },
  { icon: '🤖', title: 'AI Learning',    text: 'Age-based lessons made simple',    color: '#ffffff', bg: '#dbebf4', border: '#ddd6fe' },
  { icon: '🛡️', title: 'Digital Safety', text: 'Explore and stay safe online',     color: '#0f86b9', bg: '#fef2f2', border: '#fecaca' },
  { icon: '🎤', title: 'Public Speaking',text: 'Build confidence step by step',    color: '#0be064', bg: '#ecfeff', border: '#a5f3fc' },
  { icon: '🎩', title: 'Manners',        text: 'Learn everyday respect and kindness', color: '#475569', bg: '#f8fafc', border: '#cbd5e1' },
]

const FEATURE_CARDS = [...CORE_FEATURES, ...FUTURE_READY_FEATURES]

// A small, code-drawn preview of what the app actually looks like once a kid
// is in it -- no stock photography available, so this leans on the app's own
// real card style (point balance + savings goal + a mini feature grid)
// instead of trying to fake a lifestyle photo.
function AppPreviewCard() {
  return (
    <div style={{
      maxWidth: 300, margin: '36px auto 0', background: '#fff', borderRadius: 24,
      border: '6px solid #1e293b', boxShadow: '0 20px 48px rgba(0,0,0,0.18)', overflow: 'hidden',
    }}>
      <div style={{ padding: '16px 18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 700 }}>MY POINTS</div>
          <div style={{ width: 30, height: 30, borderRadius: '50%', background: '#fde68a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.95rem' }}>🙂</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '1.6rem', fontWeight: 800, color: '#1e293b', marginBottom: 12 }}>
          ⭐ 320
        </div>
        <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, marginBottom: 4 }}>🧱 Saving for: LEGO Set</div>
        <div style={{ background: '#f1f5f9', borderRadius: 999, height: 8, overflow: 'hidden', marginBottom: 14 }}>
          <div style={{ width: '40%', height: '100%', background: '#16a34a', borderRadius: 999 }} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
          {FEATURE_CARDS.map(f => (
            <div key={f.title} style={{ background: f.bg, border: `1px solid ${f.border}`, borderRadius: 10, padding: '6px 4px', textAlign: 'center' }}>
              <div style={{ fontSize: '0.95rem' }}>{f.icon}</div>
              <div style={{ fontSize: '0.56rem', fontWeight: 700, color: f.color, marginTop: 2 }}>{f.title}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// Honest, verifiable claims about the product itself -- not fabricated user
// counts or testimonials, since we don't have real usage numbers yet.
const TRUST_ITEMS = [
  { icon: '🆓', text: '100% free — no subscriptions' },
  { icon: '🔒', text: 'Every profile is PIN-protected' },
  { icon: '👨‍👩‍👧', text: 'Add a co-guardian anytime' },
  { icon: '📱', text: 'Works great on mobile' },
]

function TrustStrip() {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10, margin: '28px 0' }}>
      {TRUST_ITEMS.map(t => (
        <div key={t.text} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 999, padding: '7px 14px', fontSize: '0.78rem', fontWeight: 600, color: '#334155' }}>
          <span>{t.icon}</span>{t.text}
        </div>
      ))}
    </div>
  )
}

const PAIN_POINTS = [
  { icon: '🙅', title: 'Stop the Nagging', text: 'Points do the motivating, so chores stop turning into daily battles.' },
  { icon: '💵', title: 'Raise Money-Smart Kids', text: 'Real practice earning, saving, and spending — before they leave home.' },
  { icon: '🗂️', title: 'One App, Whole Family', text: 'Chores, rewards, and Future-Ready lessons in one place — no sticky notes, no spreadsheets.' },
]

// Answers reflect actual app behavior (e.g. chores always need guardian
// approval; only shop purchases have an approval on/off toggle) -- see
// ShopTab's shopApprovalEnabled setting and chores.py's approve/reject flow.
const LANDING_FAQS = [
  { q: 'Is Reward Ur Kids free?', a: "Yes — it's completely free to create chores, rewards, and Future-Ready lessons for your whole family." },
  { q: "Is my child's data safe?", a: "We never sell or share your family's data. Kids don't have independent logins — every profile, including yours, is PIN-protected and managed by guardians." },
  { q: 'Do I have to approve everything my kids do?', a: "For shop purchases, you choose whether approval is required. Chores and daily tasks always wait for your quick approval before points are awarded, so you're always in the loop." },
  { q: 'Can both parents use it together?', a: 'Yes — add a co-guardian to your family account so you can both manage chores, rewards, and points together.' },
  { q: 'Do I need to install anything?', a: 'No — Reward Ur Kids runs right in your browser and works great on both desktop and mobile.' },
]

function FAQItem({ q, a }) {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ borderBottom: '1px solid #e2e8f0', padding: '14px 0' }}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', padding: 0, fontSize: '0.9rem', fontWeight: 700, color: '#1e293b' }}
      >
        {q}
        <span style={{ color: '#94a3b8', flexShrink: 0 }}>{open ? '−' : '+'}</span>
      </button>
      {open && <p style={{ marginTop: 8, fontSize: '0.84rem', color: '#64748b', lineHeight: 1.55 }}>{a}</p>}
    </div>
  )
}

function FAQSection() {
  return (
    <div style={{ textAlign: 'left', maxWidth: 560, margin: '0 auto 32px' }}>
      <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#1e293b', textAlign: 'center', marginBottom: 6 }}>
        Questions Parents Ask
      </h2>
      <div>
        {LANDING_FAQS.map(f => <FAQItem key={f.q} {...f} />)}
      </div>
    </div>
  )
}

function FinalCTA({ onSignIn, onCreateAccount }) {
  return (
    <div style={{ textAlign: 'center', background: 'linear-gradient(135deg, #f0fdfa, #fff)', border: '1px solid #99f6e4', borderRadius: 20, padding: '28px 20px' }}>
      <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#1e293b', marginBottom: 14 }}>
        Ready to turn chores into good habits?
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
        <button
          onClick={onSignIn}
          style={{ background: '#16a34a', color: '#fff', border: 'none', borderRadius: 999, padding: '12px 28px', fontSize: '0.92rem', fontWeight: 800, cursor: 'pointer', boxShadow: '0 6px 16px rgba(22,163,74,0.3)' }}
        >
          Sign In →
        </button>
        <button
          onClick={onCreateAccount}
          style={{ background: '#fff', color: '#16a34a', border: '2px solid #16a34a', borderRadius: 999, padding: '10px 26px', fontSize: '0.92rem', fontWeight: 800, cursor: 'pointer' }}
        >
          Create an Account →
        </button>
      </div>
    </div>
  )
}

// ── Landing page v2 — top nav + split hero + banded sections ───────────────────
// Content below is the same copy/features the old single-column landing used
// (see CORE_FEATURES/FUTURE_READY_FEATURES/PAIN_POINTS/TRUST_ITEMS/LANDING_FAQS
// above) -- only the layout changed, to a conventional marketing-site format
// (sticky nav, split hero, numbered steps, feature grid, banner) instead of
// one long centered column.

function navLinkStyle(active) {
  return {
    background: 'none', border: 'none', cursor: 'pointer', padding: '4px 2px',
    fontSize: '0.92rem', fontWeight: 600, color: active ? '#16a34a' : '#475569',
    borderBottom: active ? '2px solid #16a34a' : '2px solid transparent',
  }
}

function TopNav({ onSignIn, onShowHelp }) {
  const navigate = useNavigate()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const scrollToId = id => {
    setMobileMenuOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const mobileLinkStyle = {
    background: 'none', border: 'none', textAlign: 'left', padding: '12px 4px',
    fontSize: '0.95rem', fontWeight: 600, color: '#334155', cursor: 'pointer',
    borderBottom: '1px solid #f1f5f9',
  }
  return (
    <nav style={{ position: 'sticky', top: 0, zIndex: 50, background: '#fff', borderBottom: '1px solid #f1f5f9' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 24px', paddingTop: 'max(14px, var(--sa-inset-top, 0px))' }}>
        <img
          src="/branding/RewardURKids_Website_Compact_Logo.png"
          alt="Reward Ur Kids — Small Tasks. Big Smiles."
          onClick={() => scrollToId('landing-top')}
          style={{ height: 38, display: 'block', cursor: 'pointer' }}
        />
        <div className="landing-nav-links" style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
          <button style={navLinkStyle(true)} onClick={() => scrollToId('landing-top')}>Home</button>
          <button style={navLinkStyle(false)} onClick={onShowHelp}>How It Works</button>
          <button style={navLinkStyle(false)} onClick={() => scrollToId('landing-features')}>Features</button>
          <button style={navLinkStyle(false)} onClick={() => navigate('/about')}>About</button>
          <button style={navLinkStyle(false)} onClick={() => navigate('/blog')}>Blogs</button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            onClick={onSignIn}
            style={{
              display: 'flex', alignItems: 'center', gap: 6, background: '#fff', color: '#16a34a',
              border: '1.5px solid #16a34a', borderRadius: 999, padding: '8px 18px',
              fontSize: '0.88rem', fontWeight: 700, cursor: 'pointer', flexShrink: 0,
            }}
          >
            👤 Sign In
          </button>
          <button
            className="landing-mobile-menu-btn"
            onClick={() => setMobileMenuOpen(v => !v)}
            aria-label="Menu"
            style={{
              background: 'none', border: '1px solid #e2e8f0', borderRadius: 8, width: 38, height: 38,
              fontSize: '1.2rem', cursor: 'pointer', color: '#334155', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {mobileMenuOpen ? '✕' : '☰'}
          </button>
        </div>
      </div>
      <div className={`landing-mobile-menu-panel${mobileMenuOpen ? ' open' : ''}`} style={{ flexDirection: 'column', padding: '0 24px 10px' }}>
        <button style={mobileLinkStyle} onClick={() => scrollToId('landing-top')}>Home</button>
        <button style={mobileLinkStyle} onClick={() => { setMobileMenuOpen(false); onShowHelp() }}>How It Works</button>
        <button style={mobileLinkStyle} onClick={() => scrollToId('landing-features')}>Features</button>
        <button style={mobileLinkStyle} onClick={() => { setMobileMenuOpen(false); navigate('/about') }}>About</button>
        <button style={{ ...mobileLinkStyle, borderBottom: 'none' }} onClick={() => { setMobileMenuOpen(false); navigate('/blog') }}>Blogs</button>
      </div>
    </nav>
  )
}

function HeroSplit({ onSignIn, onCreateAccount }) {
  return (
    <div id="landing-top" className="landing-hero-grid" style={{
      maxWidth: 1120, margin: '0 auto', padding: '56px 24px 48px',
      display: 'grid', gridTemplateColumns: 'minmax(0,1.05fr) minmax(0,0.95fr)', gap: 48, alignItems: 'center',
    }}>
      <div>
        <h1 style={{ fontSize: '2.5rem', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.5px', margin: '0 0 18px', color: '#1e293b' }}>
          Small Tasks.<br /><span style={{ color: '#16a34a' }}>Big Smiles.</span>
        </h1>
        <p style={{ fontSize: '1.05rem', color: '#64748b', lineHeight: 1.6, maxWidth: 480, margin: '0 0 18px' }}>
          Parents create chores and rewards, kids earn points for completing tasks, spend those points in their own shop, and learn parent-approved, future-ready skills.
        </p>

        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%', boxSizing: 'border-box',
          background: 'linear-gradient(135deg, #0d9488, #0f766e)', color: '#fff',
          borderRadius: 999, padding: '6px 16px', fontSize: '0.74rem', fontWeight: 800,
          letterSpacing: '0.02em', boxShadow: '0 4px 14px rgba(13,148,136,0.3)', marginBottom: 8,
        }}>
          🌱 LEARN &amp; GROW · FREE
        </div>
        <p style={{ fontSize: '0.84rem', color: '#78716c', margin: '0 0 26px', maxWidth: 460, lineHeight: 1.5 }}>
          Money, AI, online safety &amp; public speaking lessons, plus hands-on Quests to try together — real-world skills kids won't get from a typical chore app.
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginBottom: 6 }}>
          <button
            onClick={onSignIn}
            style={{
              background: '#16a34a', color: '#fff', border: 'none', borderRadius: 999,
              padding: '13px 30px', fontSize: '0.95rem', fontWeight: 800, cursor: 'pointer',
              boxShadow: '0 6px 16px rgba(22,163,74,0.3)',
            }}
          >
            Sign In →
          </button>
          <button
            onClick={onCreateAccount}
            style={{
              background: '#fff', color: '#16a34a', border: '2px solid #16a34a', borderRadius: 999,
              padding: '11px 28px', fontSize: '0.95rem', fontWeight: 800, cursor: 'pointer',
            }}
          >
            Create an Account →
          </button>
        </div>

        <TryDemoLink align="left" />
      </div>

      <div>
        {PAIN_POINTS.map((p, i) => (
          <div
            key={p.title}
            style={{
              display: 'flex', alignItems: 'flex-start', gap: 16, padding: '18px 4px',
              borderBottom: i < PAIN_POINTS.length - 1 ? '1px solid #f1f5f9' : 'none',
            }}
          >
            <div style={{
              width: 48, height: 48, borderRadius: '50%', background: '#f0fdf4', border: '1px solid #bbf7d0',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.35rem', flexShrink: 0,
            }}>
              {p.icon}
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1rem', color: '#1e293b', marginBottom: 3 }}>{p.title}</div>
              <div style={{ fontSize: '0.86rem', color: '#64748b', lineHeight: 1.5 }}>{p.text}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

const HOW_IT_WORKS_STEPS = [
  { icon: '📋', title: 'Create Tasks', text: 'Add chores and rewards that fit your family.' },
  { icon: '⭐', title: 'Earn Points', text: 'Kids complete tasks and earn points.' },
  { icon: '🎁', title: 'Spend Rewards', text: 'Use points in their own shop.' },
  { icon: '🎓', title: 'Learn Skills', text: 'Build real-world skills for the future.' },
]

function HowItWorksBand() {
  return (
    <div style={{ background: '#f0fdf4', padding: '52px 24px' }}>
      <div style={{ maxWidth: 1120, margin: '0 auto', textAlign: 'center' }}>
        <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#1e293b', margin: '0 0 6px' }}>How It Works</h2>
        <p style={{ color: '#64748b', margin: '0 0 32px' }}>Simple steps. Big impact.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 18, textAlign: 'left' }}>
          {HOW_IT_WORKS_STEPS.map((s, i) => (
            <div key={s.title} style={{ position: 'relative', background: '#fff', border: '1px solid #f1f5f9', borderRadius: 16, padding: '26px 18px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
              <div style={{
                position: 'absolute', top: 14, left: 14, width: 22, height: 22, borderRadius: '50%',
                background: '#16a34a', color: '#fff', fontSize: '0.72rem', fontWeight: 800,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                {i + 1}
              </div>
              <div style={{
                width: 52, height: 52, borderRadius: '50%', background: '#f0fdf4', border: '1px solid #bbf7d0',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', margin: '10px auto 14px',
              }}>
                {s.icon}
              </div>
              <div style={{ fontWeight: 800, fontSize: '0.98rem', color: '#1e293b', textAlign: 'center', marginBottom: 4 }}>{s.title}</div>
              <div style={{ fontSize: '0.82rem', color: '#64748b', textAlign: 'center', lineHeight: 1.5 }}>{s.text}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function FeatureGridSection() {
  return (
    <div id="landing-features" style={{ background: '#fff', padding: '56px 24px' }}>
      <div style={{ maxWidth: 1120, margin: '0 auto', textAlign: 'center' }}>
        <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#1e293b', margin: '0 0 6px' }}>Everything Parents Need</h2>
        <p style={{ color: '#64748b', margin: '0 0 32px' }}>Tools to keep kids motivated, engaged and growing.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, textAlign: 'left' }}>
          {FEATURE_CARDS.map(f => (
            <div key={f.title} style={{ display: 'flex', alignItems: 'center', gap: 14, border: '1px solid #f1f5f9', borderRadius: 14, padding: '16px 18px' }}>
              <div style={{
                width: 48, height: 48, borderRadius: '50%', background: f.color, flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.3rem',
                boxShadow: `0 4px 10px ${f.color}55`,
              }}>
                {f.icon}
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#1e293b' }}>{f.title}</div>
                <div style={{ fontSize: '0.82rem', color: '#64748b' }}>{f.text}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function WhyChooseBanner() {
  return (
    <div id="landing-why" style={{ background: '#fff', padding: '0 24px 56px' }}>
      <div style={{
        maxWidth: 1120, margin: '0 auto', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 18,
        padding: '22px 28px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14,
        textAlign: 'center', flexWrap: 'wrap',
      }}>
        <span style={{ fontSize: '1.5rem' }}>🌱</span>
        <div>
          <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#166534' }}>Why Parents Choose Reward Ur Kids</div>
          <div style={{ fontSize: '0.85rem', color: '#16a34a', marginTop: 2 }}>Real tasks. Real rewards. Real growth.</div>
        </div>
      </div>
    </div>
  )
}

function LandingHero({ onSignIn, onCreateAccount, onShowHelp }) {
  return (
    <div style={{ background: '#fff' }}>
      <TopNav onSignIn={onSignIn} onShowHelp={onShowHelp} />
      <HeroSplit onSignIn={onSignIn} onCreateAccount={onCreateAccount} />
      <HowItWorksBand />
      <FeatureGridSection />
      <WhyChooseBanner />

      <div style={{ maxWidth: 760, margin: '0 auto', padding: '0 24px 56px' }}>
        <AppPreviewCard />
        <TrustStrip />
        <FAQSection />
        <FinalCTA onSignIn={onSignIn} onCreateAccount={onCreateAccount} />
      </div>
    </div>
  )
}

export default function Login() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const mode = searchParams.get('mode') === 'register' ? 'register' : 'login'
  // A referral link is just "/?ref=CODE" (there's no separate /register route --
  // "mode" is what actually switches this screen into the register form) --
  // preserved across setMode so clicking "Create Account" from the landing
  // page doesn't wipe it out before RegisterForm ever gets to read it.
  const referralCode = searchParams.get('ref') || ''
  const setMode = next => setSearchParams(prev => {
    const params = next === 'register' ? { mode: 'register' } : {}
    const ref = prev.get('ref')
    return ref ? { ...params, ref } : params
  })
  const [showHelp, setShowHelp] = useState(false)
  const [showLegal, setShowLegal] = useState(false)
  // The marketing landing view is what a fresh visitor sees first -- the
  // actual sign-in/create-account form only renders once they pick one.
  // Skipped for a referral link (?ref=...&mode=register) -- someone who
  // already followed a link to sign up shouldn't hit an extra click first.
  const [showLanding, setShowLanding] = useState(!(referralCode && mode === 'register'))

  const fixedBtnStyle = {
    background: 'rgba(255,255,255,0.75)', backdropFilter: 'blur(8px)',
    border: '1px solid rgba(15,23,42,0.08)', color: '#166534',
    borderRadius: 8, padding: '7px 16px', cursor: 'pointer',
    fontWeight: 600, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: 6,
    boxShadow: '0 2px 10px rgba(0,0,0,0.08)',
  }

  if (showLanding) {
    return (
      <div style={{ minHeight: '100vh', background: '#fff' }}>
        {showHelp && <HowItWorksModal onClose={() => setShowHelp(false)} />}
        {showLegal && <UserAgreementModal onClose={() => setShowLegal(false)} />}
        <LandingHero
          onSignIn={() => { setMode('login'); setShowLanding(false) }}
          onCreateAccount={() => { setMode('register'); setShowLanding(false) }}
          onShowHelp={() => setShowHelp(true)}
        />
      </div>
    )
  }

  return (
    <div
      className="login-wrapper"
      style={{
        flexDirection: 'column', gap: 0,
        paddingTop: 'max(24px, var(--sa-inset-top))',
        paddingBottom: 'max(24px, var(--sa-inset-bottom))',
        paddingLeft: 'max(16px, var(--sa-inset-left))',
        paddingRight: 'max(16px, var(--sa-inset-right))',
      }}
    >
      {/* Fixed top-right nav buttons -- offset below both the native safe
          area (status bar) and the web-only app-download banner (if
          visible, via its published --app-banner-height variable), so
          none of the three ever stack on top of each other. */}
      <div style={{ position: 'fixed', top: 'calc(max(16px, var(--sa-inset-top)) + var(--app-banner-height, 0px))', right: 'max(16px, var(--sa-inset-right))', zIndex: 999, display: 'flex', gap: 8 }}>
        <button onClick={() => setShowHelp(true)} style={fixedBtnStyle}>❓ How It Works</button>
        <button onClick={() => navigate('/blog')} style={fixedBtnStyle}>📖 Blog</button>
      </div>

      {showHelp && <HowItWorksModal onClose={() => setShowHelp(false)} />}
      {showLegal && <UserAgreementModal onClose={() => setShowLegal(false)} />}

      <div className="login-shell">
        <button
          type="button"
          onClick={() => setShowLanding(true)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#78716c', fontSize: '0.82rem', fontWeight: 600, marginBottom: 14, padding: 0 }}
        >
          ← Back to Home
        </button>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 22 }}>
          <img
            src={mode === 'login' ? '/branding/RewardURKids_Website_Full_Logo.png' : '/branding/RewardURKids_Website_Compact_Logo.png'}
            alt="Reward Ur Kids — Small Tasks. Big Smiles."
            style={{ maxWidth: mode === 'login' ? 280 : 220, width: '100%', height: 'auto', display: 'block' }}
          />
        </div>

        <div className="login-card">
          {mode === 'login'
            ? <LoginForm onRegister={() => setMode('register')} referralCode={referralCode} />
            : <RegisterForm onBack={() => setMode('login')} referralCode={referralCode} />
          }
        </div>

        {mode === 'login' && (
          <>
            <TryDemoLink />
            <hr style={{ border: 'none', borderTop: '1px dashed #e5e7eb', margin: '22px 0 0' }} />
            <div className="login-footer-links">
              <button onClick={() => setShowLegal(true)}>Privacy Policy</button>
              {' · '}
              <button onClick={() => setShowLegal(true)}>Terms of Use</button>
              {' · '}
              <button onClick={() => { window.location.href = 'mailto:info@rewardurkids.com' }}>Contact Us</button>
              {' · '}
              <button onClick={() => setShowHelp(true)}>Help</button>
              {' · '}
              <a href="https://www.instagram.com/rewardurkids" target="_blank" rel="noopener noreferrer">📷 Instagram</a>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
