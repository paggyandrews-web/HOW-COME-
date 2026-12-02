import { Link } from 'react-router-dom'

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
        {/* English — the main subject, about a third of the screen */}
        <Link to="/topics" style={{
          ...card,
          minHeight: '33vh',
          padding: 22,
          display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16,
          borderColor: 'var(--accent)',
          background: 'linear-gradient(160deg, color-mix(in oklab, var(--accent) 28%, var(--card)) 0%, var(--card) 70%)',
        }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
            <span style={{ fontSize: 54, fontWeight: 800, color: 'var(--accent)', lineHeight: 1 }}>Aa</span>
            <span style={{ fontSize: 12, fontWeight: 600, padding: '5px 10px', borderRadius: 999, background: 'var(--accent-soft)', color: 'var(--text)' }}>
              PSC English
            </span>
          </span>
          <span>
            <span style={{ display: 'block', fontSize: 28, fontWeight: 700 }}>English</span>
            <span style={{ display: 'block', fontSize: 14, color: 'var(--text2)', marginTop: 4 }}>
              PYQs · Topics · Quiz · Mock tests — with Malayalam explanations
            </span>
            <span style={{ display: 'inline-block', marginTop: 14, fontSize: 14, fontWeight: 600, color: 'var(--accent)' }}>
              Open English →
            </span>
          </span>
        </Link>

        {/* Malayalam — shown, not yet tappable */}
        <div aria-disabled="true" style={{ ...card, padding: 20, display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{
            width: 60, height: 60, borderRadius: 16, flexShrink: 0,
            background: 'var(--surface)', border: '1px solid var(--border)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 30, fontWeight: 700, color: '#f59e0b',
          }}>അ</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 20, fontWeight: 700 }}>മലയാളം</span>
            <span style={{ display: 'block', fontSize: 13, color: 'var(--text2)', marginTop: 3 }}>
              Malayalam section PYQs with verified explanations
            </span>
          </span>
          <span style={{
            fontSize: 11, fontWeight: 600, padding: '5px 9px', borderRadius: 999,
            border: '1px solid #f59e0b', color: '#f59e0b', whiteSpace: 'nowrap',
          }}>Coming soon</span>
        </div>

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
