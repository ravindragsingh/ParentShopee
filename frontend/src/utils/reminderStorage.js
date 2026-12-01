// localStorage helper for a user's list of daily local-notification
// reminders -- replaces the old single on/off chore-reminder flag (this
// used to be choreReminderStorage.js) now that a user can add as many
// reminder times as they want instead of toggling one fixed time on or
// off. `who` is "kid" or "guardian" -- the same app install can have both
// a kid's and a guardian's reminders active independently (this app's
// shared-device, profile-picker model means both could be active on the
// same physical device).

const remindersKey = (userId, who) => `reminders_${who}_${userId}`

export function getReminders(userId, who) {
  try {
    const raw = localStorage.getItem(remindersKey(userId, who))
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveReminders(userId, who, reminders) {
  localStorage.setItem(remindersKey(userId, who), JSON.stringify(reminders))
}

export function addReminder(userId, who, { hour, minute }) {
  const reminder = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, hour, minute }
  saveReminders(userId, who, [...getReminders(userId, who), reminder])
  return reminder
}

export function removeReminder(userId, who, reminderId) {
  saveReminders(userId, who, getReminders(userId, who).filter(r => r.id !== reminderId))
}

// One-time: carries the old single enabled/disabled toggle over into one
// reminder in the new list, so someone who'd already turned the old
// toggle on doesn't silently lose it. The old "disabled" flag is the only
// record of that choice, and there's no way to tell "explicitly left it
// on" apart from "never touched it" -- this treats both the same, which
// matches the old UI (its checkbox defaulted to checked either way).
// Checking for the new list key's mere presence (even as "[]") is what
// makes this run only once -- everything after this call is a real,
// explicit add/remove the user made, never migrated again.
export function migrateLegacyReminder(userId, who, defaultHour, defaultMinute) {
  if (localStorage.getItem(remindersKey(userId, who)) !== null) return
  const legacyDisabled = localStorage.getItem(`choreReminderDisabled_${who}_${userId}`) === '1'
  saveReminders(userId, who, legacyDisabled ? [] : [{ id: 'legacy', hour: defaultHour, minute: defaultMinute }])
}
