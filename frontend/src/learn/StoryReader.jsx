import { useEffect, useRef, useState } from 'react'
import { BASE_URL } from '../api.js'

// Stored title is "Story Name · Ages X–Y" -- see StoriesTab.jsx's own copy
// of this same helper for why the age band exists and why a kid never sees it.
function storyName(title) {
  const idx = title.indexOf('·')
  return idx === -1 ? title : title.slice(0, idx).trim()
}

// ~150 words/minute is a common read-aloud-to-a-child pace; rounded up so a
// very short story never claims "0 min".
function estimateReadMinutes(slides) {
  const words = slides.reduce((sum, s) => sum + s.text.split(/\s+/).filter(Boolean).length, 0)
  return Math.max(1, Math.round(words / 150))
}

const FONT_SCALES = [1, 1.15, 1.3]

// The Web Speech API hands back whatever voice the device defaults to if you
// don't pick one -- on most platforms that default is the oldest, most
// robotic-sounding voice installed, while noticeably better ones (often
// cloud-backed, e.g. Chrome's "Google US English") sit unused in the same
// list. voices() resolves once the list is actually populated -- Chrome in
// particular returns an empty array the first time it's asked, firing
// `voiceschanged` only once the real list is ready.
function voices() {
  return new Promise(resolve => {
    const list = window.speechSynthesis?.getVoices() || []
    if (list.length) { resolve(list); return }
    window.speechSynthesis.onvoiceschanged = () => resolve(window.speechSynthesis.getVoices())
    setTimeout(() => resolve(window.speechSynthesis?.getVoices() || []), 500)
  })
}

// Known-good voices worth asking for by exact name first, roughly
// best-to-worst, on the platforms this app actually runs on (Chrome
// desktop/Android, Safari/iOS/macOS). This exact-name list can never cover
// every device though -- Android in particular reports its installed
// Google/Samsung TTS voices under all sorts of locale-ish names
// ("en-us-x-iol-network", "en-US-language", etc.) that don't match any
// fixed string -- so anything not found here falls through to the scoring
// heuristic below instead of just taking whatever's first in the list.
const PREFERRED_VOICE_NAMES = [
  'Google US English', 'Google UK English Female', 'Google UK English Male',
  'Microsoft Aria Online (Natural) - English (United States)',
  'Microsoft Jenny Online (Natural) - English (United States)',
  'Samantha (Enhanced)', 'Alex (Enhanced)', 'Alex', 'Samantha', 'Daniel', 'Karen', 'Moira', 'Tessa', 'Victoria',
]

// macOS alone ships over a dozen "fun" novelty voices (robots, whispering,
// pipe organs...) alongside its normal ones, and they sort into the English
// voice list like any other -- a naive "just take the first English voice"
// fallback can land on one of these instead of a normal-sounding voice. Never
// shipped on iOS/Android, so this only ever matters when testing in a
// desktop browser, but it's cheap to rule out explicitly either way.
const NOVELTY_VOICE_NAMES = new Set([
  'Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Good News',
  'Hysterical', 'Jester', 'Organ', 'Pipe Organ', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox',
  'Deranged', 'Superstar', 'Ralph',
])

// Substrings a platform tends to stick on its *better*-sounding voices:
// "enhanced"/"premium" (iOS/macOS's upgraded on-device voices), "natural"/
// "neural" (Windows/Edge's online voices), "online"/"network" (cloud- or
// downloaded-voice flags, including how Android's TextToSpeech service
// marks a higher-quality installed voice vs. its compact built-in one),
// and the "google"/"microsoft" branding cloud voices usually carry. Scoring
// by substring instead of a fixed name list is what catches a good voice
// this file has never heard of -- a new OS version, a different English
// locale, or an Android device's own voice names.
const QUALITY_HINTS = ['enhanced', 'premium', 'natural', 'neural', 'online', 'network', 'google', 'microsoft']

