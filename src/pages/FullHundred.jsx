import { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import OmrBubble, { bubbleState } from '../components/OmrBubble'
import { Link, useSearchParams, useLocation } from 'react-router-dom'
import fullPapers from '../data/fullPapers.json'
import fullQuestions from '../data/fullQuestions.json'
import Confetti from '../components/Confetti'
import { playChime } from '../utils/sound'
import QuestionTools from '../components/QuestionTools'
import StatusTabs from '../components/StatusTabs'
import Dropdown from '../components/Dropdown'
import ShareLinkButton, { paperShareUrl } from '../components/ShareLinkButton'
import { useAuth } from '../contexts/AuthContext'
import { useResults } from '../hooks/useResults'
import { useStreak } from '../hooks/useStreak'
import { usePaperProgress } from '../hooks/usePaperProgress'
import { DUE_COLOR, daysAgo, matchesRevisionBucket, revisionBucket, parsePaperDate } from '../utils/paperStatus'
import { getDraft, saveDraft, clearDraft, getAllDrafts, draftAttemptedCount } from '../utils/fullHundredDraft'
import { getFull100LangPref } from '../utils/full100Lang'
import { fixOrdinals } from '../utils/malayalam'
import { getRevisionGapsPref, isRevisionScheduleEnabled, activeRevisionStages } from '../utils/revisionSchedule'

const NEGATIVE_MARK = 1 / 3

// PSC-deleted questions are never answerable in the exam UI, so they must be
// excluded from both the saved result and the progress "total" — otherwise a
// paper with any deleted question could never reach 100% attempted/completed.
const SCOREABLE_FULL_QUESTIONS = fullQuestions.filter(q => q.status !== 'deleted')

/* Printed PSC papers set fractions as a stacked numerator/denominator (see
   Maths / Mental Ability questions like "7/9" or the mixed number "16 2/3%").
   Archived plain-text transcriptions instead wrote them inline as "7/9" or
   "16(2/3)%", which reads far worse than the original. Detect three shapes —
   a whole number glued to a parenthesized fraction ("16(2/3)"), a whole
   number + space + fraction ("10 10/11"), and a bare fraction ("7/9") — and
   render each as a real stacked fraction instead of raw slash text. */
const FRACTION_RE = /(\d+)\((\d+)\/(\d+)\)|(\d+)\s(\d+)\/(\d+)\b|(\d+)\/(\d+)/g

function Frac({ n, d }) {
  return (
    <span className="inline-flex flex-col items-center mx-0.5" style={{ verticalAlign: '-0.35em', lineHeight: 1 }}>
      <span style={{ fontSize: '0.72em', padding: '0 2px' }}>{n}</span>
      <span style={{ borderTop: '1.2px solid currentColor', width: '100%' }} />
      <span style={{ fontSize: '0.72em', padding: '0 2px' }}>{d}</span>
    </span>
  )
}

/* Printed papers also raise a fractional power as a small stacked
   numerator/denominator sitting above the base, e.g. "(32)^(1/5)" for the
   fifth root of 32. Same stacked-fraction shape as Frac, just smaller and
   lifted onto the baseline like a real exponent. */
function ExpFrac({ n, d }) {
  return (
    <span className="inline-flex flex-col items-center mx-0.5" style={{ verticalAlign: 'super', fontSize: '0.62em', lineHeight: 1 }}>
      <span style={{ padding: '0 1px' }}>{n}</span>
      <span style={{ borderTop: '1.1px solid currentColor', width: '100%' }} />
      <span style={{ padding: '0 1px' }}>{d}</span>
    </span>
  )
}

/* Matches a base number — optionally parenthesized, e.g. "(32)" or "8" —
   followed by a fractional exponent written as "^(n/d)". Pulled out before
   ordinary fraction detection so the "(1/5)" inside the exponent doesn't
   also get caught by FRACTION_RE. */
const EXPONENT_RE = /(\(?\d+\)?)\^\((\d+)\/(\d+)\)/g

function renderFractions(str, keyPrefix) {
  const re = new RegExp(FRACTION_RE)
  const nodes = []
  let last = 0, m, k = 0
  while ((m = re.exec(str)) !== null) {
    if (m.index > last) nodes.push(str.slice(last, m.index))
    if (m[1] !== undefined) {
      nodes.push(<span key={keyPrefix + '-f' + (k++)}>{m[1]}<Frac n={m[2]} d={m[3]} /></span>)
    } else if (m[4] !== undefined) {
      nodes.push(<span key={keyPrefix + '-f' + (k++)}>{m[4]} <Frac n={m[5]} d={m[6]} /></span>)
    } else {
      nodes.push(<Frac key={keyPrefix + '-f' + (k++)} n={m[7]} d={m[8]} />)
    }
    last = re.lastIndex
  }
  if (last < str.length) nodes.push(str.slice(last))
  return nodes
}

function renderMathText(str, keyPrefix) {
  const re = new RegExp(EXPONENT_RE)
  const nodes = []
  let last = 0, m, k = 0
  while ((m = re.exec(str)) !== null) {
    if (m.index > last) nodes.push(...renderFractions(str.slice(last, m.index), keyPrefix + '-b' + k))
    nodes.push(
      <span key={keyPrefix + '-e' + (k++)}>
        {m[1]}<ExpFrac n={m[2]} d={m[3]} />
      </span>
    )
    last = re.lastIndex
  }
  if (last < str.length) nodes.push(...renderFractions(str.slice(last), keyPrefix + '-tail'))
  return nodes
}

/* Same \n / __underline__ convention used elsewhere in the app, so a paper
   transcribed with multi-line (i/ii/iii sub-items) questions renders
   correctly — plus fraction detection (above) inside both plain and
   underlined text. */
function renderWithUnderlines(line) {
  const parts = fixOrdinals(line || '').split(/((?<!_)__[^_]+__(?!_))/)
  return parts.map((part, i) => {
    if (part.startsWith('__') && part.endsWith('__')) {
      return (
        <span key={i} style={{ textDecoration: 'underline', textUnderlineOffset: 3, color: 'var(--accent)' }}>
          {renderMathText(part.slice(2, -2), 'u' + i)}
        </span>
      )
    }
    return <span key={i}>{renderMathText(part, 'p' + i)}</span>
  })
}

/* Some archived PSC papers (mostly Maths / Mental Ability grids and GK
   "match the following" questions) were transcribed with a raw markdown-style
   table embedded in questionText — rows of "cell | cell | cell", sometimes
   with a "| :--- | :--- |" header-separator line. Left alone, that just prints
   as literal pipe characters. Detect those lines and render a real table. */
function isTableSeparatorRow(cells) {
  return cells.length > 0 && cells.every(c => /^:?-{2,}:?$/.test(c.trim()))
}

function splitTableRow(line) {
  let cells = line.split('|').map(c => c.trim())
  if (cells.length && cells[0] === '') cells = cells.slice(1)
  if (cells.length && cells[cells.length - 1] === '') cells = cells.slice(0, -1)
  return cells
}

function TableBlock({ lines }) {
  const rows = lines.map(splitTableRow)
  // A markdown table has its separator row ("| :--- | :--- |") immediately
  // after the header. Plain number grids (no header) never have one.
  const hasHeader = rows.length > 1 && isTableSeparatorRow(rows[1])
  const headerRow = hasHeader ? rows[0] : null
  const bodyRows = hasHeader ? rows.slice(2) : rows

  return (
    <table className="my-2" style={{ borderCollapse: 'collapse', fontSize: 14 }}>
      {headerRow && (
        <thead>
          <tr>
            {headerRow.map((cell, i) => (
              <th key={i} className="text-left font-bold"
                style={{ border: '1px solid var(--border)', padding: '4px 10px', background: 'var(--bg2)' }}>
                {renderWithUnderlines(cell)}
              </th>
            ))}
          </tr>
        </thead>
      )}
      <tbody>
        {bodyRows.map((row, ri) => (
          <tr key={ri}>
            {row.map((cell, ci) => (
              <td key={ci} style={{ border: '1px solid var(--border)', padding: '4px 10px' }}>
                {renderWithUnderlines(cell)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/* "Match the following" rows are often stored as printed: "1. Narora    a. Rajasthan". The browser squeezes the
   gap and the two columns run together, so rows with two differently labelled items become table rows. */
const LABEL = String.raw`\(?(?:\d{1,2}|[ivxIVX]{1,4}|[A-Za-z])[.)]`
const PAIR_ROW = new RegExp(`^\\s*(${LABEL})\\s*(\\S.*?)\\s{3,}(${LABEL})\\s*(\\S.*)$`)
function labelKind(label) {
  const t = label.replace(/[().]/g, '')
  return /^\d+$/.test(t) ? 'number' : /^[ivx]+$/i.test(t) ? 'roman' : t === t.toUpperCase() ? 'capital' : 'small'
}
function pairRowsToTable(lines) {
  const pairs = lines.map(line => {
    const m = line.includes('|') ? null : PAIR_ROW.exec(line)
    return m && labelKind(m[1]) !== labelKind(m[3]) ? `${m[1]} ${m[2]} | ${m[3]} ${m[4]}` : null
  })
  if (pairs.filter(Boolean).length < 2) return lines
  const first = pairs.findIndex(Boolean)
  return lines.map((line, i) => {
    if (pairs[i]) return pairs[i]
    // column headings on the line above the first row
    const head = i === first - 1 && /^([^.:?]{1,40}?)\s{3,}([^.:?]{1,40})$/.exec(line.trim())
    return head ? `${head[1]} | ${head[2]}` : line
  })
}

function QuestionText({ num, text }) {
  const rawLines = pairRowsToTable(String(text || '').split('\n'))

  // Group consecutive lines into "table" runs (any line containing '|') vs
  // plain text runs, so a table embedded mid-question renders as a table
  // while the surrounding instruction lines still render as normal text.
  const blocks = []
  rawLines.forEach(line => {
    const type = line.includes('|') ? 'table' : 'text'
    const last = blocks[blocks.length - 1]
    if (last && last.type === type) last.lines.push(line)
    else blocks.push({ type, lines: [line] })
  })

  return (
    <div className="flex gap-2" style={{ fontFamily: "'Times New Roman', Times, serif", fontSize: 15 }}>
      {num != null && <span className="font-bold shrink-0 self-start">{num}.</span>}
      <div className="font-medium leading-relaxed min-w-0">
        {blocks.map((block, bi) => {
          if (block.type === 'table') {
            const tableLines = block.lines.filter(l => l.trim() !== '')
            // a wide table scrolls sideways inside the card instead of running off the screen
            return tableLines.length ? <div key={bi} style={{ overflowX: 'auto' }}><TableBlock lines={tableLines} /></div> : null
          }
          return block.lines.map((line, li) => (
            <span key={bi + '-' + li}>
              {(bi > 0 || li > 0) && <br />}
              {renderWithUnderlines(line)}
            </span>
          ))
        })}
      </div>
    </div>
  )
}

function fmtClock(secs) {
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0')
}

/* A paper counts as "English" if its medium says so — either a genuine PSC
   English-medium booklet ("E") or a labelled English study rendering. Every
   other medium (M, Tamil, Kannada, ...) lands in the Malayalam slot of its
   paper group below, which is just "everything not English" since Full 100
   is overwhelmingly M-medium. */
function isEnglishPaper(p) {
  const m = String(p.medium || '').toLowerCase()
  return m === 'e' || m.includes('english')
}

/* Groups are the real, physical PSC papers — e.g. "176-2025" — regardless of
   how many medium renderings (native "M", native "E", an "M-EN" English
   study rendering, or an "E-ML" Malayalam study rendering) got archived for
   it. Strip the trailing medium suffix off the archive id to recover the
   group key every rendering of the same paper shares. */
function paperGroupKey(id) {
  return String(id).replace(/-(M-EN|E-ML|M|E)$/, '')
}

// Year the test was held, from the date ("14-Oct-2026" → "2026").
function paperYear(p) {
  const m = /(\d{4})\s*$/.exec(String(p?.date || ''))
  return m ? m[1] : (p?.year ? String(p.year) : '')
}
const FULL_YEARS = [...new Set(fullPapers.map(paperYear))].filter(Boolean).sort().reverse()
// The year pick survives the trip into an exam and back (PaperList remounts).
const YEAR_KEY = 'full100Year'

/* "178-2026-OL-M" → { no: '178', rest: '/2026', online: true } for the big
   number on the card, the way candidates refer to a paper. */
function paperNumber(p) {
  const m = /^(\d+)-(\d{4})(-OL)?/.exec(p.id)
  return m ? { no: m[1], rest: '/' + m[2], online: !!m[3] } : { no: p.paperCode, rest: '', online: false }
}

const MONTHS = { Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June', Jul: 'July', Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December' }
// "12-Nov-2026" → "November 2026", the heading papers are listed under.
function paperMonth(p) {
  const m = /^\d{1,2}-([A-Za-z]{3})-(\d{4})$/.exec(String(p.date || '').trim())
  return m && MONTHS[m[1]] ? `${MONTHS[m[1]]} ${m[2]}` : 'Date not known'
}

// Best status across a paper's languages: finished beats started beats untouched.
function groupStatus(langs, displayProgress) {
  const all = langs.map(({ paper }) => displayProgress[paper.id]?.status)
  return all.includes('completed') ? 'completed' : all.includes('in-progress') ? 'in-progress' : 'not-started'
}

/* Ten bubbles, one for every ten questions (or ten marks out of 100). */
function TenBubbles({ value, tone }) {
  const filled = value > 0 ? Math.max(1, Math.round(value / 10)) : 0
  return (
    <span className="f100-ten" data-tone={tone} aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => <i key={i} data-on={i < filled || undefined} />)}
    </span>
  )
}

/* The paper's number, big, on the accent panel used by the start and result screens. */
function PaperNumber({ paper }) {
  const { no, rest, online } = paperNumber(paper)
  return (
    <div className="f100-number">
      {no}<span>{rest}{online && ' online'}</span>
    </div>
  )
}

/* ── Paper list ─────────────────────────────────────────────────────── */
function PaperList({ onStart, onResume, initialQuery = '' }) {
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState(initialQuery)
  const [year, setYearState] = useState(() => {
    try { return sessionStorage.getItem(YEAR_KEY) || '' } catch { return '' }
  })
  const setYear = y => {
    setYearState(y)
    try { y ? sessionStorage.setItem(YEAR_KEY, y) : sessionStorage.removeItem(YEAR_KEY) } catch { /* private mode */ }
  }
  const { user } = useAuth()
  const needsSignup = !user
  const location = useLocation()
  const from = location.pathname + location.search

  // Profile → Settings → "Full 100 language". Read once per mount — this
  // page remounts fresh whenever you navigate back to it, same as drafts
  // above, so a change made on the Profile page takes effect the moment you
  // return here.
  const langPref = useMemo(() => getFull100LangPref(), [])
  const showMalayalam = langPref !== 'english'
  const showEnglish = langPref !== 'malayalam'

  // Profile → Settings → "Revision schedule". Read once per mount, same
  // pattern as langPref above.
  const revisionGaps = useMemo(() => getRevisionGapsPref(), [])
  const revisionEnabled = useMemo(() => isRevisionScheduleEnabled(), [])
  const revisionStages = useMemo(() => activeRevisionStages(revisionGaps), [revisionGaps])
  const effectiveStages = revisionEnabled ? revisionStages : 0
  const { progress, loading } = usePaperProgress(fullPapers, SCOREABLE_FULL_QUESTIONS, revisionGaps, revisionEnabled)

  // Local-only autosave drafts (never synced to Firestore — see
  // utils/fullHundredDraft.js). Read once per mount; PaperList remounts
  // fresh every time you return here from the exam/result screens.
  const drafts = useMemo(() => getAllDrafts(), [])

  // Blend committed (submitted) results with any local in-progress draft.
  // A submitted result always wins — once a paper is completed, a stray
  // draft (there shouldn't be one; submit clears it) never overrides it.
  const displayProgress = useMemo(() => {
    const map = {}
    fullPapers.forEach(p => {
      const committed = progress[p.id]
      if (!committed || committed.status === 'completed') { map[p.id] = committed; return }
      const attempted = draftAttemptedCount(drafts[p.id])
      map[p.id] = attempted > 0
        ? { ...committed, status: 'in-progress', attempted }
        : committed
    })
    return map
  }, [progress, drafts])

  const bucketCounts = useMemo(() => {
    const c = { 'not-started': 0, pending: 0, completed: 0 }
    Object.values(displayProgress).forEach(p => { c[revisionBucket(p, effectiveStages)]++ })
    return c
  }, [displayProgress, effectiveStages])

  // One card per real paper, not per archived medium. Each group carries at
  // most one Malayalam-flavoured entry (native "M", or an "E-ML" study
  // rendering) and one English-flavoured entry (native "E", or an "M-EN"
  // study rendering) — whichever mediums actually got archived for that
  // paper. A paper archived in only one medium simply has a null slot on the
  // other side, and the card below renders nothing there instead of a
  // placeholder.
  const groups = useMemo(() => {
    const map = {}
    const order = []
    fullPapers.forEach(p => {
      const key = paperGroupKey(p.id)
      if (!map[key]) { map[key] = { key, malayalam: null, english: null }; order.push(key) }
      if (isEnglishPaper(p)) map[key].english = p
      else map[key].malayalam = p
    })
    // Latest exam date first. A group with no parseable date (shouldn't
    // happen, but archived data is hand-entered) sinks to the bottom rather
    // than sorting randomly among dated papers.
    return order.map(key => map[key]).sort((a, b) => {
      const da = parsePaperDate((a.malayalam || a.english)?.date)
      const db = parsePaperDate((b.malayalam || b.english)?.date)
      if (da == null && db == null) return 0
      if (da == null) return 1
      if (db == null) return -1
      return db - da
    })
  }, [])

  // Search matches either language's paper code or post name — a paper's
  // English study rendering sometimes carries a slightly different paperCode
  // string ("... (English study version)") than its Malayalam original, so
  // both sides of the group are checked.
  const trimmedQuery = query.trim().toLowerCase()
  function groupMatchesQuery(g) {
    if (!trimmedQuery) return true
    const fields = [g.malayalam?.paperCode, g.english?.paperCode, g.malayalam?.post, g.english?.post]
    return fields.some(f => f && f.toLowerCase().includes(trimmedQuery))
  }

  // Which language slot(s) of a group are visible under the current
  // language preference — a group with nothing left visible (e.g. it only
  // has an English rendering and the preference is "Malayalam only") is
  // dropped entirely rather than showing an empty card.
  function visibleLangs(g) {
    return [
      g.malayalam && showMalayalam && { paper: g.malayalam, label: 'മലയാളം' },
      g.english && showEnglish && { paper: g.english, label: 'English' },
    ].filter(Boolean)
  }

  const shownGroups = groups
    .filter(g => {
      const langs = visibleLangs(g)
      if (langs.length === 0) return false
      if (year && !langs.some(({ paper }) => paperYear(paper) === year)) return false
      return langs.some(({ paper }) => matchesRevisionBucket(displayProgress[paper.id], status, effectiveStages))
    })
    .filter(groupMatchesQuery)

  // One bubble per paper on the header sheet, in the same order as the list.
  const sheet = groups.map(g => ({ g, langs: visibleLangs(g) })).filter(({ langs }) => langs.length > 0)
  const finished = sheet.filter(({ langs }) => groupStatus(langs, displayProgress) === 'completed').length
  const dueCount = sheet.filter(({ langs }) => langs.some(({ paper }) => displayProgress[paper.id]?.dueForRevision)).length

  const months = []
  shownGroups.forEach(g => {
    const month = paperMonth(g.malayalam || g.english)
    const last = months[months.length - 1]
    if (last && last.month === month) last.items.push(g)
    else months.push({ month, items: [g] })
  })

  return (
    <div className="max-w-3xl mx-auto px-4 py-4">
      <header className="f100-hero mb-5">
        <h1>Full 100</h1>
        <p className="f100-hero-text">
          Complete PSC question papers, exactly as printed, with the official Final Answer Key.
        </p>
        <div className="f100-sheet" aria-hidden="true">
          {sheet.map(({ g, langs }) => (
            <i key={g.key}
              data-state={loading ? undefined : groupStatus(langs, displayProgress)}
              data-dim={(year && !langs.some(({ paper }) => paperYear(paper) === year)) || undefined} />
          ))}
        </div>
        <p className="f100-hero-count">
          {loading ? `${sheet.length} papers` : `${finished} of ${sheet.length} papers finished`}
          {!loading && dueCount > 0 && <span>{dueCount} due for revision</span>}
        </p>
      </header>

      <div className="f100-find flex gap-2 mb-3">
        <div className="relative flex-1 min-w-0">
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Exam code or name"
            aria-label="Search by exam code or exam name"
            className="w-full rounded-lg px-4 pr-9 text-sm"
            style={{ background: 'var(--input-bg)', border: '1px solid var(--border-strong)', color: 'var(--text)' }}
          />
          {query && (
            <button onClick={() => setQuery('')}
              className="absolute right-0 top-0 h-full px-3 text-sm cursor-pointer"
              style={{ color: 'var(--text2)', background: 'transparent', border: 'none' }}
              aria-label="Clear search">
              ✕
            </button>
          )}
        </div>
        <Dropdown value={year} onChange={setYear} placeholder="All Years" className="w-32 shrink-0"
          options={[{ value: '', label: 'All Years' }, ...FULL_YEARS.map(y => ({ value: y, label: y }))]} />
      </div>

      <div className="mb-5">
        <StatusTabs value={status} onChange={setStatus} counts={bucketCounts} loading={loading} />
      </div>

      {needsSignup && (
        <div className="f100-panel p-5 mb-5">
          <div className="font-bold text-lg mb-1">Sign up to take these papers</div>
          <div className="text-sm mb-4" style={{ color: 'var(--text2)' }}>
            Each attempt is timed and scored, and your progress is saved to your profile.
          </div>
          <Link to="/register" state={{ from }}
            className="btn-solid block w-full py-3 rounded-xl font-bold text-sm text-center"
            style={{ textDecoration: 'none' }}>
            Sign up
          </Link>
          <div className="text-sm mt-3 text-center">
            <Link to="/login" state={{ from }} style={{ color: 'var(--accent)' }}>Already have an account? Log in</Link>
          </div>
        </div>
      )}

      {shownGroups.length === 0 && (
        <div className="f100-panel p-5">
          <div className="font-bold">
            {trimmedQuery
              ? `No papers match "${query.trim()}"${year ? ` in ${year}` : ''}`
              : year ? `No papers from ${year} here` : 'No papers here yet'}
          </div>
          <div className="text-sm mt-1" style={{ color: 'var(--text2)' }}>
            {trimmedQuery ? 'Try a different exam code or name.' : year ? 'Try another year or tab.' : 'Try another tab.'}
          </div>
        </div>
      )}

      {months.map(({ month, items }) => (
        <section key={month} className="mb-6">
          <h2 className="f100-month">{month}</h2>
          {items.map(g => {
            const primary = g.malayalam || g.english
            const langs = visibleLangs(g)
            const number = paperNumber(primary)

            return (
              <article key={g.key} className="f100-ticket" data-state={loading ? 'not-started' : groupStatus(langs, displayProgress)}>
                <div className="f100-stub">
                  <b>{number.no}</b>
                  <span>{number.rest}</span>
                  {number.online && <span>Online</span>}
                </div>

                <div className="f100-body">
                  <h3>{primary.post}</h3>
                  <div className="text-xs mt-1" style={{ color: 'var(--text2)' }}>Held on {primary.date}</div>

                  {langs.map(({ paper: p, label }) => {
                    const prog = displayProgress[p.id]
                    const due = prog?.dueForRevision
                    const fullyRevised = !due && revisionBucket(prog, effectiveStages) === 'completed' && prog?.lastAttemptDate
                    const isResumable = !loading && prog?.status === 'in-progress'
                    const isCompleted = !loading && prog?.status === 'completed'
                    const study = /study/i.test(p.medium || '')

                    const row = (
                      <>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold">
                            {label}{study && ' study version'}
                            {isCompleted && <span className="f100-row-note" style={{ color: 'var(--ok)' }}>{prog.score}%</span>}
                            {isResumable && <span className="f100-row-note">{prog.attempted}/{prog.total}</span>}
                          </span>
                          {isCompleted && <TenBubbles value={prog.score} tone="done" />}
                          {isResumable && <TenBubbles value={(prog.attempted / prog.total) * 100} />}
                          {due && <span className="block text-xs mt-1" style={{ color: DUE_COLOR }}>Revision due, last done {daysAgo(prog.lastAttemptDate)}d ago</span>}
                          {fullyRevised && <span className="block text-xs mt-1" style={{ color: 'var(--ok)' }}>Revision completed {daysAgo(prog.lastAttemptDate)}d ago</span>}
                        </span>
                        <span className="f100-go" data-kind={needsSignup ? 'locked' : isResumable ? 'resume' : undefined}>
                          {needsSignup ? 'Sign up' : isCompleted ? 'Retake' : isResumable ? 'Resume' : 'Start'}
                        </span>
                      </>
                    )

                    // Copy-link icon sits beside the row (not inside it) — a button
                    // nested in the row's own button/link would be invalid markup.
                    return (
                      <div key={p.id} className="f100-lang">
                        {needsSignup ? (
                          <Link to="/register" state={{ from }} title="Sign up to take Full 100 papers" className="f100-row">
                            {row}
                          </Link>
                        ) : (
                          <button onClick={() => (isResumable ? onResume(p) : onStart(p))} className="f100-row">
                            {row}
                          </button>
                        )}
                        <ShareLinkButton
                          url={paperShareUrl(`/full100?paper=${encodeURIComponent(p.id)}`)}
                          label={`Copy link to ${p.paperCode} (${label})`}
                        />
                      </div>
                    )
                  })}
                </div>
              </article>
            )
          })}
        </section>
      ))}

      <div className="text-xs mt-4 leading-relaxed" style={{ color: 'var(--text2)' }}>
        Questions PSC deleted are marked and left out of the score. Many GK questions have a Malayalam
        explanation, shown in the review after you finish. For the English section with full
        Malayalam explanations, see{' '}
        <Link to="/papers" style={{ color: 'var(--accent)' }}>Papers</Link>.
      </div>
    </div>
  )
}

/* ── Instructions screen ────────────────────────────────────────────── */
function InstructionsScreen({ paper, questionCount, onBegin, onBack }) {
  return (
    <div className="max-w-2xl mx-auto px-4 py-4 pb-10">
      <button onClick={onBack}
        className="text-sm font-semibold py-2 mb-2 cursor-pointer"
        style={{ color: 'var(--accent)' }}>
        Back to papers
      </button>

      <div className="f100-hero mb-4">
        <PaperNumber paper={paper} />
        <h1 className="f100-post">{paper.post}</h1>
        <p className="f100-hero-count">
          {questionCount} questions <span>Held on {paper.date}</span>
        </p>
      </div>

      <div className="f100-panel mb-4">
        <div className="f100-marks">
          <div style={{ color: 'var(--ok)' }}><b>+1</b><span>Right</span></div>
          <div style={{ color: 'var(--bad)' }}><b>−⅓</b><span>Wrong</span></div>
          <div style={{ color: 'var(--text2)' }}><b>0</b><span>Left blank</span></div>
        </div>
      </div>

      <button onClick={onBegin}
        className="btn-solid w-full mb-4 text-center py-3.5 rounded-xl text-base font-bold cursor-pointer"
        style={{ touchAction: 'manipulation' }}>
        Start the exam
      </button>

      <div className="f100-panel">
        <dl className="f100-rules">
          <div>
            <dt>Not sure? Skip it</dt>
            <dd>A blank answer costs nothing. A wrong guess costs 0.33 mark.</dd>
          </div>
          <div>
            <dt>No time limit</dt>
            <dd>A stopwatch runs at the top. Exam speed is about 45–60 seconds a question.</dd>
          </div>
          <div>
            <dt>Answers show at once</dt>
            <dd>Pick an option and you see the correct answer and your mark so far.</dd>
          </div>
          <div>
            <dt>Move around freely</dt>
            <dd>Open the question sheet to jump to any question, and mark the ones you want to review.</dd>
          </div>
          <div>
            <dt>Deleted questions</dt>
            <dd>Questions PSC deleted in the Final Answer Key are shown but never counted in your score.</dd>
          </div>
        </dl>
      </div>
    </div>
  )
}

/* ── Exam screen ────────────────────────────────────────────────────── */
function ExamScreen({ paper, questions, onSubmit, initial }) {
  const total = questions.length
  const [current, setCurrent] = useState(initial?.current ?? 0)
  const [answers, setAnswers] = useState(initial?.answers ?? {})
  const [marked, setMarked] = useState(initial?.marked ?? {})
  const [elapsed, setElapsed] = useState(initial?.elapsed ?? 0)
  const [showPalette, setShowPalette] = useState(false)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  const [showConfetti, setShowConfetti] = useState(false)
  const submittedRef = useRef(false)

  useEffect(() => {
    const t = setInterval(() => setElapsed(e => e + 1), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    const warn = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  // Autosave to localStorage only (no Firestore writes) whenever an answer,
  // mark, or the current position changes — not on every 1s timer tick, so
  // this stays a handful of writes per exam rather than hundreds. Lets a
  // half-finished paper be "Resume"-d later, on this device, instead of
  // silently vanishing if you never hit Finish.
  useEffect(() => {
    saveDraft(paper.id, { answers, marked, current, elapsed })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, marked, current, paper.id])

  const doSubmit = useCallback(() => {
    if (submittedRef.current) return
    submittedRef.current = true
    onSubmit(answers, elapsed)
  }, [answers, elapsed, onSubmit])

  const q = questions[current]
  const isDeleted = q.status === 'deleted'
  const answered = Object.keys(answers).length
  const revealed = !isDeleted && answers[current] != null

  // Live running mark — recalculated the instant an answer is picked, so the
  // header score always reflects exactly what's been answered so far.
  const liveMark = useMemo(() => {
    let correct = 0, wrong = 0
    Object.keys(answers).forEach(idx => {
      const qq = questions[idx]
      if (!qq || qq.status === 'deleted') return
      if (answers[idx] === qq.correctAnswer) correct++
      else wrong++
    })
    return { correct, wrong, score: Math.max(0, correct - wrong * NEGATIVE_MARK) }
  }, [answers, questions])

  function select(letter) {
    if (revealed || isDeleted) return
    setAnswers(a => ({ ...a, [current]: letter }))
    if (letter === q.correctAnswer) {
      setShowConfetti(true)
      setTimeout(() => setShowConfetti(false), 2500)
    } else playChime('wrong')
  }

  // How question i stands, for the strip at the top and the question sheet.
  function questionState(i) {
    if (questions[i].status === 'deleted') return 'deleted'
    if (answers[i] == null) return marked[i] ? 'marked' : undefined
    return answers[i] === questions[i].correctAnswer ? 'right' : 'wrong'
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-4 pb-28">
      <Confetti active={showConfetti} variant="answer" />
      <div className="f100-panel f100-status mb-4 sticky top-14 z-10">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-semibold truncate">{paper.paperCode}</span>
          <span className="f100-clock">{fmtClock(elapsed)}</span>
        </div>
        <div className="f100-strip" aria-hidden="true">
          {questions.map((qq, i) => <i key={i} data-state={questionState(i)} data-current={i === current || undefined} />)}
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="flex gap-3">
            <span style={{ color: 'var(--ok)' }}>{liveMark.correct} right</span>
            <span style={{ color: 'var(--bad)' }}>{liveMark.wrong} wrong</span>
            <span style={{ color: 'var(--text2)' }}>{answered}/{total} answered</span>
          </span>
          <span className="font-bold text-sm" style={{ fontVariantNumeric: 'tabular-nums' }}>Mark {liveMark.score.toFixed(2)}</span>
        </div>
      </div>

      <div className="f100-panel p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="f100-qno" aria-label={`Question ${current + 1} of ${total}`}>
            {current + 1}<span>/{total}</span>
          </span>
          <div className="flex items-center gap-2">
          <QuestionTools question={q} />
          <button
            onClick={() => setMarked(m => ({ ...m, [current]: !m[current] }))}
            aria-pressed={!!marked[current]}
            className="text-xs font-semibold rounded-full px-3 py-1.5 cursor-pointer"
            style={{
              background: marked[current] ? 'var(--accent-pink)' : 'transparent',
              color: marked[current] ? '#fff' : 'var(--text2)',
              border: '1px solid ' + (marked[current] ? 'var(--accent-pink)' : 'var(--border-strong)'),
            }}>
            {marked[current] ? 'Marked' : 'Mark'}
          </button>
          </div>
        </div>

        <QuestionText text={q.questionText} />

        {isDeleted && (
          <div className="text-xs rounded-lg px-3 py-2 mt-3" style={{ background: 'var(--bg2)', border: '1px dashed var(--border-strong)', color: 'var(--text2)' }}>
            PSC deleted this question in the Final Answer Key. It's shown for reference only and
            doesn't count toward your score.
          </div>
        )}

        <div className="flex flex-col gap-2 mt-4">
          {['A', 'B', 'C', 'D'].map(letter => {
            const chosen = answers[current] === letter
            const isRight = q.correctAnswer === letter
            const tone = revealed && isRight ? 'right' : revealed && chosen ? 'wrong' : undefined
            return (
              <button key={letter} onClick={() => select(letter)} disabled={revealed || isDeleted}
                data-tone={tone}
                className="omr-option f100-option text-[15px]"
                style={{ cursor: (revealed || isDeleted) ? 'default' : 'pointer' }}>
                <OmrBubble letter={letter} state={bubbleState({ chosen, isRight, revealed })} />
                <span className="leading-snug">{renderWithUnderlines(q['option' + letter])}</span>
                {tone && <span className="f100-verdict">{tone === 'right' ? 'Correct' : 'Your answer'}</span>}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex gap-2 mt-4">
        <button onClick={() => { setCurrent(c => Math.max(0, c - 1)); window.scrollTo(0, 0) }}
          disabled={current === 0}
          className="f100-quiet flex-1">
          Previous
        </button>
        <button onClick={() => setShowPalette(p => !p)} aria-expanded={showPalette} className="f100-quiet px-4">
          Sheet
        </button>
        {current < total - 1 ? (
          <button onClick={() => { setCurrent(c => Math.min(total - 1, c + 1)); window.scrollTo(0, 0) }}
            className="btn-solid flex-1 rounded-xl py-3 text-sm font-bold cursor-pointer">
            Next
          </button>
        ) : (
          <button onClick={() => setConfirmSubmit(true)}
            className="btn-solid flex-1 rounded-xl py-3 text-sm font-bold cursor-pointer">
            See result
          </button>
        )}
      </div>

      {showPalette && (
        <div className="f100-panel p-4 mt-4">
          <div className="f100-answers">
            {questions.map((qq, i) => (
              <button key={i} onClick={() => { setCurrent(i); setShowPalette(false); window.scrollTo(0, 0) }}
                data-state={questionState(i)}
                data-marked={marked[i] || undefined}
                aria-current={i === current || undefined}
                aria-label={`Question ${i + 1}, ${questionState(i) || 'not answered'}`}>
                {i + 1}
              </button>
            ))}
          </div>
          <div className="text-xs mt-3 flex gap-x-4 gap-y-1 flex-wrap">
            <span style={{ color: 'var(--ok)' }}>Right</span>
            <span style={{ color: 'var(--bad)' }}>Wrong</span>
            <span style={{ color: 'var(--accent-pink)' }}>Marked</span>
            <span style={{ color: 'var(--text2)' }}>Empty means not answered</span>
          </div>
        </div>
      )}

      <button onClick={() => setConfirmSubmit(true)}
        className="w-full mt-3 py-3 text-sm font-semibold cursor-pointer"
        style={{ background: 'transparent', border: 'none', color: 'var(--accent)' }}>
        Finish and see result
      </button>

      {confirmSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: 'rgba(0,0,0,0.7)' }}>
          <div className="f100-panel p-5 w-full max-w-sm" role="dialog" aria-modal="true" aria-label="Finish and see your result?">
            <div className="font-bold text-lg mb-2">Finish and see your result?</div>
            <div className="text-sm mb-4" style={{ color: 'var(--text2)' }}>
              You answered {answered} and left {total - answered} blank.
              Blank answers carry no penalty.
            </div>
            <div className="flex gap-2">
              <button onClick={() => setConfirmSubmit(false)} className="f100-quiet flex-1">
                Keep going
              </button>
              <button onClick={doSubmit} className="btn-solid flex-1 rounded-xl py-3 text-sm font-bold cursor-pointer">
                Finish
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── Result screen ──────────────────────────────────────────────────── */
function GkExplanation({ explanation }) {
  return (
    <details className="mt-3">
      <summary className="text-sm font-semibold cursor-pointer py-1" style={{ color: 'var(--accent)' }}>
        Malayalam explanation
      </summary>
      <div className="mt-2 flex flex-col gap-2">
        {['correct', 'rule', 'wrong', 'tip'].map(key => explanation[key] && (
          <div key={key} className="rounded-lg p-3 text-sm leading-relaxed whitespace-pre-wrap"
            style={{ background: 'var(--bg2)', border: '1px solid var(--border)', overflowWrap: 'anywhere' }}>
            {fixOrdinals(explanation[key])}
          </div>
        ))}
      </div>
    </details>
  )
}

function ResultScreen({ paper, questions, answers, timeTaken, onRetake, onExit }) {
  const [filter, setFilter] = useState('all')
  const [showConfetti, setShowConfetti] = useState(false)
  // GK explanations are shared with the topic-wise pages (by question id). The
  // file is big, so it loads only here, after the paper is finished.
  const [gkExplanations, setGkExplanations] = useState({})

  useEffect(() => {
    let alive = true
    import('../data/gkExplanations.json')
      .then(m => { if (alive) setGkExplanations(m.default) })
      .catch(() => {}) // offline: the review still works without explanations
    return () => { alive = false }
  }, [])

  const stats = useMemo(() => {
    let correct = 0, wrong = 0, skipped = 0, deleted = 0
    questions.forEach((q, i) => {
      if (q.status === 'deleted') { deleted++; return }
      const chosen = answers[i]
      if (chosen == null) skipped++
      else if (chosen === q.correctAnswer) correct++
      else wrong++
    })
    const scored = questions.length - deleted
    const score = Math.max(0, correct - wrong * NEGATIVE_MARK)
    return { correct, wrong, skipped, deleted, scored, score }
  }, [questions, answers])

  const pct = stats.scored ? Math.round((stats.score / stats.scored) * 100) : 0
  // Big gold burst for a near-perfect/perfect finish, a normal burst for a
  // solid pass — same threshold the regular Quiz result screen uses.
  const confettiTier = pct > 90 ? 'big' : 'normal'

  useEffect(() => {
    if (pct >= 71) {
      setShowConfetti(true)
      const t = setTimeout(() => setShowConfetti(false), 4000)
      return () => clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const visible = questions
    .map((q, i) => ({ q, i }))
    .filter(({ q, i }) => {
      if (filter === 'wrong') return q.status !== 'deleted' && answers[i] != null && answers[i] !== q.correctAnswer
      if (filter === 'skipped') return q.status !== 'deleted' && answers[i] == null
      return true
    })

  // Tapping a bubble on the answer sheet goes to that question below. The
  // filter may be hiding it, so show all first and scroll once it is there.
  const [jumpTo, setJumpTo] = useState(null)
  useEffect(() => {
    if (jumpTo == null) return
    document.getElementById('f100-q' + jumpTo)?.scrollIntoView({ block: 'start' })
    setJumpTo(null)
  }, [jumpTo])

  function questionState(i) {
    if (questions[i].status === 'deleted') return 'deleted'
    if (answers[i] == null) return undefined
    return answers[i] === questions[i].correctAnswer ? 'right' : 'wrong'
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-4 pb-24">
      <Confetti active={showConfetti} tier={confettiTier} />
      <div className="f100-hero mb-4">
        <p className="f100-hero-text" style={{ marginTop: 0 }}>{paper.paperCode}, {paper.post}</p>
        <div className="f100-number f100-score">
          {stats.score.toFixed(2)}<span>/{stats.scored}</span>
        </div>
        <p className="f100-hero-count">{pct}% <span>Time taken {fmtClock(timeTaken)}</span></p>
      </div>

      <div className="f100-panel p-4 mb-4">
        <div className="f100-answers">
          {questions.map((q, i) => (
            <button key={q.id} onClick={() => { setFilter('all'); setJumpTo(i) }}
              data-state={questionState(i)}
              aria-label={`Go to question ${i + 1}, ${questionState(i) || 'skipped'}`}>
              {i + 1}
            </button>
          ))}
        </div>
        <div className="flex gap-x-4 gap-y-1 mt-4 text-sm font-semibold flex-wrap">
          <span style={{ color: 'var(--ok)' }}>{stats.correct} correct</span>
          <span style={{ color: 'var(--bad)' }}>{stats.wrong} wrong (−{(stats.wrong * NEGATIVE_MARK).toFixed(2)})</span>
          <span style={{ color: 'var(--text2)' }}>{stats.skipped} skipped</span>
          {stats.deleted > 0 && <span style={{ color: 'var(--text2)' }}>{stats.deleted} deleted</span>}
        </div>
        <div className="flex gap-2 mt-4">
          <button onClick={onExit} className="f100-quiet flex-1">All papers</button>
          <button onClick={onRetake} className="btn-solid flex-1 rounded-xl py-3 text-sm font-bold cursor-pointer">Retake</button>
        </div>
      </div>

      <div className="flex gap-2 mb-3">
        {[['all', 'All', questions.length], ['wrong', 'Wrong', stats.wrong], ['skipped', 'Skipped', stats.skipped]].map(([val, label, n]) => (
          <button key={val} onClick={() => setFilter(val)} aria-pressed={filter === val}
            className="rounded-full px-4 py-2 text-xs font-semibold cursor-pointer"
            style={{
              background: filter === val ? 'var(--accent)' : 'transparent',
              color: filter === val ? 'var(--accent-text)' : 'var(--text2)',
              border: '1px solid ' + (filter === val ? 'var(--accent)' : 'var(--border-strong)'),
            }}>
            {label} {n}
          </button>
        ))}
      </div>

      {visible.length === 0 && (
        <div className="f100-panel p-5 text-sm">
          {filter === 'wrong' ? 'No wrong answers in this attempt.' : 'You did not skip any question.'}
        </div>
      )}

      {visible.map(({ q, i }) => {
        const chosen = answers[i]
        const isDeleted = q.status === 'deleted'
        return (
          <div key={q.id} id={'f100-q' + i} className="f100-panel p-4 mb-3" style={{ scrollMarginTop: 72 }}>
            <div className="flex items-center justify-between mb-2">
              <span className="f100-qno" data-state={questionState(i)}>{i + 1}</span>
              <QuestionTools question={q} />
            </div>
            <QuestionText text={q.questionText} />
            {isDeleted && (
              <div className="text-xs rounded-lg px-3 py-2 mt-2 mb-1" style={{ background: 'var(--bg2)', border: '1px dashed var(--border-strong)', color: 'var(--text2)' }}>
                Deleted by PSC and left out of the score
              </div>
            )}
            <div className="flex flex-col gap-1.5 mt-3">
              {['A', 'B', 'C', 'D'].map(letter => {
                const isCorrect = q.correctAnswer === letter
                const isChosen = chosen === letter
                const tone = isCorrect ? 'right' : isChosen ? 'wrong' : undefined
                return (
                  <div key={letter} data-tone={tone} className="omr-option f100-option f100-option-sm text-sm">
                    <OmrBubble small letter={letter} state={bubbleState({ chosen: isChosen, isRight: isCorrect, revealed: true })} />
                    <span>{renderWithUnderlines(q['option' + letter])}</span>
                    {tone && <span className="f100-verdict">{tone === 'right' ? 'Correct' : 'Your answer'}</span>}
                  </div>
                )
              })}
            </div>
            {!isDeleted && chosen == null && (
              <div className="text-xs mt-2" style={{ color: 'var(--text2)' }}>Not answered, no penalty</div>
            )}
            {!isDeleted && gkExplanations[q.id] && <GkExplanation explanation={gkExplanations[q.id]} />}
          </div>
        )
      })}
    </div>
  )
}

/* ── Page ───────────────────────────────────────────────────────────── */
export default function FullHundred() {
  const [stage, setStage] = useState('list')   // list | instructions | exam | result
  const [paper, setPaper] = useState(null)
  const [answers, setAnswers] = useState({})
  const [timeTaken, setTimeTaken] = useState(0)
  const [examKey, setExamKey] = useState(0)
  const [examInitial, setExamInitial] = useState(null)
  const { saveResult } = useResults()
  const { updateStreak } = useStreak()
  const { user } = useAuth()
  const [searchParams] = useSearchParams()

  // Deep link — /full100?paper=58-2026-M from a copied share link. Accepts an
  // exact paper id, or a bare paper group ("58-2026") which resolves to the
  // person's Full 100 language preference. Signed in → opens the paper
  // (instructions screen, or straight back into an unfinished attempt).
  // Signed out → the list, pre-filtered to that paper, with the sign-up box.
  const linkedPaper = useMemo(() => {
    const id = searchParams.get('paper')
    if (!id) return null
    const exact = fullPapers.find(p => p.id === id)
    if (exact) return exact
    const group = fullPapers.filter(p => paperGroupKey(p.id) === id)
    if (!group.length) return null
    const wantEnglish = getFull100LangPref() === 'english'
    return group.find(p => isEnglishPaper(p) === wantEnglish) || group[0]
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!linkedPaper || !user) return
    if (draftAttemptedCount(getDraft(linkedPaper.id)) > 0) resumeExam(linkedPaper)
    else chooseFromList(linkedPaper)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const questions = useMemo(() => {
    if (!paper) return []
    return fullQuestions
      .filter(q => q.paperId === paper.id)
      .sort((a, b) => (a.questionNumber || 0) - (b.questionNumber || 0))
  }, [paper])

  // Clicking "Start" shows the instructions screen first (negative marking,
  // timing, live mark, etc.) rather than dropping straight into the exam.
  function chooseFromList(p) {
    setPaper(p)
    setStage('instructions')
    window.scrollTo(0, 0)
  }

  // Fresh attempt (first "Start", or "Retake" after a completed paper) —
  // always blank, and drops any stale draft so the list can't show a leftover
  // "Resume" for an attempt that's being restarted on purpose.
  function beginExam(p) {
    clearDraft(p.id)
    setPaper(p)
    setAnswers({})
    setExamInitial(null)
    setExamKey(k => k + 1)
    setStage('exam')
    window.scrollTo(0, 0)
  }

  // Continue a half-finished paper from its local autosave — skips the
  // instructions screen since you've already seen it this attempt.
  function resumeExam(p) {
    const draft = getDraft(p.id)
    setPaper(p)
    setAnswers(draft?.answers || {})
    setExamInitial(draft)
    setExamKey(k => k + 1)
    setStage('exam')
    window.scrollTo(0, 0)
  }

  function handleSubmit(ans, secs) {
    setAnswers(ans)
    setTimeTaken(secs)
    setStage('result')
    window.scrollTo(0, 0)

    // Persist the attempt so this paper shows up as "practiced" on the list
    // (and starts its due-for-revision clock) — mirrors the English Papers flow.
    // Deleted questions are excluded so they don't get wrongly scored as wrong.
    const scoreable = questions
      .map((q, i) => ({ q, a: ans[i] }))
      .filter(({ q }) => q.status !== 'deleted')
    if (scoreable.length) {
      saveResult(scoreable.map(s => s.q), scoreable.map(s => s.a), 'full100')
      // Non-blocking — Full 100 attempts are real daily practice and must
      // count toward the streak too (previously only the Quiz page called
      // this, which silently broke the streak for anyone whose daily
      // practice was Mock/Full 100 instead of Quiz mode).
      updateStreak()
    }
    // The submitted result is now the permanent record — the local
    // in-progress draft has served its purpose.
    clearDraft(paper.id)
  }

  if (stage === 'instructions' && paper) {
    return (
      <InstructionsScreen
        paper={paper}
        questionCount={questions.length}
        onBegin={() => beginExam(paper)}
        onBack={() => { setStage('list'); setPaper(null) }}
      />
    )
  }
  if (stage === 'exam' && paper) {
    return <ExamScreen key={examKey} paper={paper} questions={questions} onSubmit={handleSubmit} initial={examInitial} />
  }
  if (stage === 'result' && paper) {
    return (
      <ResultScreen
        paper={paper}
        questions={questions}
        answers={answers}
        timeTaken={timeTaken}
        onRetake={() => beginExam(paper)}
        onExit={() => { setStage('list'); setPaper(null) }}
      />
    )
  }
  return (
    <PaperList
      onStart={chooseFromList}
      onResume={resumeExam}
      initialQuery={!user && linkedPaper ? linkedPaper.paperCode : ''}
    />
  )
}
