import { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { api } from '../api.js'
import { checkPinComplexity, PIN_REQUIREMENTS_HINT } from '../utils/pinValidator.js'
import { renderTicketMarkup } from '../utils/ticketMarkup.jsx'
import AdminContentPanel from './AdminContentPanel.jsx'

const STATUS_STYLE = {
  open:     { bg: '#f0fdfa', color: '#0d9488' },
  pending:  { bg: '#fefce8', color: '#a16207' },
  complete: { bg: '#f0fdf4', color: '#166534' },
  expired:  { bg: '#fef2f2', color: '#991b1b' },
}

const TXN_STYLE = {
  earned:           { color: '#166534', symbol: '+' },
  bonus:            { color: '#0d9488', symbol: '+' },
  behaviour:        { color: '#0369a1', symbol: '+' },
  spent:            { color: '#b91c1c', symbol: '-' },
  deduct:           { color: '#b91c1c', symbol: '-' },
  behaviour_deduct: { color: '#b91c1c', symbol: '-' },
}

const LEARN_GROW_STATUS_STYLE = {
  assigned:         { bg: '#f8fafc', color: '#64748b' },
  in_progress:      { bg: '#f0fdfa', color: '#0d9488' },
  pending_approval: { bg: '#fffbeb', color: '#b45309' },
  pending:          { bg: '#fffbeb', color: '#b45309' },
  approved:         { bg: '#f0fdf4', color: '#166534' },
  completed:        { bg: '#f0fdf4', color: '#166534' },
  rejected:         { bg: '#fef2f2', color: '#991b1b' },
}

const LEARN_GROW_TYPE_META = {
  reading: { label: '📖 Reading', emoji: '📖' },
  quest:   { label: '🧸 Quest',   emoji: '🧸' },
  lesson:  { label: '🚀 Lesson',  emoji: '🚀' },
}

const KID_AVATARS = ['🐶','🐱','🦁','🐯','🦊','🐻','🐼','🐨','🐸','🦄','🐧','🐬','🦋','🐙','🦖','🦒','🐘','🌟','⭐','🌈']

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const ADMIN_CURRENT_YEAR = new Date().getFullYear()
// Wide enough to cover a guardian or a kid -- unlike the guardian-facing "add
// child" form, this tool has to fix bad data for any account type.
const ADMIN_BIRTH_YEAR_OPTIONS = Array.from({ length: 100 }, (_, i) => ADMIN_CURRENT_YEAR - i)

function formatLastLogin(iso) {
  if (!iso) return null
  const d = new Date(iso)
  if (isNaN(d.getTime())) return null
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

const PLATFORM_LABEL = {
  android: '🤖 Android app', ios: '🍎 iOS app',
  'android-web': '📱 Android browser', 'ios-web': '📱 iPhone/iPad browser',
  web: '💻 Desktop browser',
}
function platformLabel(platform) {
  return PLATFORM_LABEL[platform] || null
}

const suspendBtnStyle = {
  background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 6,
  padding: '4px 12px', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', color: '#c2410c', flexShrink: 0,
}
const unsuspendBtnStyle = {
  background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 6,
  padding: '4px 12px', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', color: '#166534', flexShrink: 0,
}

const inputStyle = {
  width: '100%', padding: '8px 11px', borderRadius: 8,
  border: '1px solid #e2e8f0', fontSize: '0.87rem', outline: 'none', boxSizing: 'border-box',
}
const labelStyle = { display: 'block', fontWeight: 600, fontSize: '0.8rem', color: '#374151', marginBottom: 4 }
const editBtnStyle = {
  background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: 6,
  padding: '4px 12px', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', color: '#0d9488', flexShrink: 0,
}
const deleteBtnStyle = {
  background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 6,
  padding: '4px 12px', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', color: '#dc2626', flexShrink: 0,
}
const tempPinBtnStyle = {
  background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 6,
  padding: '4px 12px', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', color: '#1d4ed8', flexShrink: 0,
}

// ── Edit modal ────────────────────────────────────────────────────────────────

function EditModal({ target, familyKids, onSave, onClose }) {
  const isUser    = target.type === 'user'
  const d         = target.data
  const isKid     = isUser && d.role === 'kid'
  const isProfile = isUser && (isKid || !!d.coGuardianOf)   // kid or co-guardian — PIN-gated, not password

  const [form, setForm] = useState({
    // user fields
    name:          d.name          || '',
    email:         d.email         || '',
    pin:           '',
    avatar:        d.avatar        || '🐶',
    birthMonth:    d.birthMonth    || '',
    birthYear:     d.birthYear     || '',
    // chore fields
    title:         d.title         || '',
    description:   d.description   || '',
    points:        d.points        ?? 0,
    status:        d.status        || 'open',
    assignedKidId: d.assignedKidId || '',
    dueDate:       d.dueDate       || '',
    imageEmoji:    d.imageEmoji    || '📋',
  })
  const [saving, setSaving] = useState(false)
  const [error,  setError]  = useState('')

  function set(field) { return e => setForm(f => ({ ...f, [field]: e.target.value })) }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (isUser) {
        if (isProfile && form.pin) {
          const pinCheck = checkPinComplexity(form.pin)
          if (!pinCheck.ok) { setError(pinCheck.message); setSaving(false); return }
        }
        if ((form.birthMonth && !form.birthYear) || (!form.birthMonth && form.birthYear)) {
          setError('Birth month and year must both be set, or both left blank.')
          setSaving(false)
          return
        }
        const body = { name: form.name }
        if (!isProfile && form.email)  body.email    = form.email
        if (isProfile && form.pin)     body.pin      = form.pin
        if (isProfile)                 body.avatar   = form.avatar
        if (form.birthMonth && form.birthYear) {
          body.birthMonth = Number(form.birthMonth)
          body.birthYear  = Number(form.birthYear)
        }
        await api.adminUpdateUser(d.id, body)
      } else {
        await api.adminUpdateChore(d.id, {
          title:         form.title,
          description:   form.description,
          points:        Number(form.points),
          status:        form.status,
          assignedKidId: form.assignedKidId || null,
          dueDate:       form.dueDate || null,
          imageEmoji:    form.imageEmoji,
        })
      }
      onSave()
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  const roleLabel = isKid ? 'Child' : (d.coGuardianOf ? 'Co-Guardian' : 'Guardian')

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 500, boxShadow: '0 20px 60px rgba(0,0,0,0.22)', maxHeight: '90vh', overflow: 'auto' }}
      >
        {/* Header */}
        <div style={{ padding: '16px 22px 12px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, background: '#fff', zIndex: 1 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: '#1e293b' }}>
              {isUser ? `Edit ${roleLabel}` : 'Edit Chore'}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 2 }}>
              {isUser ? (isProfile ? 'Unlocked with a 6-digit PIN' : `@${d.username}`) : d.title}
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8', lineHeight: 1 }}>✕</button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ padding: '18px 22px' }}>
          {error && (
            <div style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', marginBottom: 14, fontSize: '0.83rem' }}>
              {error}
            </div>
          )}

          {/* ── User fields ── */}
          {isUser && (
            <>
              <div style={{ marginBottom: 14 }}>
                <label style={labelStyle}>Full Name</label>
                <input value={form.name} onChange={set('name')} style={inputStyle} required />
              </div>
              <div style={{ marginBottom: 14 }}>
                <label style={labelStyle}>
                  Birthday{' '}
                  <span style={{ fontWeight: 400, color: '#94a3b8' }}>
                    {d.age != null ? `(currently ~${d.age} yrs)` : '(not set)'}
                  </span>
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <select value={form.birthMonth} onChange={set('birthMonth')} style={{ ...inputStyle, flex: 1.4 }}>
                    <option value="">Month</option>
                    {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </select>
                  <select value={form.birthYear} onChange={set('birthYear')} style={{ ...inputStyle, flex: 1 }}>
                    <option value="">Year</option>
                    {ADMIN_BIRTH_YEAR_OPTIONS.map(y => <option key={y} value={y}>{y}</option>)}
                  </select>
                </div>
              </div>
              {!isProfile && (
                <div style={{ marginBottom: 14 }}>
                  <label style={labelStyle}>Email</label>
                  <input type="email" value={form.email} onChange={set('email')} style={inputStyle} />
                </div>
              )}
              {isProfile ? (
                <div style={{ marginBottom: 16 }}>
                  <label style={labelStyle}>
                    New PIN{' '}
                    <span style={{ fontWeight: 400, color: '#94a3b8' }}>(leave blank to keep current)</span>
                  </label>
                  <input inputMode="numeric" maxLength={6} value={form.pin} onChange={e => setForm(f => ({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 6) }))} placeholder="e.g. 482910" style={inputStyle} />
                  {form.pin && (
                    <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 2 }}>{PIN_REQUIREMENTS_HINT}</div>
                  )}
                </div>
              ) : (
                <div style={{ marginBottom: 6, fontSize: '0.78rem', color: '#94a3b8' }}>
                  Password resets are sent by email — use "📧 Send Password Reset" from the Members tab instead of setting one here.
                </div>
              )}
              {isProfile && (
                <div style={{ marginBottom: 6 }}>
                  <label style={labelStyle}>Avatar</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                    {KID_AVATARS.map(a => (
                      <button
                        key={a} type="button"
                        onClick={() => setForm(f => ({ ...f, avatar: a }))}
                        style={{ fontSize: '1.3rem', width: 42, height: 42, borderRadius: 10, border: `2px solid ${form.avatar === a ? '#0d9488' : '#e2e8f0'}`, background: form.avatar === a ? '#f0fdfa' : '#fff', cursor: 'pointer' }}
                      >{a}</button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* ── Chore fields ── */}
          {!isUser && (
            <>
              <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
                <div>
                  <label style={labelStyle}>Emoji</label>
                  <input value={form.imageEmoji} onChange={set('imageEmoji')} style={{ ...inputStyle, width: 64, textAlign: 'center', fontSize: '1.2rem' }} />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={labelStyle}>Title</label>
                  <input value={form.title} onChange={set('title')} style={inputStyle} required />
                </div>
              </div>
              <div style={{ marginBottom: 14 }}>
                <label style={labelStyle}>Description</label>
                <input value={form.description} onChange={set('description')} style={inputStyle} />
              </div>
              <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
                <div style={{ flex: 1 }}>
                  <label style={labelStyle}>Points</label>
                  <input type="number" min="0" value={form.points} onChange={set('points')} style={inputStyle} />
                </div>
                <div style={{ flex: 2 }}>
                  <label style={labelStyle}>Status</label>
                  <select value={form.status} onChange={set('status')} style={inputStyle}>
                    <option value="open">Open</option>
                    <option value="pending">Pending Approval</option>
                    <option value="complete">Complete</option>
                    <option value="expired">Expired</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, marginBottom: 6 }}>
                <div style={{ flex: 2 }}>
                  <label style={labelStyle}>Assigned to</label>
                  <select value={form.assignedKidId} onChange={set('assignedKidId')} style={inputStyle}>
                    <option value="">— Any kid —</option>
                    {familyKids.map(k => <option key={k.id} value={k.id}>{k.avatar} {k.name}</option>)}
                  </select>
                </div>
                <div style={{ flex: 2 }}>
                  <label style={labelStyle}>Due date</label>
                  <input type="date" value={form.dueDate} onChange={set('dueDate')} style={inputStyle} />
                </div>
              </div>
            </>
          )}

          {/* Footer */}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
            <button type="button" onClick={onClose}
              style={{ padding: '9px 20px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', color: '#64748b', fontWeight: 600, cursor: 'pointer', fontSize: '0.88rem' }}>
              Cancel
            </button>
            <button type="submit" disabled={saving}
              style={{ padding: '9px 22px', borderRadius: 8, border: 'none', background: '#0d9488', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.88rem', opacity: saving ? 0.7 : 1 }}>
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Custom item limits modal ────────────────────────────────────────────────────

function LimitsModal({ family, onSave, onClose }) {
  const [choresLimit,    setChoresLimit]    = useState(String(family.choresLimit))
  const [shopItemsLimit, setShopItemsLimit] = useState(String(family.shopItemsLimit))
  const [saving, setSaving] = useState(false)
  const [error,  setError]  = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (Number(choresLimit) < 0 || Number(shopItemsLimit) < 0) {
        setError('Limits must be non-negative numbers.')
        setSaving(false)
        return
      }
      await api.adminUpdateFamilyLimits(family.familyId, {
        choresLimit:    Number(choresLimit),
        shopItemsLimit: Number(shopItemsLimit),
      })
      onSave()
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 420, boxShadow: '0 20px 60px rgba(0,0,0,0.22)' }}
      >
        <div style={{ padding: '16px 22px 12px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: '#1e293b' }}>Custom Item Limits</div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 2 }}>{family.guardian.name}'s family</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8', lineHeight: 1 }}>✕</button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '18px 22px' }}>
          {error && (
            <div style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', marginBottom: 14, fontSize: '0.83rem' }}>
              {error}
            </div>
          )}

          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>
              Custom chores limit{' '}
              <span style={{ fontWeight: 400, color: '#94a3b8' }}>(currently using {family.choresAddedCount})</span>
            </label>
            <input type="number" min="0" value={choresLimit} onChange={e => setChoresLimit(e.target.value)} style={inputStyle} required />
          </div>

          <div style={{ marginBottom: 6 }}>
            <label style={labelStyle}>
              Custom shop items limit{' '}
              <span style={{ fontWeight: 400, color: '#94a3b8' }}>(currently using {family.shopItemsAddedCount})</span>
            </label>
            <input type="number" min="0" value={shopItemsLimit} onChange={e => setShopItemsLimit(e.target.value)} style={inputStyle} required />
          </div>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
            <button type="button" onClick={onClose}
              style={{ padding: '9px 20px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', color: '#64748b', fontWeight: 600, cursor: 'pointer', fontSize: '0.88rem' }}>
              Cancel
            </button>
            <button type="submit" disabled={saving}
              style={{ padding: '9px 22px', borderRadius: 8, border: 'none', background: '#0d9488', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.88rem', opacity: saving ? 0.7 : 1 }}>
              {saving ? 'Saving…' : 'Save Limits'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Add child modal ──────────────────────────────────────────────────────────

function AddKidModal({ family, onSave, onClose }) {
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState('🐶')
  const [birthMonth, setBirthMonth] = useState('')
  const [birthYear, setBirthYear] = useState('')
  const [pin, setPin] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const pinCheck = checkPinComplexity(pin)
      if (!pinCheck.ok) { setError(pinCheck.message); setSaving(false); return }
      if (!birthMonth || !birthYear) { setError('Birth month and year are required.'); setSaving(false); return }
      await api.adminAddKid(family.familyId, {
        name, avatar, pin,
        birthMonth: Number(birthMonth), birthYear: Number(birthYear),
      })
      onSave()
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 440, boxShadow: '0 20px 60px rgba(0,0,0,0.22)', maxHeight: '90vh', overflow: 'auto' }}
      >
        <div style={{ padding: '16px 22px 12px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, background: '#fff' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: '#1e293b' }}>Add Child</div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 2 }}>To {family.guardian.name}'s family</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8', lineHeight: 1 }}>✕</button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '18px 22px' }}>
          {error && (
            <div style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', marginBottom: 14, fontSize: '0.83rem' }}>
              {error}
            </div>
          )}

          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>Name</label>
            <input value={name} onChange={e => setName(e.target.value)} style={inputStyle} required />
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>Birthday</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <select value={birthMonth} onChange={e => setBirthMonth(e.target.value)} style={{ ...inputStyle, flex: 1.4 }} required>
                <option value="">Month</option>
                {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
              <select value={birthYear} onChange={e => setBirthYear(e.target.value)} style={{ ...inputStyle, flex: 1 }} required>
                <option value="">Year</option>
                {ADMIN_BIRTH_YEAR_OPTIONS.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>PIN</label>
            <input inputMode="numeric" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="e.g. 482910" style={inputStyle} required />
            {pin && <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 2 }}>{PIN_REQUIREMENTS_HINT}</div>}
          </div>

          <div style={{ marginBottom: 6 }}>
            <label style={labelStyle}>Avatar</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              {KID_AVATARS.map(a => (
                <button
                  key={a} type="button"
                  onClick={() => setAvatar(a)}
                  style={{ fontSize: '1.3rem', width: 42, height: 42, borderRadius: 10, border: `2px solid ${avatar === a ? '#0d9488' : '#e2e8f0'}`, background: avatar === a ? '#f0fdfa' : '#fff', cursor: 'pointer' }}
                >{a}</button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
            <button type="button" onClick={onClose}
              style={{ padding: '9px 20px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', color: '#64748b', fontWeight: 600, cursor: 'pointer', fontSize: '0.88rem' }}>
              Cancel
            </button>
            <button type="submit" disabled={saving}
              style={{ padding: '9px 22px', borderRadius: 8, border: 'none', background: '#0d9488', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.88rem', opacity: saving ? 0.7 : 1 }}>
              {saving ? 'Adding…' : 'Add Child'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Add co-guardian modal ────────────────────────────────────────────────────

function AddCoGuardianModal({ family, onSave, onClose }) {
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState('🧑')
  const [pin, setPin] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const pinCheck = checkPinComplexity(pin)
      if (!pinCheck.ok) { setError(pinCheck.message); setSaving(false); return }
      await api.adminAddCoGuardian(family.familyId, { name, avatar, pin })
      onSave()
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 420, boxShadow: '0 20px 60px rgba(0,0,0,0.22)' }}
      >
        <div style={{ padding: '16px 22px 12px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: '#1e293b' }}>Add Co-Guardian</div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 2 }}>To {family.guardian.name}'s family</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8', lineHeight: 1 }}>✕</button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '18px 22px' }}>
          {error && (
            <div style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', marginBottom: 14, fontSize: '0.83rem' }}>
              {error}
            </div>
          )}

          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>Name</label>
            <input value={name} onChange={e => setName(e.target.value)} style={inputStyle} required />
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>PIN</label>
            <input inputMode="numeric" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="e.g. 482910" style={inputStyle} required />
            {pin && <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 2 }}>{PIN_REQUIREMENTS_HINT}</div>}
          </div>

          <div style={{ marginBottom: 6 }}>
            <label style={labelStyle}>Avatar</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              {KID_AVATARS.map(a => (
                <button
                  key={a} type="button"
                  onClick={() => setAvatar(a)}
                  style={{ fontSize: '1.3rem', width: 42, height: 42, borderRadius: 10, border: `2px solid ${avatar === a ? '#0d9488' : '#e2e8f0'}`, background: avatar === a ? '#f0fdfa' : '#fff', cursor: 'pointer' }}
                >{a}</button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
            <button type="button" onClick={onClose}
              style={{ padding: '9px 20px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', color: '#64748b', fontWeight: 600, cursor: 'pointer', fontSize: '0.88rem' }}>
              Cancel
            </button>
            <button type="submit" disabled={saving}
              style={{ padding: '9px 22px', borderRadius: 8, border: 'none', background: '#0d9488', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.88rem', opacity: saving ? 0.7 : 1 }}>
              {saving ? 'Adding…' : 'Add Co-Guardian'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Adjust points modal ──────────────────────────────────────────────────────

function AdjustPointsModal({ kid, onSave, onClose }) {
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(sign) {
    setSaving(true)
    setError('')
    try {
      const num = Number(amount)
      if (!num || num <= 0) { setError('Enter a positive number of points.'); setSaving(false); return }
      await api.adminAdjustWallet(kid.id, { amount: num * sign, reason: reason.trim() })
      onSave()
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 400, boxShadow: '0 20px 60px rgba(0,0,0,0.22)' }}
      >
        <div style={{ padding: '16px 22px 12px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: '#1e293b' }}>Adjust Points</div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 2 }}>{kid.avatar} {kid.name} · currently {kid.balance} pts</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8', lineHeight: 1 }}>✕</button>
        </div>

        <div style={{ padding: '18px 22px' }}>
          {error && (
            <div style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', marginBottom: 14, fontSize: '0.83rem' }}>
              {error}
            </div>
          )}

          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>Points</label>
            <input type="number" min="0" value={amount} onChange={e => setAmount(e.target.value)} style={inputStyle} placeholder="e.g. 10" />
          </div>

          <div style={{ marginBottom: 6 }}>
            <label style={labelStyle}>
              Reason <span style={{ fontWeight: 400, color: '#94a3b8' }}>(optional, shown to the child, 15 chars max)</span>
            </label>
            <input value={reason} onChange={e => setReason(e.target.value.slice(0, 15))} style={inputStyle} placeholder="e.g. Great job!" />
          </div>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
            <button type="button" onClick={onClose}
              style={{ padding: '9px 20px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', color: '#64748b', fontWeight: 600, cursor: 'pointer', fontSize: '0.88rem' }}>
              Cancel
            </button>
            <button type="button" disabled={saving} onClick={() => submit(-1)}
              style={{ padding: '9px 20px', borderRadius: 8, border: 'none', background: '#fef2f2', color: '#dc2626', fontWeight: 700, cursor: 'pointer', fontSize: '0.88rem', opacity: saving ? 0.7 : 1 }}>
              − Remove
            </button>
            <button type="button" disabled={saving} onClick={() => submit(1)}
              style={{ padding: '9px 22px', borderRadius: 8, border: 'none', background: '#0d9488', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.88rem', opacity: saving ? 0.7 : 1 }}>
              + Add
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Message user modal ──────────────────────────────────────────────────────────
// Delivered as a new ticket in the target's own My Tickets (see
// helpers.notify_user_via_ticket) -- works for kids too, who have no email.

function MessageUserModal({ target, onClose }) {
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  async function handleSend() {
    if (!subject.trim()) { setError('Subject is required.'); return }
    if (!message.trim()) { setError('Message is required.'); return }
    setSending(true)
    setError('')
    try {
      await api.adminMessageUser(target.id, subject.trim(), message.trim())
      setSent(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 440, boxShadow: '0 20px 60px rgba(0,0,0,0.22)' }}
      >
        <div style={{ padding: '16px 22px 12px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: '#1e293b' }}>✉️ Message {target.name}</div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 2 }}>Delivered to their My Tickets (Contact Support)</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8', lineHeight: 1 }}>✕</button>
        </div>

        <div style={{ padding: '18px 22px' }}>
          {sent ? (
            <div style={{ textAlign: 'center', padding: '12px 0' }}>
              <div style={{ fontSize: '2rem', marginBottom: 8 }}>✅</div>
              <div style={{ fontWeight: 700, color: '#1e293b', marginBottom: 4 }}>Message sent</div>
              <div style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: 18 }}>
                {target.name} will see it next time they open My Tickets.
              </div>
              <button type="button" onClick={onClose}
                style={{ padding: '9px 22px', borderRadius: 8, border: 'none', background: '#0d9488', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.88rem' }}>
                Done
              </button>
            </div>
          ) : (
            <>
              {error && (
                <div style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', marginBottom: 14, fontSize: '0.83rem' }}>
                  {error}
                </div>
              )}

              <div style={{ marginBottom: 14 }}>
                <label style={labelStyle}>Subject</label>
                <input value={subject} onChange={e => setSubject(e.target.value)} style={inputStyle} placeholder="e.g. Your referral reward" />
              </div>

              <div style={{ marginBottom: 6 }}>
                <label style={labelStyle}>Message</label>
                <textarea
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  rows={5}
                  style={{ ...inputStyle, resize: 'vertical', minHeight: 110, fontFamily: 'inherit' }}
                  placeholder="Write your message…"
                />
              </div>

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
                <button type="button" onClick={onClose}
                  style={{ padding: '9px 20px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', color: '#64748b', fontWeight: 600, cursor: 'pointer', fontSize: '0.88rem' }}>
                  Cancel
                </button>
                <button type="button" disabled={sending} onClick={handleSend}
                  style={{ padding: '9px 22px', borderRadius: 8, border: 'none', background: '#0d9488', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.88rem', opacity: sending ? 0.7 : 1 }}>
                  {sending ? 'Sending…' : 'Send'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Delete confirmation modal ───────────────────────────────────────────────────

function ConfirmDeleteModal({ target, onConfirm, onClose }) {
  const [deleting, setDeleting] = useState(false)
  const [error,    setError]    = useState('')
  const d = target.data
  const roleLabel = d.role === 'kid' ? 'child' : (d.coGuardianOf ? 'co-guardian' : 'guardian')
  const kidCount = target.family?.kids?.length || 0
  const hasCoGuardian = !!target.family?.coGuardian

  async function handleConfirm() {
    setDeleting(true)
    setError('')
    try {
      await onConfirm()
    } catch (err) {
      setError(err.message)
      setDeleting(false)
    }
  }

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 440, boxShadow: '0 20px 60px rgba(0,0,0,0.22)', padding: '22px 24px' }}
      >
        <div style={{ fontSize: '1.8rem', marginBottom: 8 }}>⚠️</div>
        <div style={{ fontWeight: 700, fontSize: '1.05rem', color: '#1e293b', marginBottom: 8 }}>
          Delete this {roleLabel} account?
        </div>
        <div style={{ fontSize: '0.87rem', color: '#475569', lineHeight: 1.55, marginBottom: 10 }}>
          You're about to permanently delete <strong>{d.name}</strong>{!(d.role === 'kid' || d.coGuardianOf) && <> (@{d.username})</>}.
          {target.isPrimary && (kidCount > 0 || hasCoGuardian) && (
            <> This is the primary guardian — deleting them will also permanently delete{' '}
              {kidCount > 0 && <>{kidCount} child account{kidCount > 1 ? 's' : ''}</>}
              {kidCount > 0 && hasCoGuardian && ' and '}
              {hasCoGuardian && 'the co-guardian account'}
              , along with all of their chores, shop items, wallets and transaction history.</>
          )}
          {!target.isPrimary && d.role === 'kid' && (
            <> This will also delete their wallet, transaction history and messages.</>
          )}
        </div>
        <div style={{ fontSize: '0.82rem', color: '#b91c1c', fontWeight: 700, marginBottom: 18 }}>
          This action cannot be undone.
        </div>
        {error && (
          <div style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', marginBottom: 14, fontSize: '0.83rem' }}>
            {error}
          </div>
        )}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose} disabled={deleting}
            style={{ padding: '9px 20px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', color: '#64748b', fontWeight: 600, cursor: 'pointer', fontSize: '0.88rem' }}>
            Cancel
          </button>
          <button type="button" onClick={handleConfirm} disabled={deleting}
            style={{ padding: '9px 22px', borderRadius: 8, border: 'none', background: '#dc2626', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.88rem', opacity: deleting ? 0.7 : 1 }}>
            {deleting ? 'Deleting…' : 'Delete Permanently'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Temp PIN result modal ───────────────────────────────────────────────────────

function TempPinResultModal({ result, onClose }) {
  const [copied, setCopied] = useState(false)
  const { member, pin } = result

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(pin)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard access can be blocked (e.g. no HTTPS/permission) -- the PIN
      // is shown on screen regardless, so this is a convenience, not a need.
    }
  }

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 420, boxShadow: '0 20px 60px rgba(0,0,0,0.22)', padding: '22px 24px', textAlign: 'center' }}
      >
        <div style={{ fontSize: '1.8rem', marginBottom: 8 }}>🔑</div>
        <div style={{ fontWeight: 700, fontSize: '1.05rem', color: '#1e293b', marginBottom: 8 }}>
          Temporary PIN issued for {member.name}
        </div>
        <div style={{ fontSize: '0.85rem', color: '#64748b', lineHeight: 1.5, marginBottom: 16 }}>
          Share this PIN with the family through a trusted channel (e.g. their support ticket). It replaces their old PIN immediately, and the profile picker will prompt them to set a new one of their own as soon as they sign in with it.
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 18 }}>
          <span style={{ fontFamily: 'monospace', fontSize: '1.6rem', fontWeight: 800, letterSpacing: 4, color: '#1d4ed8', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '10px 20px' }}>
            {pin}
          </span>
          <button
            onClick={handleCopy}
            style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', color: '#334155', fontWeight: 600, cursor: 'pointer', fontSize: '0.82rem' }}
          >
            {copied ? '✓ Copied' : '📋 Copy'}
          </button>
        </div>
        <button type="button" onClick={onClose}
          style={{ padding: '9px 22px', borderRadius: 8, border: 'none', background: '#0d9488', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.88rem' }}>
          Done
        </button>
      </div>
    </div>
  )
}

// ── Helper components ─────────────────────────────────────────────────────────

function StatCard({ icon, label, value, color }) {
  return (
    <div style={{ background: '#fff', borderRadius: 12, padding: '16px 20px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
      <div style={{ fontSize: '1.6rem', marginBottom: 4 }}>{icon}</div>
      <div style={{ fontSize: '1.8rem', fontWeight: 800, color }}>{value}</div>
      <div style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</div>
    </div>
  )
}

function Th({ children }) {
  return (
    <th style={{ padding: '8px 12px', textAlign: 'left', color: '#64748b', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>
      {children}
    </th>
  )
}

function Td({ children, style }) {
  return (
    <td style={{ padding: '9px 12px', fontSize: '0.83rem', color: '#334155', borderBottom: '1px solid #f1f5f9', ...style }}>
      {children}
    </td>
  )
}

// ── Support Tickets panel ───────────────────────────────────────────────────────

const TICKET_CATEGORY_STYLE = {
  'Bug Report':      { bg: '#fef2f2', color: '#b91c1c' },
  'Feature Request': { bg: '#eff6ff', color: '#1d4ed8' },
  'Account Issue':   { bg: '#f5f3ff', color: '#6d28d9' },
  'General Inquiry': { bg: '#f8fafc', color: '#475569' },
}
const DEFAULT_CATEGORY_STYLE = { bg: '#f8fafc', color: '#475569' }

function TicketsPanel() {
  const [tickets,      setTickets]      = useState([])
  const [loading,      setLoading]      = useState(true)
  const [error,        setError]        = useState('')
  const [statusFilter, setStatusFilter] = useState('open')
  const [busyId,       setBusyId]       = useState(null)

  useEffect(() => { load() }, [statusFilter])

  async function load() {
    setLoading(true)
    setError('')
    try {
      const data = await api.adminTickets(statusFilter === 'all' ? undefined : statusFilter)
      setTickets(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function toggleResolved(ticket) {
    setBusyId(ticket.id)
    try {
      if (ticket.status === 'open') await api.adminResolveTicket(ticket.id)
      else await api.adminReopenTicket(ticket.id)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {['open', 'resolved', 'all'].map(s => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            style={{
              padding: '7px 16px', borderRadius: 8, border: `1px solid ${statusFilter === s ? '#0d9488' : '#e2e8f0'}`,
              background: statusFilter === s ? '#f0fdfa' : '#fff', color: statusFilter === s ? '#0d9488' : '#64748b',
              fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer', textTransform: 'capitalize',
            }}
          >
            {s}
          </button>
        ))}
      </div>

      {error && <div style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 16px', marginBottom: 16, fontSize: '0.85rem' }}>{error}</div>}
      {loading && <div style={{ textAlign: 'center', color: '#94a3b8', padding: 48, fontSize: '0.9rem' }}>Loading tickets…</div>}
      {!loading && tickets.length === 0 && (
        <div style={{ textAlign: 'center', color: '#94a3b8', padding: 48, fontSize: '0.9rem' }}>No {statusFilter !== 'all' ? statusFilter : ''} tickets.</div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {tickets.map(t => (
          <AdminTicketCard
            key={t.id}
            ticket={t}
            busy={busyId === t.id}
            onToggleResolved={() => toggleResolved(t)}
            onReplied={load}
          />
        ))}
      </div>
    </div>
  )
}

// Small toolbar button that wraps the textarea's current selection in a
// markup delimiter (see ticketMarkup.jsx) -- a no-op if nothing is selected,
// rather than inserting empty "****" that'd just confuse the admin.
function wrapSelection(textareaRef, text, setText, delimiter) {
  const el = textareaRef.current
  if (!el) return
  const { selectionStart, selectionEnd } = el
  if (selectionStart === selectionEnd) return
  const selected = text.slice(selectionStart, selectionEnd)
  const next = text.slice(0, selectionStart) + delimiter + selected + delimiter + text.slice(selectionEnd)
  setText(next)
  requestAnimationFrame(() => {
    el.focus()
    el.setSelectionRange(selectionStart + delimiter.length, selectionEnd + delimiter.length)
  })
}

const toolbarBtnStyle = {
  background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6,
  padding: '4px 10px', fontSize: '0.78rem', fontWeight: 700, color: '#475569', cursor: 'pointer',
}

function AdminTicketCard({ ticket: t, busy, onToggleResolved, onReplied }) {
  const cat = TICKET_CATEGORY_STYLE[t.category] || DEFAULT_CATEGORY_STYLE
  const [replying, setReplying] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const textareaRef = useRef(null)

  async function sendReply() {
    if (!replyText.trim()) return
    setSending(true); setError('')
    try {
      const result = await api.adminReplyTicket(t.id, replyText.trim())
      setReplyText('')
      setReplying(false)
      setConfirmation(result.emailedTo ? `✅ Reply sent — emailed to ${result.emailedTo}` : '✅ Reply sent (no email on file for this user)')
      onReplied()
    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '14px 18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ background: cat.bg, color: cat.color, borderRadius: 6, padding: '2px 9px', fontSize: '0.72rem', fontWeight: 700, textTransform: 'capitalize' }}>{t.category}</span>
          <span style={{ fontWeight: 700, color: '#1e293b', fontSize: '0.95rem' }}>{t.subject}</span>
        </div>
        <button onClick={onToggleResolved} disabled={busy} style={t.status === 'open' ? unsuspendBtnStyle : suspendBtnStyle}>
          {busy ? '…' : t.status === 'open' ? '✓ Mark Resolved' : '↺ Reopen'}
        </button>
      </div>
      <div style={{ fontSize: '0.85rem', color: '#475569', lineHeight: 1.5, marginBottom: 8, whiteSpace: 'pre-wrap' }}>{renderTicketMarkup(t.message)}</div>
      <div style={{ fontSize: '0.76rem', color: '#94a3b8', display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: t.replies?.length ? 12 : 0 }}>
        <span>From: <strong>{t.userName}</strong> (@{t.username}, {t.userRole})</span>
        <span>{formatLastLogin(t.createdAt)}</span>
        {t.status === 'resolved' && t.resolvedAt && <span>Resolved: {formatLastLogin(t.resolvedAt)}</span>}
      </div>

      {t.replies?.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid #f1f5f9', paddingTop: 10, marginBottom: 10 }}>
          {t.replies.map(r => (
            <div
              key={r.id}
              style={{
                alignSelf: r.isAdmin ? 'flex-end' : 'flex-start', maxWidth: '85%',
                background: r.isAdmin ? '#f0fdfa' : '#f8fafc',
                border: `1px solid ${r.isAdmin ? '#99f6e4' : '#e2e8f0'}`,
                borderRadius: 10, padding: '8px 12px',
              }}
            >
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: r.isAdmin ? '#0d9488' : '#475569', marginBottom: 2 }}>
                {r.senderName} {r.isAdmin ? '(Support)' : ''} · {formatLastLogin(r.createdAt)}
              </div>
              <div style={{ fontSize: '0.83rem', color: '#334155', whiteSpace: 'pre-wrap' }}>{renderTicketMarkup(r.message)}</div>
            </div>
          ))}
        </div>
      )}

      {error && <div className="error-msg" style={{ marginBottom: 8 }}>{error}</div>}
      {!replying && confirmation && (
        <div style={{ fontSize: '0.8rem', color: '#166534', marginBottom: 8 }}>{confirmation}</div>
      )}

      {replying ? (
        <div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
            <button type="button" onClick={() => wrapSelection(textareaRef, replyText, setReplyText, '**')} style={toolbarBtnStyle} title="Bold selected text">
              <strong>B</strong>
            </button>
            <button type="button" onClick={() => wrapSelection(textareaRef, replyText, setReplyText, '==')} style={toolbarBtnStyle} title="Highlight selected text">
              🖍️ Highlight
            </button>
            <span style={{ fontSize: '0.72rem', color: '#94a3b8', alignSelf: 'center' }}>select text, then click a button</span>
          </div>
          <textarea
            ref={textareaRef}
            value={replyText}
            onChange={e => setReplyText(e.target.value)}
            placeholder="Write a reply — the user will be emailed and can see it here."
            rows={8}
            style={{ width: '100%', minHeight: 160, resize: 'vertical', marginBottom: 8, padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: '0.9rem', lineHeight: 1.6, fontFamily: 'inherit', boxSizing: 'border-box' }}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={sendReply} disabled={sending || !replyText.trim()} className="btn btn-primary" style={{ padding: '6px 16px', fontSize: '0.82rem' }}>
              {sending ? 'Sending…' : 'Send Reply'}
            </button>
            <button onClick={() => { setReplying(false); setReplyText(''); setError('') }} className="btn" style={{ padding: '6px 16px', fontSize: '0.82rem', background: '#f1f5f9', color: '#475569' }}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button onClick={() => { setReplying(true); setConfirmation('') }} style={editBtnStyle}>
          ↩ Reply
        </button>
      )}
    </div>
  )
}

const PAYOUT_STATUS_STYLE = {
  pending:   { bg: '#fffbeb', color: '#b45309' },
  fulfilled: { bg: '#f0fdf4', color: '#15803d' },
  rejected:  { bg: '#fef2f2', color: '#b91c1c' },
}

// "—" if never opted in to begin with (opt_in false, no unsubscribe
// timestamp) vs. "Unsubscribed M/D/YY" if they actively clicked an
// unsubscribe link at some point -- both look identical as a bare boolean,
// but they're different things for an admin reading this table.
function consentCellContent(optedIn, unsubscribedAt, onResubscribe, busy) {
  if (optedIn) return '✅'
  if (unsubscribedAt) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
        <span style={{ color: '#b45309', fontSize: '0.76rem', fontWeight: 600 }} title={new Date(unsubscribedAt).toLocaleString()}>
          Unsubscribed {new Date(unsubscribedAt).toLocaleDateString()}
        </span>
        <button
          type="button"
          onClick={onResubscribe}
          disabled={busy}
          style={{ background: 'none', border: 'none', color: '#0d9488', fontSize: '0.74rem', fontWeight: 700, cursor: busy ? 'default' : 'pointer', padding: 0, textDecoration: 'underline' }}
        >
          {busy ? 'Resubscribing…' : 'Resubscribe'}
        </button>
      </div>
    )
  }
  return '—'
}

// Same idea as consentCellContent above, but for a DBCustomEmailRecipient
// row -- these track "suppressed" (inverted sense) instead of "opted in",
// and have no unsubscribed-at timestamp (nothing to show until there's a
// reason to add one), so it's a simpler, separate helper rather than
// overloading the guardian one with a different data shape.
function customConsentCell(suppressed, onResubscribe, busy) {
  if (!suppressed) return '✅'
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
      <span style={{ color: '#b45309', fontSize: '0.76rem', fontWeight: 600 }}>Unsubscribed</span>
      <button
        type="button"
        onClick={onResubscribe}
        disabled={busy}
        style={{ background: 'none', border: 'none', color: '#0d9488', fontSize: '0.74rem', fontWeight: 700, cursor: busy ? 'default' : 'pointer', padding: 0, textDecoration: 'underline' }}
      >
        {busy ? 'Resubscribing…' : 'Resubscribe'}
      </button>
    </div>
  )
}

// Primary guardians only -- the only accounts ever asked the two email-consent
// questions at registration (see register_finalize/google_complete); kids,
// co-guardians, and admins never appear here since they're never emailed
// product-update/marketing content directly.
function EmailConsentPanel() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all') // 'all' | 'product_updates' | 'marketing' | 'none'
  const [resubscribingId, setResubscribingId] = useState(null)

  async function handleResubscribe(guardianId, cat) {
    setResubscribingId(guardianId)
    setError('')
    try {
      const result = await api.adminResubscribeGuardian(guardianId, cat)
      setRows(rs => rs.map(r => r.id === guardianId ? {
        ...r,
        productUpdatesOptIn: result.productUpdatesOptIn,
        marketingOptIn: result.marketingOptIn,
        ...(cat === 'product_updates' || cat === 'all' ? { productUpdatesUnsubscribedAt: null } : {}),
        ...(cat === 'marketing' || cat === 'all' ? { marketingUnsubscribedAt: null } : {}),
      } : r))
    } catch (err) {
      setError(err.message)
    } finally {
      setResubscribingId(null)
    }
  }

  const [composing, setComposing] = useState(false)
  const [category, setCategory] = useState('product_updates')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [excludedIds, setExcludedIds] = useState(new Set()) // recipients unchecked out of this one send
  const [customEmailsText, setCustomEmailsText] = useState('') // comma/newline-separated, sent regardless of opt-in
  const [confirming, setConfirming] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const [sendResult, setSendResult] = useState('')
  const composeTextareaRef = useRef(null)
  const [imageUrl, setImageUrl] = useState(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [imageError, setImageError] = useState('')
  const imageInputRef = useRef(null)

  const [campaigns, setCampaigns] = useState([])
  const [campaignsLoading, setCampaignsLoading] = useState(true)
  const [campaignsError, setCampaignsError] = useState('')
  const [expandedCampaignId, setExpandedCampaignId] = useState(null)
  const [campaignDetail, setCampaignDetail] = useState(null)
  const [campaignDetailLoading, setCampaignDetailLoading] = useState(false)
  const [deletingCampaignId, setDeletingCampaignId] = useState(null)

  const [customRecipients, setCustomRecipients] = useState([])
  const [customRecipientsLoading, setCustomRecipientsLoading] = useState(true)
  const [customRecipientsError, setCustomRecipientsError] = useState('')
  const [resubscribingCustomEmail, setResubscribingCustomEmail] = useState(null)

  const loadCustomRecipients = useCallback(() => {
    setCustomRecipientsLoading(true)
    api.adminListCustomRecipients()
      .then(setCustomRecipients)
      .catch(err => setCustomRecipientsError(err.message))
      .finally(() => setCustomRecipientsLoading(false))
  }, [])

  useEffect(() => { loadCustomRecipients() }, [loadCustomRecipients])

  async function handleCustomResubscribe(email, category) {
    setResubscribingCustomEmail(email)
    setCustomRecipientsError('')
    try {
      const result = await api.adminResubscribeCustomEmail(email, category)
      setCustomRecipients(rs => rs.map(r => r.email === email ? {
        ...r,
        productUpdatesSuppressed: result.productUpdatesSuppressed,
        marketingSuppressed: result.marketingSuppressed,
      } : r))
    } catch (err) {
      setCustomRecipientsError(err.message)
    } finally {
      setResubscribingCustomEmail(null)
    }
  }

  const loadCampaigns = useCallback(() => {
    setCampaignsLoading(true)
    api.adminListCampaigns()
      .then(setCampaigns)
      .catch(err => setCampaignsError(err.message))
      .finally(() => setCampaignsLoading(false))
  }, [])

  useEffect(() => { loadCampaigns() }, [loadCampaigns])

  async function toggleCampaignExpanded(campaign) {
    if (expandedCampaignId === campaign.id) {
      setExpandedCampaignId(null)
      setCampaignDetail(null)
      return
    }
    setExpandedCampaignId(campaign.id)
    setCampaignDetail(null)
    setCampaignDetailLoading(true)
    try {
      const detail = await api.adminGetCampaign(campaign.id)
      setCampaignDetail(detail)
    } catch (err) {
      setCampaignsError(err.message)
    } finally {
      setCampaignDetailLoading(false)
    }
  }

  async function handleDeleteCampaign(campaign) {
    if (!window.confirm(`Remove "${campaign.subject}" from the sent-campaigns log? This only deletes the record -- it can't un-send emails that already went out.`)) return
    setDeletingCampaignId(campaign.id)
    try {
      await api.adminDeleteCampaign(campaign.id)
      if (expandedCampaignId === campaign.id) { setExpandedCampaignId(null); setCampaignDetail(null) }
      setCampaigns(cs => cs.filter(c => c.id !== campaign.id))
    } catch (err) {
      setCampaignsError(err.message)
    } finally {
      setDeletingCampaignId(null)
    }
  }

  async function handleImagePick(e) {
    const file = e.target.files?.[0]
    e.target.value = ''  // lets picking the same file again re-trigger onChange
    if (!file) return
    setUploadingImage(true)
    setImageError('')
    try {
      const result = await api.uploadMarketingImage(file)
      setImageUrl(result.imageUrl)
    } catch (err) {
      setImageError(err.message)
    } finally {
      setUploadingImage(false)
    }
  }

  function toggleRecipient(id) {
    setExcludedIds(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
    setConfirming(false)
  }

  useEffect(() => {
    api.adminEmailConsent()
      .then(setRows)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const filtered = rows.filter(r => {
    if (filter === 'product_updates' && !r.productUpdatesOptIn) return false
    if (filter === 'marketing' && !r.marketingOptIn) return false
    if (filter === 'none' && (r.productUpdatesOptIn || r.marketingOptIn)) return false
    if (!search.trim()) return true
    const q = search.trim().toLowerCase()
    return r.name?.toLowerCase().includes(q) || r.email?.toLowerCase().includes(q) || r.username?.toLowerCase().includes(q)
  })

  const productUpdatesCount = rows.filter(r => r.productUpdatesOptIn).length
  const marketingCount = rows.filter(r => r.marketingOptIn).length
  const eligibleRecipients = rows.filter(r => category === 'product_updates' ? r.productUpdatesOptIn : r.marketingOptIn)
  const selectedRecipients = eligibleRecipients.filter(r => !excludedIds.has(r.id))
  // Split on commas, newlines, or whitespace -- whatever someone pastes a
  // list of addresses in as. Deduped against each other and against the
  // opted-in list above isn't attempted here; the backend already dedupes
  // (case-insensitively) and validates format, this is just for the count
  // shown in the confirm banner below.
  const customEmails = customEmailsText.split(/[,\n\s]+/).map(s => s.trim()).filter(Boolean)
  const recipientCount = selectedRecipients.length + customEmails.length

  async function handleSend() {
    if (!confirming) { setConfirming(true); return }
    setSending(true)
    setSendError('')
    try {
      const result = await api.adminSendBulkEmail(category, subject.trim(), message.trim(), selectedRecipients.map(r => r.id), imageUrl, customEmails)
      setSendResult(result.message)
      setSubject('')
      setMessage('')
      setExcludedIds(new Set())
      setCustomEmailsText('')
      setConfirming(false)
      setComposing(false)
      setImageUrl(null)
      setImageError('')
      loadCampaigns()
      loadCustomRecipients()
    } catch (err) {
      setSendError(err.message)
      setConfirming(false)
    } finally {
      setSending(false)
    }
  }

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 20 }}>
        <StatCard icon="👤" label="Total Guardians" value={rows.length} color="#0369a1" />
        <StatCard icon="📰" label="Opted In · Product Updates" value={productUpdatesCount} color="#0d9488" />
        <StatCard icon="📣" label="Opted In · Marketing" value={marketingCount} color="#7c3aed" />
      </div>

      {sendResult && !composing && (
        <div style={{ background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 16px', marginBottom: 16, fontSize: '0.85rem' }}>
          ✅ {sendResult}
        </div>
      )}

      {!composing ? (
        <button
          onClick={() => { setComposing(true); setSendResult(''); setSendError('') }}
          className="btn btn-primary"
          style={{ marginBottom: 20, padding: '9px 18px', fontSize: '0.85rem' }}
        >
          ✉️ Compose Email
        </button>
      ) : (
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '16px 18px', marginBottom: 20 }}>
          <div style={{ fontWeight: 700, color: '#1e293b', marginBottom: 12, fontSize: '0.95rem' }}>Compose Email</div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            {[
              { id: 'product_updates', label: `📰 Product Updates (${productUpdatesCount})` },
              { id: 'marketing', label: `📣 Marketing (${marketingCount})` },
            ].map(c => (
              <button
                key={c.id}
                onClick={() => { setCategory(c.id); setExcludedIds(new Set()); setConfirming(false) }}
                style={{
                  padding: '7px 14px', borderRadius: 8, border: `1px solid ${category === c.id ? '#0d9488' : '#e2e8f0'}`,
                  background: category === c.id ? '#f0fdfa' : '#fff', color: category === c.id ? '#0d9488' : '#64748b',
                  fontWeight: 600, fontSize: '0.8rem', cursor: 'pointer',
                }}
              >
                {c.label}
              </button>
            ))}
          </div>

          <input
            value={subject}
            onChange={e => { setSubject(e.target.value); setConfirming(false) }}
            placeholder="Subject"
            style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: '0.9rem', marginBottom: 10, boxSizing: 'border-box' }}
          />

          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: 6 }}>
            Banner image <span style={{ fontWeight: 400, color: '#94a3b8' }}>(optional — shown at the top of the email, max 2 MB)</span>
          </div>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            onChange={handleImagePick}
            style={{ display: 'none' }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            {imageUrl ? (
              <>
                <img src={imageUrl} alt="" style={{ height: 48, borderRadius: 6, border: '1px solid #e2e8f0' }} />
                <button
                  type="button"
                  onClick={() => { setImageUrl(null); setImageError('') }}
                  className="btn btn-sm"
                  style={{ background: '#f1f5f9', color: '#475569', fontSize: '0.78rem' }}
                >
                  Remove image
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                disabled={uploadingImage}
                className="btn btn-sm btn-outline"
                style={{ fontSize: '0.8rem' }}
              >
                {uploadingImage ? 'Uploading…' : '🖼️ Attach image'}
              </button>
            )}
          </div>
          {imageError && <div className="error-msg" style={{ marginBottom: 10 }}>{imageError}</div>}

          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: 6 }}>
            Recipients ({selectedRecipients.length} of {eligibleRecipients.length} selected)
          </div>
          <div style={{ maxHeight: 180, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 8, marginBottom: 12 }}>
            {eligibleRecipients.length === 0 ? (
              <div style={{ padding: '10px 14px', fontSize: '0.8rem', color: '#94a3b8' }}>No one is currently opted into this category.</div>
            ) : (
              eligibleRecipients.map(r => {
                const checked = !excludedIds.has(r.id)
                return (
                  <label
                    key={r.id}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8, padding: '7px 14px',
                      borderBottom: '1px solid #f1f5f9', cursor: 'pointer', fontSize: '0.82rem',
                      background: checked ? '#fff' : '#fafafa', opacity: checked ? 1 : 0.55,
                    }}
                  >
                    <input type="checkbox" checked={checked} onChange={() => toggleRecipient(r.id)} />
                    <span style={{ color: '#1e293b', fontWeight: 600 }}>{r.name}</span>
                    <span style={{ color: '#94a3b8' }}>{r.email}</span>
                  </label>
                )
              })
            )}
          </div>

          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: 6 }}>
            Also send to <span style={{ fontWeight: 400, color: '#94a3b8' }}>(any email, comma or newline separated — sent regardless of opt-in status)</span>
          </div>
          <textarea
            value={customEmailsText}
            onChange={e => { setCustomEmailsText(e.target.value); setConfirming(false) }}
            placeholder="e.g. you@example.com, prospect@example.com"
            rows={2}
            style={{ width: '100%', resize: 'vertical', marginBottom: 12, padding: '8px 14px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: '0.85rem', fontFamily: 'inherit', boxSizing: 'border-box' }}
          />

          <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
            <button type="button" onClick={() => wrapSelection(composeTextareaRef, message, v => { setMessage(v); setConfirming(false) }, '**')} style={toolbarBtnStyle} title="Bold selected text">
              <strong>B</strong>
            </button>
            <button type="button" onClick={() => wrapSelection(composeTextareaRef, message, v => { setMessage(v); setConfirming(false) }, '==')} style={toolbarBtnStyle} title="Highlight selected text">
              🖍️ Highlight
            </button>
            <span style={{ fontSize: '0.72rem', color: '#94a3b8', alignSelf: 'center' }}>select text, then click a button</span>
          </div>
          <textarea
            ref={composeTextareaRef}
            value={message}
            onChange={e => { setMessage(e.target.value); setConfirming(false) }}
            placeholder="Write your update — every recipient gets your mailing address and their own unsubscribe link appended automatically."
            rows={8}
            style={{ width: '100%', minHeight: 160, resize: 'vertical', marginBottom: 10, padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: '0.9rem', lineHeight: 1.6, fontFamily: 'inherit', boxSizing: 'border-box' }}
          />

          {sendError && <div className="error-msg" style={{ marginBottom: 10 }}>{sendError}</div>}

          {confirming && (
            <div style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', borderRadius: 8, padding: '10px 14px', marginBottom: 10, fontSize: '0.83rem' }}>
              This will email <strong>{selectedRecipients.length}</strong> guardian{selectedRecipients.length === 1 ? '' : 's'} currently opted into {category === 'product_updates' ? 'product updates' : 'marketing'}
              {customEmails.length > 0 && <> plus <strong>{customEmails.length}</strong> custom address{customEmails.length === 1 ? '' : 'es'} (sent regardless of opt-in status)</>}. This can't be undone once sent.
            </div>
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={handleSend}
              disabled={sending || !subject.trim() || !message.trim() || recipientCount === 0}
              className="btn btn-primary"
              style={{ padding: '7px 18px', fontSize: '0.85rem' }}
            >
              {sending ? 'Sending…' : confirming ? `Confirm & Send to ${recipientCount}` : 'Review & Send'}
            </button>
            <button
              onClick={() => { setComposing(false); setConfirming(false); setSendError(''); setExcludedIds(new Set()); setCustomEmailsText(''); setImageUrl(null); setImageError('') }}
              className="btn"
              style={{ padding: '7px 18px', fontSize: '0.85rem', background: '#f1f5f9', color: '#475569' }}
            >
              Cancel
            </button>
          </div>
          {recipientCount === 0 && (
            <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: 8 }}>No one is currently opted into this category, and no custom email was entered.</div>
          )}
        </div>
      )}

      <div style={{ marginBottom: 20 }}>
        <div style={{ fontWeight: 700, color: '#1e293b', marginBottom: 10, fontSize: '0.9rem' }}>Sent Campaigns</div>
        {campaignsError && <div className="error-msg" style={{ marginBottom: 10 }}>{campaignsError}</div>}
        {campaignsLoading ? (
          <div style={{ color: '#94a3b8', fontSize: '0.85rem' }}>Loading…</div>
        ) : campaigns.length === 0 ? (
          <div className="empty-text">No campaigns sent yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {campaigns.map(c => {
              const isOpen = expandedCampaignId === c.id
              return (
                <div key={c.id} style={{ border: '1px solid #e2e8f0', borderRadius: 10, background: '#fff', overflow: 'hidden' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 200 }}>
                      <div style={{ fontWeight: 700, color: '#1e293b', fontSize: '0.88rem' }}>{c.subject}</div>
                      <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                        {c.category === 'product_updates' ? '📰 Product Updates' : '📣 Marketing'} · {c.recipientCount} recipient{c.recipientCount === 1 ? '' : 's'} · sent by {c.sentByName} · {new Date(c.sentAt).toLocaleString()}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                      <button onClick={() => toggleCampaignExpanded(c)} style={editBtnStyle}>{isOpen ? 'Hide' : 'View'}</button>
                      <button onClick={() => handleDeleteCampaign(c)} disabled={deletingCampaignId === c.id} style={deleteBtnStyle}>Delete</button>
                    </div>
                  </div>
                  {isOpen && (
                    <div style={{ padding: '0 16px 16px', borderTop: '1px solid #f1f5f9' }}>
                      {campaignDetailLoading || !campaignDetail ? (
                        <div style={{ color: '#94a3b8', fontSize: '0.82rem', paddingTop: 12 }}>Loading…</div>
                      ) : (
                        <>
                          {campaignDetail.imageUrl && (
                            <img src={campaignDetail.imageUrl} alt="" style={{ maxWidth: '100%', maxHeight: 160, borderRadius: 8, marginTop: 12, display: 'block' }} />
                          )}
                          <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.85rem', color: '#334155', marginTop: 12, lineHeight: 1.6 }}>
                            {campaignDetail.message}
                          </div>
                          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#475569', marginTop: 14, marginBottom: 4 }}>
                            Recipients ({campaignDetail.recipientEmails.length})
                          </div>
                          <div style={{ fontSize: '0.78rem', color: '#64748b', maxHeight: 100, overflowY: 'auto' }}>
                            {campaignDetail.recipientEmails.join(', ')}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div style={{ marginBottom: 20 }}>
        <div style={{ fontWeight: 700, color: '#1e293b', marginBottom: 4, fontSize: '0.9rem' }}>Custom Email Recipients</div>
        <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginBottom: 10 }}>
          Hand-typed addresses sent to via "Also send to" above that don't belong to a registered guardian -- these have no account, so their subscribe/unsubscribe status lives here instead of in the guardian table below. "Unsubscribed" can include an unintended auto-unsubscribe from an email security scanner opening the link in an email it received, not just a real click.
        </div>
        {customRecipientsError && <div className="error-msg" style={{ marginBottom: 10 }}>{customRecipientsError}</div>}
        {customRecipientsLoading ? (
          <div style={{ color: '#94a3b8', fontSize: '0.85rem' }}>Loading…</div>
        ) : customRecipients.length === 0 ? (
          <div className="empty-text">No custom emails sent to yet.</div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff', borderRadius: 10, overflow: 'hidden', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ background: '#f8fafc' }}>
                <th style={{ padding: '10px 14px', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>Email</th>
                <th style={{ padding: '10px 14px', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>First Sent</th>
                <th style={{ padding: '10px 14px', borderBottom: '1px solid #e2e8f0', textAlign: 'center' }}>Product Updates</th>
                <th style={{ padding: '10px 14px', borderBottom: '1px solid #e2e8f0', textAlign: 'center' }}>Marketing</th>
              </tr>
            </thead>
            <tbody>
              {customRecipients.map(r => (
                <tr key={r.email} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '10px 14px', color: '#64748b' }}>{r.email}</td>
                  <td style={{ padding: '10px 14px', color: '#64748b' }}>{new Date(r.createdAt).toLocaleDateString()}</td>
                  <td style={{ padding: '10px 14px', textAlign: 'center' }}>{customConsentCell(r.productUpdatesSuppressed, () => handleCustomResubscribe(r.email, 'product_updates'), resubscribingCustomEmail === r.email)}</td>
                  <td style={{ padding: '10px 14px', textAlign: 'center' }}>{customConsentCell(r.marketingSuppressed, () => handleCustomResubscribe(r.email, 'marketing'), resubscribingCustomEmail === r.email)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div style={{ marginBottom: 16, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <input
          value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search by name, username or email…"
          style={{ flex: '2 1 260px', padding: '10px 14px', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: '0.88rem', outline: 'none', background: '#fff', boxSizing: 'border-box' }}
        />
        <div style={{ display: 'flex', gap: 8 }}>
          {[
            { id: 'all', label: 'All' },
            { id: 'product_updates', label: 'Product Updates' },
            { id: 'marketing', label: 'Marketing' },
            { id: 'none', label: 'Opted Out of Both' },
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              style={{
                padding: '7px 14px', borderRadius: 8, border: `1px solid ${filter === f.id ? '#0d9488' : '#e2e8f0'}`,
                background: filter === f.id ? '#f0fdfa' : '#fff', color: filter === f.id ? '#0d9488' : '#64748b',
                fontWeight: 600, fontSize: '0.8rem', cursor: 'pointer', whiteSpace: 'nowrap',
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 16px', marginBottom: 16, fontSize: '0.85rem' }}>{error}</div>}
      {loading && <div style={{ textAlign: 'center', color: '#94a3b8', padding: 48, fontSize: '0.9rem' }}>Loading…</div>}
      {!loading && filtered.length === 0 && (
        <div style={{ textAlign: 'center', color: '#94a3b8', padding: 48, fontSize: '0.9rem' }}>No guardians match.</div>
      )}

      {!loading && filtered.length > 0 && (
        <div style={{ overflowX: 'auto', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                <th style={{ padding: '10px 14px', borderBottom: '1px solid #e2e8f0' }}>Name</th>
                <th style={{ padding: '10px 14px', borderBottom: '1px solid #e2e8f0' }}>Type</th>
                <th style={{ padding: '10px 14px', borderBottom: '1px solid #e2e8f0' }}>Email</th>
                <th style={{ padding: '10px 14px', borderBottom: '1px solid #e2e8f0', textAlign: 'center' }}>Product Updates</th>
                <th style={{ padding: '10px 14px', borderBottom: '1px solid #e2e8f0', textAlign: 'center' }}>Marketing</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(r => (
                <tr key={r.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '10px 14px' }}>{r.name}</td>
                  <td style={{ padding: '10px 14px', color: '#64748b' }}>{r.type}</td>
                  <td style={{ padding: '10px 14px', color: '#64748b' }}>{r.email || '—'}</td>
                  <td style={{ padding: '10px 14px', textAlign: 'center' }}>{consentCellContent(r.productUpdatesOptIn, r.productUpdatesUnsubscribedAt, () => handleResubscribe(r.id, 'product_updates'), resubscribingId === r.id)}</td>
                  <td style={{ padding: '10px 14px', textAlign: 'center' }}>{consentCellContent(r.marketingOptIn, r.marketingUnsubscribedAt, () => handleResubscribe(r.id, 'marketing'), resubscribingId === r.id)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function ReferralPayoutsPanel() {
  const [payouts,      setPayouts]      = useState([])
  const [loading,      setLoading]      = useState(true)
  const [error,        setError]        = useState('')
  const [statusFilter, setStatusFilter] = useState('pending')
  const [busyId,       setBusyId]       = useState(null)

  useEffect(() => { load() }, [statusFilter])

  async function load() {
    setLoading(true)
    setError('')
    try {
      setPayouts(await api.adminReferralPayouts(statusFilter === 'all' ? undefined : statusFilter))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleFulfill(payout, note) {
    setBusyId(payout.id)
    try {
      await api.adminFulfillReferralPayout(payout.id, note)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleReject(payout, note) {
    setBusyId(payout.id)
    try {
      await api.adminRejectReferralPayout(payout.id, note)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {['pending', 'fulfilled', 'rejected', 'all'].map(s => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            style={{
              padding: '7px 16px', borderRadius: 8, border: `1px solid ${statusFilter === s ? '#0d9488' : '#e2e8f0'}`,
              background: statusFilter === s ? '#f0fdfa' : '#fff', color: statusFilter === s ? '#0d9488' : '#64748b',
              fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer', textTransform: 'capitalize',
            }}
          >
            {s}
          </button>
        ))}
      </div>

      {error && <div style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 16px', marginBottom: 16, fontSize: '0.85rem' }}>{error}</div>}
      {loading && <div style={{ textAlign: 'center', color: '#94a3b8', padding: 48, fontSize: '0.9rem' }}>Loading…</div>}
      {!loading && payouts.length === 0 && (
        <div style={{ textAlign: 'center', color: '#94a3b8', padding: 48, fontSize: '0.9rem' }}>No {statusFilter !== 'all' ? statusFilter : ''} referral cash-out requests.</div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {payouts.map(p => (
          <AdminReferralPayoutCard
            key={p.id}
            payout={p}
            busy={busyId === p.id}
            onFulfill={note => handleFulfill(p, note)}
            onReject={note => handleReject(p, note)}
          />
        ))}
      </div>
    </div>
  )
}

function AppVersionPanel() {
  const [android, setAndroid] = useState('')
  const [ios,     setIos]     = useState('')
  const [loading, setLoading] = useState(true)
  const [saving,  setSaving]  = useState(false)
  const [error,   setError]   = useState('')
  const [saved,   setSaved]   = useState(false)

  useEffect(() => { load() }, [])

  async function load() {
    setLoading(true)
    setError('')
    try {
      const data = await api.adminGetAppVersion()
      setAndroid(data.androidLatestVersion || '')
      setIos(data.iosLatestVersion || '')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function save() {
    setSaving(true)
    setError('')
    setSaved(false)
    try {
      await api.adminSetAppVersion({ androidLatestVersion: android.trim(), iosLatestVersion: ios.trim() })
      setSaved(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div style={{ textAlign: 'center', color: '#94a3b8', padding: 48, fontSize: '0.9rem' }}>Loading…</div>

  return (
    <div style={{ maxWidth: 480 }}>
      <p style={{ color: '#64748b', fontSize: '0.88rem', marginBottom: 20, lineHeight: 1.6 }}>
        Once a new Android or iOS build is approved on its store, enter its version
        here (e.g. "1.13.0", matching the version shown to users -- not the build
        number). Anyone still on an older installed version sees a dismissible
        "update available" banner the next time they open the app. Leave a field
        blank to turn the banner off for that platform.
      </p>

      {error && <div style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 16px', marginBottom: 16, fontSize: '0.85rem' }}>{error}</div>}
      {saved && <div style={{ background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 16px', marginBottom: 16, fontSize: '0.85rem' }}>Saved.</div>}

      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: 6 }}>Android latest version</label>
      <input
        value={android}
        onChange={e => { setAndroid(e.target.value); setSaved(false) }}
        placeholder="1.13.0"
        style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: '0.9rem', marginBottom: 18 }}
      />

      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: 6 }}>iOS latest version</label>
      <input
        value={ios}
        onChange={e => { setIos(e.target.value); setSaved(false) }}
        placeholder="1.13.0"
        style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: '0.9rem', marginBottom: 22 }}
      />

      <button
        onClick={save}
        disabled={saving}
        style={{
          background: '#0d9488', color: '#fff', border: 'none', borderRadius: 8,
          padding: '10px 24px', fontWeight: 700, fontSize: '0.88rem', cursor: saving ? 'default' : 'pointer',
          opacity: saving ? 0.7 : 1,
        }}
      >
        {saving ? 'Saving…' : 'Save'}
      </button>
    </div>
  )
}

function AdminReferralPayoutCard({ payout: p, busy, onFulfill, onReject }) {
  const [note, setNote] = useState('')
  const [acting, setActing] = useState(null) // 'fulfill' | 'reject' | null

  const style = PAYOUT_STATUS_STYLE[p.status]

  return (
    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '14px 18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 6 }}>
        <div>
          <div style={{ fontWeight: 700, color: '#1e293b', fontSize: '1rem' }}>{p.currencySymbol}{p.payoutAmount} — {p.guardianName}</div>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{p.amount} referral{p.amount === 1 ? '' : 's'}</div>
          <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: 2 }}>{p.guardianEmail || '(no email on file)'}</div>
        </div>
        <span style={{ fontSize: '0.74rem', fontWeight: 700, borderRadius: 6, padding: '3px 10px', background: style.bg, color: style.color, textTransform: 'capitalize' }}>
          {p.status}
        </span>
      </div>
      <div style={{ fontSize: '0.76rem', color: '#94a3b8', display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: p.adminNote ? 8 : 0 }}>
        <span>Requested: {formatLastLogin(p.createdAt)}</span>
        {p.resolvedAt && <span>Resolved: {formatLastLogin(p.resolvedAt)}</span>}
      </div>
      {p.adminNote && (
        <div style={{ fontSize: '0.83rem', color: '#334155', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 12px', marginBottom: 8 }}>
          {p.adminNote}
        </div>
      )}

      {p.status === 'pending' && (
        acting ? (
          <div>
            <textarea
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder={acting === 'fulfill' ? 'Amazon gift card code / confirmation (shown to the guardian)…' : 'Reason for rejecting (shown to the guardian)…'}
              rows={2}
              style={{ width: '100%', resize: 'vertical', marginBottom: 8, padding: '8px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: '0.85rem', fontFamily: 'inherit' }}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => (acting === 'fulfill' ? onFulfill(note) : onReject(note))}
                disabled={busy}
                className="btn btn-primary"
                style={{ padding: '6px 16px', fontSize: '0.82rem' }}
              >
                {busy ? 'Saving…' : acting === 'fulfill' ? '✓ Confirm Sent' : '🚫 Confirm Reject'}
              </button>
              <button onClick={() => { setActing(null); setNote('') }} className="btn" style={{ padding: '6px 16px', fontSize: '0.82rem', background: '#f1f5f9', color: '#475569' }}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => setActing('fulfill')} style={unsuspendBtnStyle}>
              ✓ Mark Fulfilled
            </button>
            <button onClick={() => setActing('reject')} style={suspendBtnStyle}>
              🚫 Reject
            </button>
          </div>
        )
      )}
    </div>
  )
}

// ── Admin Dashboard ────────────────────────────────────────────────────────────

// ── Content-admin accounts (full-admin only) ────────────────────────────────

function ContentAdminFormModal({ admin, onSave, onClose }) {
  const isEdit = !!admin
  const [name, setName] = useState(admin?.name || '')
  const [username, setUsername] = useState(admin?.username || '')
  const [email, setEmail] = useState(admin?.email || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (isEdit) {
        await api.adminUpdateContentAdmin(admin.id, { name, username })
      } else {
        await api.adminCreateContentAdmin({ name, username, email })
      }
      onSave()
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 440, boxShadow: '0 20px 60px rgba(0,0,0,0.22)' }}>
        <div style={{ padding: '16px 22px 12px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 700, fontSize: '1rem', color: '#1e293b' }}>{isEdit ? 'Edit Content Admin' : 'New Content Admin'}</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8', lineHeight: 1 }}>✕</button>
        </div>
        <form onSubmit={handleSubmit} style={{ padding: '18px 22px' }}>
          {error && <div style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', marginBottom: 14, fontSize: '0.83rem' }}>{error}</div>}
          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>Full Name</label>
            <input value={name} onChange={e => setName(e.target.value)} style={inputStyle} required />
          </div>
          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>Username</label>
            <input value={username} onChange={e => setUsername(e.target.value)} style={inputStyle} required />
          </div>
          {!isEdit && (
            <div style={{ marginBottom: 6 }}>
              <label style={labelStyle}>Email <span style={{ fontWeight: 400, color: '#94a3b8' }}>(they'll get a link here to set their password)</span></label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} style={inputStyle} required />
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
            <button type="button" onClick={onClose} style={{ padding: '9px 20px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', color: '#64748b', fontWeight: 600, cursor: 'pointer', fontSize: '0.88rem' }}>Cancel</button>
            <button type="submit" disabled={saving} style={{ padding: '9px 22px', borderRadius: 8, border: 'none', background: '#0d9488', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.88rem', opacity: saving ? 0.7 : 1 }}>
              {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Create & Send Setup Email'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function ContentAdminsPanel() {
  const [admins, setAdmins] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [formAdmin, setFormAdmin] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    api.adminListContentAdmins().then(setAdmins).catch(err => setError(err.message)).finally(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])

  async function handleToggleSuspend(a) {
    setBusyId(a.id)
    try {
      if (a.isSuspended) await api.adminUnsuspendContentAdmin(a.id)
      else await api.adminSuspendContentAdmin(a.id)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleResend(a) {
    setBusyId(a.id)
    setMessage('')
    try {
      const res = await api.adminResendContentAdminReset(a.id)
      setMessage(res.message)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(a) {
    if (!window.confirm(`Delete content admin "${a.name}"? This removes their login entirely -- it can't be undone.`)) return
    setBusyId(a.id)
    try {
      await api.adminDeleteContentAdmin(a.id)
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <div className="loading-text">Loading content admins...</div>

  return (
    <div>
      <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginBottom: 14, maxWidth: 560 }}>
        Content admins can only manage Future-Ready &amp; Quests content -- they never see families, users, or support tickets.
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 14 }}>
        <button onClick={() => { setFormAdmin(null); setShowForm(true) }} style={{ padding: '9px 20px', borderRadius: 8, border: 'none', background: '#0d9488', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.88rem' }}>+ New Content Admin</button>
      </div>
      {error && <div className="error-msg" style={{ marginBottom: 14 }}>{error}</div>}
      {message && (
        <div style={{ background: '#f0fdfa', color: '#0d9488', border: '1px solid #99f6e4', borderRadius: 10, padding: '10px 16px', marginBottom: 16, fontSize: '0.85rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span>📧 {message}</span>
          <button onClick={() => setMessage('')} style={{ background: 'none', border: 'none', color: '#0d9488', cursor: 'pointer', fontWeight: 700 }}>✕</button>
        </div>
      )}
      {admins.length === 0 ? (
        <div className="empty-text">No content admins yet.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {admins.map(a => (
            <div key={a.id} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', opacity: a.isSuspended ? 0.6 : 1 }}>
              <div>
                <div style={{ fontWeight: 700, color: '#1e293b', fontSize: '0.92rem' }}>
                  {a.name} {a.isSuspended && <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#c2410c', background: '#fff7ed', borderRadius: 999, padding: '2px 8px', marginLeft: 6 }}>Suspended</span>}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>@{a.username} · {a.email}</div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button onClick={() => { setFormAdmin(a); setShowForm(true) }} disabled={busyId === a.id} style={editBtnStyle}>✏️ Edit</button>
                <button onClick={() => handleResend(a)} disabled={busyId === a.id} style={editBtnStyle}>📧 Resend Setup Email</button>
                <button onClick={() => handleToggleSuspend(a)} disabled={busyId === a.id} style={a.isSuspended ? editBtnStyle : suspendBtnStyle}>{a.isSuspended ? 'Unsuspend' : 'Suspend'}</button>
                <button onClick={() => handleDelete(a)} disabled={busyId === a.id} style={deleteBtnStyle}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {showForm && (
        <ContentAdminFormModal
          admin={formAdmin}
          onSave={() => { setShowForm(false); load() }}
          onClose={() => setShowForm(false)}
        />
      )}
    </div>
  )
}

export default function AdminDashboard() {
  const { user, logout } = useAuth()
  const isContentOnly = user?.adminScope === 'content'
  const [searchParams, setSearchParams] = useSearchParams()
  const view = searchParams.get('view') || (isContentOnly ? 'content' : 'families')  // 'families' | 'tickets' | 'referrals' | 'email-consent' | 'content' | 'admins'
  const setView = useCallback(next => {
    setSearchParams(next === 'families' ? {} : { view: next })
  }, [setSearchParams])
  const [families,      setFamilies]      = useState([])
  const [loading,       setLoading]       = useState(true)
  const [error,         setError]         = useState('')
  const [search,        setSearch]        = useState('')
  const [countryFilter, setCountryFilter] = useState('')
  const [cityFilter,    setCityFilter]    = useState('')
  const [signinFilter,  setSigninFilter]  = useState('')  // '' | 'google' | 'password'
  const [platformFilter, setPlatformFilter] = useState('')  // '' | 'android' | 'ios' | 'android-web' | 'ios-web' | 'web'
  const [statusFilter,  setStatusFilter]  = useState('')  // '' | 'active' | 'suspended'
  const [selected,      setSelected]      = useState(null)
  const [detail,        setDetail]        = useState({ chores: [], transactions: [], shop: { items: [], purchases: [] }, readingLog: [], learnGrow: [] })
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailTab,     setDetailTab]     = useState('chores')
  const [editTarget,    setEditTarget]    = useState(null)
  const [deleteTarget,  setDeleteTarget]  = useState(null)
  const [limitsTarget,  setLimitsTarget]  = useState(null)
  const [addKidTarget,  setAddKidTarget]  = useState(null)
  const [addCoGuardianTarget, setAddCoGuardianTarget] = useState(null)
  const [pointsTarget,  setPointsTarget]  = useState(null)
  const [messageTarget, setMessageTarget] = useState(null)
  const [suspendBusyId, setSuspendBusyId] = useState(null)
  const [tempPinBusyId, setTempPinBusyId] = useState(null)
  const [tempPinResult, setTempPinResult] = useState(null)
  const [resetPwdBusyId, setResetPwdBusyId] = useState(null)
  const [resetPwdMessage, setResetPwdMessage] = useState('')

  useEffect(() => { if (!isContentOnly) loadFamilies() }, [])

  async function loadFamilies() {
    try {
      const data = await api.adminFamilies()
      setFamilies(data)
      setLoading(false)
    } catch (err) {
      setError(err.message)
      setLoading(false)
    }
  }

  async function refreshAll(familyId) {
    const data = await api.adminFamilies()
    setFamilies(data)
    if (familyId) {
      const fresh = data.find(f => f.familyId === familyId)
      if (fresh) setSelected(fresh)
      const [chores, transactions, shop, readingLog, learnGrow] = await Promise.all([
        api.adminFamilyChores(familyId),
        api.adminFamilyTransactions(familyId),
        api.adminFamilyShop(familyId),
        api.adminFamilyReadingLog(familyId),
        api.adminFamilyLearnGrow(familyId),
      ])
      setDetail({ chores, transactions, shop, readingLog, learnGrow })
    }
  }

  async function selectFamily(family) {
    if (selected?.familyId === family.familyId) { setSelected(null); return }
    setSelected(family)
    setDetailTab('members')
    setDetailLoading(true)
    setDetail({ chores: [], transactions: [], shop: { items: [], purchases: [] }, readingLog: [], learnGrow: [] })
    try {
      const [chores, transactions, shop, readingLog, learnGrow] = await Promise.all([
        api.adminFamilyChores(family.familyId),
        api.adminFamilyTransactions(family.familyId),
        api.adminFamilyShop(family.familyId),
        api.adminFamilyReadingLog(family.familyId),
        api.adminFamilyLearnGrow(family.familyId),
      ])
      setDetail({ chores, transactions, shop, readingLog, learnGrow })
    } catch (e) {
      setDetail({ chores: [], transactions: [], shop: { items: [], purchases: [] }, readingLog: [], learnGrow: [] })
    }
    setDetailLoading(false)
  }

  function openEditUser(e, data, familyId) {
    e.stopPropagation()
    setEditTarget({ type: 'user', data, familyId, familyKids: [] })
  }

  function openEditChore(e, data, family) {
    e.stopPropagation()
    setEditTarget({ type: 'chore', data, familyId: family.familyId, familyKids: family.kids })
  }

  async function handleEditSave() {
    const familyId = editTarget?.familyId
    setEditTarget(null)
    await refreshAll(familyId)
  }

  async function handleLimitsSave() {
    const familyId = limitsTarget?.familyId
    setLimitsTarget(null)
    await refreshAll(familyId)
  }

  async function handleAddKidSave() {
    const familyId = addKidTarget?.familyId
    setAddKidTarget(null)
    await refreshAll(familyId)
  }

  async function handleAddCoGuardianSave() {
    const familyId = addCoGuardianTarget?.familyId
    setAddCoGuardianTarget(null)
    await refreshAll(familyId)
  }

  async function handlePointsSave() {
    const familyId = pointsTarget?.familyId
    setPointsTarget(null)
    await refreshAll(familyId)
  }

  function openDeleteUser(e, data, family) {
    e.stopPropagation()
    setDeleteTarget({ data, family, isPrimary: data.id === family.guardian.id })
  }

  async function handleDeleteConfirm() {
    const { data, family, isPrimary } = deleteTarget
    await api.adminDeleteUser(data.id)
    setDeleteTarget(null)
    if (isPrimary) {
      setSelected(null)
      setDetail({ chores: [], transactions: [], shop: { items: [], purchases: [] }, readingLog: [], learnGrow: [] })
      await loadFamilies()
    } else {
      await refreshAll(family.familyId)
    }
  }

  async function handleToggleSuspend(e, member, familyId) {
    e.stopPropagation()
    setSuspendBusyId(member.id)
    try {
      if (member.isSuspended) await api.adminUnsuspendUser(member.id)
      else await api.adminSuspendUser(member.id)
      await refreshAll(familyId)
    } catch (err) {
      setError(err.message)
    } finally {
      setSuspendBusyId(null)
    }
  }

  async function handleIssueTempPin(e, member, familyId) {
    e.stopPropagation()
    if (!window.confirm(`Issue a new temporary PIN for ${member.name}? Their current PIN will stop working immediately, and they'll see a "here's your temporary PIN" notice next time they open the profile picker.`)) return
    setTempPinBusyId(member.id)
    try {
      const data = await api.adminIssueTempPin(member.id)
      setTempPinResult({ member, pin: data.pin })
      await refreshAll(familyId)
    } catch (err) {
      setError(err.message)
    } finally {
      setTempPinBusyId(null)
    }
  }

  async function handleSendPasswordReset(e, member) {
    e.stopPropagation()
    if (!window.confirm(`Send a password reset link to ${member.name} (${member.email})?`)) return
    setResetPwdBusyId(member.id)
    setResetPwdMessage('')
    try {
      const data = await api.adminSendPasswordReset(member.id)
      setResetPwdMessage(data.message)
    } catch (err) {
      setError(err.message)
    } finally {
      setResetPwdBusyId(null)
    }
  }

  // Filters match either the account-created location or the most-recent-login
  // location, since existing accounts (created before location tracking) only
  // ever populate the last-login fields.
  const countryOptions = [...new Set(
    families.flatMap(f => [f.guardian.country, f.guardian.lastLoginCountry]).filter(Boolean)
  )].sort()
  const cityOptions = [...new Set(
    families
      .filter(f => !countryFilter || f.guardian.country === countryFilter || f.guardian.lastLoginCountry === countryFilter)
      .flatMap(f => [f.guardian.city, f.guardian.lastLoginCity])
      .filter(Boolean)
  )].sort()

  const filtered = families.filter(f => {
    if (countryFilter && f.guardian.country !== countryFilter && f.guardian.lastLoginCountry !== countryFilter) return false
    if (cityFilter && f.guardian.city !== cityFilter && f.guardian.lastLoginCity !== cityFilter) return false
    if (signinFilter === 'google' && !f.guardian.isGoogleAccount) return false
    if (signinFilter === 'password' && f.guardian.isGoogleAccount) return false
    if (platformFilter && f.guardian.lastLoginPlatform !== platformFilter) return false
    const anySuspended = f.guardian.isSuspended || f.coGuardian?.isSuspended || f.kids.some(k => k.isSuspended)
    if (statusFilter === 'suspended' && !anySuspended) return false
    if (statusFilter === 'active' && anySuspended) return false
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (
      f.guardian.name.toLowerCase().includes(q) ||
      f.guardian.username.toLowerCase().includes(q) ||
      (f.guardian.email || '').toLowerCase().includes(q) ||
      f.kids.some(k => k.name.toLowerCase().includes(q)) ||
      (f.coGuardian?.name || '').toLowerCase().includes(q)
    )
  })

  const totalFamilies = families.length
  const totalGuardians  = families.reduce((s, f) => s + 1 + (f.coGuardian ? 1 : 0), 0)
  const totalKids     = families.reduce((s, f) => s + f.kids.length, 0)
  const totalChores   = families.reduce((s, f) => s + Object.values(f.choreCounts).reduce((a, b) => a + b, 0), 0)

  return (
    <div style={{ minHeight: '100vh', background: '#f1f5f9', fontFamily: 'system-ui, -apple-system, sans-serif' }}>

      {/* Edit modal */}
      {editTarget && (
        <EditModal
          target={editTarget}
          familyKids={editTarget.familyKids || []}
          onSave={handleEditSave}
          onClose={() => setEditTarget(null)}
        />
      )}

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <ConfirmDeleteModal
          target={deleteTarget}
          onConfirm={handleDeleteConfirm}
          onClose={() => setDeleteTarget(null)}
        />
      )}

      {/* Temp PIN result modal */}
      {tempPinResult && (
        <TempPinResultModal
          result={tempPinResult}
          onClose={() => setTempPinResult(null)}
        />
      )}

      {/* Custom item limits modal */}
      {limitsTarget && (
        <LimitsModal
          family={limitsTarget}
          onSave={handleLimitsSave}
          onClose={() => setLimitsTarget(null)}
        />
      )}

      {/* Add child modal */}
      {addKidTarget && (
        <AddKidModal
          family={addKidTarget}
          onSave={handleAddKidSave}
          onClose={() => setAddKidTarget(null)}
        />
      )}

      {/* Add co-guardian modal */}
      {addCoGuardianTarget && (
        <AddCoGuardianModal
          family={addCoGuardianTarget}
          onSave={handleAddCoGuardianSave}
          onClose={() => setAddCoGuardianTarget(null)}
        />
      )}

      {/* Adjust points modal */}
      {pointsTarget && (
        <AdjustPointsModal
          kid={pointsTarget.kid}
          onSave={handlePointsSave}
          onClose={() => setPointsTarget(null)}
        />
      )}

      {/* Message user modal */}
      {messageTarget && (
        <MessageUserModal
          target={messageTarget}
          onClose={() => setMessageTarget(null)}
        />
      )}

      {/* Header */}
      <div style={{ background: 'linear-gradient(135deg, #0f172a, #1e293b)', padding: '14px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: '1.5rem' }}>🛡️</span>
          <div>
            <div style={{ color: '#fff', fontWeight: 700, fontSize: '1.05rem' }}>ParentShopee — Admin Panel</div>
            <div style={{ color: '#94a3b8', fontSize: '0.75rem' }}>Signed in as {user?.username}</div>
          </div>
        </div>
        <button
          onClick={logout}
          style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.18)', color: '#e2e8f0', borderRadius: 8, padding: '7px 18px', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}
        >
          Sign out
        </button>
      </div>

      <div style={{ maxWidth: 1160, margin: '0 auto', padding: '22px 16px' }}>

        {/* View tabs -- a content-scoped admin only ever gets the Content
            tab, not just hidden but genuinely absent, so there's no way to
            even attempt navigating into families/tickets/admins. */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 20, borderBottom: '1px solid #e2e8f0' }}>
          {(isContentOnly ? [
            { id: 'content', label: '📚 Content' },
          ] : [
            { id: 'families', label: '🏠 Families' },
            { id: 'tickets',  label: '🎫 Support Tickets' },
            { id: 'referrals', label: '🎁 Referral Payouts' },
            { id: 'email-consent', label: '📧 Email Consent' },
            { id: 'content',  label: '📚 Content' },
            { id: 'admins',   label: '🛡️ Admins' },
            { id: 'app-version', label: '📱 App Version' },
          ]).map(tab => (
            <button
              key={tab.id}
              onClick={() => setView(tab.id)}
              style={{
                padding: '10px 18px', border: 'none', background: 'none', cursor: 'pointer', fontWeight: 700,
                fontSize: '0.9rem', color: view === tab.id ? '#0d9488' : '#64748b',
                borderBottom: `2px solid ${view === tab.id ? '#0d9488' : 'transparent'}`, marginBottom: -1,
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {view === 'tickets' && !isContentOnly && <TicketsPanel />}

        {view === 'referrals' && !isContentOnly && <ReferralPayoutsPanel />}

        {view === 'email-consent' && !isContentOnly && <EmailConsentPanel />}

        {view === 'content' && <AdminContentPanel />}

        {view === 'admins' && !isContentOnly && <ContentAdminsPanel />}

        {view === 'app-version' && !isContentOnly && <AppVersionPanel />}

        {view === 'families' && !isContentOnly && <>

        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 22 }}>
          <StatCard icon="🏠" label="Families" value={totalFamilies} color="#0d9488" />
          <StatCard icon="👤" label="Guardians"  value={totalGuardians}  color="#0369a1" />
          <StatCard icon="🧒" label="Children" value={totalKids}     color="#059669" />
          <StatCard icon="📋" label="Chores"   value={totalChores}   color="#d97706" />
        </div>

        {/* Search + location filters */}
        <div style={{ marginBottom: 16, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search by guardian name, username, email or child name…"
            style={{ flex: '2 1 260px', padding: '10px 14px', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: '0.88rem', outline: 'none', background: '#fff', boxSizing: 'border-box' }}
          />
          <select
            value={countryFilter}
            onChange={e => { setCountryFilter(e.target.value); setCityFilter('') }}
            style={{ flex: '1 1 160px', padding: '10px 14px', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: '0.88rem', outline: 'none', background: '#fff', boxSizing: 'border-box' }}
          >
            <option value="">🌍 All countries</option>
            {countryOptions.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select
            value={cityFilter}
            onChange={e => setCityFilter(e.target.value)}
            style={{ flex: '1 1 160px', padding: '10px 14px', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: '0.88rem', outline: 'none', background: '#fff', boxSizing: 'border-box' }}
          >
            <option value="">📍 All cities</option>
            {cityOptions.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select
            value={signinFilter}
            onChange={e => setSigninFilter(e.target.value)}
            style={{ flex: '1 1 160px', padding: '10px 14px', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: '0.88rem', outline: 'none', background: '#fff', boxSizing: 'border-box' }}
          >
            <option value="">🔑 All sign-in methods</option>
            <option value="google">🔵 Google sign-in</option>
            <option value="password">🔑 Password sign-up</option>
          </select>
          <select
            value={platformFilter}
            onChange={e => setPlatformFilter(e.target.value)}
            style={{ flex: '1 1 160px', padding: '10px 14px', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: '0.88rem', outline: 'none', background: '#fff', boxSizing: 'border-box' }}
          >
            <option value="">📱 All platforms</option>
            <option value="android">🤖 Android app</option>
            <option value="ios">🍎 iOS app</option>
            <option value="android-web">📱 Android browser</option>
            <option value="ios-web">📱 iPhone/iPad browser</option>
            <option value="web">💻 Desktop browser</option>
          </select>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            style={{ flex: '1 1 160px', padding: '10px 14px', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: '0.88rem', outline: 'none', background: '#fff', boxSizing: 'border-box' }}
          >
            <option value="">🚦 All statuses</option>
            <option value="active">✅ Active (no suspensions)</option>
            <option value="suspended">🚫 Has a suspended member</option>
          </select>
          {(countryFilter || cityFilter || signinFilter || platformFilter || statusFilter) && (
            <button
              onClick={() => { setCountryFilter(''); setCityFilter(''); setSigninFilter(''); setPlatformFilter(''); setStatusFilter('') }}
              style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid #e2e8f0', background: '#f8fafc', fontSize: '0.82rem', fontWeight: 600, color: '#64748b', cursor: 'pointer' }}
            >
              ✕ Clear filters
            </button>
          )}
          <div style={{ flexBasis: '100%', fontSize: '0.72rem', color: '#94a3b8' }}>
            Location, sign-in, and platform filters match the primary guardian's own account.
          </div>
        </div>

        {error && <div style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', borderRadius: 10, padding: '10px 16px', marginBottom: 16, fontSize: '0.85rem' }}>{error}</div>}
        {resetPwdMessage && (
          <div style={{ background: '#f0fdfa', color: '#0d9488', border: '1px solid #99f6e4', borderRadius: 10, padding: '10px 16px', marginBottom: 16, fontSize: '0.85rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <span>📧 {resetPwdMessage}</span>
            <button onClick={() => setResetPwdMessage('')} style={{ background: 'none', border: 'none', color: '#0d9488', cursor: 'pointer', fontWeight: 700 }}>✕</button>
          </div>
        )}
        {loading && <div style={{ textAlign: 'center', color: '#94a3b8', padding: 48, fontSize: '0.9rem' }}>Loading families…</div>}

        {!loading && filtered.length === 0 && (
          <div style={{ textAlign: 'center', color: '#94a3b8', padding: 48, fontSize: '0.9rem' }}>
            {search || countryFilter || cityFilter || signinFilter || platformFilter || statusFilter ? 'No families match your search/filters.' : 'No families registered yet.'}
          </div>
        )}

        {/* Family rows */}
        {!loading && filtered.map(family => {
          const isSelected = selected?.familyId === family.familyId
          return (
            <div key={family.familyId} style={{ marginBottom: 12 }}>

              {/* Summary card */}
              <div
                onClick={() => selectFamily(family)}
                style={{ background: '#fff', borderRadius: isSelected ? '12px 12px 0 0' : 12, border: `1.5px solid ${isSelected ? '#0d9488' : '#e2e8f0'}`, cursor: 'pointer', padding: '16px 20px', display: 'flex', alignItems: 'flex-start', gap: 20, flexWrap: 'wrap' }}
              >
                {/* Primary guardian */}
                <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 3 }}>Primary Guardian</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, color: '#1e293b', fontSize: '0.95rem' }}>{family.guardian.name}</span>
                    {family.guardian.isGoogleAccount ? (
                      <span style={{ background: '#eff6ff', color: '#1d4ed8', borderRadius: 6, padding: '1px 8px', fontSize: '0.7rem', fontWeight: 700 }}>🔵 Google sign-in</span>
                    ) : (
                      <span style={{ background: '#f8fafc', color: '#64748b', borderRadius: 6, padding: '1px 8px', fontSize: '0.7rem', fontWeight: 700 }}>🔑 Password sign-up</span>
                    )}
                    {family.guardian.isSuspended && <span style={{ background: '#fef2f2', color: '#b91c1c', borderRadius: 6, padding: '1px 8px', fontSize: '0.7rem', fontWeight: 700 }}>🚫 Suspended</span>}
                    <button style={editBtnStyle} onClick={e => openEditUser(e, family.guardian, family.familyId)}>✏️ Edit</button>
                    <button style={family.guardian.isSuspended ? unsuspendBtnStyle : suspendBtnStyle} onClick={e => handleToggleSuspend(e, family.guardian, family.familyId)} disabled={suspendBusyId === family.guardian.id}>
                      {family.guardian.isSuspended ? '↺ Unsuspend' : '🚫 Suspend'}
                    </button>
                    <button style={deleteBtnStyle} onClick={e => openDeleteUser(e, family.guardian, family)}>🗑️ Delete</button>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>@{family.guardian.username}</div>
                  {family.guardian.email && <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>{family.guardian.email}</div>}
                  {(family.guardian.city || family.guardian.country) && (
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                      📍 Created: {[family.guardian.city, family.guardian.country].filter(Boolean).join(', ')}
                    </div>
                  )}
                  {(family.guardian.lastLoginCity || family.guardian.lastLoginCountry || family.guardian.lastLoginAt) && (
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                      🕑 Last login:{' '}
                      {[family.guardian.lastLoginCity, family.guardian.lastLoginCountry].filter(Boolean).join(', ')}
                      {formatLastLogin(family.guardian.lastLoginAt) && (
                        <> {(family.guardian.lastLoginCity || family.guardian.lastLoginCountry) ? '· ' : ''}{formatLastLogin(family.guardian.lastLoginAt)}</>
                      )}
                    </div>
                  )}
                  {platformLabel(family.guardian.lastLoginPlatform) && (
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>{platformLabel(family.guardian.lastLoginPlatform)}</div>
                  )}
                  {(family.guardian.referralCode || family.guardian.referredByName) && (
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                      {family.guardian.referralCode && (
                        <>🎁 {family.guardian.referralCode} · {family.guardian.referralCount} referral{family.guardian.referralCount === 1 ? '' : 's'}
                          {family.guardian.referralCount > family.guardian.referralCreditsRedeemed && (
                            <> (${family.guardian.referralCount - family.guardian.referralCreditsRedeemed} pending)</>
                          )}
                        </>
                      )}
                      {family.guardian.referredByName && (
                        <div>↗️ Referred by: {family.guardian.referredByName}</div>
                      )}
                    </div>
                  )}
                </div>

                {/* Co-guardian */}
                <div style={{ flex: '1 1 160px', minWidth: 0 }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 3 }}>Co-Guardian</div>
                  {family.coGuardian
                    ? <>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 600, color: '#334155', fontSize: '0.88rem' }}>{family.coGuardian.name}</span>
                          {family.coGuardian.isSuspended && <span style={{ background: '#fef2f2', color: '#b91c1c', borderRadius: 6, padding: '1px 8px', fontSize: '0.7rem', fontWeight: 700 }}>🚫</span>}
                          <button style={editBtnStyle} onClick={e => openEditUser(e, family.coGuardian, family.familyId)}>✏️ Edit</button>
                          <button style={family.coGuardian.isSuspended ? unsuspendBtnStyle : suspendBtnStyle} onClick={e => handleToggleSuspend(e, family.coGuardian, family.familyId)} disabled={suspendBusyId === family.coGuardian.id}>
                            {family.coGuardian.isSuspended ? '↺' : '🚫'}
                          </button>
                          <button style={deleteBtnStyle} onClick={e => openDeleteUser(e, family.coGuardian, family)}>🗑️</button>
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b' }}>PIN-gated profile</div>
                      </>
                    : <>
                        <div style={{ fontSize: '0.82rem', color: '#cbd5e1', marginBottom: 4 }}>—</div>
                        <button style={editBtnStyle} onClick={e => { e.stopPropagation(); setAddCoGuardianTarget(family) }}>+ Add</button>
                      </>
                  }
                </div>

                {/* Kids */}
                <div style={{ flex: '2 1 240px', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                    <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Children ({family.kids.length})</span>
                    <button style={editBtnStyle} onClick={e => { e.stopPropagation(); setAddKidTarget(family) }}>+ Add Child</button>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {family.kids.length === 0
                      ? <span style={{ fontSize: '0.82rem', color: '#cbd5e1' }}>None</span>
                      : family.kids.map(kid => (
                          <span key={kid.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: kid.isSuspended ? '#fef2f2' : '#f8fafc', border: `1px solid ${kid.isSuspended ? '#fecaca' : '#e2e8f0'}`, borderRadius: 20, padding: '4px 10px', fontSize: '0.8rem' }}>
                            {kid.avatar} <strong>{kid.name}</strong>
                            {kid.isSuspended && <span title="Suspended">🚫</span>}
                            <span style={{ color: '#0d9488', fontWeight: 700, marginLeft: 2 }}>{kid.balance} pts</span>
                            <button title="Adjust points" style={{ ...editBtnStyle, padding: '1px 6px', marginLeft: 2 }} onClick={e => { e.stopPropagation(); setPointsTarget({ kid, familyId: family.familyId }) }}>💰</button>
                            <button style={{ ...editBtnStyle, padding: '1px 6px', marginLeft: 2 }} onClick={e => openEditUser(e, kid, family.familyId)}>✏️</button>
                            <button style={{ ...(kid.isSuspended ? unsuspendBtnStyle : suspendBtnStyle), padding: '1px 6px', marginLeft: 2 }} onClick={e => handleToggleSuspend(e, kid, family.familyId)} disabled={suspendBusyId === kid.id}>
                              {kid.isSuspended ? '↺' : '🚫'}
                            </button>
                            <button style={{ ...deleteBtnStyle, padding: '1px 6px', marginLeft: 2 }} onClick={e => openDeleteUser(e, kid, family)}>🗑️</button>
                          </span>
                        ))
                    }
                  </div>
                </div>

                {/* Counts + collapse toggle */}
                <div style={{ flex: '0 0 auto', display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    {Object.entries(family.choreCounts).map(([status, count]) => (
                      count > 0 && (
                        <span key={status} style={{ background: STATUS_STYLE[status]?.bg, color: STATUS_STYLE[status]?.color, borderRadius: 8, padding: '3px 9px', fontSize: '0.74rem', fontWeight: 700 }}>
                          {count} {status}
                        </span>
                      )
                    ))}
                  </div>
                  {family.recurringCount > 0 && (
                    <span style={{ background: '#f0fdfa', color: '#0d9488', borderRadius: 8, padding: '3px 9px', fontSize: '0.74rem', fontWeight: 700 }}>
                      🔁 {family.recurringCount} recurring
                    </span>
                  )}
                  {(family.learnGrowCounts.readingPendingApproval + family.learnGrowCounts.questPendingApproval) > 0 && (
                    <span style={{ background: '#fffbeb', color: '#b45309', borderRadius: 8, padding: '3px 9px', fontSize: '0.74rem', fontWeight: 700 }}>
                      🌱 {family.learnGrowCounts.readingPendingApproval + family.learnGrowCounts.questPendingApproval} awaiting review
                    </span>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <span
                      title="Custom chores / shop items used"
                      style={{
                        background: family.choresAddedCount >= family.choresLimit || family.shopItemsAddedCount >= family.shopItemsLimit ? '#fef2f2' : '#f8fafc',
                        color: family.choresAddedCount >= family.choresLimit || family.shopItemsAddedCount >= family.shopItemsLimit ? '#b91c1c' : '#475569',
                        border: '1px solid #e2e8f0', borderRadius: 8, padding: '3px 9px', fontSize: '0.74rem', fontWeight: 700,
                      }}
                    >
                      ✨ {family.choresAddedCount}/{family.choresLimit} chores · {family.shopItemsAddedCount}/{family.shopItemsLimit} shop
                      {(family.choresLimitOverride != null || family.shopItemsLimitOverride != null) && ' (custom limit)'}
                    </span>
                    <button style={editBtnStyle} onClick={e => { e.stopPropagation(); setLimitsTarget(family) }}>
                      🔢 Limits
                    </button>
                  </div>
                  <span style={{ color: '#94a3b8', fontSize: '0.72rem', marginTop: 4 }}>{isSelected ? '▲ collapse' : '▼ expand'}</span>
                </div>
              </div>

              {/* Detail panel */}
              {isSelected && (
                <div style={{ background: '#fff', border: '1.5px solid #0d9488', borderTop: '1px solid #e2e8f0', borderRadius: '0 0 12px 12px' }}>

                  {/* Tabs */}
                  <div style={{ display: 'flex', padding: '0 20px', borderBottom: '1px solid #e2e8f0' }}>
                    {[
                      { id: 'members',      label: '👥 Members',      count: family.kids.length + 1 + (family.coGuardian ? 1 : 0) },
                      { id: 'chores',       label: '📋 Chores',       count: detail.chores.length },
                      { id: 'transactions', label: '💳 Transactions',  count: detail.transactions.length },
                      { id: 'shop',         label: '🛍️ Shop',          count: detail.shop.items.length + detail.shop.purchases.length },
                      { id: 'readinglog',   label: '📖 Reading Log',   count: detail.readingLog.length },
                      { id: 'learngrow',    label: '🌱 Learn & Grow',  count: detail.learnGrow.length },
                    ].map(tab => (
                      <button
                        key={tab.id}
                        onClick={e => { e.stopPropagation(); setDetailTab(tab.id) }}
                        style={{
                          padding: '12px 18px', border: 'none', background: 'none', cursor: 'pointer', fontWeight: 600,
                          fontSize: '0.85rem', color: detailTab === tab.id ? '#0d9488' : '#64748b',
                          borderBottom: `2px solid ${detailTab === tab.id ? '#0d9488' : 'transparent'}`, marginBottom: -1,
                        }}
                      >
                        {tab.label}
                        {!detailLoading && tab.count > 0 && (
                          <span style={{ marginLeft: 6, background: detailTab === tab.id ? '#f0fdfa' : '#f1f5f9', color: detailTab === tab.id ? '#0d9488' : '#64748b', borderRadius: 10, padding: '1px 7px', fontSize: '0.75rem' }}>
                            {tab.count}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  <div style={{ padding: '0 4px 4px' }}>
                    {detailLoading && <div style={{ textAlign: 'center', color: '#94a3b8', padding: 32, fontSize: '0.88rem' }}>Loading…</div>}

                    {/* Members tab */}
                    {detailTab === 'members' && (
                      <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {[
                          { ...family.guardian,   _label: 'Primary Guardian' },
                          ...(family.coGuardian ? [{ ...family.coGuardian, _label: 'Co-Guardian' }] : []),
                          ...family.kids.map(k => ({ ...k, _label: 'Child' })),
                        ].map(member => (
                          <div key={member.id} style={{ display: 'flex', alignItems: 'center', gap: 14, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 16px' }}>
                            <div style={{ fontSize: '1.6rem', flexShrink: 0 }}>
                              {member.avatar || (member.gender === 'female' ? '👩' : '👨')}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <span style={{ fontWeight: 700, color: '#1e293b', fontSize: '0.95rem' }}>{member.name}</span>
                                <span style={{ fontSize: '0.72rem', background: '#f1f5f9', color: '#64748b', borderRadius: 6, padding: '2px 8px', fontWeight: 600 }}>{member._label}</span>
                                {member.isSuspended && <span style={{ fontSize: '0.72rem', background: '#fef2f2', color: '#b91c1c', borderRadius: 6, padding: '2px 8px', fontWeight: 700 }}>🚫 Suspended</span>}
                              </div>
                              <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 2 }}>
                                {member._label === 'Primary Guardian' ? `@${member.username}` : 'PIN-gated profile'}
                              </div>
                              {member.email && <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>{member.email}</div>}
                              {formatLastLogin(member.createdAt) && (
                                <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>📅 Joined: {formatLastLogin(member.createdAt)}</div>
                              )}
                              {formatLastLogin(member.lastLoginAt) && (
                                <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>🕑 Last login: {formatLastLogin(member.lastLoginAt)}</div>
                              )}
                              {formatLastLogin(member.lastActiveAt) && (
                                <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>🟢 Last active: {formatLastLogin(member.lastActiveAt)}</div>
                              )}
                              {platformLabel(member.lastLoginPlatform) && (
                                <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>{platformLabel(member.lastLoginPlatform)}</div>
                              )}
                              {member.balance !== undefined && (
                                <div style={{ fontSize: '0.78rem', color: '#0d9488', fontWeight: 700, marginTop: 2 }}>{member.balance} pts</div>
                              )}
                            </div>
                            <div style={{ display: 'flex', gap: 8, flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                              <button
                                style={{ ...editBtnStyle, padding: '8px 18px', fontSize: '0.85rem' }}
                                onClick={e => openEditUser(e, member, family.familyId)}
                              >
                                ✏️ Edit
                              </button>
                              {member._label === 'Primary Guardian' && (
                                <button
                                  style={{ ...tempPinBtnStyle, padding: '8px 18px', fontSize: '0.85rem' }}
                                  onClick={e => handleSendPasswordReset(e, member)}
                                  disabled={resetPwdBusyId === member.id}
                                >
                                  📧 {resetPwdBusyId === member.id ? 'Sending…' : 'Send Password Reset'}
                                </button>
                              )}
                              <button
                                style={{ ...tempPinBtnStyle, padding: '8px 18px', fontSize: '0.85rem' }}
                                onClick={e => handleIssueTempPin(e, member, family.familyId)}
                                disabled={tempPinBusyId === member.id}
                              >
                                🔑 {tempPinBusyId === member.id ? 'Issuing…' : 'Temp PIN'}
                              </button>
                              <button
                                style={{ ...editBtnStyle, padding: '8px 18px', fontSize: '0.85rem' }}
                                onClick={e => { e.stopPropagation(); setMessageTarget(member) }}
                              >
                                ✉️ Message
                              </button>
                              <button
                                style={{ ...(member.isSuspended ? unsuspendBtnStyle : suspendBtnStyle), padding: '8px 18px', fontSize: '0.85rem' }}
                                onClick={e => handleToggleSuspend(e, member, family.familyId)}
                                disabled={suspendBusyId === member.id}
                              >
                                {member.isSuspended ? '↺ Unsuspend' : '🚫 Suspend'}
                              </button>
                              <button
                                style={{ ...deleteBtnStyle, padding: '8px 18px', fontSize: '0.85rem' }}
                                onClick={e => openDeleteUser(e, member, family)}
                              >
                                🗑️ Delete
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Chores table */}
                    {!detailLoading && detailTab === 'chores' && (
                      detail.chores.length === 0
                        ? <div style={{ textAlign: 'center', color: '#94a3b8', padding: 32 }}>No chores found.</div>
                        : <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                              <thead>
                                <tr style={{ background: '#f8fafc' }}>
                                  <Th>Chore</Th><Th>Status</Th><Th>Points</Th>
                                  <Th>Assigned to</Th><Th>Completed by</Th><Th>Due date</Th><Th></Th>
                                </tr>
                              </thead>
                              <tbody>
                                {detail.chores.map(chore => {
                                  const assignedKid  = family.kids.find(k => k.id === chore.assignedKidId)
                                  const completedKid = family.kids.find(k => k.id === chore.completedByKidId)
                                  const s = STATUS_STYLE[chore.status] || {}
                                  return (
                                    <tr key={chore.id}>
                                      <Td>
                                        <span style={{ marginRight: 5 }}>{chore.imageEmoji}</span>
                                        <span style={{ fontWeight: 600, color: '#1e293b' }}>{chore.title}</span>
                                        {chore.templateId && <span style={{ marginLeft: 6, fontSize: '0.7rem', background: '#f0fdfa', color: '#0d9488', borderRadius: 4, padding: '1px 5px', fontWeight: 700 }}>🔁</span>}
                                      </Td>
                                      <Td>
                                        <span style={{ background: s.bg, color: s.color, borderRadius: 6, padding: '2px 8px', fontWeight: 700, fontSize: '0.74rem', textTransform: 'capitalize' }}>
                                          {chore.status}
                                        </span>
                                      </Td>
                                      <Td style={{ fontWeight: 700, color: '#0d9488' }}>{chore.points}</Td>
                                      <Td>{assignedKid  ? `${assignedKid.avatar} ${assignedKid.name}`   : '—'}</Td>
                                      <Td>{completedKid ? `${completedKid.avatar} ${completedKid.name}` : '—'}</Td>
                                      <Td style={{ color: '#94a3b8', whiteSpace: 'nowrap' }}>{chore.dueDate || '—'}</Td>
                                      <Td>
                                        <button style={editBtnStyle} onClick={e => openEditChore(e, chore, family)}>✏️ Edit</button>
                                      </Td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>
                    )}

                    {/* Transactions table */}
                    {!detailLoading && detailTab === 'transactions' && (
                      detail.transactions.length === 0
                        ? <div style={{ textAlign: 'center', color: '#94a3b8', padding: 32 }}>No transactions found.</div>
                        : <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                              <thead>
                                <tr style={{ background: '#f8fafc' }}>
                                  <Th>Child</Th><Th>Type</Th><Th>Amount</Th><Th>Description</Th><Th>Date</Th>
                                </tr>
                              </thead>
                              <tbody>
                                {detail.transactions.map(t => {
                                  const c = TXN_STYLE[t.type] || { color: '#334155', symbol: '' }
                                  return (
                                    <tr key={t.id}>
                                      <Td><span style={{ marginRight: 4 }}>{t.kidAvatar}</span>{t.kidName}</Td>
                                      <Td><span style={{ color: c.color, fontWeight: 700, fontSize: '0.78rem', textTransform: 'capitalize' }}>{t.type}</span></Td>
                                      <Td style={{ fontWeight: 700, color: c.color }}>{c.symbol}{t.amount} pts</Td>
                                      <Td>{t.description}</Td>
                                      <Td style={{ color: '#94a3b8', whiteSpace: 'nowrap' }}>{t.timestamp.slice(0, 10)}</Td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>
                    )}

                    {/* Shop: items set up + purchase requests */}
                    {!detailLoading && detailTab === 'shop' && (
                      <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 24 }}>
                        <div>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                            Shop items ({detail.shop.items.length})
                          </div>
                          {detail.shop.items.length === 0 ? (
                            <div style={{ textAlign: 'center', color: '#94a3b8', padding: 20 }}>No shop items set up yet.</div>
                          ) : (
                            <div style={{ overflowX: 'auto' }}>
                              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                <thead>
                                  <tr style={{ background: '#f8fafc' }}>
                                    <Th>Item</Th><Th>Cost</Th><Th>Description</Th><Th>Added</Th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {detail.shop.items.map(item => (
                                    <tr key={item.id}>
                                      <Td>
                                        <span style={{ marginRight: 5 }}>{item.imageEmoji}</span>
                                        <span style={{ fontWeight: 600, color: '#1e293b' }}>{item.name}</span>
                                        {!item.isCustom && <span style={{ marginLeft: 6, fontSize: '0.7rem', background: '#f1f5f9', color: '#64748b', borderRadius: 4, padding: '1px 5px', fontWeight: 700 }}>sample</span>}
                                      </Td>
                                      <Td style={{ fontWeight: 700, color: '#0d9488' }}>{item.cost} pts</Td>
                                      <Td>{item.description || '—'}</Td>
                                      <Td style={{ color: '#94a3b8', whiteSpace: 'nowrap' }}>{(item.createdAt || '').slice(0, 10) || '—'}</Td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>

                        <div>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                            Purchase requests ({detail.shop.purchases.length})
                          </div>
                          {detail.shop.purchases.length === 0 ? (
                            <div style={{ textAlign: 'center', color: '#94a3b8', padding: 20 }}>No purchase requests yet -- instant (no-approval) buys show up under Transactions instead.</div>
                          ) : (
                            <div style={{ overflowX: 'auto' }}>
                              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                <thead>
                                  <tr style={{ background: '#f8fafc' }}>
                                    <Th>Child</Th><Th>Item</Th><Th>Cost</Th><Th>Status</Th><Th>Requested</Th><Th>Resolved</Th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {detail.shop.purchases.map(p => {
                                    const s = LEARN_GROW_STATUS_STYLE[p.status] || {}
                                    return (
                                      <tr key={p.id}>
                                        <Td><span style={{ marginRight: 4 }}>{p.kidAvatar}</span>{p.kidName}</Td>
                                        <Td><span style={{ marginRight: 5 }}>{p.imageEmoji}</span>{p.itemName}</Td>
                                        <Td style={{ fontWeight: 700, color: '#0d9488' }}>{p.cost} pts</Td>
                                        <Td>
                                          <span style={{ background: s.bg, color: s.color, borderRadius: 6, padding: '2px 8px', fontWeight: 700, fontSize: '0.74rem', textTransform: 'capitalize' }}>
                                            {p.status}
                                          </span>
                                        </Td>
                                        <Td style={{ color: '#94a3b8', whiteSpace: 'nowrap' }}>{(p.createdAt || '').slice(0, 10) || '—'}</Td>
                                        <Td style={{ color: '#94a3b8', whiteSpace: 'nowrap' }}>{(p.resolvedAt || '').slice(0, 10) || '—'}</Td>
                                      </tr>
                                    )
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Reading Log: per-book detail (Learn & Grow below has one merged line per book instead) */}
                    {!detailLoading && detailTab === 'readinglog' && (
                      detail.readingLog.length === 0
                        ? <div style={{ textAlign: 'center', color: '#94a3b8', padding: 32 }}>No books assigned or started yet.</div>
                        : <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                              <thead>
                                <tr style={{ background: '#f8fafc' }}>
                                  <Th>Child</Th><Th>Book</Th><Th>Status</Th><Th>Pages</Th><Th>Entries</Th><Th>Points</Th><Th>Date</Th>
                                </tr>
                              </thead>
                              <tbody>
                                {detail.readingLog.map(log => {
                                  const s = LEARN_GROW_STATUS_STYLE[log.status] || {}
                                  return (
                                    <tr key={log.id}>
                                      <Td><span style={{ marginRight: 4 }}>{log.kidAvatar}</span>{log.kidName}</Td>
                                      <Td>
                                        <span style={{ fontWeight: 600, color: '#1e293b' }}>{log.title}</span>
                                        {log.author && <span style={{ color: '#94a3b8' }}> by {log.author}</span>}
                                      </Td>
                                      <Td>
                                        <span style={{ background: s.bg, color: s.color, borderRadius: 6, padding: '2px 8px', fontWeight: 700, fontSize: '0.74rem', textTransform: 'capitalize' }}>
                                          {(log.status || '').replace('_', ' ')}
                                        </span>
                                      </Td>
                                      <Td style={{ whiteSpace: 'nowrap' }}>{log.totalPages ? `${log.pagesRead}/${log.totalPages}` : (log.pagesRead || '—')}</Td>
                                      <Td>{log.entryCount}</Td>
                                      <Td style={{ fontWeight: 700, color: '#0d9488' }}>{log.points}</Td>
                                      <Td style={{ color: '#94a3b8', whiteSpace: 'nowrap' }}>{(log.resolvedAt || log.submittedAt || log.createdAt || '').slice(0, 10) || '—'}</Td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>
                    )}

                    {/* Learn & Grow table */}
                    {!detailLoading && detailTab === 'learngrow' && (
                      detail.learnGrow.length === 0
                        ? <div style={{ textAlign: 'center', color: '#94a3b8', padding: 32 }}>No Future-Ready, Quests, or Reading Log activity yet.</div>
                        : <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                              <thead>
                                <tr style={{ background: '#f8fafc' }}>
                                  <Th>Type</Th><Th>Child</Th><Th>Title</Th><Th>Status</Th><Th>Score</Th><Th>Points</Th><Th>Date</Th>
                                </tr>
                              </thead>
                              <tbody>
                                {detail.learnGrow.map((item, i) => {
                                  const kid = family.kids.find(k => k.id === item.kidId)
                                  const typeMeta = LEARN_GROW_TYPE_META[item.type] || { label: item.type }
                                  const s = LEARN_GROW_STATUS_STYLE[item.status] || {}
                                  return (
                                    <tr key={`${item.type}-${item.kidId}-${i}`}>
                                      <Td>{typeMeta.label}</Td>
                                      <Td>{kid ? `${kid.avatar || '👤'} ${kid.name}` : item.kidName}</Td>
                                      <Td style={{ fontWeight: 600, color: '#1e293b' }}>{item.title}</Td>
                                      <Td>
                                        <span style={{ background: s.bg, color: s.color, borderRadius: 6, padding: '2px 8px', fontWeight: 700, fontSize: '0.74rem', textTransform: 'capitalize' }}>
                                          {(item.status || '').replace('_', ' ')}
                                        </span>
                                      </Td>
                                      <Td>{item.scoreLabel || '—'}</Td>
                                      <Td style={{ fontWeight: 700, color: '#0d9488' }}>{item.points ?? '—'}</Td>
                                      <Td style={{ color: '#94a3b8', whiteSpace: 'nowrap' }}>{(item.at || '').slice(0, 10) || '—'}</Td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )
        })}
        </>}
      </div>
    </div>
  )
}
