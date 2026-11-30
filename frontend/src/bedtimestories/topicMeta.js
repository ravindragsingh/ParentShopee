// Visual identity + a one-line description per topic, keyed by the backend's
// `topic` slug -- same pattern as moralstories/topicMeta.js. Purely a
// frontend concern (color, copy); the backend only knows ids, titles, and
// age ranges. Adding a topic later (via the admin Content panel) means
// adding one entry here for it to get a distinct look instead of the
// default indigo.
const TOPIC_META = {
  'sleepy-adventures': { color: '#4338ca', bg: '#eef2ff', border: '#c7d2fe', description: 'Gentle adventures for winding down before sleep.' },
  'starlight-dreams': { color: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe', description: 'Dreamy, calming tales about the night sky.' },
}

const DEFAULT_META = { color: '#4338ca', bg: '#eef2ff', border: '#c7d2fe', description: '' }

export function topicMeta(topic) {
  return TOPIC_META[topic] || DEFAULT_META
}
