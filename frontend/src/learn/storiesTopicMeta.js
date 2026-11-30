// Visual identity + a one-line description per topic, keyed by the backend's
// `topic` slug -- same pattern as futureready/topicMeta.js. Covers both the
// bedtime-story and moral-story topics since StoriesTab/GuardianStoriesTab
// render them together in one combined list, not as separate sections --
// each topic keeps its own color so the two flavors stay visually
// distinguishable without a tab switcher or section header.
const TOPIC_META = {
  'sleepy-adventures': { color: '#4338ca', bg: '#eef2ff', border: '#c7d2fe', description: 'Gentle adventures for winding down before sleep.' },
  'starlight-dreams': { color: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe', description: 'Dreamy, calming tales about the night sky.' },
  'honesty': { color: '#0d9488', bg: '#f0fdfa', border: '#99f6e4', description: 'Stories about telling the truth, even when it\'s hard.' },
  'sharing-kindness': { color: '#db2777', bg: '#fdf2f8', border: '#fbcfe8', description: 'Stories about caring for others and sharing what you have.' },
  'courage': { color: '#d97706', bg: '#fffbeb', border: '#fde68a', description: 'Stories about trying again and not giving up.' },
}

const DEFAULT_META = { color: '#4338ca', bg: '#eef2ff', border: '#c7d2fe', description: '' }

export function topicMeta(topic) {
  return TOPIC_META[topic] || DEFAULT_META
}
