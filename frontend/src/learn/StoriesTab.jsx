import { useState, useEffect, useCallback } from 'react'
import { api } from '../api.js'
import { useAuth } from '../context/AuthContext.jsx'
import StoryReader from './StoryReader.jsx'
import { topicMeta } from './storiesTopicMeta.js'

function NewBadge() {
  return (
    <span style={{
      fontSize: '0.68rem', fontWeight: 800, borderRadius: 999, padding: '2px 8px',
      background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a', flexShrink: 0,
      textTransform: 'uppercase', letterSpacing: '0.03em',
    }}>
      New
    </span>
  )
}

// Stored title is "Story Name · Ages X–Y" -- the age band disambiguates
// same-named stories retold at different reading levels for the guardian
// managing the catalog, but age bands are a guardian-only concept a kid
// never sees, so only the name before "·" ever shows up here.
function storyName(title) {
  const idx = title.indexOf('·')
  return idx === -1 ? title : title.slice(0, idx).trim()
}

const readTogetherKey = userId => `storiesReadTogetherDismissed_${userId}`

function ReadTogetherBanner({ show, onDismiss }) {
  if (!show) return null
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12, background: '#fff7ed', border: '1px solid #fed7aa',
      borderRadius: 10, padding: '10px 14px', marginBottom: 18,
    }}>
      <span style={{ fontSize: '1.3rem', flexShrink: 0 }}>👪</span>
      <div style={{ flex: 1, fontSize: '0.85rem', color: '#78350f' }}>
        One of these is a bit newer — grab a grown-up to read it with you!
      </div>
      <button
        onClick={onDismiss}
        aria-label="Dismiss"
        style={{ background: 'none', border: 'none', color: '#c2824f', fontSize: '1.1rem', cursor: 'pointer', padding: 4, flexShrink: 0 }}
      >
        ✕
      </button>
    </div>
  )
}

// Groups the combined bedtime+moral module list by topic -- bedtime and
// moral topic ids never collide (sleepy-adventures/starlight-dreams vs
// honesty/sharing-kindness/courage), and since the input array is bedtime
// modules followed by moral modules, bedtime topics naturally come first.
function groupByTopic(modules) {
  const byTopic = new Map()
  for (const m of modules) {
    if (!byTopic.has(m.topic)) byTopic.set(m.topic, { topic: m.topic, title: m.topicTitle, emoji: m.topicEmoji, modules: [] })
    byTopic.get(m.topic).modules.push(m)
  }
  return [...byTopic.values()]
}

