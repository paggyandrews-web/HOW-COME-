import { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useStreak } from '../hooks/useStreak'

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { getStreak } = useStreak()
  const [streak, setStreak] = useState(0)

  useEffect(() => {
    getStreak().then(s => setStreak(s.currentStreak || 0))
  }, [user])

  const navLinks = [
    { to: '/', label: 'Home' },
    { to: '/subjects', label: 'Subjects' },
    { to: '/papers', label: 'Papers' },
    { to: '/topics', label: 'Topics' },
    { to: '/quiz', label: 'Quiz' },
    { to: '/mock', label: 'Mock' },
    { to: '/full100', label: 'Full 100' },
    { to: '/exams', label: '📅 Exams' },
  ]

  function isActive(path) {
    return location.pathname === path
  }

  async function handleLogout() {
    await logout()
    navigate('/')
  }

  return (
    <nav
      style={{
        borderBottom: '1px solid var(--nav-border)',
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        width: '100%',
        paddingTop: 'env(safe-area-inset-top)',
      }}
      className="z-50 glass-bar"
    >
      <div className="max-w-6xl mx-auto px-4 min-h-14 py-2 flex items-center justify-between">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2 min-w-0 shrink-0">
          <img src="/logo.png" alt="HOW COME?" className="h-10 w-10 rounded-full object-contain shrink-0"
            style={{ boxShadow: '0 0 0 1px var(--nav-border), 0 0 18px -4px var(--accent-glow)' }} />
          <div className="min-w-0 overflow-hidden">
            <div className="leading-tight whitespace-nowrap overflow-hidden text-ellipsis" style={{ fontFamily: "'Sifonn', sans-serif", fontSize: '1.25rem', letterSpacing: '0.03em' }}>
              <span style={{ color: '#1a9d8e' }}>HOW </span>
              <span style={{ color: 'var(--nav-text)' }}>COME</span>
              <span style={{ color: '#1a9d8e' }}>?</span>
            </div>
            <div className="text-xs leading-tight whitespace-nowrap overflow-hidden text-ellipsis" style={{ color: 'var(--nav-muted)' }}>
              Every failure is a lesson.
            </div>
          </div>
        </Link>

        {/* Nav links — hidden on mobile (BottomNav handles mobile nav) */}
        <div className="hidden sm:flex items-center gap-1 sm:gap-2 lg:gap-4 shrink-0">
          {navLinks.map(link => (
            <Link
              key={link.to}
              to={link.to}
              className="px-1.5 sm:px-2 lg:px-3 py-1 rounded text-sm font-medium transition-colors"
              style={{
                color: isActive(link.to) ? 'var(--accent)' : 'var(--nav-inactive)',
                background: isActive(link.to) ? 'var(--accent-soft)' : 'transparent',
                borderRadius: 999,
              }}
            >
              {link.label}
            </Link>
          ))}
        </div>

        {/* Right side */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Streak badge */}
          {streak > 0 && (
            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-sm font-bold"
              style={{ background: 'rgba(255,107,53,0.12)', border: '1px solid rgba(255,107,53,0.35)', color: 'var(--nav-text)', fontVariantNumeric: 'tabular-nums' }}>
              🔥 {streak}
            </div>
          )}

          {/* Search icon */}
          <Link to="/search"
            title="Search"
            className="hidden sm:flex items-center justify-center rounded-full transition-colors"
            style={{ background: 'var(--nav-btn)', border: '1px solid var(--nav-border)', color: 'var(--nav-text)', width: 38, height: 38 }}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="11" cy="11" r="8"/>
              <path d="m21 21-4.35-4.35"/>
            </svg>
          </Link>

          {/* Profile icon */}
          <Link to={user ? '/profile' : '/login'}
            title={user ? 'Profile' : 'Login'}
            className="hidden sm:flex items-center justify-center rounded-full transition-colors"
            style={{ background: 'var(--nav-btn)', border: '1px solid var(--nav-border)', color: 'var(--nav-text)', width: 38, height: 38 }}>
            {user ? (
              <div className="flex items-center justify-center rounded-full font-bold text-sm"
                style={{ width: 24, height: 24, background: 'var(--accent)', color: '#fff' }}>
                {(user.displayName || user.email || 'U')[0].toUpperCase()}
              </div>
            ) : (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="8" r="4"/>
                <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
              </svg>
            )}
          </Link>
        </div>
      </div>
    </nav>
  )
}
