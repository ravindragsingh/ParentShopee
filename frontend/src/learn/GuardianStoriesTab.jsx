import { useState } from 'react'
import GuardianBedtimeStoriesTab from '../bedtimestories/GuardianBedtimeStoriesTab.jsx'
import GuardianMoralStoriesTab from '../moralstories/GuardianMoralStoriesTab.jsx'

const SUB_TABS = [
  { key: 'bedtime', icon: '🌙', label: 'Bedtime' },
  { key: 'moral', icon: '🤝', label: 'Moral Lessons' },
]

// Guardian-facing counterpart to learn/StoriesTab.jsx -- see that file for
// why this is two sub-tabs rather than one combined shelf.
export default function GuardianStoriesTab({ onDetailChange } = {}) {
  const [subTab, setSubTab] = useState('bedtime')
  const [inPreview, setInPreview] = useState(false)

  function handleDetailChange(inDetail) {
    setInPreview(inDetail)
    onDetailChange && onDetailChange(inDetail)
  }

  return (
    <div>
      {!inPreview && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 18, borderBottom: '1px solid #e2e8f0' }}>
          {SUB_TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setSubTab(t.key)}
              style={{
                padding: '8px 16px', border: 'none', background: 'none', cursor: 'pointer', fontWeight: 700,
                fontSize: '0.88rem', color: subTab === t.key ? '#1e293b' : '#94a3b8',
                borderBottom: `2px solid ${subTab === t.key ? '#4338ca' : 'transparent'}`, marginBottom: -1,
              }}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>
      )}
      {subTab === 'bedtime'
        ? <GuardianBedtimeStoriesTab onDetailChange={handleDetailChange} />
        : <GuardianMoralStoriesTab onDetailChange={handleDetailChange} />}
    </div>
  )
}
