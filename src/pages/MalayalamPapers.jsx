import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ListControls, { matchesQuery } from '../components/ListControls'
import Dropdown from '../components/Dropdown'
import mlPapers from '../data/mlPapers.json'
import mlQuestions from '../data/mlQuestions.json'
import SignupGate from '../components/SignupGate'
import { useAuth } from '../contexts/AuthContext'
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
  const [search, setSearch] = useSearchParams()
  const year = search.get('year') || ''
  const setYear = y => setSearch(y ? { year: y } : {}, { replace: true })
  if (!user) {
    return <SignupGate title="Sign up to practise Malayalam papers" subtitle="Malayalam section PYQs with verified explanations need an account." />
  }
  const list = mlPapers.filter(p => (!year || mlPaperYear(p.id) === year) && matchesQuery(query, p.post, p.paperCode, p.id, p.date))
  if (sort === 'old') list.sort((a, b) => mlPaperTime(a.id) - mlPaperTime(b.id))
  else if (sort === 'az') list.sort((a, b) => (a.post || '').localeCompare(b.post || ''))
  else if (sort === 'most') list.sort((a, b) => (COUNT[b.id] || 0) - (COUNT[a.id] || 0))
  else list.sort((a, b) => mlPaperTime(b.id) - mlPaperTime(a.id))

  return (
    <div className="max-w-2xl mx-auto px-4 py-5">
      <h1 className="font-bold text-2xl mb-1">മലയാളം · Papers</h1>
      <p className="text-sm mb-5" style={{ color: 'var(--text2)' }}>
        {mlPapers.length} {mlPapers.length === 1 ? 'paper' : 'papers'} · {mlQuestions.length} questions · every answer checked against the PSC final answer key
      </p>
      <ListControls query={query} setQuery={setQuery} placeholder="Search by post name or code..."
        sort={sort} setSort={setSort} sortOptions={SORTS}>
        <Dropdown value={year} onChange={setYear} placeholder="All Years" className="w-32"
          options={[{ value: '', label: 'All Years' }, ...ML_YEARS.map(y => ({ value: y, label: y }))]} />
      </ListControls>
      {list.length === 0 && (
        <p className="text-sm text-center py-10" style={{ color: 'var(--text2)' }}>{query.trim() ? `No papers match "${query.trim()}"` : ''}{year ? `${query.trim() ? ' in' : 'No papers from'} ${year}` : ''}</p>
      )}
      <div className="flex flex-col gap-3">
        {list.map(p => (
          <Link key={p.id} to={'/malayalam/papers/' + p.id} className="card rounded-2xl p-4 flex items-center gap-3"
            style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-[15px] leading-snug">{p.post}</div>
              <div className="text-xs mt-1" style={{ color: 'var(--text2)' }}>
                {p.paperCode}{p.date ? ` · ${p.date}` : ''} · Q{p.mlRange}
              </div>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full shrink-0"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>{COUNT[p.id] || 0} Qs</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
