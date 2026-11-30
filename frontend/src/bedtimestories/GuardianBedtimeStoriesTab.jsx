import { useState, useEffect, useCallback } from 'react'
import { api } from '../api.js'
import StoryReader from '../learn/StoryReader.jsx'
import Toggle from '../futureready/Toggle.jsx'
import { topicMeta } from './topicMeta.js'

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

function KidPicker({ kids, selectedIds, disabled, onChange }) {
  const isAll = selectedIds === null

  function toggle(kidId) {
    const current = isAll ? kids.map(k => k.id) : selectedIds
    const next = current.includes(kidId) ? current.filter(id => id !== kidId) : [...current, kidId]
    if (next.length === 0) return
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
              border: `1px solid ${checked ? '#4338ca' : '#e2e8f0'}`,
              background: checked ? '#eef2ff' : '#fff',
              color: checked ? '#4338ca' : '#94a3b8',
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

// Which kids have already read this story, each with a way to let them
// read it again -- clearing the completion doesn't touch the points they
// already earned, it just lets them "complete" it again for a fresh payout.
function CompletionStatus({ completions, disabled, onRedo }) {
  if (!completions || completions.length === 0) return null
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, width: '100%', marginTop: 2 }}>
      <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Read by:</span>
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
            title={`Let ${c.kidName} read this story again`}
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

function groupByTopic(modules) {
  const byTopic = new Map()
  for (const m of modules) {
    if (!byTopic.has(m.topic)) byTopic.set(m.topic, { topic: m.topic, title: m.topicTitle, emoji: m.topicEmoji, modules: [] })
    byTopic.get(m.topic).modules.push(m)
  }
  return [...byTopic.values()]
}

function PointsEditor({ points, disabled, onSave }) {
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
      <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>pts on reading</span>
    </div>
  )
}

export default function GuardianBedtimeStoriesTab({ onDetailChange } = {}) {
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
      const data = await api.getBedtimeStories()
      setModules(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadModules() }, [loadModules])

  useEffect(() => { onDetailChange && onDetailChange(!!previewModule) }, [previewModule, onDetailChange])
  useEffect(() => { api.getKids().then(setKids).catch(() => {}) }, [])

  async function handleToggle(module) {
    setSavingId(module.id)
    setError('')
    try {
      const enabled = !module.enabled
      await api.setBedtimeStoryVisibility(module.id, enabled, module.enabledKidIds ?? null)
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
      await api.setBedtimeStoryVisibility(module.id, true, kidIds)
      setModules(ms => ms.map(m => m.id === module.id ? { ...m, enabledKidIds: kidIds } : m))
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingId(null)
    }
  }

  async function handleRedo(module, completion) {
    if (!window.confirm(`Let ${completion.kidName} read "${module.title}" again? They'll be able to earn points for it again.`)) return
    setSavingId(module.id)
    setError('')
    try {
      await api.resetBedtimeStoryCompletion(module.id, completion.kidId)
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
      await api.setBedtimeStoryPoints(module.id, points)
      setModules(ms => ms.map(m => m.id === module.id ? { ...m, points } : m))
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingId(null)
    }
  }

  if (previewModule) {
    return (
      <StoryReader
        module={previewModule}
        onExit={() => setPreviewModule(null)}
        previewMode
        getContent={api.getBedtimeStoryContent}
        completeStory={api.completeBedtimeStory}
        topicMeta={topicMeta}
      />
    )
  }

  if (loading) return <div className="loading-text">Loading Bedtime Stories…</div>

  const topics = groupByTopic(modules)

  return (
    <div>
      <h3 style={{ color: '#334155', margin: '0 0 6px' }}>🌙 Bedtime Stories</h3>
      <div style={{ background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 10, padding: '10px 14px', marginBottom: 18, color: '#4338ca', fontSize: '0.85rem' }}>
        Calm stories for winding down -- no quiz. Turn on the age band that fits your kid and set how many points it earns. Preview any story yourself first.
      </div>

      {error && <div className="error-msg" style={{ marginBottom: 12 }}>{error}</div>}

      {topics.length === 0 ? (
        <div className="empty-text">No stories available yet.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {topics.map(topic => {
            const meta = topicMeta(topic.topic)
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
                          />
                        )}
                        <CompletionStatus
                          completions={m.completions}
                          disabled={savingId === m.id}
                          onRedo={(completion) => handleRedo(m, completion)}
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