// One combined "Bedtime & Moral Stories" list -- no tab switcher. Each
// module is tagged with `_section` ('bedtime' | 'moral') when loaded so the
// right content/completion API and copy ("Read" vs "Completed", no quiz vs
// a few questions after) can be picked per-story without needing two
// separate screens.
export default function StoriesTab({ onBalanceChange, onDetailChange }) {
  const { user } = useAuth()
  const [modules, setModules] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [playingModule, setPlayingModule] = useState(null)
  const [justEarned, setJustEarned] = useState(null)
  const [readTogetherDismissed, setReadTogetherDismissed] = useState(
    () => localStorage.getItem(readTogetherKey(user?.id)) === '1'
  )

  const loadModules = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [bedtime, moral] = await Promise.all([api.getBedtimeStories(), api.getMoralStories()])
      setModules([
        ...(Array.isArray(bedtime) ? bedtime : []).map(m => ({ ...m, _section: 'bedtime' })),
        ...(Array.isArray(moral) ? moral : []).map(m => ({ ...m, _section: 'moral' })),
      ])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadModules() }, [loadModules])

  // StoryReader renders its own "← Back" header -- tell LearnGrowTab to hide
  // its own back button while a single story is open, so there's never two
  // stacked back buttons on screen at once.
  useEffect(() => { onDetailChange && onDetailChange(!!playingModule) }, [playingModule, onDetailChange])

  function handleCompleted(points, section) {
    setJustEarned({ points, section })
    onBalanceChange && onBalanceChange()
    loadModules()
    setTimeout(() => setJustEarned(null), 4000)
  }

  if (playingModule) {
    const isBedtime = playingModule._section === 'bedtime'
    return (
      <StoryReader
        module={playingModule}
        onExit={() => setPlayingModule(null)}
        onCompleted={(points) => handleCompleted(points, playingModule._section)}
        getContent={isBedtime ? api.getBedtimeStoryContent : api.getMoralStoryContent}
        completeStory={isBedtime ? api.completeBedtimeStory : api.completeMoralStory}
        topicMeta={topicMeta}
      />
    )
  }

  if (loading) return <div className="loading-text">Loading Stories…</div>

  const topics = groupByTopic(modules)

  return (
    <div>
      <h3 style={{ color: '#334155', margin: '0 0 6px' }}>🌙 Bedtime & Moral Stories</h3>
      <div style={{ background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 10, padding: '10px 14px', marginBottom: 18, color: '#4338ca', fontSize: '0.85rem' }}>
        Calm bedtime reads with no quiz, plus short stories with a lesson and a few simple questions after. Read any story and earn points.
      </div>

      <ReadTogetherBanner
        show={!readTogetherDismissed && modules.some(m => m.ageMax <= 6 && !m.completed)}
        onDismiss={() => {
          setReadTogetherDismissed(true)
          localStorage.setItem(readTogetherKey(user?.id), '1')
        }}
      />

      {justEarned !== null && (
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 14px', marginBottom: 18, color: '#166534', fontSize: '0.9rem', fontWeight: 700 }}>
          {justEarned.section === 'bedtime'
            ? `🌙 Sweet dreams! You earned ${justEarned.points} points.`
            : `🎉 Nice work! You earned ${justEarned.points} points.`}
        </div>
      )}

      {error && <div className="error-msg" style={{ marginBottom: 12 }}>{error}</div>}

      {topics.length === 0 ? (
        <div className="empty-text">Nothing here yet — ask your guardian to turn on a story for you.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 16 }}>
          {topics.map(topic => {
            const meta = topicMeta(topic.topic)
            const isBedtime = topic.modules[0]?._section === 'bedtime'
            const topicIsNew = topic.modules.some(m => m.isNew)
            // A topic with just one enabled story behaves exactly like
            // before: the whole card is one big "Read" button straight
            // into the story.
            if (topic.modules.length === 1) {
              const m = topic.modules[0]
              return (
                <TopicCard key={topic.topic} meta={meta} emoji={topic.emoji} title={topic.title} isNew={topicIsNew}>
                  <button
                    onClick={() => setPlayingModule(m)}
                    style={{
                      marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      paddingTop: 6, background: 'none', border: 'none', cursor: 'pointer', width: '100%', textAlign: 'left',
                    }}
                  >
                    <span style={{
                      fontSize: '0.75rem', fontWeight: 700, borderRadius: 999, padding: '4px 10px',
                      background: m.completed ? '#dcfce7' : '#fff', color: m.completed ? '#166534' : meta.color,
                      border: `1px solid ${m.completed ? '#bbf7d0' : meta.border}`,
                    }}>
                      {m.completed ? (isBedtime ? '✅ Read' : '✅ Completed') : `⭐ Earn ${m.points} pts`}
                    </span>
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: meta.color }}>
                      {m.completed ? 'Read again →' : 'Read →'}
                    </span>
                  </button>
                </TopicCard>
              )
            }
            // More than one story enabled for this topic (e.g. a guardian
            // turned on two age-band versions for the same kid): each is
            // its own pill with its own progress.
            const doneCount = topic.modules.filter(m => m.completed).length
            return (
              <TopicCard key={topic.topic} meta={meta} emoji={topic.emoji} title={topic.title} isNew={topicIsNew}
                badge={`${doneCount}/${topic.modules.length} ${isBedtime ? 'read' : 'done'}`}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 'auto' }}>
                  {topic.modules.map(m => (
                    <button
                      key={m.id}
                      onClick={() => setPlayingModule(m)}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
                        padding: '8px 12px', borderRadius: 10, cursor: 'pointer', textAlign: 'left',
                        background: m.completed ? '#f0fdf4' : '#fff',
                        border: `1px solid ${m.completed ? '#bbf7d0' : meta.border}`,
                      }}
                    >
                      <span style={{ fontSize: '0.85rem', fontWeight: 700, color: m.completed ? '#166534' : '#1e293b' }}>
                        {m.completed ? '✅ ' : ''}{storyName(m.title)}
                      </span>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: m.completed ? '#166534' : meta.color }}>
                        {m.completed ? 'Read' : `⭐ ${m.points} pts`}
                      </span>
                    </button>
                  ))}
                </div>
              </TopicCard>
            )
          })}
        </div>
      )}
    </div>
  )
}

function TopicCard({ meta, emoji, title, isNew, badge, children }) {
  return (
    <div
      style={{
        border: `1px solid ${meta.border}`, background: meta.bg, borderRadius: 18, padding: '20px 18px',
        display: 'flex', flexDirection: 'column', gap: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <div style={{
          width: 52, height: 52, borderRadius: 16, background: '#fff', border: `1px solid ${meta.border}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.7rem', flexShrink: 0,
        }}>
          {emoji}
        </div>
        {badge && (
          <span style={{
            fontSize: '0.72rem', fontWeight: 700, borderRadius: 999, padding: '4px 10px',
            background: '#fff', color: meta.color, border: `1px solid ${meta.border}`, whiteSpace: 'nowrap',
          }}>
            {badge}
          </span>
        )}
      </div>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <span style={{ fontWeight: 800, fontSize: '1.02rem', color: '#1e293b' }}>{title}</span>
          {isNew && <NewBadge />}
        </div>
        <div style={{ fontSize: '0.82rem', color: '#64748b', lineHeight: 1.5 }}>{meta.description}</div>
      </div>
      {children}
    </div>
  )
}
