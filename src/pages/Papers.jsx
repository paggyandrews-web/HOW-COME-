import { useState, useMemo } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import papers from '../data/papers.json'
import questions from '../data/questions.json'
import Dropdown from '../components/Dropdown'
import StatusTabs from '../components/StatusTabs'
import RevisionDots from '../components/RevisionDots'
import SignupGate from '../components/SignupGate'
import ShareLinkButton, { paperShareUrl } from '../components/ShareLinkButton'
import { useAuth } from '../contexts/AuthContext'
import { usePaperProgress } from '../hooks/usePaperProgress'
import { STATUS_META, DUE_COLOR, DUE_BG, daysAgo, matchesRevisionBucket, revisionBucket, statusBadgeText } from '../utils/paperStatus'
import { getRevisionGapsPref, isRevisionScheduleEnabled, activeRevisionStages } from '../utils/revisionSchedule'

// Group by the actual year of the test date (not the paper-code year, which
// can differ — e.g. a 2023-coded paper whose exam was actually held in 2024).
function testYear(p) {
  if (p.date) {
    const m = String(p.date).match(/(\d{4})/)
    if (m) return m[1]
  }
  return p.year != null ? String(p.year) : p.year
}

const YEARS = [...new Set(papers.map(testYear))].filter(Boolean).sort().reverse()

