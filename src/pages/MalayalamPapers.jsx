import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ListControls, { matchesQuery } from '../components/ListControls'
import Dropdown from '../components/Dropdown'
import StatusTabs from '../components/StatusTabs'
import RevisionDots from '../components/RevisionDots'
import mlPapers from '../data/mlPapers.json'
import mlQuestions from '../data/mlQuestions.json'
import SignupGate from '../components/SignupGate'
import { useAuth } from '../contexts/AuthContext'
import { usePaperProgress } from '../hooks/usePaperProgress'
import { STATUS_META, DUE_COLOR, DUE_BG, daysAgo, matchesRevisionBucket, revisionBucket, statusBadgeText } from '../utils/paperStatus'
import { getRevisionGapsPref, isRevisionScheduleEnabled, activeRevisionStages } from '../utils/revisionSchedule'
import { mlPaperTime, mlPaperYear, ML_YEARS } from '../data/mlTopics'

const COUNT = {}
mlQuestions.forEach(q => { COUNT[q.paperId] = (COUNT[q.paperId] || 0) + 1 })

const SORTS = [
  { value: 'new', label: 'Newest first' },
  { value: 'old', label: 'Oldest first' },
  { value: 'az', label: 'Post name A–Z' },
  { value: 'most', label: 'Most questions' },
]

export default function MalayalamPapers() {
  const { user } = useAuth()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('new')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useSearchParams()
  const year = search.get('year') || ''
  const setYear = y => setSearch(y ? { year: y } : {}, { replace: true })

  // Same revision tracker as the English Papers page (Profile → Settings →
  // Revision schedule), read once per mount.
  const revisionGaps = useMemo(() => getRevisionGapsPref(), [])
  const revisionEnabled = useMemo(() => isRevisionScheduleEnabled(), [])
  const revisionStages = useMemo(() => activeRevisionStages(revisionGaps), [revisionGaps])
  const effectiveStages = revisionEnabled ? revisionStages : 0
  const { progress, loading, summary } = usePaperProgress(mlPapers, mlQuestions, revisionGaps, revisionEnabled)
  const bucketCounts = useMemo(() => {
    const c = { 'not-started': 0, pending: 0, completed: 0 }
    mlPapers.forEach(p => {
      if (!year || mlPaperYear(p.id) === year) c[revisionBucket(progress[p.id], effectiveStages)]++
    })
    return c
  }, [progress, effectiveStages, year])

  if (!user) {
    return <SignupGate title="Sign up to practise Malayalam papers" subtitle="Malayalam section PYQs with verified explanations need an account." />
  }
  const list = mlPapers.filter(p =>
    (!year || mlPaperYear(p.id) === year) &&
    matchesRevisionBucket(progress[p.id], status, effectiveStages) &&
    matchesQuery(query, p.post, p.paperCode, p.id, p.date))
  if (sort === 'old') list.sort((a, b) => mlPaperTime(a.id) - mlPaperTime(b.id))
  else if (sort === 'az') list.sort((a, b) => (a.post || '').localeCompare(b.post || ''))
  else if (sort === 'most') list.sort((a, b) => (COUNT[b.id] || 0) - (COUNT[a.id] || 0))
  else list.sort((a, b) => mlPaperTime(b.id) - mlPaperTime(a.id))

  return (
    <div className="max-w-2xl mx-auto px-4 py-5">
      <h1 className="font-bold text-2xl mb-1">മലയാളം · Papers</h1>
      <p className="text-sm mb-5" style={{ color: 'var(--text2)' }}>
        {mlPapers.length} {mlPapers.length === 1 ? 'paper' : 'papers'} · {mlQuestions.length} questions · every answer checked against the PSC final answer key
        {!loading && (
          <>
            {' · '}{summary.completed} completed
            {summary.dueForRevision > 0 && (
              <span style={{ color: DUE_COLOR }}> · {summary.dueForRevision} due for revision</span>
            )}
          </>
        )}
      </p>
      <ListControls query={query} setQuery={setQuery} placeholder="Search by post name or code..."
        sort={sort} setSort={setSort} sortOptions={SORTS}>
        <Dropdown value={year} onChange={setYear} placeholder="All Years" className="w-32"
          options={[{ value: '', label: 'All Years' }, ...ML_YEARS.map(y => ({ value: y, label: y }))]} />
      </ListControls>
      <div className="mb-5">
        <StatusTabs value={status} onChange={setStatus} counts={bucketCounts} loading={loading} />
      </div>
      {list.length === 0 && (
        <p className="text-sm text-center py-10" style={{ color: 'var(--text2)' }}>No papers match your filters.</p>
      )}
      <div className="flex flex-col gap-3">
        {list.map(p => {
          const prog = progress[p.id]
          const meta = prog ? STATUS_META[prog.status] : null
          const due = prog?.dueForRevision
          // Same rule as the English cards: the green "done" line only when
          // nothing is due, so a card never shows both.
          const fullyRevised = !due && revisionBucket(prog, effectiveStages) === 'completed' && prog?.lastAttemptDate
          return (
            <Link key={p.id} to={'/malayalam/papers/' + p.id} className="card rounded-2xl p-4 flex flex-col gap-2"
              style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-[15px] leading-snug">{p.post}</div>
                  <div className="text-xs mt-1" style={{ color: 'var(--text2)' }}>
                    {p.paperCode}{p.date ? ` · ${p.date}` : ''} · Q{p.mlRange}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>{COUNT[p.id] || 0} Qs</span>
                  {meta && !loading && (
                    <span className="text-[10px] font-bold px-2 py-1 rounded-full whitespace-nowrap"
                      style={{ color: meta.color, background: meta.bg }}>{statusBadgeText(prog, meta)}</span>
                  )}
                </div>
              </div>
              {prog?.status === 'completed' && revisionEnabled && revisionStages > 0 && (
                <RevisionDots revisionsDone={prog.revisionsDone} due={due} totalStages={revisionStages} />
              )}
              {due && (
                <div className="text-[11px] font-semibold px-2 py-1.5 rounded-lg" style={{ color: DUE_COLOR, background: DUE_BG }}>
                  ⏰ Due for revision — last practiced {daysAgo(prog.lastAttemptDate)}d ago
                </div>
              )}
              {fullyRevised && (
                <div className="text-[11px] font-semibold px-2 py-1.5 rounded-lg"
                  style={{ color: 'var(--accent-green)', background: 'rgba(34,197,94,0.14)' }}>
                  ✅ Revision completed {daysAgo(prog.lastAttemptDate)}d ago
                </div>
              )}
            </Link>
          )
        })}
      </div>
    </div>
  )
}
