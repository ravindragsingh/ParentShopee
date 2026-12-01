import { useEffect, useState } from 'react'
import { isLocalNotificationsAvailable, scheduleReminder, cancelReminder } from '../utils/localNotifications.js'
import { getReminders, addReminder, removeReminder, migrateLegacyReminder } from '../utils/reminderStorage.js'

function formatTime(hour, minute) {
  const d = new Date()
  d.setHours(hour, minute, 0, 0)
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

// Shared by Settings.jsx (kid) and GuardianDashboard.jsx (guardian) -- same
// "add as many daily reminder times as you want" card, just a different
// fixed title/body per role (see ReminderSettings's callers) and `who`
// scoping which profile's reminders these are (see utils/reminderStorage.js
// for why both can exist at once on one shared device).
export default function ReminderSettings({ userId, who, title, body, defaultHour, defaultMinute }) {
  const [reminders, setReminders] = useState(() => {
    migrateLegacyReminder(userId, who, defaultHour, defaultMinute)
    return getReminders(userId, who)
  })
  const [newTime, setNewTime] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // A reminder carried over by migrateLegacyReminder (or one that's simply
  // already in the list from an earlier session) only has a localStorage
  // entry, never actually (re)scheduled under this component's current
  // per-reminder notification ids -- this makes sure what's listed here is
  // always backed by a real OS-level schedule, self-healing on every visit
  // to this screen rather than just once at add time.
  useEffect(() => {
    reminders.forEach(r => { scheduleReminder(userId, who, r.id, { title, body, hour: r.hour, minute: r.minute }) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleAdd() {
    if (!newTime) return
    const [hourStr, minuteStr] = newTime.split(':')
    const hour = Number(hourStr)
    const minute = Number(minuteStr)
    setBusy(true)
    setError('')
    const reminder = addReminder(userId, who, { hour, minute })
    const ok = await scheduleReminder(userId, who, reminder.id, { title, body, hour, minute })
    if (!ok) {
      removeReminder(userId, who, reminder.id)
      setError("Notifications are blocked — enable them in your phone's Settings app.")
      setBusy(false)
      return
    }
    setReminders(getReminders(userId, who))
    setNewTime('')
    setBusy(false)
  }

  async function handleRemove(reminderId) {
    setBusy(true)
    await cancelReminder(userId, who, reminderId)
    removeReminder(userId, who, reminderId)
    setReminders(getReminders(userId, who))
    setBusy(false)
  }

  if (!isLocalNotificationsAvailable()) return null

  return (
    <div className="form-card" style={{ marginBottom: 16 }}>
      <div className="form-title">🔔 Reminders</div>
      <p style={{ fontSize: '0.82rem', color: '#64748b', marginTop: -4, marginBottom: 10 }}>
        Get a daily nudge at whatever times work for you — add as many as you'd like.
      </p>
      {error && <div className="error-msg" style={{ marginBottom: 10 }}>{error}</div>}
      {reminders.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
          {reminders.map(r => (
            <div
              key={r.id}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '8px 12px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8,
              }}
            >
              <span style={{ fontWeight: 700, fontSize: '0.9rem', color: '#1e293b' }}>{formatTime(r.hour, r.minute)}</span>
              <button
                type="button"
                onClick={() => handleRemove(r.id)}
                disabled={busy}
                style={{ background: 'none', border: 'none', color: '#dc2626', fontSize: '0.8rem', fontWeight: 600, cursor: busy ? 'default' : 'pointer' }}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          type="time"
          value={newTime}
          onChange={e => setNewTime(e.target.value)}
          style={{ flex: 1, padding: '8px 10px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: '0.88rem', boxSizing: 'border-box' }}
        />
        <button
          type="button"
          onClick={handleAdd}
          disabled={busy || !newTime}
          className="btn btn-sm"
          style={{ background: '#0d9488', color: '#fff' }}
        >
          + Add
        </button>
      </div>
    </div>
  )
}