export default function Papers() {
  const { user } = useAuth()
  const [search] = useSearchParams()
  const [year, setYear] = useState(search.get('year') || '')
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState('')

  // Profile → Settings → "Revision schedule". Read once per mount — this
  // page remounts fresh whenever you navigate back to it, so a change made
  // on the Profile page takes effect the moment you return here.
  const revisionGaps = useMemo(() => getRevisionGapsPref(), [])
  const revisionEnabled = useMemo(() => isRevisionScheduleEnabled(), [])
  const revisionStages = useMemo(() => activeRevisionStages(revisionGaps), [revisionGaps])
  const { progress, loading, summary } = usePaperProgress(papers, questions, revisionGaps, revisionEnabled)
  // "Fully done" for bucketing purposes only means something while the
  // revision-schedule feature is actually on — otherwise every completed
  // paper would sit in "Revision Pending" forever, waiting on a schedule
  // nobody is tracking.
  const effectiveStages = revisionEnabled ? revisionStages : 0
  const bucketCounts = useMemo(() => {
    const c = { 'not-started': 0, pending: 0, completed: 0 }
    Object.values(progress).forEach(p => { c[revisionBucket(p, effectiveStages)]++ })
    return c
  }, [progress, effectiveStages])

  const qCountByPaper = useMemo(() => {
    const map = {}
    questions.forEach(q => {
      map[q.paperId] = (map[q.paperId] || 0) + 1
    })
    return map
  }, [])

  const parseDate = (dateStr) => {
    if (!dateStr) return 0
    const d = new Date(dateStr)
    return isNaN(d) ? 0 : d.getTime()
  }

  const filtered = useMemo(() =>
    papers
      .filter(p => {
        if (year && testYear(p) !== year) return false
        if (!matchesRevisionBucket(progress[p.id], status, effectiveStages)) return false
        if (!query) return true
        const q = query.toLowerCase()
        return (
          (p.post || '').toLowerCase().includes(q) ||
          (p.filename || '').toLowerCase().includes(q) ||
          (p.paperCode || '').toLowerCase().includes(q) ||
          (p.id || '').toLowerCase().includes(q)
        )
      })
      .sort((a, b) => parseDate(b.date) - parseDate(a.date)),
    [year, status, query, progress, effectiveStages])

  // Kept below every hook: returning early before a hook makes React crash
  // ("Rendered more/fewer hooks") when sign-in changes while this page is open.
  if (!user) {
    return (
      <SignupGate
        title="Sign up to browse previous question papers"
        subtitle="Every archived PSC paper, topic-wise breakdown and progress tracker needs an account."
      />
    )
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <h1 className="font-bold text-2xl mb-1">Previous Question Papers</h1>
      <p className="text-sm mb-5" style={{ color: 'var(--text2)' }}>
        {papers.length} papers · {questions.length} English grammar questions extracted
        {!loading && (
          <>
            {' · '}{summary.completed} completed
            {summary.dueForRevision > 0 && (
              <span style={{ color: DUE_COLOR }}> · {summary.dueForRevision} due for revision</span>
            )}
          </>
        )}
      </p>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-3">
        <input
          type="text"
          placeholder="Search by post name or code..."
          value={query}
          onChange={e => setQuery(e.target.value)}
          className="rounded-lg px-3 py-2 text-sm flex-1 min-w-36 theme-input"
          style={{ background: 'var(--input-bg)', border: `1px solid ${query ? 'var(--accent)' : 'rgba(26,157,142,0.4)'}`, color: 'var(--accent)', outline: 'none' }}
        />
        <Dropdown
          value={year}
          onChange={setYear}
          placeholder="All Years"
          className="w-36"
          options={[
            { value: '', label: 'All Years' },
            ...YEARS.map(y => ({ value: y, label: y })),
          ]}
        />
      </div>

      <div className="mb-6">
        <StatusTabs value={status} onChange={setStatus} counts={bucketCounts} loading={loading} />
      </div>

      {/* Papers grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {filtered.map(paper => {
          const qCount = qCountByPaper[paper.id] || 0
          const prog = progress[paper.id]
          const meta = prog ? STATUS_META[prog.status] : null
          const due = prog?.dueForRevision
          // Fully through every configured revision stage (the same signal
          // that puts this paper in the green "Revision Completed" tab) —
          // shown as its own banner only when nothing is due right now, so
          // a card never shows both an amber "due" and a green "done" line
          // at once.
          const fullyRevised = !due && revisionBucket(prog, effectiveStages) === 'completed' && prog?.lastAttemptDate

          return (
            <div
              key={paper.id}
              className="card rounded-xl p-4 flex flex-col gap-3"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-sm leading-snug">
                    {paper.post || paper.filename?.replace('.pdf', '') || paper.id}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {meta && !loading && (
                      <span
                        className="text-[10px] font-bold px-2 py-1 rounded-full whitespace-nowrap"
                        style={{ color: meta.color, background: meta.bg }}
                      >
                        {statusBadgeText(prog, meta)}
                      </span>
                    )}
                    <ShareLinkButton url={paperShareUrl(`/quiz?paper=${encodeURIComponent(paper.id)}&mode=practice`)} />
                  </div>
                </div>
                {prog?.status === 'completed' && revisionEnabled && revisionStages > 0 && (
                  <div className="mt-1.5">
                    <RevisionDots revisionsDone={prog.revisionsDone} due={due} totalStages={revisionStages} />
                  </div>
                )}
                <div className="text-xs mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1" style={{ color: 'var(--text2)' }}>
                  {paper.date && <span>📅 {paper.date}</span>}
                  <span>·</span>
                  <span>{qCount} questions</span>
                  {paper.answerKeyStatus && <span>·</span>}
                  {!paper.answerKeyStatus ? null : paper.answerKeyStatus === 'provisional' ? (
                    <span
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap"
                      style={{ color: '#b45309', background: 'rgba(245,158,11,0.18)' }}
                    >
                      ⏳ Provisional Answer Key
                    </span>
                  ) : (
                    <span
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap"
                      style={{ color: 'var(--accent-green)', background: 'rgba(34,197,94,0.14)' }}
                    >
                      ✓ Final Answer Key
                    </span>
                  )}
                </div>
                {paper.paperCode && (
                  <div className="text-xs mt-1" style={{ color: 'var(--text2)', opacity: 0.6 }}>
                    Code: {paper.paperCode}
                  </div>
                )}
                {due && (
                  <div
                    className="text-[11px] font-semibold mt-2 px-2 py-1.5 rounded-lg"
                    style={{ color: DUE_COLOR, background: DUE_BG }}
                  >
                    ⏰ Due for revision — last practiced {daysAgo(prog.lastAttemptDate)}d ago
                  </div>
                )}
                {fullyRevised && (
                  <div
                    className="text-[11px] font-semibold mt-2 px-2 py-1.5 rounded-lg"
                    style={{ color: 'var(--accent-green)', background: 'rgba(34,197,94,0.14)' }}
                  >
                    ✅ Revision completed {daysAgo(prog.lastAttemptDate)}d ago
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <Link
                  to={`/papers/${encodeURIComponent(paper.id)}`}
                  className="btn-solid flex-1 inline-flex items-center justify-center gap-1.5 h-10 rounded-full text-sm font-semibold"
                  style={{ touchAction: 'manipulation', textDecoration: 'none' }}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg> Practice
                </Link>
                <Link
                  to={`/quiz?paper=${paper.id}&mode=timed`}
                  className="btn-ghost flex-1 inline-flex items-center justify-center gap-1.5 h-10 rounded-full text-sm font-semibold"
                  style={{ touchAction: 'manipulation', textDecoration: 'none' }}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M10 2h4"/></svg> Timed
                </Link>
              </div>
            </div>
          )
        })}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-12" style={{ color: 'var(--text2)' }}>
          No papers match your filters.
        </div>
      )}
    </div>
  )
}
