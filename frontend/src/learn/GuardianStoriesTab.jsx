import { useState, useEffect, useCallback } from 'react'
import { api } from '../api.js'
import StoryReader from './StoryReader.jsx'
import Toggle from '../futureready/Toggle.jsx'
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

// Per-module "which kids can see this" picker -- only worth showing once
// there's more than one kid to choose between. `selectedIds === null` means
// "every kid in the family" (the default, and what a fresh toggle-on uses),
// so every chip renders checked until a guardian narrows it down.
function KidPicker({ kids, selectedIds, disabled, onChange, accentColor, accentBg }) {
  const isAll = selectedIds === null

  function toggle(kidId) {
    const current = isAll ? kids.map(k => k.id) : selectedIds
    const next = current.includes(kidId) ? current.filter(id => id !== kidId) : [...current, kidId]
    if (next.length === 0) return  // must stay enabled for at least one kid
    onChange(next.length === kids.length ? null : next)
  }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, width: '100%', marginTop: 2 }}>
      <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>For:</span>
      {kids.map(k => {
        const checked = isAll || selectedIds.includes(k.id)
        return (
          <button
            key={k.id}
            type="button"
            disabled={disabled}
            onClick={() => toggle(k.id)}
            style={{
              fontSize: '0.74rem', fontWeight: 600, borderRadius: 999, padding: '3px 10px',
              border: `1px solid ${checked ? accentColor : '#e2e8f0'}`,
              background: checked ? accentBg : '#fff',
              color: checked ? accentColor : '#94a3b8',
              cursor: disabled ? 'default' : 'pointer',
            }}
          >
            {k.avatar} {k.name}
          </button>
        )
      })}
    </div>
  )
}

// Which kids have already finished this story, each with a way to let them
// do it again -- clearing the completion doesn't touch the points they
// already earned, it just lets them earn points for it again.
function CompletionStatus({ completions, disabled, onRedo, label }) {
  if (!completions || completions.length === 0) return null
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, width: '100%', marginTop: 2 }}>
      <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{label}</span>
      {completions.map(c => (
        <span
          key={c.kidId}
          style={{
            display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', fontWeight: 600,
            borderRadius: 999, padding: '3px 6px 3px 10px', background: '#f0fdf4',
            border: '1px solid #bbf7d0', color: '#166534',
          }}
        >
          ✅ {c.kidName}
          <button
            type="button"
            title={`Let ${c.kidName} do this again`}
            disabled={disabled}
            onClick={() => onRedo(c)}
            style={{
              background: 'none', border: 'none', cursor: disabled ? 'default' : 'pointer',
              fontSize: '0.85rem', color: '#166534', padding: '2px 4px', lineHeight: 1,
            }}
          >
            ↺
          </button>
        </span>
      ))}
    </div>
  )
}

// Groups the combined bedtime+moral module list by topic -- see
// learn/StoriesTab.jsx for why bedtime and moral topics can share one list
// without id collisions, and why bedtime topics end up listed first.
function groupByTopic(modules) {
  const byTopic = new Map()
  for (const m of modules) {
    if (!byTopic.has(m.topic)) byTopic.set(m.topic, { topic: m.topic, title: m.topicTitle, emoji: m.topicEmoji, modules: [] })
    byTopic.get(m.topic).modules.push(m)
  }
  return [...byTopic.values()]
}

