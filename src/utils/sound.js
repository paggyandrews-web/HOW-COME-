// ── Lightweight celebration sound cues ──
// Synthesized with the Web Audio API (no asset files, works offline in the
// TWA/PWA). Reuses a single AudioContext since some browsers cap how many
// can be created per page.

const STORAGE_KEY = 'cs-sound'

let ctx = null

/**
 * Whether the person has left sound effects on (Settings, in Profile).
 * Defaults to on, matching the app's previous always-on behavior.
 */
export function isSoundEnabled() {
  if (typeof localStorage === 'undefined') return true
  const saved = localStorage.getItem(STORAGE_KEY)
  return saved === null ? true : saved === 'true'
}

export function setSoundEnabled(enabled) {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(STORAGE_KEY, String(enabled))
}

function getCtx() {
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  if (!ctx) ctx = new AC()
  // Browsers suspend the context until a user gesture resumes it — a tapped
  // answer counts, so this is safe to call from a click handler.
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

function tone(audioCtx, freq, startTime, duration, gain = 0.12) {
  const osc = audioCtx.createOscillator()
  const g = audioCtx.createGain()
  osc.type = 'sine'
  osc.frequency.value = freq
  g.gain.setValueAtTime(0, startTime)
  g.gain.linearRampToValueAtTime(gain, startTime + 0.02)
  g.gain.exponentialRampToValueAtTime(0.001, startTime + duration)
  osc.connect(g)
  g.connect(audioCtx.destination)
  osc.start(startTime)
  osc.stop(startTime + duration)
}

/**
 * unlockAudio() — creates/resumes the shared AudioContext from inside a real
 * user gesture (e.g. an onClick handler). Browsers only allow the *first*
 * AudioContext creation/resume when it's synchronously triggered by a tap;
 * calling this early (well before a milestone/result screen appears) means
 * later playChime() calls — which usually fire from useEffects after an
 * async Firestore round trip — actually have permission to play.
 */
export function unlockAudio() {
  getCtx()
}

/**
 * playChime('big')    — bright ascending two-note chime for a big win
 *                        (perfect/near-perfect quiz score).
 * playChime('fire')   — warmer, lower descending pair for a streak milestone.
 * playChime('normal') — quick, quiet single tick for a routine correct answer.
 * playChime('combo', n) — same tick climbing one step per answer in a row.
 * playChime('select') — soft pencil tap when an OMR bubble is shaded.
 * playChime('wrong')  — low, gentle two-note drop (never a harsh buzzer).
 * playChime('tick')   — clock tick for the last seconds of a timer.
 * playChime('finish') — short rising run when a result opens.
 */
const SCALE = [784.0, 880.0, 987.77, 1174.66, 1318.51, 1567.98] // G5 A5 B5 D6 E6 G6

export function playChime(kind = 'big', step = 0) {
  try {
    if (!isSoundEnabled()) return
    const audioCtx = getCtx()
    if (!audioCtx) return
    const now = audioCtx.currentTime

    if (kind === 'fire') {
      tone(audioCtx, 523.25, now, 0.22, 0.1)       // C5
      tone(audioCtx, 659.25, now + 0.09, 0.28, 0.1) // E5
    } else if (kind === 'combo') {
      const f = SCALE[Math.min(Math.max(step - 1, 0), SCALE.length - 1)]
      tone(audioCtx, f, now, 0.12, 0.07)
      if (step >= 3) tone(audioCtx, f * 1.5, now + 0.08, 0.18, 0.05)
    } else if (kind === 'select') {
      tone(audioCtx, 330.0, now, 0.05, 0.05)
    } else if (kind === 'wrong') {
      tone(audioCtx, 233.08, now, 0.16, 0.07)       // Bb3
      tone(audioCtx, 174.61, now + 0.11, 0.24, 0.07) // F3
    } else if (kind === 'tick') {
      tone(audioCtx, 1046.5, now, 0.04, 0.035)
    } else if (kind === 'finish') {
      ;[523.25, 659.25, 784.0, 1046.5].forEach((f, i) => tone(audioCtx, f, now + i * 0.08, 0.2, 0.07))
    } else if (kind === 'normal') {
      tone(audioCtx, 784.0, now, 0.12, 0.07)        // G5, short and soft
    } else {
      tone(audioCtx, 659.25, now, 0.18, 0.11)       // E5
      tone(audioCtx, 987.77, now + 0.1, 0.32, 0.11) // B5
    }
  } catch {
    // Never let a sound cue break the celebration itself.
  }
}
