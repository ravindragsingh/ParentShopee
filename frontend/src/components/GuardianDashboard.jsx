import { useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { api } from '../api.js'
import { GuardianChoreCard, EmojiPicker, KID_AVATARS } from './ChoreCard.jsx'
import { DailyChoresCard, SectionTile } from './DailyChoresCard.jsx'
import { GuardianShopItem } from './ShopItem.jsx'
import { KidWalletModal } from './WalletView.jsx'
import MessagesTab from './Messages.jsx'
import { HelpTab } from './Help.jsx'
import { checkFields } from '../utils/wordFilter.js'
import { checkPinComplexity, PIN_REQUIREMENTS_HINT } from '../utils/pinValidator.js'
import { checkPasswordComplexity, PASSWORD_REQUIREMENTS_HINT } from '../utils/passwordValidator.js'
import ContactUs from './ContactUs.jsx'
import ReferralsTab from './ReferralsTab.jsx'
import AppNavbar from './AppNavbar.jsx'
import BottomNav from './BottomNav.jsx'
import PasswordField from './PasswordField.jsx'
import NewBadge from './NewBadge.jsx'
import { areTipsDisabled, setTipsEnabled } from './TipOfTheDayModal.jsx'
import { auth } from '../firebase.js'
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, updatePassword } from 'firebase/auth'
import { friendlyFirebaseError } from './Login.jsx'
import GuardianLearnGrowTab from '../learn/GuardianLearnGrowTab.jsx'
import { useTour } from '../tour/TourContext.jsx'
import { isTourDisabled, setTourEnabled } from '../tour/tourStorage.js'
import { isChoreReminderDisabled, setChoreReminderEnabled } from '../utils/choreReminderStorage.js'
import { isLocalNotificationsAvailable, scheduleChoreReminder, cancelChoreReminder } from '../utils/localNotifications.js'

// ─── Sample chore templates ──────────────────────────────────────────────────

// `id` must exactly match the corresponding entry's id in
// backend/sample_items.py's SAMPLE_CHORES -- it's what the backend records
// on the created chore (DBChore.sample_id) to permanently mark it as picked
// from this list, regardless of how the title is edited afterward. Adding a
// new suggestion here needs a matching id added there too.
const SAMPLE_CHORES = [
  // ── Age 8 & under ──────────────────────────────────────────────────────────
  { id: 'clean-up-your-toys',          title: 'Clean up your toys',        points:  4, imageEmoji: '🧸', description: 'Put all toys back in their proper place.' },
  { id: 'put-dirty-clothes-in-hamper', title: 'Put dirty clothes in hamper',points: 3, imageEmoji: '👕', description: 'Collect all dirty clothes and put them in the laundry basket.' },
  { id: 'pack-your-school-bag',        title: 'Pack your school bag',       points:  3, imageEmoji: '🎒', description: 'Pack your bag the night before with everything you need.' },
  { id: 'put-shoes-away',              title: 'Put shoes away',             points:  2, imageEmoji: '👟', description: 'Put your shoes neatly on the shoe rack.' },
  { id: 'clear-your-plate-after-eating',title: 'Clear your plate after eating',points: 3, imageEmoji: '🍽️', description: 'Take your plate, cup, and cutlery to the kitchen sink.' },
  { id: 'feed-the-pet',                title: 'Feed the pet',               points:  5, imageEmoji: '🐕', description: 'Fill the food and water bowl for the family pet.' },
  { id: 'water-the-plants',            title: 'Water the plants',           points:  5, imageEmoji: '🌿', description: 'Water the indoor plants with a small watering can.' },
  { id: 'make-your-bed',               title: 'Make your bed',              points:  4, imageEmoji: '🛏️', description: 'Straighten your sheets, fluff your pillow, and tidy your bedroom.' },
  { id: 'tidy-your-bedroom',           title: 'Tidy your bedroom',          points:  5, imageEmoji: '🏠', description: 'Put things away, pick up off the floor, and make it neat.' },
  { id: 'sort-the-recycling',          title: 'Sort the recycling',         points:  5, imageEmoji: '♻️', description: 'Sort paper, plastic, and cans into the correct recycling bins.' },
  { id: 'dust-the-furniture',          title: 'Dust the furniture',         points:  5, imageEmoji: '🪣', description: 'Use a cloth to dust the shelves and tables in your room.' },
  { id: 'help-carry-groceries',        title: 'Help carry groceries',       points:  4, imageEmoji: '🛍️', description: 'Help carry grocery bags from the car to the kitchen.' },
  { id: 'set-the-dinner-table',        title: 'Set the dinner table',       points:  4, imageEmoji: '🥄', description: 'Lay out plates, cutlery, and glasses for everyone.' },
  { id: 'wipe-down-the-bathroom-sink', title: 'Wipe down the bathroom sink',points: 4, imageEmoji: '🪥', description: 'Wipe the sink and tap clean with a cloth after use.' },
  { id: 'empty-small-bins',            title: 'Empty small bins',           points:  3, imageEmoji: '🗑️', description: 'Empty the small bedroom and bathroom bins into the main bin.' },
  { id: 'put-books-back-on-shelf',     title: 'Put books back on shelf',    points:  3, imageEmoji: '📚', description: 'Put all books and magazines neatly back on the bookshelf.' },
  // ── General household ───────────────────────────────────────────────────────
  { id: 'wash-the-dishes',             title: 'Wash the dishes',            points: 10, imageEmoji: '🍳', description: 'Wash and dry all dishes after dinner.' },
  { id: 'take-out-the-trash',          title: 'Take out the trash',         points:  5, imageEmoji: '🚮', description: 'Take all trash bags out to the bin.' },
  { id: 'fold-the-laundry',            title: 'Fold the laundry',           points: 12, imageEmoji: '🧺', description: 'Fold clean clothes from the dryer and put them away.' },
  { id: 'sweep-the-floor',             title: 'Sweep the floor',            points:  8, imageEmoji: '🧹', description: 'Sweep the floors in all rooms.' },
  { id: 'vacuum-the-living-room',      title: 'Vacuum the living room',     points: 15, imageEmoji: '🛋️', description: 'Vacuum carpets and clean under furniture.' },
  { id: 'clean-the-bathroom',          title: 'Clean the bathroom',         points: 20, imageEmoji: '🚽', description: 'Scrub the sink, toilet, and wipe down surfaces.' },
  { id: 'wash-the-car',                title: 'Wash the car',               points: 20, imageEmoji: '🚗', description: 'Rinse, soap, and dry the family car.' },
  { id: 'mop-the-floor',               title: 'Mop the floor',              points: 15, imageEmoji: '🪣', description: 'Mop the kitchen and hallway floors after sweeping.' },
  { id: 'empty-the-dishwasher',        title: 'Empty the dishwasher',       points:  6, imageEmoji: '🫙', description: 'Unpack and put away all clean dishes.' },
  { id: 'wipe-kitchen-surfaces',       title: 'Wipe kitchen surfaces',      points:  7, imageEmoji: '🧼', description: 'Clean all kitchen surfaces with a damp cloth.' },
  { id: 'tidy-the-living-room',        title: 'Tidy the living room',       points: 10, imageEmoji: '📦', description: 'Put things away and straighten up the room.' },
  { id: 'sweep-the-porch',             title: 'Sweep the porch',            points:  8, imageEmoji: '🏡', description: 'Sweep leaves and dirt off the front porch.' },
]

// ─── Chores Tab ─────────────────────────────────────────────────────────────

