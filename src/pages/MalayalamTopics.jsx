import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ListControls, { matchesQuery } from '../components/ListControls'
import Dropdown from '../components/Dropdown'
import mlQuestions from '../data/mlQuestions.json'
import SignupGate from '../components/SignupGate'
import { useAuth } from '../contexts/AuthContext'
import { useResults } from '../hooks/useResults'
import { ML_TOPICS, ML_YEARS, mlPaperYear } from '../data/mlTopics'

export default function MalayalamTopics() {
  const { user } = useAuth()
  const { getAllResults, getLastOutcomes } = useResults()
  const [practiced, setPracticed] = useState({})
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('')
  const [search, setSearch] = useSearchParams()
  const year = search.get('year') || ''
  const setYear = y => setSearch(y ? { year: y } : {}, { replace: true })
  const qs = useMemo(() => year ? mlQuestions.filter(q => mlPaperYear(q.paperId) === year) : mlQuestions, [year])
  const COUNT = useMemo(() => {
    const c = {}
    qs.forEach(q => { c[q.topicId] = (c[q.topicId] || 0) + 1 })
    return c
  }, [qs])

  useEffect(() => {
    let alive = true
    getAllResults().then(results => {
      if (!alive) return
      const seen = getLastOutcomes(results)
      const map = {}
      qs.forEach(q => { if (seen[q.id]) map[q.topicId] = (map[q.topicId] || 0) + 1 })
      setPracticed(map)
    })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, qs])

  if (!user) {
    return <SignupGate title="Sign up to practise Malayalam by topic" subtitle="Malayalam questions grouped by the PSC Regional Language syllabus need an account." />
  }

  const withQs = ML_TOPICS.filter(t => COUNT[t.id] && matchesQuery(query, t.name, t.id))
  const doneShare = t => (practiced[t.id] || 0) / COUNT[t.id]
  if (sort === 'az') withQs.sort((a, b) => a.name.localeCompare(b.name))
  else if (sort === 'most') withQs.sort((a, b) => COUNT[b.id] - COUNT[a.id])
  else if (sort === 'least') withQs.sort((a, b) => COUNT[a.id] - COUNT[b.id])
  else if (sort === 'todo') withQs.sort((a, b) => doneShare(a) - doneShare(b))
  const empty = ML_TOPICS.filter(t => !COUNT[t.id])

  return (
    <div className="max-w-2xl mx-auto px-4 py-5">
      <h1 className="font-bold text-2xl mb-1">മലയാളം · Topics</h1>
      <p className="text-sm mb-5" style={{ color: 'var(--text2)' }}>
        {ML_TOPICS.length} topics · {qs.length} questions{year ? ` from ${year}` : ''} · Kerala PSC Regional Language syllabus
      </p>
      <ListControls query={query} setQuery={setQuery} placeholder="Search topics..."
        sort={sort} setSort={setSort} sortOptions={[
          { value: '', label: 'Syllabus order' },
          { value: 'az', label: 'Name A–Z' },
          { value: 'most', label: 'Most questions' },
          { value: 'least', label: 'Fewest questions' },
          { value: 'todo', label: 'Least practised' },
        ]}>
        <Dropdown value={year} onChange={setYear} placeholder="All Years" className="w-32"
          options={[{ value: '', label: 'All Years' }, ...ML_YEARS.map(y => ({ value: y, label: y }))]} />
      </ListControls>
      {withQs.length === 0 && (
        <p className="text-sm text-center py-10" style={{ color: 'var(--text2)' }}>{query.trim() ? `No topics match "${query.trim()}"` : ''}{year ? `${query.trim() ? ' in' : 'No questions from'} ${year}` : ''}</p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {withQs.map(t => {
          const n = COUNT[t.id]
          const done = practiced[t.id] || 0
          const pct = Math.round((done / n) * 100)
          return (
            <Link key={t.id} to={'/malayalam/topics/' + t.id + (year ? '?year=' + year : '')} className="card rounded-xl p-3 flex flex-col gap-2"
              style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[15px] flex-1">{t.name}</span>
                <span className="shrink-0 flex items-center justify-center rounded-full text-xs font-bold"
                  style={{ minWidth: 26, height: 26, padding: '0 6px', background: 'var(--accent)', color: 'var(--accent-text)' }}>{n}</span>
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1" style={{ color: 'var(--text2)' }}>
                  <span>{done}/{n} practised</span><span>{pct}%</span>
                </div>
                <div className="w-full rounded-full h-1.5" style={{ background: 'var(--bg2)' }}>
                  <div className="h-1.5 rounded-full" style={{ width: pct + '%', background: 'var(--accent)' }} />
                </div>
              </div>
            </Link>
          )
        })}
      </div>
      {empty.length > 0 && !query.trim() && !year && (
        <>
          <p className="text-xs font-semibold mt-7 mb-2" style={{ color: 'var(--text2)' }}>COMING AS MORE PAPERS ARE ADDED</p>
          <div className="flex flex-wrap gap-2">
            {empty.map(t => (
              <span key={t.id} className="text-xs px-3 py-1.5 rounded-full"
                style={{ border: '1px solid var(--border)', color: 'var(--text2)' }}>{t.name}</span>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
