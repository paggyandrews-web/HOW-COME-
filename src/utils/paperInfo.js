// Exam details for a question's source paper — post, date and paper code —
// written the way the topic-wise PDF books print them above each question:
//   025/2024 M · 17-Feb-2024 · Q30 · Women Civil Excise Officer - Excise
// Showing the exam date matters most for current-affairs questions, whose
// answers ("the present Chief Secretary…") go out of date.

import papers from '../data/papers.json'
import fullPapers from '../data/fullPapers.json'
import mlPapers from '../data/mlPapers.json'
import pyqExtraPapers from '../data/pyqExtraPapers.json' // papers that are only in the topic-wise books

const BY_ID = {}
// Later lists only fill in papers (or fields) the earlier ones don't have.
;[papers, fullPapers, mlPapers, pyqExtraPapers].forEach(list => list.forEach(p => {
  if (!p || !p.id) return
  const cur = BY_ID[p.id] || (BY_ID[p.id] = {})
  ;['paperCode', 'post', 'date'].forEach(k => { if (!cur[k] && p[k]) cur[k] = p[k] })
}))

/** "25/2024/M", "58/2026 M", "152/24 M", "161-2025 M" → "025/2024 M" (PDF style). */
export function formatPaperCode(code) {
  const m = String(code || '').trim().match(/^(\d+)\s*[/-]\s*(\d{4}|\d{2})(?!\d)\s*[/ ]?\s*(.*)$/)
  if (!m) return String(code || '').trim()
  const year = m[2].length === 2 ? '20' + m[2] : m[2]
  const suffix = m[3].replace(/\//g, ' ').trim()
  return `${m[1].padStart(3, '0')}/${year}${suffix ? ' ' + suffix : ''}`
}

/** { code, date, post } for a real PSC paper, or null (mock tests, unknown ids). */
export function paperInfo(paperId) {
  const p = BY_ID[paperId]
  if (!p || !p.paperCode) return null
  return { code: formatPaperCode(p.paperCode), date: p.date || '', post: p.post || '' }
}
