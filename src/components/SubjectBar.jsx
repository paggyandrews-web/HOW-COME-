import { Link, useLocation } from 'react-router-dom'
import { isEnglishPath, isMalayalamPath } from './BottomNav'

const SECTION_NAMES = { '/papers': 'Papers', '/topics': 'Topics', '/quiz': 'Quiz', '/mock': 'Mock' }

/* Mobile-only strip shown inside a subject (English for now): makes it clear
 * which subject you're in and gives a way back to the Subjects screen, since
 * the bottom bar switches to the subject's own buttons there. */
export default function SubjectBar() {
  const { pathname } = useLocation()
  const english = isEnglishPath(pathname)
  const malayalam = isMalayalamPath(pathname)
  if (!english && !malayalam) return null
  const section = english
    ? SECTION_NAMES['/' + pathname.split('/')[1]] || ''
    : SECTION_NAMES['/' + (pathname.split('/')[2] || '')] || ''
  const subject = english ? 'English' : 'മലയാളം'

  return (
    <div className="sm:hidden" style={{
      display: 'flex', alignItems: 'center', gap: 4,
      padding: '4px 12px 10px',
      borderBottom: '1px solid var(--divider)',
      marginBottom: 8,
    }}>
      <Link to="/subjects" aria-label="Back to Subjects" style={{
        display: 'inline-flex', alignItems: 'center', gap: 4,
        height: 40, padding: '0 14px 0 8px', marginRight: 8,
        borderRadius: 999, background: 'var(--accent-soft)',
        border: '1px solid var(--accent)', color: 'var(--accent)',
        fontSize: 14, fontWeight: 600, textDecoration: 'none',
      }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 18l-6-6 6-6"/>
        </svg>
        Subjects
      </Link>
      <div style={{ lineHeight: 1.2 }}>
        <div style={{ fontSize: 18, fontWeight: 700 }}>{subject}</div>
        {section && <div style={{ fontSize: 12, color: 'var(--text2)' }}>{section}</div>}
      </div>
    </div>
  )
}