// Editable point value for one age band -- commits on blur or Enter, and
// only if it actually changed to something valid. Kids' tiles read this
// same value, so tuning it here is the one place a guardian controls how
// many points a story is worth.
function PointsEditor({ points, disabled, onSave, label }) {
  const [value, setValue] = useState(String(points))
  useEffect(() => { setValue(String(points)) }, [points])

  function commit() {
    const num = Number(value)
    if (!Number.isFinite(num) || num <= 0 || num === points) {
      setValue(String(points))
      return
    }
    onSave(num)
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <input
        type="number"
        min="1"
        value={value}
        disabled={disabled}
        onChange={e => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
        style={{ width: 54, padding: '4px 6px', border: '1px solid #e2e8f0', borderRadius: 6, fontSize: '0.82rem', textAlign: 'right' }}
      />
      <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>{label}</span>
    </div>
  )
}

// Guardian-facing counterpart to learn/StoriesTab.jsx -- one combined
// "Bedtime & Moral Stories" list, no tab switcher. Every module is tagged
// with `_section` ('bedtime' | 'moral') when loaded so the right
// visibility/points/reset API and copy can be picked per-story.
export default function GuardianStoriesTab({ onDetailChange } = {}) {
  const [modules, setModules] = useState([])
  const [kids, setKids] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [savingId, setSavingId] = useState(null)
  const [openTopic, setOpenTopic] = useState(null)
  const [previewModule, setPreviewModule] = useState(null)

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

  // StoryReader renders its own "← Back" header -- tell GuardianLearnGrowTab
  // to hide its own back button while a preview is open, so there's never
  // two stacked back buttons on screen at once.
  useEffect(() => { onDetailChange && onDetailChange(!!previewModule) }, [previewModule, onDetailChange])
  useEffect(() => { api.getKids().then(setKids).catch(() => {}) }, [])

  function setVisibility(module, enabled, kidIds) {
    return module._section === 'bedtime'
      ? api.setBedtimeStoryVisibility(module.id, enabled, kidIds)
      : api.setMoralStoryVisibility(module.id, enabled, kidIds)
  }

  async function handleToggle(module) {
    setSavingId(module.id)
    setError('')
    try {
      const enabled = !module.enabled
      // Preserve whatever kid restriction was already set -- toggling off and
      // back on shouldn't silently reset a guardian's earlier "just for Alice" choice.
      await setVisibility(module, enabled, module.enabledKidIds ?? null)
      setModules(ms => ms.map(m => m.id === module.id ? { ...m, enabled } : m))
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingId(null)
    }
  }

  async function handleKidsChange(module, kidIds) {
    setSavingId(module.id)
    setError('')
    try {
      await setVisibility(module, true, kidIds)
      setModules(ms => ms.map(m => m.id === module.id ? { ...m, enabledKidIds: kidIds } : m))
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingId(null)
    }
  }

  async function handleRedo(module, completion) {
    const isBedtime = module._section === 'bedtime'
    const verb = isBedtime ? `read "${module.title}" again` : `redo "${module.title}"`
    if (!window.confirm(`Let ${completion.kidName} ${verb}? They'll be able to earn points for it again.`)) return
    setSavingId(module.id)
    setError('')
    try {
      await (isBedtime
        ? api.resetBedtimeStoryCompletion(module.id, completion.kidId)
        : api.resetMoralStoryCompletion(module.id, completion.kidId))
      setModules(ms => ms.map(m => m.id === module.id
        ? { ...m, completions: (m.completions ?? []).filter(c => c.kidId !== completion.kidId) }
        : m))
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingId(null)
    }
  }

  async function handlePointsChange(module, points) {
    setSavingId(module.id)
    setError('')
    try {
      await (module._section === 'bedtime'
        ? api.setBedtimeStoryPoints(module.id, points)
        : api.setMoralStoryPoints(module.id, points))
      setModules(ms => ms.map(m => m.id === module.id ? { ...m, points } : m))
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingId(null)
    }
  }

  if (previewModule) {
    const isBedtime = previewModule._section === 'bedtime'
    return (
      <StoryReader
        module={previewModule}
        onExit={() => setPreviewModule(null)}
        previewMode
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
        Calm bedtime reads with no quiz, plus short stories that teach a lesson with a few simple questions after. Turn on the age band that fits your kid and set how many points it earns. Preview any story yourself first.
      </div>

      {error && <div className="error-msg" style={{ marginBottom: 12 }}>{error}</div>}

      {topics.length === 0 ? (
        <div className="empty-text">No stories available yet.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {topics.map(topic => {
            const meta = topicMeta(topic.topic)
            const isBedtime = topic.modules[0]?._section === 'bedtime'
            const enabledCount = topic.modules.filter(m => m.enabled).length
            const topicIsNew = topic.modules.some(m => m.isNew)
            const isOpen = openTopic === topic.topic
            return (
              <div key={topic.topic} style={{ border: `1px solid ${meta.border}`, borderRadius: 16, overflow: 'hidden', background: '#fff' }}>
                <button
                  onClick={() => setOpenTopic(t => t === topic.topic ? null : topic.topic)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 14, width: '100%',
                    background: meta.bg, border: 'none', padding: '14px 18px', cursor: 'pointer', textAlign: 'left',
                  }}
                >
                  <div style={{
                    width: 44, height: 44, borderRadius: 12, background: '#fff', border: `1px solid ${meta.border}`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem', flexShrink: 0,
                  }}>
                    {topic.emoji}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 800, color: '#1e293b', fontSize: '1rem' }}>{topic.title}</span>
                      {topicIsNew && <NewBadge />}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{meta.description}</div>
                  </div>
                  <span style={{
                    fontSize: '0.75rem', fontWeight: 700, borderRadius: 999, padding: '4px 10px', flexShrink: 0,
                    background: '#fff', color: meta.color, border: `1px solid ${meta.border}`,
                  }}>
                    {enabledCount}/{topic.modules.length} on
                  </span>
                  <span style={{ color: '#94a3b8', fontSize: '1.1rem', flexShrink: 0 }}>{isOpen ? '▲' : '▼'}</span>
                </button>

                {isOpen && (
                  <div style={{ padding: '4px 18px 16px' }}>
                    {topic.modules.map(m => (
                      <div
                        key={m.id}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0',
                          borderTop: '1px solid #f1f5f9', flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ minWidth: 90 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#1e293b', fontSize: '0.9rem' }}>
                            {m.title}
                            {m.isNew && <NewBadge />}
                          </div>
                        </div>
                        <div style={{ flex: 1, minWidth: 160 }}>
                          <PointsEditor
                            points={m.points}
                            disabled={savingId === m.id}
                            onSave={(pts) => handlePointsChange(m, pts)}
                            label={isBedtime ? 'pts on reading' : 'pts on completion'}
                          />
                        </div>
                        <button
                          className="btn btn-sm btn-outline"
                          onClick={() => setPreviewModule(m)}
                        >
                          ▶️ Preview
                        </button>
                        <Toggle
                          checked={!!m.enabled}
                          disabled={savingId === m.id}
                          onChange={() => handleToggle(m)}
                          color={meta.color}
                        />
                        {m.enabled && kids.length > 1 && (
                          <KidPicker
                            kids={kids}
                            selectedIds={m.enabledKidIds ?? null}
                            disabled={savingId === m.id}
                            onChange={(kidIds) => handleKidsChange(m, kidIds)}
                            accentColor={meta.color}
                            accentBg={meta.bg}
                          />
                        )}
                        <CompletionStatus
                          completions={m.completions}
                          disabled={savingId === m.id}
                          onRedo={(completion) => handleRedo(m, completion)}
                          label={isBedtime ? 'Read by:' : 'Completed:'}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