function ChoresTab({ kids }) {
  const [chores, setChores] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [limits, setLimits] = useState(null)

  const loadLimits = useCallback(async () => {
    try {
      const data = await api.getLimits()
      setLimits(data)
    } catch (e) {}
  }, [])

  useEffect(() => { loadLimits() }, [loadLimits])
  const choresAtLimit = limits && limits.choresUsed >= limits.choresLimit

  // Recurring templates list — created via the recurring toggle in the quick-add form
  const [recurringTemplates, setRecurringTemplates] = useState([])

  const loadRecurring = useCallback(async () => {
    try {
      const data = await api.getRecurring()
      setRecurringTemplates(Array.isArray(data) ? data : [])
    } catch (e) {}
  }, [])

  useEffect(() => { loadRecurring() }, [loadRecurring])

  const loadChores = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.getChores()
      setChores(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  // Any chore mutation (delete, rename, repeat, approve/reject) can change how
  // many custom slots are in use, so the "X/Y custom used" badge needs the
  // same refresh the chore list itself gets -- not just on create, which is
  // the only place this used to fire.
  const refreshChores = useCallback(async () => {
    await Promise.all([loadChores(), loadLimits()])
  }, [loadChores, loadLimits])

  useEffect(() => { loadChores() }, [loadChores])

  // Kid filter
  const [filterKidId, setFilterKidId] = useState('')

  // Recurring section expand state
  const [recurringExpanded, setRecurringExpanded] = useState(false)

  // Open Chores card expand state
  const [openChoresExpanded, setOpenChoresExpanded] = useState(false)
  const [showQuickAdd, setShowQuickAdd] = useState(false)
  const [completeExpanded, setCompleteExpanded] = useState(false)
  const [expiredExpanded, setExpiredExpanded] = useState(false)

  // Open Chores inline quick-add (mirrors the Daily Chores quick-add form)
  const [quickTitle, setQuickTitle] = useState('')
  const [quickEmoji, setQuickEmoji] = useState('📋')
  const [quickPoints, setQuickPoints] = useState('5')
  // Which SAMPLE_CHORES entry (if any) is currently backing the title field --
  // cleared the moment the guardian types into the title themselves, since
  // that means whatever gets created is their own custom chore, not the pick.
  const [quickSampleId, setQuickSampleId] = useState(null)
  const [quickKidIds, setQuickKidIds] = useState([])   // empty = any kid can claim it
  const [quickDueDate, setQuickDueDate] = useState('')
  const [quickError, setQuickError] = useState('')
  const [quickAdding, setQuickAdding] = useState(false)

  // Recurring toggle — the backend only supports a single assignedKidId per
  // template (unlike one-time chores, which can be created for several kids
  // at once), so kid selection collapses to single-select while this is on.
  const [quickRecurring, setQuickRecurring] = useState(false)
  const [quickRecurrenceType, setQuickRecurrenceType] = useState('daily')
  const [quickRecurrenceDays, setQuickRecurrenceDays] = useState([])
  const [quickRecurrenceDom, setQuickRecurrenceDom] = useState('')

  function toggleQuickKid(kidId) {
    if (quickRecurring) {
      setQuickKidIds(ids => ids[0] === kidId ? [] : [kidId])
      return
    }
    setQuickKidIds(ids => ids.includes(kidId) ? ids.filter(i => i !== kidId) : [...ids, kidId])
  }

  function toggleQuickRecurrenceDay(day) {
    setQuickRecurrenceDays(days => days.includes(day) ? days.filter(d => d !== day) : [...days, day])
  }

  async function handleQuickAdd(e) {
    e.preventDefault()
    if (kids.length === 0) { setQuickError('Please add a child first before creating chores.'); return }
    if (!quickTitle.trim()) { setQuickError('Title is required.'); return }
    const wordCheck = checkFields(quickTitle)
    if (!wordCheck.ok) { setQuickError(wordCheck.message); return }
    if (quickRecurring && quickRecurrenceType === 'weekly' && quickRecurrenceDays.length === 0) {
      setQuickError('Select at least one day for weekly recurrence.'); return
    }
    if (quickRecurring && quickRecurrenceType === 'monthly' && !quickRecurrenceDom) {
      setQuickError('Specify a day of month for monthly recurrence.'); return
    }
    setQuickAdding(true)
    setQuickError('')
    try {
      if (quickRecurring) {
        await api.createRecurring({
          title: quickTitle.trim(),
          description: '',
          points: Number(quickPoints) || 0,
          imageEmoji: quickEmoji || '📋',
          assignedKidId: quickKidIds[0] || null,
          recurrenceType: quickRecurrenceType,
          recurrenceDays: quickRecurrenceType === 'weekly' ? quickRecurrenceDays : [],
          recurrenceDom: quickRecurrenceType === 'monthly' ? Number(quickRecurrenceDom) : null,
          sampleId: quickSampleId,
        })
        loadRecurring()
      } else {
        await api.createChore({
          title: quickTitle.trim(),
          description: '',
          points: Number(quickPoints) || 0,
          assignedKidIds: quickKidIds,
          dueDate: quickDueDate || null,
          imageEmoji: quickEmoji || '📋',
          sampleId: quickSampleId,
        })
      }
      setQuickTitle(''); setQuickEmoji('📋'); setQuickPoints('5'); setQuickKidIds([]); setQuickDueDate(''); setQuickSampleId(null)
      setQuickRecurring(false); setQuickRecurrenceType('daily'); setQuickRecurrenceDays([]); setQuickRecurrenceDom('')
      refreshChores()
    } catch (err) {
      setQuickError(err.message)
    } finally {
      setQuickAdding(false)
    }
  }

  function filterByKid(list) {
    if (!filterKidId) return list
    return list.filter(c =>
      c.assignedKidId === filterKidId ||
      c.completedByKidId === filterKidId
    )
  }

  const open     = filterByKid(chores.filter(c => c.status === 'open'))
  const pending  = filterByKid(chores.filter(c => c.status === 'pending'))
  const complete = filterByKid(chores.filter(c => c.status === 'complete'))
  const expired  = filterByKid(chores.filter(c => c.status === 'expired'))

  return (
    <div>
      {/* Kid filter strip — only shown when there are 2+ kids */}
      {kids.length > 1 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          <button
            onClick={() => setFilterKidId('')}
            style={{
              padding: '5px 14px', borderRadius: 20, fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
              border: `1.5px solid ${!filterKidId ? '#0d9488' : '#e2e8f0'}`,
              background: !filterKidId ? '#f0fdfa' : '#fff',
              color: !filterKidId ? '#0d9488' : '#64748b',
              transition: 'all 0.15s',
            }}
          >
            All kids
          </button>
          {kids.map(kid => (
            <button
              key={kid.id}
              onClick={() => setFilterKidId(kid.id === filterKidId ? '' : kid.id)}
              style={{
                padding: '5px 14px', borderRadius: 20, fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
                border: `1.5px solid ${filterKidId === kid.id ? '#0d9488' : '#e2e8f0'}`,
                background: filterKidId === kid.id ? '#f0fdfa' : '#fff',
                color: filterKidId === kid.id ? '#0d9488' : '#64748b',
                transition: 'all 0.15s',
              }}
            >
              {kid.avatar} {kid.name}
            </button>
          ))}
        </div>
      )}

      {loading && <div className="loading-text">Loading chores...</div>}
      {error && <div className="error-msg">{error}</div>}

      {!loading && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
          {/* Daily Chores — one tile per child */}
          {(filterKidId ? kids.filter(k => k.id === filterKidId) : kids).map(kid => (
            <DailyChoresCard key={kid.id} kid={kid} isGuardian />
          ))}

          {/* Open Chores — includes chores awaiting approval inline, styled like Daily Chores */}
          <SectionTile
            icon="✨"
            iconColor="#0d9488"
            title="Add non daily chores"
            badges={[
              <span key="total" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0d9488', background: '#ccfbf1', borderRadius: 999, padding: '2px 9px' }}>
                {open.length + pending.length} total
              </span>,
              pending.length > 0 && (
                <span key="pending" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#c2410c', background: '#fed7aa', borderRadius: 999, padding: '2px 9px' }}>
                  ⏳ {pending.length} awaiting approval
                </span>
              ),
            ].filter(Boolean)}
            expanded={openChoresExpanded}
            onToggle={() => setOpenChoresExpanded(v => !v)}
            headerExtra={(
              <button
                type="button" className="btn btn-outline btn-sm" data-tour="chores-add-button"
                onClick={() => {
                  setShowQuickAdd(v => {
                    const next = !v
                    if (next) setOpenChoresExpanded(true)
                    return next
                  })
                }}
              >
                {showQuickAdd ? 'Close' : '+ Add Chore'}
              </button>
            )}
          >
            <div>
              {showQuickAdd && (
                <div style={{ marginBottom: 16, borderBottom: '1px dashed #cbd5e1', paddingBottom: 14 }}>
                  {limits && (
                    <div style={{ marginBottom: 10 }}>
                      <span style={{
                        fontSize: '0.72rem', fontWeight: 700, padding: '2px 8px', borderRadius: 999,
                        background: choresAtLimit ? '#fee2e2' : '#f0fdfa',
                        color: choresAtLimit ? '#dc2626' : '#0d9488',
                      }}>
                        {limits.choresUsed}/{limits.choresLimit} custom used
                      </span>
                    </div>
                  )}
                  <form onSubmit={handleQuickAdd} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    {quickError && <div className="error-msg" style={{ flexBasis: '100%' }}>{quickError}</div>}
                    <div className="form-group" style={{ flex: '100%' }}>
                      <label>Start from a template <span style={{ fontWeight: 400, color: '#94a3b8', fontSize: '0.8rem' }}>(optional)</span></label>
                      <select
                        value=""
                        onChange={e => {
                          const s = SAMPLE_CHORES.find(c => c.id === e.target.value)
                          if (s) { setQuickTitle(s.title); setQuickEmoji(s.imageEmoji); setQuickPoints(String(s.points)); setQuickSampleId(s.id) }
                        }}
                      >
                        <option value="">— Pick a sample chore to pre-fill the form —</option>
                        {SAMPLE_CHORES.map(s => (
                          <option key={s.id} value={s.id}>{s.imageEmoji} {s.title} ({s.points} pts)</option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group" style={{ flex: '2 1 160px' }}>
                      <label>Chore title</label>
                      <input value={quickTitle} onChange={e => { setQuickTitle(e.target.value); setQuickSampleId(null) }} placeholder="e.g. Wash the dishes" />
                    </div>
                    <div className="form-group" style={{ flex: '0 0 64px' }}>
                      <label>Emoji</label>
                      <input value={quickEmoji} onChange={e => setQuickEmoji(e.target.value)} style={{ textAlign: 'center' }} />
                    </div>
                    <div className="form-group" style={{ flex: '0 0 72px' }}>
                      <label>Points</label>
                      <input type="number" min="0" value={quickPoints} onChange={e => setQuickPoints(e.target.value)} />
                    </div>
                    {!quickRecurring && (
                      <div className="form-group" style={{ flex: '0 0 160px' }}>
                        <label>Due date <span style={{ fontWeight: 400, color: '#94a3b8', fontSize: '0.78rem' }}>(optional)</span></label>
                        <input type="date" value={quickDueDate} onChange={e => setQuickDueDate(e.target.value)} />
                      </div>
                    )}
                    <div className="form-group" style={{ flex: '100%' }} data-tour="chores-recurring-checkbox">
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={quickRecurring}
                          onChange={e => setQuickRecurring(e.target.checked)}
                          style={{ width: 'auto' }}
                        />
                        🔁 Make this a recurring chore
                      </label>
                    </div>
                    {quickRecurring && (
                      <div className="form-group" style={{ flex: '100%' }}>
                        <label>Repeats</label>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                          {['daily', 'weekly', 'monthly'].map(freq => (
                            <button
                              key={freq}
                              type="button"
                              onClick={() => setQuickRecurrenceType(freq)}
                              style={{
                                padding: '5px 14px', borderRadius: 20, fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer', textTransform: 'capitalize',
                                border: `1.5px solid ${quickRecurrenceType === freq ? '#0d9488' : '#e2e8f0'}`,
                                background: quickRecurrenceType === freq ? '#f0fdfa' : '#fff',
                                color: quickRecurrenceType === freq ? '#0d9488' : '#64748b',
                              }}
                            >
                              {freq}
                            </button>
                          ))}
                        </div>
                        {quickRecurrenceType === 'weekly' && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, i) => (
                              <button
                                key={label}
                                type="button"
                                onClick={() => toggleQuickRecurrenceDay(i)}
                                style={{
                                  padding: '5px 12px', borderRadius: 20, fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
                                  border: `1.5px solid ${quickRecurrenceDays.includes(i) ? '#0d9488' : '#e2e8f0'}`,
                                  background: quickRecurrenceDays.includes(i) ? '#f0fdfa' : '#fff',
                                  color: quickRecurrenceDays.includes(i) ? '#0d9488' : '#64748b',
                                }}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        )}
                        {quickRecurrenceType === 'monthly' && (
                          <input
                            type="number" min="1" max="31" style={{ maxWidth: 100 }}
                            placeholder="Day of month"
                            value={quickRecurrenceDom}
                            onChange={e => setQuickRecurrenceDom(e.target.value)}
                          />
                        )}
                      </div>
                    )}
                    <div className="form-group" style={{ flex: '100%' }}>
                      <label>
                        Assign to
                        <span style={{ fontWeight: 400, color: '#94a3b8', fontSize: '0.78rem' }}>
                          {' '}{quickRecurring
                            ? '(leave unselected for "any kid")'
                            : '(leave unselected for "any kid" · pick more than one to create it for each of them)'}
                        </span>
                      </label>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {kids.map(k => (
                          <button
                            key={k.id}
                            type="button"
                            onClick={() => toggleQuickKid(k.id)}
                            style={{
                              padding: '5px 14px', borderRadius: 20, fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
                              border: `1.5px solid ${quickKidIds.includes(k.id) ? '#0d9488' : '#e2e8f0'}`,
                              background: quickKidIds.includes(k.id) ? '#f0fdfa' : '#fff',
                              color: quickKidIds.includes(k.id) ? '#0d9488' : '#64748b',
                            }}
                          >
                            {k.avatar} {k.name}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button type="submit" className="btn btn-green btn-sm" disabled={quickAdding || kids.length === 0}>
                      {quickAdding ? 'Adding...' : quickRecurring ? '🔁 Add Recurring Chore' : '+ Add'}
                    </button>
                  </form>
                </div>
              )}

              {(open.length + pending.length) === 0 ? (
                <div className="empty-text">No open chores.</div>
              ) : (
                <div className="chore-grid">
                  {[...pending, ...open].map(chore => (
                    <GuardianChoreCard key={chore.id} chore={chore} kids={kids} onRefresh={refreshChores} />
                  ))}
                </div>
              )}
            </div>
          </SectionTile>

          {/* Complete / Expired */}
          <SectionTile
            icon="🏆"
            iconColor="#10b981"
            title="Complete"
            badges={[<span key="count" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#047857', background: '#d1fae5', borderRadius: 999, padding: '2px 9px' }}>{complete.length}</span>]}
            expanded={completeExpanded}
            onToggle={() => setCompleteExpanded(v => !v)}
          >
            {complete.length === 0 ? (
              <div className="empty-text">No completed chores yet.</div>
            ) : (
              <div className="chore-grid">
                {complete.map(chore => <GuardianChoreCard key={chore.id} chore={chore} kids={kids} onRefresh={refreshChores} />)}
              </div>
            )}
          </SectionTile>

          <SectionTile
            icon="⌛"
            iconColor="#94a3b8"
            title="Expired"
            badges={[<span key="count" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', background: '#f1f5f9', borderRadius: 999, padding: '2px 9px' }}>{expired.length}</span>]}
            expanded={expiredExpanded}
            onToggle={() => setExpiredExpanded(v => !v)}
          >
            {expired.length === 0 ? (
              <div className="empty-text">No expired chores.</div>
            ) : (
              <div className="chore-grid">
                {expired.map(chore => <GuardianChoreCard key={chore.id} chore={chore} kids={kids} onRefresh={refreshChores} />)}
              </div>
            )}
          </SectionTile>
        </div>
      )}

      {/* Recurring templates */}
      {recurringTemplates.length > 0 && (
        <div style={{ marginTop: 24, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '14px 16px' }}>
          <div
            role="button"
            onClick={() => setRecurringExpanded(v => !v)}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', userSelect: 'none', marginBottom: recurringExpanded ? 10 : 0 }}
          >
            <span style={{ fontWeight: 700, color: '#334155', fontSize: '0.9rem' }}>
              🔁 Active Recurring Chores
              <span style={{ marginLeft: 6, fontSize: '0.8rem', color: '#94a3b8', fontWeight: 400 }}>({recurringTemplates.length})</span>
            </span>
            <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{recurringExpanded ? '▲' : '▼'}</span>
          </div>
          {recurringExpanded && recurringTemplates.map(t => {
            const DAY_LABELS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
            const scheduleText = t.recurrenceType === 'daily'
              ? 'Every day'
              : t.recurrenceType === 'weekly'
              ? `Every ${t.recurrenceDays.map(d => DAY_LABELS[d]).join(', ')}`
              : `Monthly on day ${t.recurrenceDom}`
            const assignedKid = kids.find(k => k.id === t.assignedKidId)
            return (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ fontSize: '1.3rem', flexShrink: 0 }}>{t.imageEmoji}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.875rem', color: '#1e293b', display: 'flex', alignItems: 'center', gap: 6 }}>
                    {t.title}
                    {t.isCustom && <span title="Counts toward your family's custom chore limit" style={{ fontSize: '0.68rem', background: '#eef2ff', color: '#4338ca', borderRadius: 6, padding: '1px 7px', fontWeight: 700 }}>✨ Custom</span>}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    {scheduleText} · {t.points} pts
                    {assignedKid && <> · {assignedKid.avatar} {assignedKid.name}</>}
                  </div>
                </div>
                <button
                  className="btn btn-red btn-sm"
                  onClick={async () => {
                    if (!window.confirm(`Stop "${t.title}" recurring? Future open instances will be removed.`)) return
                    try {
                      await api.deleteRecurring(t.id)
                      loadRecurring()
                      loadChores()
                    } catch (err) { alert(err.message) }
                  }}
                >
                  Stop
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── Sample shop item templates ───────────────────────────────────────────────

const SAMPLE_SHOP_ITEMS = [
  // ── Screen & tech ──────────────────────────────────────────────────────────
  { name: 'Extra Screen Time (30 min)',  cost: 10, imageEmoji: '📱', description: 'Get 30 extra minutes of screen time today.' },
  { name: 'Extra Screen Time (1 hour)', cost: 18, imageEmoji: '💻', description: 'Get 1 hour of extra screen time today.' },
  { name: 'Video Game Session',          cost: 15, imageEmoji: '🎮', description: 'Play video games for an extra session.' },
  { name: 'Download a New App or Game', cost: 25, imageEmoji: '📲', description: 'Choose one new app or game to download.' },
  { name: 'YouTube / Streaming Hour',   cost: 12, imageEmoji: '▶️', description: 'Watch one hour of YouTube or streaming.' },
  // ── Food & treats ──────────────────────────────────────────────────────────
  { name: 'Choose Dinner Tonight',       cost: 25, imageEmoji: '🍕', description: 'Pick what the whole family eats for dinner.' },
  { name: 'Dessert of Your Choice',      cost: 10, imageEmoji: '🍦', description: 'Pick any dessert after dinner.' },
  { name: 'Ice Cream Trip',              cost: 20, imageEmoji: '🍧', description: 'A trip to the ice cream shop to pick your flavour.' },
  { name: 'Skip Vegetables at Dinner',  cost: 15, imageEmoji: '🥦', description: 'One free pass to skip vegetables at a meal.' },
  { name: 'Breakfast in Bed',            cost: 20, imageEmoji: '🥞', description: 'Wake up to breakfast brought to your room.' },
  // ── Bedtime & routine ──────────────────────────────────────────────────────
  { name: 'Stay Up 30 Minutes Later',   cost: 12, imageEmoji: '🌙', description: 'Extend bedtime by 30 minutes on any night.' },
  { name: 'Stay Up 1 Hour Later',        cost: 20, imageEmoji: '⭐', description: 'Extend bedtime by one hour on a weekend.' },
  { name: 'Skip One Chore (one-time)',   cost: 20, imageEmoji: '🙈', description: 'Get out of one chore free — one time only!' },
  // ── Fun & activities ───────────────────────────────────────────────────────
  { name: 'Movie Night Pick',            cost: 15, imageEmoji: '🎬', description: 'Choose the movie for family movie night.' },
  { name: 'Friend Can Come Over',        cost: 25, imageEmoji: '👫', description: 'Invite a friend over for a playdate.' },
  { name: 'Sleepover with a Friend',     cost: 40, imageEmoji: '🛌', description: 'Have a friend sleep over on a weekend.' },
  { name: 'Trip to the Park',            cost: 15, imageEmoji: '🌳', description: 'A special trip to your favourite park or playground.' },
  { name: 'Bowling / Mini Golf Trip',    cost: 50, imageEmoji: '🎳', description: 'A fun outing to bowling or mini golf.' },
  { name: 'Choose Weekend Activity',     cost: 30, imageEmoji: '🏄', description: 'Pick the family activity for one weekend.' },
  // ── Rewards & extras ───────────────────────────────────────────────────────
  { name: 'New Book of Your Choice',     cost: 20, imageEmoji: '📖', description: 'Pick any one book to add to your collection.' },
  { name: 'New Toy or Small Gift',       cost: 60, imageEmoji: '🎁', description: 'Choose a small toy or gift up to an agreed amount.' },
  { name: 'Extra Pocket Money',          cost: 30, imageEmoji: '💰', description: 'Earn a small bonus in real pocket money.' },
  { name: 'No Chores Day',               cost: 50, imageEmoji: '🏖️', description: 'A full day off from all chores.' },
]

// ─── Shop Tab ────────────────────────────────────────────────────────────────

function ShopTab({ kids = [] }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [cost, setCost] = useState('')
  const [emoji, setEmoji] = useState('🎁')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')
  const [sortOrder, setSortOrder] = useState('')  // '' | 'asc' | 'desc'
  const [limits, setLimits] = useState(null)
  const [settingUpSample, setSettingUpSample] = useState(false)
  const [deletingAll, setDeletingAll] = useState(false)

  // Purchase approvals
  const [approvalExpanded, setApprovalExpanded] = useState(false)
  const [addItemExpanded, setAddItemExpanded] = useState(false)
  const [shopSettings, setShopSettings] = useState(null)
  const [savingSettings, setSavingSettings] = useState(false)
  const [purchases, setPurchases] = useState([])
  const [purchaseBusyId, setPurchaseBusyId] = useState(null)
  const [purchaseError, setPurchaseError] = useState('')

  const loadShopSettings = useCallback(async () => {
    try { setShopSettings(await api.getShopSettings()) } catch (e) {}
  }, [])

  const loadPurchases = useCallback(async () => {
    try { setPurchases(await api.getShopPurchases()) } catch (e) {}
  }, [])

  useEffect(() => { loadShopSettings(); loadPurchases() }, [loadShopSettings, loadPurchases])

  async function handleToggleShopApproval() {
    setSavingSettings(true)
    try {
      const res = await api.updateShopSettings(!shopSettings.shopApprovalEnabled)
      setShopSettings(res)
    } catch (err) {
      setPurchaseError(err.message)
    } finally {
      setSavingSettings(false)
    }
  }

  async function handleApprovePurchase(purchase) {
    setPurchaseBusyId(purchase.id)
    setPurchaseError('')
    try {
      await api.approveShopPurchase(purchase.id)
      loadPurchases()
    } catch (err) {
      setPurchaseError(err.message)
    } finally {
      setPurchaseBusyId(null)
    }
  }

  async function handleRejectPurchase(purchase) {
    setPurchaseBusyId(purchase.id)
    setPurchaseError('')
    try {
      await api.rejectShopPurchase(purchase.id)
      loadPurchases()
    } catch (err) {
      setPurchaseError(err.message)
    } finally {
      setPurchaseBusyId(null)
    }
  }

  const pendingPurchases = purchases.filter(p => p.status === 'pending')

  const loadLimits = useCallback(async () => {
    try {
      const data = await api.getLimits()
      setLimits(data)
    } catch (e) {}
  }, [])

  useEffect(() => { loadLimits() }, [loadLimits])
  const shopAtLimit = limits && limits.shopItemsUsed >= limits.shopItemsLimit

  function fillShopFromSample(sample) {
    setName(sample.name)
    setDescription(sample.description)
    setCost(String(sample.cost))
    setEmoji(sample.imageEmoji)
    setAddError('')
  }

  const loadItems = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.getShopItems()
      setItems(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadItems() }, [loadItems])

  async function handleSetupSampleShop() {
    setSettingUpSample(true)
    setError('')
    try {
      const picks = [...SAMPLE_SHOP_ITEMS].sort(() => Math.random() - 0.5).slice(0, 5)
      for (const s of picks) {
        await api.createShopItem({ name: s.name, description: s.description, cost: s.cost, imageEmoji: s.imageEmoji })
      }
      await loadItems()
      loadLimits()
    } catch (err) {
      setError(err.message)
    } finally {
      setSettingUpSample(false)
    }
  }

  async function handleDeleteAllItems() {
    if (!window.confirm(`Delete all ${items.length} item${items.length === 1 ? '' : 's'} from your shop? This cannot be undone.`)) return
    setDeletingAll(true)
    setError('')
    try {
      await Promise.all(items.map(item => api.deleteShopItem(item.id)))
      await loadItems()
    } catch (err) {
      setError(err.message)
    } finally {
      setDeletingAll(false)
    }
  }

  async function handleAddItem(e) {
    e.preventDefault()
    if (!name.trim() || !cost) {
      setAddError('Name and cost are required.')
      return
    }
    const wordCheck = checkFields(name, description)
    if (!wordCheck.ok) {
      setAddError(wordCheck.message)
      return
    }
    setAdding(true)
    setAddError('')
    try {
      await api.createShopItem({
        name: name.trim(),
        description: description.trim(),
        cost: Number(cost),
        imageEmoji: emoji || '🎁'
      })
      setName('')
      setDescription('')
      setCost('')
      setEmoji('🎁')
      loadItems()
      loadLimits()
    } catch (err) {
      setAddError(err.message)
    } finally {
      setAdding(false)
    }
  }

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12, marginBottom: 20 }}>
        {/* Purchase Approvals */}
        <SectionTile
          icon="🛍️"
          iconColor="#0d9488"
          title="Purchase Approvals"
          badges={pendingPurchases.length > 0 ? [
            <span key="pending" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#c2410c', background: '#fed7aa', borderRadius: 999, padding: '2px 9px' }}>
              ⏳ {pendingPurchases.length} awaiting approval
            </span>,
          ] : []}
          expanded={approvalExpanded}
          onToggle={() => setApprovalExpanded(v => !v)}
        >
          <div>
            {shopSettings && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', color: '#334155', fontWeight: 600, cursor: 'pointer', marginBottom: 14 }}>
                <input type="checkbox" checked={shopSettings.shopApprovalEnabled} disabled={savingSettings} onChange={handleToggleShopApproval} />
                Require my approval before kids can redeem shop items
              </label>
            )}
            {purchaseError && <div className="error-msg" style={{ marginBottom: 10 }}>{purchaseError}</div>}
            {pendingPurchases.length === 0 ? (
              <div className="empty-text">No purchase requests waiting on you right now.</div>
            ) : (
              <div className="chore-grid">
                {pendingPurchases.map(p => {
                  const kid = kids.find(k => k.id === p.kidId)
                  return (
                    <div key={p.id} className="chore-card pending">
                      <div className="chore-emoji">{p.imageEmoji}</div>
                      <div className="chore-info">
                        <div className="chore-title">{p.itemName}</div>
                        <div className="chore-meta">
                          <span className="points-badge">{p.cost} pts</span>
                          <span style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 4 }}>
                            {kid?.avatar && <span>{kid.avatar}</span>}
                            {`Requested by: ${kid?.name || 'Unknown'}`}
                          </span>
                        </div>
                      </div>
                      <div className="chore-actions">
                        <button className="btn btn-green btn-sm" disabled={purchaseBusyId === p.id} onClick={() => handleApprovePurchase(p)}>✓ Approve</button>
                        <button className="btn btn-red btn-sm" disabled={purchaseBusyId === p.id} onClick={() => handleRejectPurchase(p)}>✕ Reject</button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </SectionTile>

        {/* Add Shop Item */}
        <SectionTile
          icon="🎁"
          iconColor="#d97706"
          title="Add Shop Item"
          badges={limits ? [
            <span key="limit" style={{ fontSize: '0.75rem', fontWeight: 700, color: shopAtLimit ? '#dc2626' : '#0d9488', background: shopAtLimit ? '#fee2e2' : '#f0fdfa', borderRadius: 999, padding: '2px 9px' }}>
              {limits.shopItemsUsed}/{limits.shopItemsLimit} custom used
            </span>,
          ] : []}
          expanded={addItemExpanded}
          onToggle={() => setAddItemExpanded(v => !v)}
        >
          <div>
            {addError && <div className="error-msg">{addError}</div>}
            {shopAtLimit && (
              <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '12px 14px', marginBottom: 14, color: '#92400e', fontSize: '0.82rem', lineHeight: 1.6 }}>
                You've used all {limits.shopItemsLimit} custom shop item slots for your family. You can still add as many
                items as you like by picking one from "Start from a template" below without changing its name. For more
                custom items, contact support at <strong>{limits.supportEmail}</strong>.
              </div>
            )}
            <form onSubmit={handleAddItem}>
              <div className="form-group" style={{ marginBottom: 14 }}>
                <label>Start from a template <span style={{ fontWeight: 400, color: '#94a3b8', fontSize: '0.8rem' }}>(optional)</span></label>
                <select
                  value=""
                  onChange={e => {
                    const s = SAMPLE_SHOP_ITEMS.find(i => i.name === e.target.value)
                    if (s) fillShopFromSample(s)
                  }}
                >
                  <option value="">— Pick a sample reward to pre-fill the form —</option>
                  {SAMPLE_SHOP_ITEMS.map(s => (
                    <option key={s.name} value={s.name}>
                      {s.imageEmoji} {s.name} ({s.cost} pts)
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-row">
                <div className="form-group" style={{ maxWidth: '80px' }}>
                  <label>Emoji</label>
                  <input
                    value={emoji}
                    onChange={e => setEmoji(e.target.value)}
                    maxLength={4}
                    style={{ textAlign: 'center', fontSize: '1.2rem' }}
                  />
                </div>
                <div className="form-group" style={{ flex: 2 }}>
                  <label>Item Name *</label>
                  <input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="e.g. Extra Screen Time"
                  />
                </div>
                <div className="form-group" style={{ maxWidth: '110px' }}>
                  <label>Cost (pts) *</label>
                  <input
                    type="number"
                    min="1"
                    value={cost}
                    onChange={e => setCost(e.target.value)}
                    placeholder="50"
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Description</label>
                  <input
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder="Optional details..."
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button type="submit" className="btn btn-primary" disabled={adding}>
                    {adding ? 'Adding...' : 'Add Item'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </SectionTile>
      </div>

      {loading && <div className="loading-text">Loading shop...</div>}
      {error && <div className="error-msg">{error}</div>}

      {!loading && items.length === 0 && (
        <div style={{ textAlign: 'center', padding: '20px 0' }}>
          <div className="empty-text" style={{ marginBottom: 14 }}>No items in the shop yet. Add some above!</div>
          <button className="btn btn-primary" onClick={handleSetupSampleShop} disabled={settingUpSample}>
            {settingUpSample ? 'Setting up...' : '🎲 Set up my sample shop'}
          </button>
        </div>
      )}

      {!loading && items.length > 0 && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Sort by points:</span>
            <button
              className={`btn btn-sm ${sortOrder === 'asc' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setSortOrder(v => v === 'asc' ? '' : 'asc')}
            >↑ Low → High</button>
            <button
              className={`btn btn-sm ${sortOrder === 'desc' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setSortOrder(v => v === 'desc' ? '' : 'desc')}
            >↓ High → Low</button>
            <button
              className="btn btn-sm"
              style={{ marginLeft: 'auto', background: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5' }}
              onClick={handleDeleteAllItems}
              disabled={deletingAll}
            >
              {deletingAll ? 'Deleting...' : `🗑️ Delete All (${items.length})`}
            </button>
          </div>
          <div className="shop-grid">
            {[...items]
              .sort((a, b) => sortOrder === 'asc' ? a.cost - b.cost : sortOrder === 'desc' ? b.cost - a.cost : 0)
              .map(item => (
                <GuardianShopItem key={item.id} item={item} onRefresh={loadItems} />
              ))}
          </div>
        </>
      )}
    </div>
  )
}

// ─── Co-Guardian Tab ────────────────────────────────────────────────────────────

const COGUARDIAN_AVATARS = ['🧑', '👨', '👩', '🧔', '👱', '👨‍🦱', '👩‍🦱', '👨‍🦳', '👩‍🦳', '🧓']

// A plain `title` attribute never shows on tap, only mouse hover -- useless
// on the touch devices this app is mostly used on. Tap-to-toggle instead,
// closing on an outside tap/click the same way HamburgerMenu's dropdown does.
function InfoTooltip({ text }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    function onOutside(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('touchstart', onOutside, { passive: true })
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('touchstart', onOutside)
    }
  }, [open])

  return (
    <span ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-label="More info"
        style={{
          background: 'none', border: 'none', padding: 0, cursor: 'pointer',
          color: '#94a3b8', fontSize: '0.95rem', lineHeight: 1,
        }}
      >
        ⓘ
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, marginTop: 6, zIndex: 20,
          width: 260, background: '#1e293b', color: '#f1f5f9', fontSize: '0.78rem',
          lineHeight: 1.5, borderRadius: 8, padding: '10px 12px',
          boxShadow: '0 8px 20px rgba(0,0,0,0.25)',
        }}>
          {text}
        </div>
      )}
    </span>
  )
}

function CoGuardianTab() {
  const { user, updateUser } = useAuth()
  const [info, setInfo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Co-guardian's own one-time "set up email sign-in" -- creates a real
  // Firebase credential against their already-on-file email so they can
  // sign in independently from here on, instead of only via a shared
  // family device's PIN picker or a guardian-issued recovery link.
  const [setupPwd, setSetupPwd] = useState('')
  const [setupConfirmPwd, setSetupConfirmPwd] = useState('')
  const [setupError, setSetupError] = useState('')
  const [settingUp, setSettingUp] = useState(false)

  async function handleSetupAuth(e) {
    e.preventDefault()
    setSetupError('')
    const pwCheck = checkPasswordComplexity(setupPwd)
    if (!pwCheck.ok) { setSetupError(pwCheck.message); return }
    if (setupPwd !== setupConfirmPwd) { setSetupError('Passwords do not match.'); return }
    setSettingUp(true)
    try {
      const cred = await createUserWithEmailAndPassword(auth, user.email, setupPwd)
      const idToken = await cred.user.getIdToken()
      const updated = await api.setCoGuardianPassword(idToken)
      updateUser(updated)
      setSetupPwd(''); setSetupConfirmPwd('')
    } catch (err) {
      setSetupError(err.code ? friendlyFirebaseError(err) : err.message)
    } finally {
      setSettingUp(false)
    }
  }

  // Create form
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState('🧑')
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')

  // Change PIN
  const [showPwdForm, setShowPwdForm] = useState(false)
  const [newPwd, setNewPwd] = useState('')
  const [pwdError, setPwdError] = useState('')
  const [savingPwd, setSavingPwd] = useState(false)

  // Revoke
  const [revoking, setRevoking] = useState(false)

  // Invite by email -- an alternative to the create form above for when the
  // co-parent isn't physically at this device
  const [invite, setInvite] = useState(null)
  const [inviteEmail, setInviteEmail] = useState('')
  const [sendingInvite, setSendingInvite] = useState(false)
  const [inviteError, setInviteError] = useState('')
  const [cancelling, setCancelling] = useState(false)
  // Which of the two add methods is showing -- 'choose' presents them as a
  // clear either/or pick rather than one long scroll with a faint "OR" in
  // the middle of it.
  const [addMode, setAddMode] = useState('choose')

  // Resend device access -- for an EXISTING co-guardian who's lost their
  // device or cleared their browser (they have no password, just a PIN tied
  // to that device's session, same as always)
  const [showResendForm, setShowResendForm] = useState(false)
  const [resendEmail, setResendEmail] = useState('')
  const [resendError, setResendError] = useState('')
  const [sendingResend, setSendingResend] = useState(false)

  useEffect(() => { loadInfo() }, [])

  async function loadInfo() {
    setLoading(true); setError('')
    try {
      const [coGuardianInfo, inviteInfo] = await Promise.all([api.getCoGuardian(), api.getCoGuardianInvite()])
      setInfo(coGuardianInfo)
      setInvite(inviteInfo.pending)
      if (coGuardianInfo.coGuardian?.email) setResendEmail(coGuardianInfo.coGuardian.email)
    }
    catch (err) { setError(err.message) }
    finally { setLoading(false) }
  }

  async function handleSendInvite(e) {
    e.preventDefault()
    setInviteError('')
    if (!inviteEmail.trim()) { setInviteError('Email is required.'); return }
    setSendingInvite(true)
    try {
      await api.sendCoGuardianInvite(inviteEmail.trim())
      setInviteEmail('')
      loadInfo()
    } catch (err) {
      setInviteError(err.message)
    } finally {
      setSendingInvite(false)
    }
  }

  async function handleCancelInvite() {
    if (!window.confirm(`Cancel the pending ${invite.kind === 'recovery' ? 'recovery link' : 'invite'} to ${invite.email}?`)) return
    setCancelling(true)
    try { await api.cancelCoGuardianInvite(); loadInfo() }
    catch (err) { setError(err.message) }
    finally { setCancelling(false) }
  }

  async function handleSendResend(e) {
    e.preventDefault()
    setResendError('')
    if (!resendEmail.trim()) { setResendError('Email is required.'); return }
    setSendingResend(true)
    try {
      await api.resendCoGuardianAccess(resendEmail.trim())
      setShowResendForm(false)
      loadInfo()
    } catch (err) {
      setResendError(err.message)
    } finally {
      setSendingResend(false)
    }
  }

  async function handleAdd(e) {
    e.preventDefault()
    setAddError('')
    if (!name.trim()) {
      setAddError('Name is required.')
      return
    }
    const pinCheck = checkPinComplexity(pin)
    if (!pinCheck.ok) {
      setAddError(pinCheck.message)
      return
    }
    if (pin !== confirmPin) {
      setAddError('PINs do not match.')
      return
    }
    setAdding(true)
    try {
      await api.addCoGuardian({ name: name.trim(), avatar, pin })
      setName(''); setAvatar('🧑'); setPin(''); setConfirmPin('')
      loadInfo()
    } catch (err) {
      setAddError(err.message)
    } finally {
      setAdding(false)
    }
  }

  async function handleChangePassword() {
    setPwdError('')
    const pinCheck = checkPinComplexity(newPwd)
    if (!pinCheck.ok) { setPwdError(pinCheck.message); return }
    setSavingPwd(true)
    try {
      await api.updateCoGuardianPin(newPwd)
      setNewPwd(''); setShowPwdForm(false)
    } catch (err) {
      setPwdError(err.message)
    } finally {
      setSavingPwd(false)
    }
  }

  async function handleRevoke() {
    if (!window.confirm(`Remove co-guardian "${info.coGuardian?.name}"? They will lose access immediately.`)) return
    setRevoking(true)
    try { await api.removeCoGuardian(); loadInfo() }
    catch (err) { setError(err.message) }
    finally { setRevoking(false) }
  }

  // Co-guardians see a notice — they cannot manage this tab
  if (info?.isCoGuardian) {
    return (
      <div className="form-card" style={{ borderLeft: '4px solid #0d9488' }}>
        <div className="form-title" style={{ marginBottom: 6 }}>Co-Guardian Access</div>
        <p style={{ fontSize: '0.9rem', color: '#475569', marginBottom: user.hasPasswordAuth ? 0 : 14 }}>
          You have co-guardian access to <strong>{info.primaryGuardian?.name || 'this family'}</strong>'s account.
          You can manage their children's chores, PINs and wallet — same as the primary guardian.
        </p>
        {user.hasPasswordAuth ? (
          <p style={{ fontSize: '0.85rem', color: '#166534', marginTop: 10 }}>
            ✅ Email sign-in is set up — you can sign in directly with <strong>{user.email}</strong> on any device.
            Change your password or PIN above.
          </p>
        ) : (
          <form onSubmit={handleSetupAuth}>
            <div style={{ fontSize: '0.85rem', color: '#475569', marginBottom: 10 }}>
              Right now you can only get in through the family device's profile picker or a recovery link from {info.primaryGuardian?.name || 'your co-parent'}.
              Set up a password to sign in directly with <strong>{user.email}</strong> on any device instead.
            </div>
            {setupError && <div className="error-msg">{setupError}</div>}
            <div className="form-row" style={{ marginBottom: 6 }}>
              <div className="form-group">
                <label>Password</label>
                <PasswordField value={setupPwd} onChange={e => setSetupPwd(e.target.value)} placeholder="Choose a password" />
              </div>
              <div className="form-group">
                <label>Confirm Password</label>
                <PasswordField value={setupConfirmPwd} onChange={e => setSetupConfirmPwd(e.target.value)} placeholder="Repeat password" />
              </div>
            </div>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginBottom: 14 }}>{PASSWORD_REQUIREMENTS_HINT}</div>
            <button type="submit" className="btn btn-primary" disabled={settingUp}>
              {settingUp ? 'Setting up…' : 'Set Up Email Sign-In'}
            </button>
          </form>
        )}
      </div>
    )
  }

  if (loading) return <div className="loading-text">Loading...</div>
  if (error) return <div className="error-msg">{error}</div>

  return (
    <div>
      {/* Pending fresh invite -- mutually exclusive with the two add options below */}
      {!info?.coGuardian && invite && (
        <div className="form-card" data-tour="admin-coguardian-section">
          <div className="form-title">Invite Pending</div>
          <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: 12 }}>
            Waiting on <strong>{invite.email}</strong> to accept — expires{' '}
            {new Date(invite.expiresAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}.
          </p>
          <button className="btn btn-outline btn-sm" disabled={cancelling} onClick={handleCancelInvite}>
            {cancelling ? 'Cancelling...' : 'Cancel Invite'}
          </button>
        </div>
      )}

      {/* Add co-guardian directly, or invite them by email instead -- shown
          as a clear either/or pick first, not one long scroll with a faint
          "OR" buried in the middle of it. */}
      {!info?.coGuardian && !invite && addMode === 'choose' && (
        <div className="form-card" data-tour="admin-coguardian-section">
          <div className="form-title">Add Co-Guardian</div>
          <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: 16 }}>
            Add a profile for another guardian (partner, spouse, etc.) to your family. They get the same access as you.
            Only one co-guardian per family.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button
              type="button"
              onClick={() => setAddMode('direct')}
              style={{
                display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left',
                background: '#fff', border: '1.5px solid #e2e8f0', borderRadius: 12,
                padding: '14px 16px', cursor: 'pointer',
              }}
            >
              <span style={{ fontSize: '1.4rem', flexShrink: 0 }}>➕</span>
              <span>
                <span style={{ display: 'block', fontWeight: 700, color: '#1e293b', fontSize: '0.92rem' }}>Add Directly</span>
                <span style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginTop: 2 }}>You set their name and PIN right now, on this device.</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setAddMode('invite')}
              style={{
                display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left',
                background: '#fff', border: '1.5px solid #e2e8f0', borderRadius: 12,
                padding: '14px 16px', cursor: 'pointer',
              }}
            >
              <span style={{ fontSize: '1.4rem', flexShrink: 0 }}>📧</span>
              <span>
                <span style={{ display: 'block', fontWeight: 700, color: '#1e293b', fontSize: '0.92rem' }}>Invite by Email</span>
                <span style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginTop: 2 }}>Not at the same device? They set up their own name and PIN from their own phone.</span>
              </span>
            </button>
          </div>
        </div>
      )}

      {!info?.coGuardian && !invite && addMode === 'direct' && (
        <div className="form-card" data-tour="admin-coguardian-section">
          <button type="button" onClick={() => setAddMode('choose')} style={{ background: 'none', border: 'none', color: '#0d9488', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', padding: 0, marginBottom: 14 }}>
            ← Back
          </button>
          <div className="form-title">Add Directly</div>
          <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: 16 }}>
            They get the same access as you — they can manage children, chores, shop and wallets — unlocked with their own 6-digit PIN from the profile picker.
          </p>
          {addError && <div className="error-msg">{addError}</div>}
          <form onSubmit={handleAdd}>
            <div className="form-row">
              <div className="form-group">
                <label>Full Name *</label>
                <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. John Smith" />
              </div>
              <div className="form-group">
                <label>6-digit PIN *</label>
                <input inputMode="numeric" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="e.g. 482910" />
              </div>
              <div className="form-group">
                <label>Confirm PIN *</label>
                <input inputMode="numeric" maxLength={6} value={confirmPin} onChange={e => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="Repeat PIN" />
                <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 2 }}>{PIN_REQUIREMENTS_HINT}</div>
              </div>
            </div>
            <div className="form-group" style={{ marginBottom: 14 }}>
              <label>Avatar <span style={{ fontWeight: 400, color: '#94a3b8' }}>— selected: {avatar}</span></label>
              <EmojiPicker emojis={COGUARDIAN_AVATARS} value={avatar} onChange={setAvatar} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={adding}>
              {adding ? 'Creating...' : 'Create Co-Guardian'}
            </button>
          </form>
        </div>
      )}

      {!info?.coGuardian && !invite && addMode === 'invite' && (
        <div className="form-card" data-tour="admin-coguardian-section">
          <button type="button" onClick={() => setAddMode('choose')} style={{ background: 'none', border: 'none', color: '#0d9488', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', padding: 0, marginBottom: 14 }}>
            ← Back
          </button>
          <div className="form-title">Invite by Email</div>
          <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: 12 }}>
            Send an invite — they'll set up their own name and PIN from their own phone, with the same access as you.
          </p>
          {inviteError && <div className="error-msg">{inviteError}</div>}
          <form onSubmit={handleSendInvite} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
              <input type="email" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} placeholder="co-parent@example.com" />
            </div>
            <button type="submit" className="btn btn-outline" disabled={sendingInvite}>
              {sendingInvite ? 'Sending...' : 'Send Invite'}
            </button>
          </form>
        </div>
      )}

      {/* Existing co-guardian details */}
      {info?.coGuardian && (
        <div className="form-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
            <div className="form-title" style={{ marginBottom: 0 }}>Co-Guardian</div>
            <span className="badge complete">Active</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
            <div style={{
              width: 56, height: 56, borderRadius: '50%',
              background: 'linear-gradient(135deg, #f0fdfa, #fff7ed)', border: '2px solid #f9a8d4',
              display: 'flex', alignItems: 'center',
              justifyContent: 'center', fontSize: '1.8rem', flexShrink: 0
            }}>
              {info.coGuardian.avatar || '🧑'}
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1.05rem', color: '#1e293b' }}>{info.coGuardian.name}</div>
              <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: 2 }}>Full guardian access to all children</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              className="btn btn-outline btn-sm"
              onClick={() => { setShowPwdForm(v => !v); setNewPwd(''); setPwdError('') }}
            >
              {showPwdForm ? 'Cancel' : '🔑 Change PIN'}
            </button>
            {!invite && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <button
                  className="btn btn-outline btn-sm"
                  onClick={() => { setShowResendForm(v => !v); setResendError('') }}
                >
                  {showResendForm ? 'Cancel' : '📧 Resend Device Access'}
                </button>
                <InfoTooltip text={`Use this if ${info.coGuardian.name} loses their phone or clears their browser. They have no password of their own — just a PIN tied to that one device — so this emails a fresh one-time link that gets their existing profile working again elsewhere, with the same name, PIN and access as before.`} />
              </span>
            )}
            <button className="btn btn-red btn-sm" onClick={handleRevoke} disabled={revoking}>
              {revoking ? 'Removing...' : 'Remove Co-Guardian'}
            </button>
          </div>

          {showPwdForm && (
            <div style={{ marginTop: 14, padding: '12px 16px', background: '#f8fafc', borderRadius: 8 }}>
              {pwdError && <div className="error-msg" style={{ marginBottom: 8 }}>{pwdError}</div>}
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginBottom: 6 }}>{PIN_REQUIREMENTS_HINT}</div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <input
                  inputMode="numeric"
                  maxLength={6}
                  value={newPwd}
                  onChange={e => setNewPwd(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="e.g. 482910"
                  style={{ padding: '7px 12px', border: '1px solid #cbd5e1', borderRadius: 7, fontSize: '0.9rem', width: 240 }}
                />
                <button className="btn btn-green btn-sm" onClick={handleChangePassword} disabled={savingPwd}>
                  {savingPwd ? 'Saving...' : 'Save PIN'}
                </button>
              </div>
            </div>
          )}

          {showResendForm && !invite && (
            <div style={{ marginTop: 14, padding: '12px 16px', background: '#f8fafc', borderRadius: 8 }}>
              <p style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: 10 }}>
                If {info.coGuardian.name} lost their device or cleared their browser, send a link that gets their
                existing profile working again elsewhere — their name, PIN and access stay the same.
              </p>
              {resendError && <div className="error-msg" style={{ marginBottom: 8 }}>{resendError}</div>}
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="email"
                  value={resendEmail}
                  onChange={e => setResendEmail(e.target.value)}
                  placeholder="co-parent@example.com"
                  style={{ padding: '7px 12px', border: '1px solid #cbd5e1', borderRadius: 7, fontSize: '0.9rem', width: 240 }}
                />
                <button className="btn btn-green btn-sm" onClick={handleSendResend} disabled={sendingResend}>
                  {sendingResend ? 'Sending...' : 'Send Link'}
                </button>
              </div>
            </div>
          )}

          {invite?.kind === 'recovery' && (
            <div style={{ marginTop: 14, padding: '12px 16px', background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 8 }}>
              <p style={{ fontSize: '0.82rem', color: '#78350f', marginBottom: 10 }}>
                Recovery link sent to <strong>{invite.email}</strong> — expires{' '}
                {new Date(invite.expiresAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}.
              </p>
              <button className="btn btn-outline btn-sm" disabled={cancelling} onClick={handleCancelInvite}>
                {cancelling ? 'Cancelling...' : 'Cancel Recovery Link'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Admin Panel Tab (Settings + Co-Guardian, combined) ────────────────────────

function AdminPanelTab() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [currentPwd, setCurrentPwd] = useState('')
  const [newPwd, setNewPwd] = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')
  const [pwdError, setPwdError] = useState('')
  const [pwdSuccess, setPwdSuccess] = useState('')
  const [saving, setSaving] = useState(false)

  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [pinError, setPinError] = useState('')
  const [pinSuccess, setPinSuccess] = useState('')
  const [savingPin, setSavingPin] = useState(false)

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteConfirmText, setDeleteConfirmText] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deleting, setDeleting] = useState(false)

  const [tipsEnabled, setTipsEnabledState] = useState(() => !areTipsDisabled(user.id))
  function handleToggleTips(e) {
    const enabled = e.target.checked
    setTipsEnabled(user.id, enabled)
    setTipsEnabledState(enabled)
  }

  const { startTour } = useTour()
  const [tourEnabled, setTourEnabledState] = useState(() => !isTourDisabled(user.id))
  function handleToggleTour(e) {
    const enabled = e.target.checked
    setTourEnabled(user.id, enabled)
    setTourEnabledState(enabled)
  }

  const [reminderEnabled, setReminderEnabledState] = useState(() => !isChoreReminderDisabled(user.id, 'guardian'))
  const [reminderError, setReminderError] = useState('')
  async function handleToggleReminder(e) {
    const enabled = e.target.checked
    setReminderError('')
    if (enabled) {
      const ok = await scheduleChoreReminder(user.id, 'guardian', {
        title: '👀 Chores waiting', body: 'You have chores to review today.', hour: 19, minute: 0,
      })
      if (!ok) {
        setReminderError("Notifications are blocked — enable them in your phone's Settings app.")
        return
      }
    } else {
      await cancelChoreReminder(user.id, 'guardian')
    }
    setChoreReminderEnabled(user.id, 'guardian', enabled)
    setReminderEnabledState(enabled)
  }

  const isPrimaryGuardian = !user.coGuardianOf
  // True for a primary guardian always, and for a co-guardian once they've
  // set up their own email sign-in (see CoGuardianTab's "Set up email
  // sign-in" action) -- false for one still on the old PIN-only scheme,
  // who has no independent password credential to change yet.
  const canManageOwnAuth = user.hasPasswordAuth

  async function handleDeleteAccount() {
    setDeleteError('')
    setDeleting(true)
    try {
      await api.deleteOwnAccount()
      logout()
      navigate('/')
    } catch (err) {
      setDeleteError(err.message)
      setDeleting(false)
    }
  }

  async function handleChangePwd(e) {
    e.preventDefault()
    setPwdError(''); setPwdSuccess('')
    const pwCheck = checkPasswordComplexity(newPwd)
    if (!pwCheck.ok) { setPwdError(pwCheck.message); return }
    if (newPwd !== confirmPwd) { setPwdError('Passwords do not match.'); return }
    setSaving(true)
    try {
      // Firebase owns the password now (see src/firebase.js); updating it is
      // entirely client-side, no backend call. Re-authenticating first (rather
      // than relying on whatever Firebase session happens to still be live)
      // both proves it's really them and avoids an auth/requires-recent-login
      // error if their last Firebase sign-in was a while ago.
      await signInWithEmailAndPassword(auth, user.email, currentPwd)
      await updatePassword(auth.currentUser, newPwd)
      setPwdSuccess('Password updated successfully.')
      setCurrentPwd(''); setNewPwd(''); setConfirmPwd('')
    } catch (err) {
      setPwdError(err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' ? 'Current password is incorrect.' : (err.message || 'Could not update password.'))
    } finally {
      setSaving(false)
    }
  }

  async function handleChangePin(e) {
    e.preventDefault()
    setPinError(''); setPinSuccess('')
    const pinCheck = checkPinComplexity(newPin)
    if (!pinCheck.ok) { setPinError(pinCheck.message); return }
    if (newPin !== confirmPin) { setPinError('PINs do not match.'); return }
    setSavingPin(true)
    try {
      await api.updateMyPin(newPin)
      setPinSuccess('PIN updated successfully.')
      setNewPin(''); setConfirmPin('')
    } catch (err) {
      setPinError(err.message)
    } finally {
      setSavingPin(false)
    }
  }

  return (
    <div>
      <h2 style={{ fontWeight: 800, color: '#1e293b', marginBottom: 4 }}>🛡️ Admin Panel</h2>
      <p style={{ fontSize: '0.875rem', color: '#64748b', marginBottom: 24 }}>Manage your account and co-guardian access.</p>

      <div style={{ maxWidth: 500 }}>
        {/* Profile */}
        <div className="form-card" style={{ marginBottom: 16 }}>
          <div className="form-title">My Profile</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: user.email ? 14 : 0 }}>
            <div style={{
              width: 56, height: 56, borderRadius: '50%', flexShrink: 0,
              background: 'linear-gradient(135deg,#f0fdfa,#ccfbf1)',
              border: '2px solid #99f6e4',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.8rem',
            }}>
              {user.avatar || '👤'}
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1.1rem', color: '#1e293b' }}>{user.name}</div>
              {isPrimaryGuardian && <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: 2 }}>@{user.username}</div>}
              <div style={{ marginTop: 6 }}>
                <span className="badge complete">{isPrimaryGuardian ? '👑 Family Admin' : 'Co-Guardian'}</span>
              </div>
            </div>
          </div>
          {user.email && (
            <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: 4 }}>📧 {user.email}</div>
          )}
        </div>

        {/* Change password — anyone with their own email sign-in (a primary
            guardian always, a co-guardian once they've set theirs up); a kid
            or a still-PIN-only co-guardian signs in with a PIN, not a
            password. Google-only guardians have no password to change here --
            their account signs in through Google, not a local credential. */}
        {canManageOwnAuth && !user.isGoogleAccount && (
          <div className="form-card" style={{ marginBottom: 16 }}>
            <div className="form-title">Change Password</div>
            <form onSubmit={handleChangePwd}>
              {pwdError   && <div className="error-msg">{pwdError}</div>}
              {pwdSuccess && <div className="success-msg">{pwdSuccess}</div>}
              <div className="form-group" style={{ marginBottom: 12 }}>
                <label>Current Password</label>
                <PasswordField
                  value={currentPwd}
                  onChange={e => setCurrentPwd(e.target.value)}
                  placeholder="Your current password"
                />
              </div>
              <div className="form-group" style={{ marginBottom: 12 }}>
                <label>New Password</label>
                <PasswordField
                  value={newPwd}
                  onChange={e => setNewPwd(e.target.value)}
                  placeholder="e.g. Sunshine24!"
                />
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 2 }}>{PASSWORD_REQUIREMENTS_HINT}</div>
              </div>
              <div className="form-group" style={{ marginBottom: 16 }}>
                <label>Confirm Password</label>
                <PasswordField
                  value={confirmPwd}
                  onChange={e => setConfirmPwd(e.target.value)}
                  placeholder="Repeat new password"
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Update Password'}
              </button>
            </form>
          </div>
        )}

        {/* Change profile-picker PIN — any guardian, primary or co-guardian,
            migrated or still PIN-only; holding a session as this exact
            profile is proof enough, same as every other self-service
            endpoint here. */}
        <div className="form-card" style={{ marginBottom: 16 }}>
          <div className="form-title">Change My PIN</div>
          <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: 14 }}>
            This is the 6-digit PIN that unlocks your own profile from the profile picker — separate from your sign-in password.
          </p>
          <form onSubmit={handleChangePin}>
            {pinError   && <div className="error-msg">{pinError}</div>}
            {pinSuccess && <div className="success-msg">{pinSuccess}</div>}
            <div className="form-row" style={{ marginBottom: 6 }}>
              <div className="form-group">
                <label>New 6-digit PIN</label>
                <input inputMode="numeric" maxLength={6} value={newPin} onChange={e => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="e.g. 482910" />
              </div>
              <div className="form-group">
                <label>Confirm PIN</label>
                <input inputMode="numeric" maxLength={6} value={confirmPin} onChange={e => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="Repeat PIN" />
              </div>
            </div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: 14 }}>{PIN_REQUIREMENTS_HINT}</div>
            <button type="submit" className="btn btn-primary" disabled={savingPin}>
              {savingPin ? 'Saving…' : 'Update PIN'}
            </button>
          </form>
        </div>
      </div>

      {/* Co-guardian management */}
      <div style={{ maxWidth: 500 }}>
        <CoGuardianTab />
      </div>

      {/* Tip of the Day */}
      <div className="form-card" style={{ maxWidth: 500 }}>
        <div className="form-title">💡 Tip of the Day</div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.875rem', color: '#334155', cursor: 'pointer' }}>
          <input type="checkbox" checked={tipsEnabled} onChange={handleToggleTips} />
          Show a daily tip when I open my dashboard
        </label>
      </div>

      {/* Guided Tour */}
      <div className="form-card" style={{ maxWidth: 500 }}>
        <div className="form-title">🧭 Guided Tour</div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.875rem', color: '#334155', cursor: 'pointer', marginBottom: 14 }}>
          <input type="checkbox" checked={tourEnabled} onChange={handleToggleTour} />
          Offer a guided tour the first time I open my dashboard
        </label>
        <button className="btn btn-outline btn-sm" onClick={() => startTour('guardianOnboarding')}>
          ▶ Replay Getting Started Tour
        </button>
      </div>

      {/* Chore reminder */}
      {isLocalNotificationsAvailable() && (
        <div className="form-card" style={{ maxWidth: 500 }}>
          <div className="form-title">🔔 Daily Reminder</div>
          {reminderError && <div className="error-msg" style={{ marginBottom: 10 }}>{reminderError}</div>}
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.875rem', color: '#334155', cursor: 'pointer' }}>
            <input type="checkbox" checked={reminderEnabled} onChange={handleToggleReminder} />
            Remind me to review pending chores every day
          </label>
        </div>
      )}

      {/* Sign out */}
      <div className="form-card" style={{ maxWidth: 500 }}>
        <div className="form-title">Sign Out</div>
        <p style={{ fontSize: '0.875rem', color: '#64748b', marginBottom: 14 }}>
          You'll need your username and password to sign back in.
        </p>
        <button className="btn btn-red" onClick={logout} style={{ width: '100%', padding: 12 }}>
          Sign Out
        </button>
      </div>

      {/* Danger zone — delete account */}
      <div className="form-card" style={{ maxWidth: 500, border: '1.5px solid #fecaca', background: '#fff5f5' }}>
        <div className="form-title" style={{ color: '#b91c1c' }}>⚠️ Delete Account</div>
        {isPrimaryGuardian ? (
          <p style={{ fontSize: '0.875rem', color: '#64748b', marginBottom: 14 }}>
            This permanently deletes your account and your <strong>entire family</strong> — every kid profile, your co-guardian (if any), and all chores, shop items, and history. This cannot be undone.
          </p>
        ) : (
          <p style={{ fontSize: '0.875rem', color: '#64748b', marginBottom: 14 }}>
            This permanently deletes your co-guardian account. The rest of your family (the primary guardian and kids) stays intact. This cannot be undone.
          </p>
        )}

        {!showDeleteConfirm ? (
          <button
            className="btn btn-red"
            style={{ width: '100%', padding: 12 }}
            onClick={() => { setShowDeleteConfirm(true); setDeleteConfirmText(''); setDeleteError('') }}
          >
            Delete My Account
          </button>
        ) : (
          <div>
            {deleteError && <div className="error-msg">{deleteError}</div>}
            <div className="form-group" style={{ marginBottom: 12 }}>
              <label>Type <strong>DELETE</strong> to confirm</label>
              <input value={deleteConfirmText} onChange={e => setDeleteConfirmText(e.target.value)} placeholder="DELETE" />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn btn-outline"
                style={{ flex: 1 }}
                onClick={() => setShowDeleteConfirm(false)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                className="btn btn-red"
                style={{ flex: 1 }}
                disabled={deleteConfirmText !== 'DELETE' || deleting}
                onClick={handleDeleteAccount}
              >
                {deleting ? 'Deleting…' : 'Permanently Delete'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Kids Tab ────────────────────────────────────────────────────────────────

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const CURRENT_YEAR = new Date().getFullYear()
const BIRTH_YEAR_OPTIONS = Array.from({ length: 21 }, (_, i) => CURRENT_YEAR - i)

function KidsTab() {
  const [wallets, setWallets] = useState([])
  const [kids, setKids] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedKid, setSelectedKid] = useState(null)

  // Add child form
  const [showAddForm, setShowAddForm] = useState(false)
  const [newName, setNewName] = useState('')
  const [newPin, setNewPin] = useState('')
  const [newConfirmPin, setNewConfirmPin] = useState('')
  const [newAvatar, setNewAvatar] = useState('🐶')
  const [newBirthMonth, setNewBirthMonth] = useState('')
  const [newBirthYear, setNewBirthYear] = useState('')
  const [addError, setAddError] = useState('')
  const [adding, setAdding] = useState(false)

  // Change password
  const [changingPwdFor, setChangingPwdFor] = useState(null)
  const [newPwd, setNewPwd] = useState('')
  const [pwdError, setPwdError] = useState('')
  const [savingPwd, setSavingPwd] = useState(false)

  // Change birthday -- lets a guardian fix a typo or fill in a birth
  // month/year missing on an account created before it was required
  const [changingBirthdateFor, setChangingBirthdateFor] = useState(null)
  const [birthMonthEdit, setBirthMonthEdit] = useState('')
  const [birthYearEdit, setBirthYearEdit] = useState('')
  const [birthdateError, setBirthdateError] = useState('')
  const [savingBirthdate, setSavingBirthdate] = useState(false)

  // Award bonus / remove points
  const [adjustFor, setAdjustFor] = useState(null)     // kid id
  const [adjustMode, setAdjustMode] = useState(null)   // 'bonus' | 'remove'
  const [adjustPts, setAdjustPts] = useState('')
  const [adjustMessage, setAdjustMessage] = useState('')
  const [adjustLoading, setAdjustLoading] = useState(false)
  const [adjustError, setAdjustError] = useState('')
  const [adjustSuccess, setAdjustSuccess] = useState('')
  const MAX_ADJUST_MESSAGE = 15

  // Report
  const [reportFor, setReportFor] = useState(null)      // kid id
  const [reportPeriod, setReportPeriod] = useState('weekly')
  const [reportData, setReportData] = useState(null)
  const [reportLoading, setReportLoading] = useState(false)
  const [reportError, setReportError] = useState('')

  async function loadReport(kidId, period) {
    setReportLoading(true); setReportError(''); setReportData(null)
    try {
      const data = await api.getKidReport(kidId, period)
      setReportData(data)
    } catch (err) {
      setReportError(err.message)
    } finally {
      setReportLoading(false)
    }
  }

  function toggleReport(kid) {
    if (reportFor === kid.id) {
      setReportFor(null)
    } else {
      setReportFor(kid.id)
      setChangingPwdFor(null); setAdjustFor(null); setAdjustMode(null)
      loadReport(kid.id, reportPeriod)
    }
  }

  function changeReportPeriod(kidId, period) {
    setReportPeriod(period)
    loadReport(kidId, period)
  }

  async function handleAdjust(kid) {
    setAdjustError('')
    setAdjustSuccess('')
    const pts = Number(adjustPts)
    if (!pts || isNaN(pts) || pts <= 0) { setAdjustError('Enter a positive number of points.'); return }
    if (!adjustMessage.trim()) { setAdjustError(`Add a short message (up to ${MAX_ADJUST_MESSAGE} characters).`); return }
    const signedPts = adjustMode === 'bonus' ? pts : -pts
    if (adjustMode === 'remove' && getBalance(kid.id) + signedPts < 0) {
      setAdjustError(`Cannot remove more than current balance (${getBalance(kid.id)} pts).`)
      return
    }
    setAdjustLoading(true)
    try {
      const res = await api.adjustWallet(kid.id, signedPts, adjustMessage.trim())
      const label = adjustMode === 'bonus' ? 'awarded to' : 'removed from'
      setAdjustSuccess(`${pts} pts ${label} ${res.kidName}. New balance: ${res.newBalance} pts`)
      setAdjustPts(''); setAdjustMessage('')
      loadData()
    } catch (err) {
      setAdjustError(err.message)
    } finally {
      setAdjustLoading(false)
    }
  }

  useEffect(() => { loadData() }, [])

  async function loadData() {
    setLoading(true); setError('')
    try {
      const [kidsData, walletsData] = await Promise.all([api.getKids(), api.getAllWallets()])
      setKids(Array.isArray(kidsData) ? kidsData : [])
      setWallets(Array.isArray(walletsData) ? walletsData : [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function getBalance(kidId) {
    const w = wallets.find(w => w.kidId === kidId)
    return w?.balance ?? 0
  }

  function getKidTier(balance) {
    if (balance >= 30) return { label: 'Super Star', className: 'tier-super' }
    if (balance >= 10) return { label: 'Rising Star', className: 'tier-rising' }
    return { label: 'Getting Started', className: 'tier-start' }
  }

  async function handleAddKid(e) {
    e.preventDefault()
    setAddError('')
    if (!newName.trim()) {
      setAddError("Child's name is required.")
      return
    }
    if (!newBirthMonth || !newBirthYear) {
      setAddError("Child's birth month and year are required.")
      return
    }
    const pinCheck = checkPinComplexity(newPin)
    if (!pinCheck.ok) {
      setAddError(pinCheck.message)
      return
    }
    if (newPin !== newConfirmPin) {
      setAddError('PINs do not match.')
      return
    }
    setAdding(true)
    try {
      await api.addKid({
        name: newName.trim(), avatar: newAvatar, pin: newPin,
        birthMonth: Number(newBirthMonth), birthYear: Number(newBirthYear),
      })
      setNewName(''); setNewPin(''); setNewConfirmPin(''); setNewAvatar('🐶')
      setNewBirthMonth(''); setNewBirthYear('')
      setShowAddForm(false)
      loadData()
    } catch (err) {
      setAddError(err.message)
    } finally {
      setAdding(false)
    }
  }

  async function handleChangePassword(kid) {
    setPwdError('')
    const pinCheck = checkPinComplexity(newPwd)
    if (!pinCheck.ok) { setPwdError(pinCheck.message); return }
    setSavingPwd(true)
    try {
      await api.updateKidPin(kid.id, newPwd)
      setChangingPwdFor(null); setNewPwd('')
    } catch (err) {
      setPwdError(err.message)
    } finally {
      setSavingPwd(false)
    }
  }

  async function handleChangeBirthdate(kid) {
    setBirthdateError('')
    if (!birthMonthEdit || !birthYearEdit) {
      setBirthdateError('Birth month and year are both required.')
      return
    }
    setSavingBirthdate(true)
    try {
      await api.updateKidBirthdate(kid.id, Number(birthMonthEdit), Number(birthYearEdit))
      setChangingBirthdateFor(null); setBirthMonthEdit(''); setBirthYearEdit('')
      loadData()
    } catch (err) {
      setBirthdateError(err.message)
    } finally {
      setSavingBirthdate(false)
    }
  }

  if (loading) return <div className="loading-text">Loading kids...</div>
  if (error) return <div className="error-msg">{error}</div>

  return (
    <div>
      {/* Add child form */}
      <div className="form-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: showAddForm ? 16 : 0 }}>
          <div className="form-title" style={{ marginBottom: 0 }}>
            My Children <span style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 400 }}>({kids.length}/10)</span>
          </div>
          {kids.length < 10 && (
            <button className="btn btn-primary btn-sm" data-tour="kids-add-button" onClick={() => { setShowAddForm(v => !v); setAddError('') }}>
              {showAddForm ? 'Cancel' : '+ Add Child'}
            </button>
          )}
        </div>

        {showAddForm && (
          <form onSubmit={handleAddKid}>
            {addError && <div className="error-msg" style={{ marginBottom: 10 }}>{addError}</div>}
            <div className="form-row" style={{ marginTop: 12 }}>
              <div className="form-group">
                <label>Child's Name *</label>
                <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="e.g. Emma" />
              </div>
              <div className="form-group">
                <label>6-digit PIN *</label>
                <input inputMode="numeric" maxLength={6} value={newPin} onChange={e => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="e.g. 482910" />
              </div>
              <div className="form-group">
                <label>Confirm PIN *</label>
                <input inputMode="numeric" maxLength={6} value={newConfirmPin} onChange={e => setNewConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="Repeat PIN" />
                <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 2 }}>{PIN_REQUIREMENTS_HINT}</div>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Birth Month *</label>
                <select value={newBirthMonth} onChange={e => setNewBirthMonth(e.target.value)}>
                  <option value="">Select month</option>
                  {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Birth Year *</label>
                <select value={newBirthYear} onChange={e => setNewBirthYear(e.target.value)}>
                  <option value="">Select year</option>
                  {BIRTH_YEAR_OPTIONS.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
              <div className="form-group" style={{ alignSelf: 'flex-end' }}>
                <div style={{ fontSize: '0.72rem', color: '#94a3b8', paddingBottom: 8 }}>
                  Used to show your child's approximate age.
                </div>
              </div>
            </div>
            <div className="form-group" style={{ marginBottom: 14 }}>
              <label>Avatar <span style={{ fontWeight: 400, color: '#94a3b8' }}>— selected: {newAvatar}</span></label>
              <EmojiPicker emojis={KID_AVATARS} value={newAvatar} onChange={setNewAvatar} />
            </div>
            <button type="submit" className="btn btn-green" disabled={adding}>
              {adding ? 'Adding...' : 'Add Child'}
            </button>
          </form>
        )}
      </div>

      {/* Kids list */}
      {kids.length === 0 ? (
        <div className="empty-text">No children added yet. Use "+ Add Child" above to get started.</div>
      ) : (
        <div className="kids-list">
          <div className="kids-list-header">
            <span>👤 Name</span>
            <span>⭐ Balance</span>
            <span>⚡ Actions</span>
          </div>
          {kids.map(kid => {
            const tier = getKidTier(getBalance(kid.id))
            return (
            <div key={kid.id} className="kid-card">
              <div className="kid-card-main">
                <div className="kid-card-identity">
                  <span className="kid-card-avatar">{kid.avatar || '🐶'}</span>
                  <div>
                    <div className="kid-card-name">{kid.name}</div>
                    {kid.age != null && (
                      <div className="kid-card-username">🎂 {kid.age} yrs</div>
                    )}
                    <span className={`kid-badge ${tier.className}`}>⭐ {tier.label}</span>
                  </div>
                </div>
                <div className="kid-card-balance">
                  <div className="kid-balance-ring">
                    <div className="kid-balance-num">{getBalance(kid.id)}</div>
                    <div className="kid-balance-caption">Points</div>
                    <button className="kid-balance-view" onClick={e => { e.stopPropagation(); setSelectedKid(kid) }}>
                      👁 View
                    </button>
                  </div>
                </div>
                <div className="kid-card-actions" onClick={e => e.stopPropagation()}>
                  <button
                    className="kid-action-btn outline"
                    onClick={() => {
                      setChangingPwdFor(changingPwdFor === kid.id ? null : kid.id)
                      setAdjustFor(null); setAdjustMode(null); setReportFor(null); setNewPwd(''); setPwdError('')
                      setChangingBirthdateFor(null); setBirthdateError('')
                    }}
                  >
                    <span className="btn-label">🔑 {changingPwdFor === kid.id ? 'Cancel' : 'PIN'}</span>
                  </button>
                  <button
                    className="kid-action-btn outline"
                    onClick={() => {
                      const opening = changingBirthdateFor !== kid.id
                      setChangingBirthdateFor(opening ? kid.id : null)
                      setBirthMonthEdit(opening ? String(kid.birthMonth || '') : '')
                      setBirthYearEdit(opening ? String(kid.birthYear || '') : '')
                      setBirthdateError('')
                      setAdjustFor(null); setAdjustMode(null); setReportFor(null); setChangingPwdFor(null)
                    }}
                  >
                    <span className="btn-label">🎂 {changingBirthdateFor === kid.id ? 'Cancel' : 'Birthday'}</span>
                  </button>
                  <button
                    className="kid-action-btn green"
                    onClick={() => {
                      const opening = !(adjustFor === kid.id && adjustMode === 'bonus')
                      setAdjustFor(opening ? kid.id : null)
                      setAdjustMode(opening ? 'bonus' : null)
                      setChangingPwdFor(null); setReportFor(null); setChangingBirthdateFor(null)
                      setAdjustPts(''); setAdjustMessage(''); setAdjustError(''); setAdjustSuccess('')
                    }}
                  >
                    <span className="btn-label">🎁 {adjustFor === kid.id && adjustMode === 'bonus' ? 'Cancel' : 'Award Bonus'}</span>
                  </button>
                  <button
                    className="kid-action-btn red"
                    onClick={() => {
                      const opening = !(adjustFor === kid.id && adjustMode === 'remove')
                      setAdjustFor(opening ? kid.id : null)
                      setAdjustMode(opening ? 'remove' : null)
                      setChangingPwdFor(null); setReportFor(null); setChangingBirthdateFor(null)
                      setAdjustPts(''); setAdjustMessage(''); setAdjustError(''); setAdjustSuccess('')
                    }}
                  >
                    <span className="btn-label">⊖ {adjustFor === kid.id && adjustMode === 'remove' ? 'Cancel' : 'Remove Points'}</span>
                  </button>
                  <button
                    className="kid-action-btn outline"
                    style={{ gridColumn: '1 / -1' }}
                    onClick={() => { toggleReport(kid); setChangingBirthdateFor(null) }}
                  >
                    <span className="btn-label">📊 {reportFor === kid.id ? 'Hide Report' : 'Report'}</span>
                  </button>
                </div>
              </div>
              {reportFor === kid.id && (
                <div className="kid-card-panel" onClick={e => e.stopPropagation()} style={{ background: '#f8fafc', borderRadius: 12, padding: '12px 16px' }}>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                    <button
                      className={`btn btn-sm ${reportPeriod === 'weekly' ? 'btn-green' : 'btn-outline'}`}
                      onClick={() => changeReportPeriod(kid.id, 'weekly')}
                    >
                      Weekly
                    </button>
                    <button
                      className={`btn btn-sm ${reportPeriod === 'monthly' ? 'btn-green' : 'btn-outline'}`}
                      onClick={() => changeReportPeriod(kid.id, 'monthly')}
                    >
                      Monthly
                    </button>
                  </div>
                  {reportLoading && <div className="empty-text">Loading report...</div>}
                  {reportError && <div className="error-msg">{reportError}</div>}
                  {!reportLoading && !reportError && reportData && (
                    <div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '8px 14px', minWidth: 110 }}>
                          <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Tasks Done</div>
                          <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>{reportData.tasksCompleted}</div>
                        </div>
                        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '8px 14px', minWidth: 110 }}>
                          <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Points Earned</div>
                          <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#059669' }}>+{reportData.pointsEarned}</div>
                        </div>
                        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '8px 14px', minWidth: 110 }}>
                          <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Points Spent</div>
                          <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#dc2626' }}>-{reportData.pointsSpent}</div>
                        </div>
                        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '8px 14px', minWidth: 110 }}>
                          <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Current Balance</div>
                          <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>{reportData.currentBalance}</div>
                        </div>
                      </div>
                      {reportData.weeklySummary && (reportData.weeklySummary.regularChores.length > 0 || reportData.weeklySummary.missedChores.length > 0) && (
                        <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: 10, padding: '12px 14px', marginBottom: 12 }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0f766e', marginBottom: 8 }}>🗓️ Last 7 Days at a Glance</div>
                          {reportData.weeklySummary.regularChores.length > 0 && (
                            <div style={{ marginBottom: reportData.weeklySummary.missedChores.length > 0 ? 10 : 0 }}>
                              <div style={{ fontSize: '0.72rem', color: '#64748b', marginBottom: 4 }}>Doing regularly</div>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                {reportData.weeklySummary.regularChores.map((c, i) => (
                                  <span key={i} style={{ background: '#ccfbf1', color: '#0d9488', borderRadius: 999, padding: '3px 10px', fontSize: '0.78rem', fontWeight: 600 }}>
                                    {c.imageEmoji} {c.title} · {c.count}×
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                          {reportData.weeklySummary.missedChores.length > 0 && (
                            <div>
                              <div style={{ fontSize: '0.72rem', color: '#64748b', marginBottom: 4 }}>Missing sometimes</div>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                {reportData.weeklySummary.missedChores.map((c, i) => (
                                  <span key={i} style={{ background: '#fed7aa', color: '#c2410c', borderRadius: 999, padding: '3px 10px', fontSize: '0.78rem', fontWeight: 600 }}>
                                    {c.imageEmoji} {c.title} · {c.count}× {c.kind === 'expired' ? '(never done)' : '(rolled over)'}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                      {reportData.tasks.length === 0 ? (
                        <div className="empty-text">No completed tasks in this period.</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
                          {reportData.tasks.map((t, i) => (
                            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '6px 10px' }}>
                              <span style={{ fontSize: '1.1rem' }}>{t.imageEmoji}</span>
                              <span style={{ flex: 1, fontSize: '0.85rem', color: '#334155' }}>{t.title}</span>
                              <span className="points-badge">+{t.points}</span>
                              <span style={{ fontSize: '0.72rem', color: '#94a3b8', minWidth: 90, textAlign: 'right' }}>
                                {new Date(t.completedAt).toLocaleDateString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', margin: '14px 0 6px' }}>🛍️ Shopping</div>
                      {reportData.purchases.length === 0 ? (
                        <div className="empty-text">No purchases in this period.</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
                          {reportData.purchases.map((p, i) => (
                            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '6px 10px' }}>
                              <span style={{ fontSize: '1.1rem' }}>🎁</span>
                              <span style={{ flex: 1, fontSize: '0.85rem', color: '#334155' }}>{p.title}</span>
                              <span className="points-badge" style={{ background: '#fee2e2', color: '#dc2626', borderColor: '#fecaca' }}>-{p.points}</span>
                              <span style={{ fontSize: '0.72rem', color: '#94a3b8', minWidth: 90, textAlign: 'right' }}>
                                {new Date(p.purchasedAt).toLocaleDateString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {changingPwdFor === kid.id && (
                <div className="kid-card-panel" onClick={e => e.stopPropagation()} style={{ background: '#f8fafc', borderRadius: 12, padding: '12px 16px' }}>
                  {pwdError && <div className="error-msg" style={{ marginBottom: 8 }}>{pwdError}</div>}
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginBottom: 6 }}>{PIN_REQUIREMENTS_HINT}</div>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      inputMode="numeric"
                      maxLength={6}
                      value={newPwd}
                      onChange={e => setNewPwd(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="e.g. 482910"
                      style={{ padding: '7px 12px', border: '1px solid #cbd5e1', borderRadius: 7, fontSize: '0.9rem', width: 240 }}
                    />
                    <button className="btn btn-green btn-sm" onClick={() => handleChangePassword(kid)} disabled={savingPwd}>
                      {savingPwd ? 'Saving...' : 'Save PIN'}
                    </button>
                  </div>
                </div>
              )}
              {changingBirthdateFor === kid.id && (
                <div className="kid-card-panel" onClick={e => e.stopPropagation()} style={{ background: '#f8fafc', borderRadius: 12, padding: '12px 16px' }}>
                  {birthdateError && <div className="error-msg" style={{ marginBottom: 8 }}>{birthdateError}</div>}
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginBottom: 6 }}>
                    Used to show {kid.name}'s approximate age.
                  </div>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <select
                      value={birthMonthEdit}
                      onChange={e => setBirthMonthEdit(e.target.value)}
                      style={{ padding: '7px 12px', border: '1px solid #cbd5e1', borderRadius: 7, fontSize: '0.9rem' }}
                    >
                      <option value="">Month</option>
                      {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                    </select>
                    <select
                      value={birthYearEdit}
                      onChange={e => setBirthYearEdit(e.target.value)}
                      style={{ padding: '7px 12px', border: '1px solid #cbd5e1', borderRadius: 7, fontSize: '0.9rem' }}
                    >
                      <option value="">Year</option>
                      {BIRTH_YEAR_OPTIONS.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                    <button className="btn btn-green btn-sm" onClick={() => handleChangeBirthdate(kid)} disabled={savingBirthdate}>
                      {savingBirthdate ? 'Saving...' : 'Save Birthday'}
                    </button>
                  </div>
                </div>
              )}
              {adjustFor === kid.id && (() => {
                  const currentBal = getBalance(kid.id)
                  const pts = Number(adjustPts)
                  const validPts = !isNaN(pts) && pts > 0
                  const isBonus = adjustMode === 'bonus'
                  const theme = isBonus
                    ? { bg: '#f0fdf4', border: '#bbf7d0', text: '#166534', chipBg: '#dcfce7', chipBorder: '#bbf7d0' }
                    : { bg: '#fef2f2', border: '#fecaca', text: '#991b1b', chipBg: '#fee2e2', chipBorder: '#fecaca' }
                  return (
                    <div className="kid-card-panel" onClick={e => e.stopPropagation()} style={{ background: theme.bg, borderRadius: 12, padding: '14px 16px', border: `1px solid ${theme.border}` }}>
                        <div style={{ fontWeight: 600, color: theme.text, marginBottom: 10, fontSize: '0.9rem' }}>
                          {isBonus ? '🌟 Award Bonus' : '➖ Remove Points'} — {kid.name}
                        </div>
                        {adjustError && <div className="error-msg" style={{ marginBottom: 8 }}>{adjustError}</div>}
                        {adjustSuccess && <div style={{ color: '#059669', fontSize: '0.85rem', marginBottom: 8 }}>{adjustSuccess}</div>}
                        <div style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: 10 }}>
                          Current balance: <strong>{currentBal} pts</strong>
                        </div>
                        <div style={{ marginBottom: 10 }}>
                          <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: 5 }}>Quick select:</div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {[5, 10, 15, 20, 50].map(n => (
                              <button
                                key={n}
                                className="btn btn-sm"
                                style={{
                                  background: adjustPts === String(n) ? theme.text : theme.chipBg,
                                  color: adjustPts === String(n) ? '#fff' : theme.text,
                                  border: `1px solid ${theme.chipBorder}`, fontWeight: 600,
                                }}
                                onClick={() => setAdjustPts(String(n))}
                              >
                                {n} pts
                              </button>
                            ))}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap', marginBottom: 4 }}>
                          <input
                            type="number"
                            min="1"
                            value={adjustPts}
                            onChange={e => setAdjustPts(e.target.value)}
                            placeholder="Custom pts"
                            style={{ padding: '7px 12px', border: `1px solid ${theme.chipBorder}`, borderRadius: 7, fontSize: '0.9rem', width: 110 }}
                          />
                          <div>
                            <input
                              type="text"
                              value={adjustMessage}
                              onChange={e => setAdjustMessage(e.target.value.slice(0, MAX_ADJUST_MESSAGE))}
                              maxLength={MAX_ADJUST_MESSAGE}
                              placeholder={isBonus ? 'Why? e.g. Great job!' : 'Why? e.g. Broke curfew'}
                              style={{ padding: '7px 12px', border: `1px solid ${theme.chipBorder}`, borderRadius: 7, fontSize: '0.9rem', width: 200 }}
                            />
                            <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: 2, textAlign: 'right' }}>
                              {adjustMessage.length}/{MAX_ADJUST_MESSAGE}
                            </div>
                          </div>
                          <button
                            className="btn btn-sm"
                            style={{ background: theme.text, color: '#fff', border: 'none' }}
                            onClick={() => handleAdjust(kid)}
                            disabled={adjustLoading || !validPts || (!isBonus && currentBal < pts)}
                          >
                            {adjustLoading ? 'Saving...' : isBonus ? '🌟 Award Bonus' : '➖ Remove Points'}
                          </button>
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 8 }}>
                          Your message will be recorded in {kid.name}'s wallet history.
                        </div>
                    </div>
                  )
                })()}
            </div>
            )
          })}
          <div className="kids-encourage-banner">
            <div className="kids-encourage-icon">🏆</div>
            <div>
              <div className="kids-encourage-title">Great job!</div>
              <div className="kids-encourage-text">Encourage your kids to earn more points and unlock exciting rewards.</div>
            </div>
          </div>
        </div>
      )}

      {selectedKid && (
        <KidWalletModal kid={selectedKid} onClose={() => setSelectedKid(null)} />
      )}
    </div>
  )
}

// ─── Home screen ──────────────────────────────────────────────────────────────

function HomeNavTile({ icon, iconColor, bg, border, label, text, badge, showNew, onClick, tourId }) {
  return (
    <button
      onClick={onClick}
      data-tour={tourId}
      style={{
        position: 'relative',
        display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center',
        background: bg, border: `1px solid ${border}`, borderRadius: 18,
        padding: '20px 14px', cursor: 'pointer',
        boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
      }}
    >
      {badge > 0 && (
        <span style={{
          position: 'absolute', top: 10, right: 10, minWidth: 22, height: 22, padding: '0 5px',
          borderRadius: 999, background: '#dc2626', color: '#fff', fontSize: '0.72rem', fontWeight: 800,
          display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 6px rgba(220,38,38,0.4)',
        }}>
          {badge > 99 ? '99+' : badge}
        </span>
      )}
      {showNew && <NewBadge style={{ position: 'absolute', top: 10, right: 10 }} />}
      <span style={{
        width: 56, height: 56, borderRadius: '50%', background: iconColor, color: '#fff',
        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.6rem',
        marginBottom: 10, boxShadow: `0 4px 10px ${iconColor}55`,
      }}>
        {icon}
      </span>
      <span style={{ fontWeight: 800, color: '#1e293b', fontSize: '0.95rem' }}>{label}</span>
      <span style={{ fontSize: '0.76rem', color: '#78716c', marginTop: 3, lineHeight: 1.35 }}>{text}</span>
    </button>
  )
}

function kidLookup(kids) {
  const map = {}
  kids.forEach(k => { map[k.id] = k })
  return map
}

function PendingApprovalsModal({ items, kidsById, onClose, onChanged }) {
  const [busyKey, setBusyKey] = useState(null)
  const [error, setError] = useState('')

  async function handle(item, action) {
    const key = `${item.type}-${item.id}`
    setBusyKey(key)
    setError('')
    try {
      if (item.type === 'chore') {
        await (action === 'approve' ? api.approveChore(item.id) : api.rejectChore(item.id))
      } else if (item.type === 'daily') {
        await (action === 'approve' ? api.approveDailyChore(item.id) : api.rejectDailyChore(item.id))
      } else {
        await (action === 'approve' ? api.approveShopPurchase(item.id) : api.rejectShopPurchase(item.id))
      }
      onChanged()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyKey(null)
    }
  }

  const TYPE_LABEL = { chore: '✅ Chore', daily: '📅 Daily Chore', shop: '🛍️ Shop Purchase' }

  return createPortal(
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 520, maxHeight: '85vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.25)' }}
      >
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 700, fontSize: '1.05rem', color: '#1e293b' }}>⏳ Needs Your Approval</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8', lineHeight: 1 }}>✕</button>
        </div>

        <div style={{ overflowY: 'auto', padding: '14px 20px' }}>
          {error && <div className="error-msg" style={{ marginBottom: 10 }}>{error}</div>}
          {items.length === 0 ? (
            <div className="empty-text">All caught up! 🎉</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {items.map(item => {
                const kid = kidsById[item.kidId]
                const key = `${item.type}-${item.id}`
                const busy = busyKey === key
                return (
                  <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '10px 12px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '1.2rem', flexShrink: 0 }}>{item.imageEmoji}</span>
                    <div style={{ flex: 1, minWidth: 140 }}>
                      <div style={{ fontWeight: 600, color: '#1e293b', fontSize: '0.88rem' }}>{item.title}</div>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                        {TYPE_LABEL[item.type]} · {kid ? `${kid.avatar || ''} ${kid.name}` : 'Unknown kid'} · {item.points} pts
                      </div>
                    </div>
                    <button className="btn btn-green btn-sm" disabled={busy} onClick={() => handle(item, 'approve')}>
                      {busy ? '…' : '✓ Approve'}
                    </button>
                    <button className="btn btn-red btn-sm" disabled={busy} onClick={() => handle(item, 'reject')}>
                      ✕ Reject
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}

const coGuardianInviteSeenKey = userId => `coGuardianInviteSeen_${userId}`

// One-time onboarding nudge: only the primary guardian can add a co-guardian
// (co-guardians can't invite their own), and only while the family doesn't
// already have one. Dismissing it (either way) hides it for good -- same
// per-profile localStorage pattern as the Tip of the Day dismiss.
function CoGuardianInviteBanner({ userId, isCoGuardian, onNavigate }) {
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem(coGuardianInviteSeenKey(userId)) === '1'
  )
  const [info, setInfo] = useState(null)

  useEffect(() => {
    if (dismissed || isCoGuardian) return
    let cancelled = false
    api.getCoGuardian().then(data => { if (!cancelled) setInfo(data) }).catch(() => {})
    return () => { cancelled = true }
  }, [dismissed, isCoGuardian])

  function dismiss() {
    setDismissed(true)
    localStorage.setItem(coGuardianInviteSeenKey(userId), '1')
  }

  if (dismissed || isCoGuardian || !info || info.coGuardian) return null

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 14, background: '#fff7ed', border: '1px solid #fed7aa',
      borderRadius: 18, padding: '16px 18px', marginBottom: 16,
    }}>
      <span style={{ fontSize: '1.6rem', flexShrink: 0 }}>👪</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 800, color: '#9a3412', fontSize: '0.92rem' }}>Invite your co-parent</div>
        <div style={{ fontSize: '0.78rem', color: '#78716c', marginTop: 2 }}>
          Share chore approvals and rewards together — add a co-guardian from the Admin Panel.
        </div>
      </div>
      <button
        onClick={() => { onNavigate('admin'); dismiss() }}
        style={{
          flexShrink: 0, background: '#ea580c', color: '#fff', border: 'none', borderRadius: 10,
          padding: '8px 14px', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer',
        }}
      >
        Invite →
      </button>
      <button
        onClick={dismiss}
        aria-label="Dismiss"
        style={{ flexShrink: 0, background: 'none', border: 'none', color: '#c2824f', fontSize: '1.1rem', cursor: 'pointer', padding: 4 }}
      >
        ✕
      </button>
    </div>
  )
}

// Covers a guardian who skips the equivalent card on the profile-picker
// screen (profiles.jsx) and goes straight into their dashboard with zero
// kids -- the same unmissable prompt, just reached a different way. Not
// dismissible: the trigger (zero kids) is itself a one-time condition that
// resolves for good the moment they add a child, same as its profile-picker
// counterpart.
function FirstFamilySetupBanner({ isCoGuardian, onNavigate }) {
  const [hasCoGuardian, setHasCoGuardian] = useState(null)

  useEffect(() => {
    if (isCoGuardian) return
    let cancelled = false
    api.getCoGuardian().then(data => { if (!cancelled) setHasCoGuardian(!!data.coGuardian) }).catch(() => {})
    return () => { cancelled = true }
  }, [isCoGuardian])

  const showInvite = !isCoGuardian && hasCoGuardian === false

  return (
    <div style={{
      background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 18,
      padding: '18px 20px', marginBottom: 16, textAlign: 'center',
    }}>
      <div style={{ fontSize: '1.6rem', marginBottom: 6 }}>👪</div>
      <div style={{ fontWeight: 800, color: '#9a3412', fontSize: '1rem', marginBottom: 4 }}>
        Let's set up your family
      </div>
      <div style={{ fontSize: '0.85rem', color: '#78716c', marginBottom: 14 }}>
        Add your first child so they can start earning points{showInvite ? ', or invite your co-parent to help manage everything together' : ''}.
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button
          onClick={() => onNavigate('kids')}
          style={{ background: '#ea580c', color: '#fff', border: 'none', borderRadius: 10, padding: '11px 16px', fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer' }}
        >
          🧒 Add Your First Child
        </button>
        {showInvite && (
          <button
            onClick={() => onNavigate('admin')}
            style={{ background: '#fff', color: '#9a3412', border: '1.5px solid #fdba74', borderRadius: 10, padding: '11px 16px', fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer' }}
          >
            🧑 Invite Co-Parent
          </button>
        )}
      </div>
    </div>
  )
}

function WeeklySnapshotStrip({ kids, kidsLoaded, onNavigate }) {
  const [reports, setReports] = useState(null)

  useEffect(() => {
    if (!kidsLoaded) return
    if (kids.length === 0) { setReports([]); return }
    let cancelled = false
    Promise.all(kids.map(k => api.getKidReport(k.id, 'weekly').catch(() => null)))
      .then(results => { if (!cancelled) setReports(results.filter(Boolean)) })
      .catch(() => { if (!cancelled) setReports([]) })
    return () => { cancelled = true }
  }, [kids, kidsLoaded])

  if (reports === null || reports.length === 0) return null

  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ fontSize: '0.85rem', color: '#94a3b8', fontWeight: 700, letterSpacing: '0.02em', marginBottom: 10 }}>
        THIS WEEK
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {reports.map(r => {
          const kid = kids.find(k => k.id === r.kidId)
          return (
            <button
              key={r.kidId}
              onClick={() => onNavigate('kids')}
              style={{
                display: 'flex', alignItems: 'center', gap: 14, width: '100%', textAlign: 'left',
                background: '#fff', border: '1px solid #f1f5f9', borderRadius: 16,
                padding: '14px 16px', cursor: 'pointer', boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
              }}
            >
              <span style={{
                width: 42, height: 42, borderRadius: '50%', background: '#f1f5f9', flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.3rem',
              }}>
                {kid?.avatar || '🧒'}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 800, color: '#1e293b', fontSize: '0.92rem' }}>{r.kidName}</div>
                <div style={{ fontSize: '0.78rem', color: '#78716c', marginTop: 2 }}>
                  {r.tasksCompleted === 0
                    ? 'No tasks completed yet this week'
                    : `${r.tasksCompleted} task${r.tasksCompleted === 1 ? '' : 's'} done · ${r.pointsEarned} pts earned`}
                </div>
              </div>
              <span style={{ fontSize: '1.3rem', color: '#cbd5e1', flexShrink: 0 }}>→</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function GuardianHomeScreen({ name, userId, isCoGuardian, kids, kidsLoaded, onNavigate, readingLogIsNew }) {
  const [pendingItems, setPendingItems] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const kidsById = kidLookup(kids)

  const loadPending = useCallback(() => {
    if (!kidsLoaded) return
    Promise.all([
      api.getChores('pending'),
      api.getShopPurchases(),
      Promise.all(kids.map(k => api.getDailyChores(k.id).catch(() => null))),
    ])
      .then(([chores, purchases, dailyResults]) => {
        const choreItems = (Array.isArray(chores) ? chores : []).map(c => ({
          type: 'chore', id: c.id, title: c.title, imageEmoji: c.imageEmoji || '📋',
          points: c.points, kidId: c.completedByKidId || c.assignedKidId,
        }))
        const shopItems = (Array.isArray(purchases) ? purchases : [])
          .filter(p => p.status === 'pending')
          .map(p => ({ type: 'shop', id: p.id, title: p.itemName, imageEmoji: p.imageEmoji || '🎁', points: p.cost, kidId: p.kidId }))
        const dailyItems = dailyResults.flatMap(d => {
          const items = Array.isArray(d?.items) ? d.items : []
          return items.filter(i => i.status === 'pending').map(i => ({
            type: 'daily', id: i.id, title: i.title, imageEmoji: i.imageEmoji || '✅',
            points: i.points, kidId: d.kidId,
          }))
        })
        setPendingItems([...choreItems, ...dailyItems, ...shopItems])
      })
      .catch(() => setPendingItems([]))
  }, [kids, kidsLoaded])

  useEffect(() => { loadPending() }, [loadPending])

  const pendingCount = pendingItems?.length ?? null
  const choresPendingCount = pendingItems?.filter(i => i.type === 'chore' || i.type === 'daily').length ?? null
  const shopPendingCount = pendingItems?.filter(i => i.type === 'shop').length ?? null

  return (
    <div>
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 8 }}>
          Hi {name}! <span style={{ fontSize: '1.25rem' }}>👋</span>
        </div>
        <div style={{ fontSize: '0.92rem', color: '#64748b', marginTop: 3 }}>Here's what's happening with your family today.</div>
      </div>

      {kidsLoaded && kids.length === 0 ? (
        <FirstFamilySetupBanner isCoGuardian={isCoGuardian} onNavigate={onNavigate} />
      ) : (
        <CoGuardianInviteBanner userId={userId} isCoGuardian={isCoGuardian} onNavigate={onNavigate} />
      )}

      <div
        role={pendingCount > 0 ? 'button' : undefined}
        tabIndex={pendingCount > 0 ? 0 : undefined}
        onClick={() => pendingCount > 0 && setModalOpen(true)}
        onKeyDown={e => pendingCount > 0 && (e.key === 'Enter' || e.key === ' ') && setModalOpen(true)}
        style={{
          background: '#fff', borderRadius: 20, padding: '26px 22px',
          boxShadow: '0 4px 16px rgba(0,0,0,0.06)', textAlign: 'center', marginBottom: 22,
          border: '1px solid #f1f5f9', cursor: pendingCount > 0 ? 'pointer' : 'default',
        }}
      >
        <div style={{ fontSize: '0.85rem', color: '#94a3b8', fontWeight: 700, letterSpacing: '0.02em', marginBottom: 10 }}>NEEDS YOUR ATTENTION</div>
        {pendingCount === null ? (
          <div style={{ fontSize: '0.9rem', color: '#94a3b8', padding: '14px 0' }}>Loading…</div>
        ) : pendingCount === 0 ? (
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#059669', padding: '6px 0' }}>🎉 All caught up!</div>
        ) : (
          <>
            <div style={{ fontSize: '2.8rem', fontWeight: 800, color: '#ea580c', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, lineHeight: 1 }}>
              {pendingCount} <span style={{ fontSize: '1.9rem' }}>⏳</span>
            </div>
            <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: 9 }}>
              {pendingCount === 1 ? 'item is' : 'items are'} waiting for your approval — tap to review
            </div>
          </>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <HomeNavTile icon="✅" iconColor="#0d9488" bg="#f0fdfa" border="#99f6e4" label="Chores" text="Review & assign" badge={choresPendingCount} onClick={() => onNavigate('chores')} tourId="home-chores-tile" />
        <HomeNavTile icon="🛍️" iconColor="#d97706" bg="#fffbeb" border="#fde68a" label="Shop" text="Manage rewards" badge={shopPendingCount} onClick={() => onNavigate('shop')} tourId="home-shop-tile" />
        <HomeNavTile icon="🌱" iconColor="#7c3aed" bg="#f5f3ff" border="#ddd6fe" label="Learn & Grow" text="Lessons, quests & reading" showNew={readingLogIsNew} onClick={() => onNavigate('learn')} tourId="home-learngrow-tile" />
        <HomeNavTile icon="👨‍👩‍👧" iconColor="#db2777" bg="#fdf2f8" border="#fbcfe8" label="Kids" text="Profiles & points" onClick={() => onNavigate('kids')} tourId="home-kids-tile" />
      </div>

      <WeeklySnapshotStrip kids={kids} kidsLoaded={kidsLoaded} onNavigate={onNavigate} />

      {modalOpen && (
        <PendingApprovalsModal
          items={pendingItems || []}
          kidsById={kidsById}
          onClose={() => setModalOpen(false)}
          onChanged={loadPending}
        />
      )}
    </div>
  )
}

// ─── Guardian Dashboard Shell ──────────────────────────────────────────────────

export default function GuardianDashboard() {
  const { user, logout, switchProfile } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = searchParams.get('tab') || 'home'
  const setTab = useCallback(next => {
    setSearchParams(next === 'home' ? {} : { tab: next })
  }, [setSearchParams])
  useEffect(() => { window.scrollTo(0, 0) }, [tab])
  const [kids, setKids] = useState([])
  const [kidsLoaded, setKidsLoaded] = useState(false)
  const [wallets, setWallets] = useState([])

  function getKidBalance(kidId) {
    const w = wallets.find(w => w.kidId === kidId)
    return w ? w.balance : 0
  }

  function refreshWallets() {
    api.getAllWallets()
      .then(data => setWallets(Array.isArray(data) ? data : []))
      .catch(() => {})
  }

  // Re-fetches on every tab switch (not just on mount) -- KidsTab keeps its
  // own independent kids list, so adding a child there wouldn't otherwise be
  // reflected here until a full reload, leaving the home screen's "no kids
  // yet" banner stuck on even after the first child was added.
  useEffect(() => {
    api.getKids()
      .then(data => setKids(Array.isArray(data) ? data : []))
      .catch(() => {})
      .finally(() => setKidsLoaded(true))
    refreshWallets()
  }, [tab])

  return (
    <div className="app-container">
      <AppNavbar
        variant="guardian"
        userName={user.name}
        onLogout={logout}
        onSwitchProfile={() => { switchProfile(); navigate('/profiles') }}
        tab={tab}
        setTab={setTab}
        role="guardian"
      />

      <div className="main-content">
        {tab === 'home' && <GuardianHomeScreen name={user.name} userId={user.id} isCoGuardian={!!user.coGuardianOf} kids={kids} kidsLoaded={kidsLoaded} onNavigate={setTab} readingLogIsNew={user.readingLogIsNew} />}

        {tab !== 'home' && kids.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 14, padding: '10px 14px', background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
            <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600, marginRight: 2 }}>⭐ Points:</span>
            {kids.map(kid => (
              <span key={kid.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 20, padding: '4px 12px', fontSize: '0.82rem' }}>
                <span>{kid.avatar || '🐶'}</span>
                <span style={{ color: '#334155' }}>{kid.name}</span>
                <strong style={{ color: '#0d9488' }}>{getKidBalance(kid.id)} pts</strong>
              </span>
            ))}
            <button
              onClick={refreshWallets}
              title="Refresh balances"
              style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: '0.8rem', padding: '2px 6px' }}
            >
              ↻
            </button>
          </div>
        )}

        {tab !== 'home' && kids.length === 0 && (
          <div style={{
            background: 'linear-gradient(135deg, #f0fdfa, #f0fdf4)',
            border: '1px solid #99f6e4',
            borderRadius: 12,
            padding: '16px 20px',
            marginBottom: 16,
            display: 'flex',
            gap: 14,
            alignItems: 'flex-start',
          }}>
            <span style={{ fontSize: '1.6rem', flexShrink: 0 }}>👑</span>
            <div>
              <div style={{ fontWeight: 700, color: '#1e40af', fontSize: '0.95rem', marginBottom: 4 }}>
                You are the Family Admin
              </div>
              <div style={{ color: '#334155', fontSize: '0.875rem', lineHeight: 1.5 }}>
                Welcome to Reward Ur Kids! To get started, head to the{' '}
                <button
                  onClick={() => setTab('kids')}
                  style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 600, cursor: 'pointer', padding: 0, fontSize: 'inherit' }}
                >
                  Kids
                </button>{' '}
                tab to add your children, and the{' '}
                <button
                  onClick={() => setTab('admin')}
                  style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 600, cursor: 'pointer', padding: 0, fontSize: 'inherit' }}
                >
                  Admin Panel
                </button>{' '}
                tab to invite a co-guardian. Only you (the family admin) can manage family members.
              </div>
            </div>
          </div>
        )}

        {tab === 'chores'    && <ChoresTab kids={kids} />}
        {tab === 'shop'      && <ShopTab kids={kids} />}
        {tab === 'learn' && <GuardianLearnGrowTab />}
        {tab === 'kids'      && <KidsTab />}
        {tab === 'admin'     && <AdminPanelTab />}
        {tab === 'refer'     && <ReferralsTab />}
        {tab === 'messages'  && <MessagesTab />}
        {tab === 'help'      && <HelpTab role="guardian" />}
        {tab === 'contact'   && <ContactUs />}
      </div>
      <BottomNav
        variant="guardian"
        active={tab}
        onChange={setTab}
        items={[
          { key: 'home', icon: '🏠', label: 'Home' },
          { key: 'chores', icon: '✅', label: 'Chores' },
          { key: 'shop', icon: '🛍️', label: 'Shop' },
          { key: 'learn', icon: '🌱', label: 'Learn' },
          { key: 'kids', icon: '👨‍👩‍👧', label: 'Kids' },
        ]}
      />
    </div>
  )
}
