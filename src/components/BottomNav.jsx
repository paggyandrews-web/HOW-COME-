import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

// App-wide bar: Home · Search · Subjects · Saved · Profile
const mainItems = [
  {
    to: '/',
    label: 'Home',
    icon: (

      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5z"/>
        <path d="M9 21V12h6v9"/>
      </svg>
    ),
  },
  {
    to: '/search',
    label: 'Search',
    icon: (

      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="11" cy="11" r="7"/>
        <path d="M20 20l-3.5-3.5"/>
      </svg>
    ),
  },
  {
    to: '/subjects',
    label: 'Subjects',
    match: ['/subjects', '/full100', '/exams'],
    icon: (

      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="7.5" height="7.5" rx="2"/>
        <rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/>
        <rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/>
        <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>
      </svg>
    ),
  },
  {
    to: '/bookmarks',
    label: 'Saved',
    icon: (

      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
      </svg>
    ),
  },
  {
    to: '/profile',
    label: 'Profile',
    match: ['/profile', '/login', '/register', '/forgot-password', '/purchases'],
    icon: (

      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="8" r="4"/>
        <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>
      </svg>
    ),
  },
]

// Shown instead while the student is inside the English subject
const englishItems = [
  {
    to: '/papers',
    label: 'Papers',
    icon: (

      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="2" width="12" height="18" rx="2"/>
        <path d="M8 6h6M8 10h6M8 14h4"/>
        <path d="M14 2v4h4l2 2v14a2 2 0 0 1-2 2H6"/>
      </svg>
    ),
  },
  {
    to: '/topics',
    label: 'Topics',
    icon: (

      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/>
        <line x1="7" y1="7" x2="7.01" y2="7"/>
      </svg>
    ),
  },
  {
    to: '/quiz',
    label: 'Quiz',
    icon: (

      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9"/>
        <line x1="12" y1="8" x2="12" y2="12"/>
        <line x1="12" y1="16" x2="12.01" y2="16"/>
      </svg>
    ),
  },
  {
    to: '/mock',
    label: 'Mock',
    icon: (

      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9"/>
        <polyline points="12 7 12 12 15.5 14"/>
      </svg>
    ),
  },
]

// Shown instead while the student is inside the Malayalam subject
const malayalamItems = [
  {
    to: '/malayalam/papers',
    label: 'Papers',
    icon: (

      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="2" width="12" height="18" rx="2"/>
        <path d="M8 6h6M8 10h6M8 14h4"/>
        <path d="M14 2v4h4l2 2v14a2 2 0 0 1-2 2H6"/>
      </svg>
    ),
  },
  {
    to: '/malayalam/topics',
    label: 'Topics',
    icon: (

      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/>
        <line x1="7" y1="7" x2="7.01" y2="7"/>
      </svg>
    ),
  },
]

export const ENGLISH_PATHS = ['/papers', '/topics', '/quiz', '/mock']
export function isMalayalamPath(pathname) {
  return pathname === '/malayalam' || pathname.startsWith('/malayalam/')
}

export function isEnglishPath(pathname) {
  return ENGLISH_PATHS.some(p => pathname === p || pathname.startsWith(p + '/'))
}

export default function BottomNav() {
  const location = useLocation()
  const { user } = useAuth()

  const inEnglish = isEnglishPath(location.pathname)
  const inMalayalam = isMalayalamPath(location.pathname)
  const items = (inEnglish ? englishItems : inMalayalam ? malayalamItems : mainItems).map(item =>
    item.to === '/profile' && !user ? { ...item, to: '/login' } : item
  )

  function isActive(item) {
    const path = location.pathname
    if (item.to === '/') return path === '/'
    const prefixes = item.match || [item.to]
    return prefixes.some(p => path === p || path.startsWith(p + '/'))
  }

  return (
    <nav
      aria-label={inEnglish ? 'English' : inMalayalam ? 'Malayalam' : 'Main'}
      className="sm:hidden fixed z-50 dock"
      style={{
        left: 10,
        right: 10,
        bottom: 'calc(env(safe-area-inset-bottom) + 8px)',
        borderRadius: 24,
      }}
    >
      <div className="flex items-stretch px-1">
        {items.map(item => {
          const active = isActive(item)
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className="dock-item flex-1 flex flex-col items-center justify-center gap-0.5"
              style={{
                color: active ? 'var(--accent)' : 'var(--nav-inactive)',
                textDecoration: 'none',
                minHeight: 58,
                minWidth: 0,
              }}
            >
              <span className="dock-icon">{item.icon}</span>
              <span style={{
                fontSize: 10,
                fontWeight: active ? 700 : 500,
                fontStretch: '88%',
                whiteSpace: 'nowrap',
              }}>
                {item.label}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