function voiceScore(v) {
  if (NOVELTY_VOICE_NAMES.has(v.name)) return -1000
  if (!v.lang?.startsWith('en')) return -500
  let score = v.localService ? 0 : 20  // cloud-backed voices are near-universally better than bundled offline ones
  const name = (v.name || '').toLowerCase()
  for (const hint of QUALITY_HINTS) if (name.includes(hint)) score += 10
  return score
}

function pickBestVoice(list) {
  if (!list.length) return null
  for (const name of PREFERRED_VOICE_NAMES) {
    const v = list.find(v => v.name === name)
    if (v) return v
  }
  return [...list].sort((a, b) => voiceScore(b) - voiceScore(a))[0]
}

// One utterance per whole paragraph makes most engines render it as a
// single unbroken, same-pitch stream with no real breath between
// sentences -- a big part of what makes even a decent voice sound
// "robotic." Queuing one utterance per sentence instead gives a natural
// beat of silence at every sentence boundary (the gap between two
// utterances finishing/starting), closer to how a person actually reads.
function splitSentences(text) {
  return text.match(/[^.!?]+[.!?]+(\s+|$)|[^.!?]+$/g)?.map(s => s.trim()).filter(Boolean) || [text]
}

// Shared by Moral Stories and Bedtime Stories -- both are the same
// {"slides": [...]} storybook shape, just with (Moral Stories) or without
// (Bedtime Stories) a `quiz`. Renders the whole thing as one continuous,
// illustrated page a kid scrolls through -- closer to an actual storybook
// than a slide-by-slide lesson deck -- then either moves into a quiz/result
// (Moral Stories) or straight to a no-score "finished" celebration (Bedtime
// Stories), decided purely by whether `content.quiz` has anything in it.
//
// `getContent`/`completeStory` are injected by the caller (StoriesTab picks
// api.getMoralStoryContent/completeMoralStory or
// api.getBedtimeStoryContent/completeBedtimeStory per-module, since its list
// combines both sections) so this component never needs to know which
// section it's actually talking to. `topicMeta` is likewise the caller's own
// color/description lookup for its own topics.
export default function StoryReader({ module, onExit, onCompleted, previewMode = false, getContent, completeStory, topicMeta }) {
  const [content, setContent] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [phase, setPhase] = useState('story') // 'story' | 'quiz' | 'result'
  const [reading, setReading] = useState(false) // true for the whole playing-or-paused session, not just while audio is actually sounding
  const [paused, setPaused] = useState(false)
  const bestVoiceRef = useRef(null)
  const audioRef = useRef(null)
  const [quizIndex, setQuizIndex] = useState(0)
  const [answers, setAnswers] = useState([])
  const [selected, setSelected] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [fontScaleIndex, setFontScaleIndex] = useState(0)
  const [bedtimeMode, setBedtimeMode] = useState(false)

  useEffect(() => {
    let cancelled = false
    getContent(module.id)
      .then(data => { if (!cancelled) setContent(data) })
      .catch(err => { if (!cancelled) setLoadError(err.message || "This story isn't ready yet.") })
    return () => { cancelled = true }
  }, [module.id])

  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel()
      audioRef.current?.pause()
    }
  }, [])

  // Pre-generated narration (see backend/story_audio.py) is the real thing a
  // kid hears whenever it exists -- a human-sounding neural voice recorded
  // once for this exact story, not synthesized live by whatever voice the
  // device happens to have installed. `content.audioUrl` is only null for a
  // story whose audio hasn't been generated yet (just-edited content, or a
  // brand new story the backend's backfill job hasn't reached), in which
  // case this falls back to the old live browser TTS so read-aloud still
  // works immediately either way.
  //
  // Three states, not two: not reading at all, reading, or reading-but-
  // paused -- pausing has to actually hold position rather than just
  // stopping, so tapping the button again picks back up instead of
  // restarting the whole story from the first page.
  function toggleReadAloud() {
    if (reading && !paused) {
      pauseReadAloud()
    } else if (reading && paused) {
      resumeReadAloud()
    } else if (content.audioUrl) {
      playPreGeneratedAudio()
    } else {
      speakWithBrowserTts()
    }
  }

  function pauseReadAloud() {
    audioRef.current?.pause()
    window.speechSynthesis?.pause()
    setPaused(true)
  }

  function resumeReadAloud() {
    if (audioRef.current) {
      audioRef.current.play().catch(() => { setReading(false); setPaused(false); speakWithBrowserTts() })
    } else {
      window.speechSynthesis?.resume()
    }
    setPaused(false)
  }

  function playPreGeneratedAudio() {
    // content.audioUrl is a path on the BACKEND (e.g. "/static/story_audio/
    // ...mp3"), not the frontend origin this page is served from, so it has
    // to be resolved against the API's own base URL -- same as every other
    // backend call this app makes (see api.js's BASE_URL), just for a plain
    // <audio> src instead of a fetch().
    const absoluteUrl = `${BASE_URL}${content.audioUrl}`
    if (!audioRef.current || audioRef.current.src !== absoluteUrl) {
      audioRef.current = new Audio(absoluteUrl)
      audioRef.current.onended = () => { setReading(false); setPaused(false) }
      audioRef.current.onerror = () => { setReading(false); setPaused(false); speakWithBrowserTts() }
    }
    // playPreGeneratedAudio is only ever called to start fresh (resuming a
    // paused session goes through resumeReadAloud instead, which never
    // touches currentTime) -- so this always rewinds to the top, including
    // the "replay after it already finished once" case, where the element
    // is still the same one sitting at its own end.
    audioRef.current.currentTime = 0
    audioRef.current.play().catch(() => { setReading(false); setPaused(false); speakWithBrowserTts() })
    setReading(true)
    setPaused(false)
  }

  async function speakWithBrowserTts() {
    if (!window.speechSynthesis) return
    if (!bestVoiceRef.current) bestVoiceRef.current = pickBestVoice(await voices())
    window.speechSynthesis.cancel()
    const sentencesPerSlide = content.slides.map(slide => splitSentences(slide.text))
    const lastSlide = sentencesPerSlide[sentencesPerSlide.length - 1]
    sentencesPerSlide.forEach(sentences => {
      sentences.forEach(sentence => {
        const utterance = new SpeechSynthesisUtterance(sentence)
        utterance.rate = 0.95
        utterance.pitch = 1
        if (bestVoiceRef.current) utterance.voice = bestVoiceRef.current
        if (sentences === lastSlide && sentence === sentences[sentences.length - 1]) {
          utterance.onend = () => { setReading(false); setPaused(false) }
        }
        window.speechSynthesis.speak(utterance)
      })
    })
    setReading(true)
    setPaused(false)
  }

  if (loadError) {
    return <div className="error-msg">{loadError}</div>
  }
  if (!content) {
    return <div style={{ textAlign: 'center', padding: '40px 20px', color: '#94a3b8' }}>Loading story…</div>
  }

  const hasQuiz = content.quiz && content.quiz.length > 0
  const score = hasQuiz ? answers.reduce((s, a, i) => s + (a === content.quiz[i].correctIndex ? 1 : 0), 0) : 0

  function handleChoice(idx) {
    if (selected !== null) return
    setSelected(idx)
    const nextAnswers = [...answers, idx]
    setTimeout(() => {
      setAnswers(nextAnswers)
      setSelected(null)
      if (quizIndex + 1 < content.quiz.length) {
        setQuizIndex(quizIndex + 1)
      } else {
        submitQuiz(nextAnswers)
      }
    }, 1200)
  }

  async function submitQuiz(finalAnswers) {
    const finalScore = finalAnswers.reduce((s, a, i) => s + (a === content.quiz[i].correctIndex ? 1 : 0), 0)
    if (previewMode) {
      setResult({ passed: finalScore / content.quiz.length >= 0.6, alreadyCompleted: false, pointsAwarded: 0, preview: true })
      setPhase('result')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const res = await completeStory(module.id, finalScore, content.quiz.length)
      setResult(res)
      if (res.passed && !res.alreadyCompleted) onCompleted?.(res.pointsAwarded)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
      setPhase('result')
    }
  }

  async function finishNoQuiz() {
    window.speechSynthesis?.cancel()
    audioRef.current?.pause()
    setReading(false)
    setPaused(false)
    if (previewMode) {
      setResult({ alreadyCompleted: false, pointsAwarded: 0, preview: true })
      setPhase('result')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const res = await completeStory(module.id)
      setResult(res)
      if (!res.alreadyCompleted) onCompleted?.(res.pointsAwarded)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
      setPhase('result')
    }
  }

  function retakeQuiz() {
    setQuizIndex(0)
    setAnswers([])
    setSelected(null)
    setResult(null)
    setPhase('quiz')
  }

  const meta = topicMeta(module.topic)
  // Kids never see the age-band suffix (it's a guardian-only disambiguator
  // when a topic holds the same story name retold at several reading
  // levels); a guardian previewing it wants to see exactly which version
  // they're looking at, age band included.
  const displayTitle = previewMode ? module.title : storyName(module.title)
  const readMinutes = estimateReadMinutes(content.slides)
  const fontScale = FONT_SCALES[fontScaleIndex]
  const dark = bedtimeMode && phase === 'story'

  const iconBtnStyle = {
    width: 44, height: 44, borderRadius: 12, flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: dark ? 'rgba(255,255,255,0.08)' : '#fff',
    border: `1px solid ${dark ? 'rgba(255,255,255,0.2)' : '#e2e8f0'}`,
    color: dark ? '#e2e8f0' : '#334155', cursor: 'pointer', fontSize: '1.05rem',
  }
  // A labeled pill, not just an icon, and tinted with the topic's own color
  // (instead of the plain white/outline the other two buttons use) -- it's
  // the one of these three worth a kid noticing at a glance, not just
  // another small setting toggle.
  const readAloudBtnStyle = {
    display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0,
    height: 44, padding: '0 18px', borderRadius: 999, border: 'none', cursor: 'pointer',
    background: dark ? 'rgba(255,255,255,0.12)' : meta.bg,
    color: dark ? '#e2e8f0' : meta.color,
    fontWeight: 800, fontSize: '1rem',
  }

  return (
    <div style={{
      maxWidth: 460, margin: '0 auto', transition: 'background 0.2s',
      ...(dark ? { background: '#1e293b', borderRadius: 20, padding: 16 } : {}),
    }}>
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10,
        paddingBottom: 16, marginBottom: 20,
        borderBottom: `1px solid ${dark ? 'rgba(255,255,255,0.15)' : '#e2e8f0'}`,
      }}>
        <button
          onClick={onExit}
          style={{
            background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.2rem', fontWeight: 800,
            color: dark ? '#f1f5f9' : '#1e293b', padding: 0, display: 'flex', alignItems: 'center', gap: 6,
          }}
        >
          ‹ Stories
        </button>
        {phase === 'story' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <button
              type="button"
              onClick={toggleReadAloud}
              title={!reading ? 'Read story aloud' : paused ? 'Resume reading' : 'Pause reading'}
              style={readAloudBtnStyle}
            >
              <span style={{ fontSize: '1.1rem' }}>{!reading ? '🔊' : paused ? '▶️' : '⏸'}</span>
              {!reading ? 'Read aloud' : paused ? 'Resume' : 'Pause'}
            </button>
            <button
              type="button"
              onClick={() => setFontScaleIndex(i => (i + 1) % FONT_SCALES.length)}
              title="Change text size"
              style={{ ...iconBtnStyle, fontWeight: 800, fontSize: '0.9rem' }}
            >
              Aa
            </button>
            <button
              type="button"
              onClick={() => setBedtimeMode(v => !v)}
              title={bedtimeMode ? 'Turn off bedtime mode' : 'Bedtime mode'}
              style={iconBtnStyle}
            >
              {bedtimeMode ? '☀️' : '🌙'}
            </button>
          </div>
        )}
      </div>

      {phase === 'quiz' && (
        <div style={{ textAlign: 'center', marginBottom: 14 }}>
          <span style={{
            fontSize: '0.78rem', fontWeight: 700, color: '#0f766e', background: '#f0fdfa',
            border: '1px solid #99f6e4', borderRadius: 999, padding: '4px 12px',
          }}>
            ⭐ Earn {module.points} pts for finishing this story
          </span>
        </div>
      )}

      {phase === 'story' && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 22 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: meta.color, marginBottom: 4 }}>
                {module.topicTitle}
              </div>
              <h2 style={{ fontSize: '1.9rem', fontWeight: 800, color: dark ? '#f1f5f9' : '#1e293b', margin: '0 0 10px', lineHeight: 1.15 }}>
                {displayTitle}
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.85rem', color: dark ? '#94a3b8' : '#64748b' }}>
                  Ages {module.ageMin}–{module.ageMax} · {readMinutes} min
                </span>
                <span style={{
                  fontSize: '0.78rem', fontWeight: 700, whiteSpace: 'nowrap',
                  color: dark ? '#e2e8f0' : meta.color, background: dark ? 'rgba(255,255,255,0.12)' : meta.bg,
                  border: `1px solid ${dark ? 'rgba(255,255,255,0.2)' : meta.border}`, borderRadius: 999, padding: '4px 12px',
                }}>
                  ⭐ Earn {module.points} points
                </span>
              </div>
            </div>
            <div style={{ position: 'relative', flexShrink: 0, fontSize: '3.8rem', lineHeight: 1 }}>
              {content.slides[0]?.emoji}
              <span style={{ position: 'absolute', top: -6, left: -14, fontSize: '1rem' }}>✨</span>
              <span style={{ position: 'absolute', bottom: -2, right: -14, fontSize: '0.85rem' }}>✨</span>
            </div>
          </div>

          <div>
            {content.slides.map((slide, i) => (
              <p
                key={i}
                style={{
                  fontFamily: 'Georgia, serif', fontSize: `${1.05 * fontScale}rem`, color: dark ? '#e2e8f0' : '#334155',
                  lineHeight: 1.8, margin: '0 0 16px',
                }}
              >
                {slide.text}
              </p>
            ))}
          </div>

          {content.discussion && (
            <div style={{
              background: dark ? 'rgba(255,255,255,0.06)' : '#f8fafc', border: `1px solid ${dark ? 'rgba(255,255,255,0.15)' : '#e2e8f0'}`,
              borderRadius: 14, padding: '16px 18px', marginBottom: 20,
            }}>
              <div style={{ fontWeight: 800, fontSize: '0.95rem', color: dark ? '#f1f5f9' : '#1e293b', marginBottom: 6 }}>
                💬 Talk about the story
              </div>
              <p style={{ fontSize: '0.9rem', color: dark ? '#cbd5e1' : '#475569', lineHeight: 1.6, margin: '0 0 8px' }}>
                {content.discussion}
              </p>
              <div style={{ fontSize: '0.75rem', color: dark ? '#94a3b8' : '#94a3b8' }}>
                Optional · a good question to talk about together
              </div>
            </div>
          )}

          <button
            className="btn btn-green"
            onClick={() => (hasQuiz ? setPhase('quiz') : finishNoQuiz())}
            disabled={submitting}
            style={{ width: '100%' }}
          >
            {hasQuiz ? 'The End · Answer a few questions 📝' : submitting ? 'Saving…' : 'The End · Sweet dreams 🌙'}
          </button>
        </div>
      )}

      {phase === 'quiz' && (
        <div>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#94a3b8', marginBottom: 10, textAlign: 'center' }}>
            Question {quizIndex + 1} of {content.quiz.length}
          </div>
          <div style={{
            background: '#fff', border: '1px solid #f1f5f9', borderRadius: 16, padding: '26px 22px',
            textAlign: 'center', boxShadow: '0 4px 16px rgba(0,0,0,0.06)', marginBottom: 18,
          }}>
            <div style={{ fontSize: '1.02rem', fontWeight: 700, color: '#1e293b', marginBottom: selected !== null ? 12 : 0 }}>
              {content.quiz[quizIndex].question}
            </div>
            {selected !== null && (
              <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: 4 }}>
                {content.quiz[quizIndex].explanation}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {content.quiz[quizIndex].choices.map((choice, i) => {
              const isCorrect = i === content.quiz[quizIndex].correctIndex
              let background = 'linear-gradient(135deg, #0d9488, #0891b2)'
              if (selected !== null) {
                if (isCorrect) background = '#059669'
                else if (i === selected) background = '#dc2626'
                else background = '#cbd5e1'
              }
              return (
                <button
                  key={i}
                  onClick={() => handleChoice(i)}
                  disabled={selected !== null}
                  style={{
                    padding: '14px 18px', fontSize: '0.98rem', fontWeight: 700, color: '#fff',
                    borderRadius: 12, border: 'none', cursor: selected !== null ? 'default' : 'pointer',
                    background, transition: 'background 0.15s ease', textAlign: 'left',
                  }}
                >
                  {choice}
                </button>
              )
            })}
          </div>
          {submitting && <div style={{ textAlign: 'center', marginTop: 14, color: '#94a3b8', fontSize: '0.85rem' }}>Checking your answers…</div>}
        </div>
      )}

      {phase === 'result' && (
        error ? (
          <div className="error-msg">{error}</div>
        ) : !hasQuiz ? (
          <div className="result-celebration" style={{ textAlign: 'center', padding: '34px 20px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 16 }}>
            <div className="nova-flyby" aria-hidden="true">🌙</div>
            <div className="mega-confetti" aria-hidden="true">
              {['🎉', '✨', '⭐', '🎊', '🌟', '💫'].map((p, i) => (
                <span key={i} className={`confetti-piece mc-${i}`}>{p}</span>
              ))}
            </div>
            <div style={{ fontSize: '2.6rem', marginBottom: 8 }}>🌙</div>
            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#166534' }}>
              The End
            </div>
            <div style={{ fontSize: '0.9rem', color: '#64748b', marginTop: 8 }}>
              {result.preview
                ? `This is a preview — kids earn ${module.points} points for reading this story.`
                : result.alreadyCompleted
                ? "You've already earned points for this story — sweet dreams!"
                : `You earned ${result.pointsAwarded} points! 🌟`}
            </div>
            <button className="btn btn-green" style={{ marginTop: 18 }} onClick={onExit}>Back</button>
          </div>
        ) : result?.passed ? (
          <div className="result-celebration" style={{ textAlign: 'center', padding: '34px 20px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 16 }}>
            <div className="nova-flyby" aria-hidden="true">📖</div>
            <div className="mega-confetti" aria-hidden="true">
              {['🎉', '✨', '⭐', '🎊', '🎈', '🌟', '💫', '🏆'].map((p, i) => (
                <span key={i} className={`confetti-piece mc-${i}`}>{p}</span>
              ))}
            </div>
            <div style={{ fontSize: '2.6rem', marginBottom: 8 }}>🎉</div>
            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#166534' }}>
              You got {score} of {content.quiz.length} right!
            </div>
            <div style={{ fontSize: '0.9rem', color: '#64748b', marginTop: 8 }}>
              {result.preview
                ? `This is a preview — kids earn ${module.points} points for finishing this story.`
                : result.alreadyCompleted
                ? "You've already earned points for this story — great review!"
                : `You earned ${result.pointsAwarded} points! 🌟`}
            </div>
            <button className="btn btn-green" style={{ marginTop: 18 }} onClick={onExit}>Back</button>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '34px 20px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 16 }}>
            <div style={{ fontSize: '2.6rem', marginBottom: 8 }}>🤔</div>
            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#b91c1c' }}>
              You got {score} of {content.quiz.length} — so close!
            </div>
            <div style={{ fontSize: '0.9rem', color: '#64748b', marginTop: 8 }}>
              Read the story again and try the quiz once more to earn your points.
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18 }}>
              <button className="btn btn-outline" onClick={() => setPhase('story')}>Read again</button>
              <button className="btn btn-green" onClick={retakeQuiz}>Try quiz again</button>
            </div>
          </div>
        )
      )}
    </div>
  )
}
