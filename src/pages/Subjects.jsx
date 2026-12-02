import { Link } from 'react-router-dom'
import papers from '../data/papers.json'
import mlQuestions from '../data/mlQuestions.json'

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

export default function Subjects() {
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-4">
      <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700, letterSpacing: -0.5 }}>Subjects</h1>
      <p style={{ margin: '4px 0 16px', fontSize: 14, color: 'var(--text2)' }}>Pick a subject to start practising</p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* English — main subject; opens Papers */}
        <Link to="/papers" style={{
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
        </Link>

        {/* Malayalam */}
        <Link to="/malayalam/papers" style={{ ...card, padding: 20, display: 'flex', alignItems: 'center', gap: 16 }}>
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
        </Link>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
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
        </div>
      </div>
    </div>
  )
}
