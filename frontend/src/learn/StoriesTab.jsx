import { useState } from 'react'
import BedtimeStoriesTab from '../bedtimestories/BedtimeStoriesTab.jsx'
import MoralStoriesTab from '../moralstories/MoralStoriesTab.jsx'

const SUB_TABS = [
  { key: 'bedtime', icon: '🌙', label: 'Bedtime' },
  { key: 'moral', icon: '🤝', label: 'Moral Lessons' },
]

// "Bedtime & Moral Stories" is one Learn & Grow section with two halves --
// calm, no-quiz bedtime reads, and short moral-lesson stories with a quiz
// after. Kept as two separate sub-tabs (not one combined shelf) so each is
// easy to browse on its own; LearnGrowTab only ever sees this one wrapper.
export default function StoriesTab({ onBalanceChange, onDetailChange }) {
  const [subTab, setSubTab] = useState('bedtime')
  const [inStoryDetail, setInStoryDetail] = useState(false)

  // Hide our own sub-tab switcher while a story/reader is open underneath --
  // same "never two stacked back buttons" rule LearnGrowTab itself follows.
  function handleDetailChange(inDetail) {
    setInStoryDetail(inDetail)
    onDetailChange && onDetailChange(inDetail)
  }

  return (
    <div>
      {!inStoryDetail && (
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
        ? <BedtimeStoriesTab onBalanceChange={onBalanceChange} onDetailChange={handleDetailChange} />
        : <MoralStoriesTab onBalanceChange={onBalanceChange} onDetailChange={handleDetailChange} />}
    </div>
  )
}
