import { useState } from 'react'
import { Link } from 'react-router-dom'
import ListControls, { matchesQuery } from '../components/ListControls'
import papers from '../data/papers.json'
import mlQuestions from '../data/mlQuestions.json'
import pyqSubjects from '../data/pyqSubjects.json'

// Subjects built from the Full 100 papers, grouped as in pyqSubjects.json
const PYQ_GROUPS = []
pyqSubjects.forEach(s => {
  let g = PYQ_GROUPS.find(x => x.name === s.group)
  if (!g) PYQ_GROUPS.push(g = { name: s.group, items: [] })
  g.items.push(s)
})

const card = {
  borderRadius: 20,
  border: '1px solid var(--border)',
  background: 'var(--card)',
  color: 'var(--text)',
  textDecoration: 'none',
  boxSizing: 'border-box',
}

function SmallCard({ to, title, sub, icon }) {
  return (
    <Link to={to} style={{ ...card, padding: 16, minHeight: 118, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
      <span style={{ color: 'var(--accent)' }}>{icon}</span>
      <span>
        <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>{title}</span>
        <span style={{ display: 'block', fontSize: 12, color: 'var(--text2)', marginTop: 2 }}>{sub}</span>
      </span>
    </Link>
  )
}

const SORTS = [
  { value: '', label: 'Default order' },
  { value: 'az', label: 'Name A–Z' },
  { value: 'za', label: 'Name Z–A' },
  { value: 'most', label: 'Most questions' },
  { value: 'least', label: 'Fewest questions' },
]

function sortItems(items, sort) {
  const list = [...items]
  if (sort === 'az') list.sort((a, b) => a.name.localeCompare(b.name))
  else if (sort === 'za') list.sort((a, b) => b.name.localeCompare(a.name))
  else if (sort === 'most') list.sort((a, b) => b.n - a.n)
  else if (sort === 'least') list.sort((a, b) => a.n - b.n)
  return list
}

export default function Subjects() {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('')
  const searching = query.trim() !== ''
  const showMain = name => matchesQuery(query, name)
  const groups = PYQ_GROUPS
    .map(g => ({ ...g, items: sortItems(g.items.filter(s => matchesQuery(query, s.name, g.name, s.slug)), sort) }))
    .filter(g => g.items.length)
  const nothing = !groups.length && !showMain('English') && !showMain('Malayalam മലയാളം')

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-4">
      <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700, letterSpacing: -0.5 }}>Subjects</h1>
      <p style={{ margin: '4px 0 16px', fontSize: 14, color: 'var(--text2)' }}>Pick a subject to start practising</p>

      <ListControls query={query} setQuery={setQuery} placeholder="Search subjects..."
        sort={sort} setSort={setSort} sortOptions={SORTS} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* English — main subject; opens Papers */}
        {showMain('English') && <Link to="/papers" style={{
          ...card,
          padding: 20,
          display: 'flex', alignItems: 'center', gap: 16,
          borderColor: 'var(--accent)',
          background: 'linear-gradient(160deg, color-mix(in oklab, var(--accent) 26%, var(--card)) 0%, var(--card) 75%)',
        }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 24, fontWeight: 700 }}>English</span>
            <span style={{ display: 'block', fontSize: 13, color: 'var(--text2)', marginTop: 4, lineHeight: 1.45 }}>
              {papers.length} solved PSC papers, topic-wise practice, quizzes and mock tests. Every answer explained in Malayalam.
            </span>
            <span style={{ display: 'inline-block', marginTop: 10, fontSize: 14, fontWeight: 600, color: 'var(--accent)' }}>
              Start practising →
            </span>
          </span>
          <span aria-hidden="true" style={{
            width: 76, height: 76, flexShrink: 0, borderRadius: 20,
            background: 'var(--accent-soft)', border: '1px solid var(--accent)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 34, fontWeight: 800, color: 'var(--accent)', fontFamily: 'Georgia, serif',
          }}>Aa</span>
        </Link>}

        {/* Malayalam */}
        {showMain('Malayalam മലയാളം') && <Link to="/malayalam/papers" style={{ ...card, padding: 20, display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 22, fontWeight: 700 }}>മലയാളം</span>
            <span style={{ display: 'block', fontSize: 13, color: 'var(--text2)', marginTop: 4, lineHeight: 1.45 }}>
              Malayalam section PYQs — every answer checked against the PSC final key, explained in Malayalam.
            </span>
            <span style={{ display: 'inline-block', marginTop: 10, fontSize: 14, fontWeight: 600, color: '#f59e0b' }}>
              {mlQuestions.length} questions · Start →
            </span>
          </span>
          <span aria-hidden="true" style={{
            width: 76, height: 76, borderRadius: 20, flexShrink: 0,
            background: 'rgba(245,158,11,0.12)', border: '1px solid #f59e0b',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 36, fontWeight: 700, color: '#f59e0b',
          }}>അ</span>
        </Link>}

        {!searching && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
          <SmallCard to="/full100" title="Full 100 Papers" sub="All subjects" icon={
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"/><path d="M15 2v5h5"/><path d="M8 13h8M8 17h5"/>
            </svg>
          } />
          <SmallCard to="/exams" title="Exam Calendar" sub="Upcoming PSC exams" icon={
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>
            </svg>
          } />
        </div>}

        {nothing && (
          <p style={{ textAlign: 'center', padding: '24px 0', fontSize: 14, color: 'var(--text2)' }}>No subjects match "{query.trim()}"</p>
        )}

        {groups.map(g => (
          <section key={g.name} aria-labelledby={'grp-' + g.name}>
            <h2 id={'grp-' + g.name} style={{ margin: '14px 0 8px', fontSize: 13, fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase', color: 'var(--text2)' }}>
              {g.name}
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
              {g.items.map(s => (
                <Link key={s.slug} to={'/subjects/' + s.slug} style={{ ...card, padding: 14, minHeight: 96, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.3 }}>{s.name}</span>
                  <span style={{ fontSize: 12, color: 'var(--text2)' }}>
                    {s.topics} topics{s.subtopics ? ` · ${s.subtopics} subtopics` : ''}<br />
                    <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{s.n} questions</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ))}
        <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text2)' }}>
          Topic-wise questions from the Full 100 papers, with the PSC final answer key.
        </p>
      </div>
    </div>
  )
}
