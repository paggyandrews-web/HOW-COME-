// Malayalam (Regional Language) topics. ML01–ML13 follow PSC's Regional
// Language syllabus; ML14–ML15 cover question types seen in real papers.
// Keep in step with _ml_kit/lint_ml.py.
export const ML_TOPICS = [
  { id: 'ML01', name: 'പദശുദ്ധി' },
  { id: 'ML02', name: 'വാക്യശുദ്ധി' },
  { id: 'ML03', name: 'പരിഭാഷ' },
  { id: 'ML04', name: 'ഒറ്റപ്പദം' },
  { id: 'ML05', name: 'പര്യായം' },
  { id: 'ML06', name: 'വിപരീതപദം' },
  { id: 'ML07', name: 'ശൈലികൾ / പഴഞ്ചൊല്ലുകൾ' },
  { id: 'ML08', name: 'സമാനപദം' },
  { id: 'ML09', name: 'ചേർത്തെഴുതൽ' },
  { id: 'ML10', name: 'സ്ത്രീലിംഗം / പുല്ലിംഗം' },
  { id: 'ML11', name: 'വചനം' },
  { id: 'ML12', name: 'പിരിച്ചെഴുതൽ' },
  { id: 'ML13', name: 'ഘടകപദം' },
  { id: 'ML14', name: 'വ്യാകരണം (മറ്റുള്ളവ)' },
  { id: 'ML15', name: 'സാഹിത്യം' },
]
export const ML_TOPIC_BY_ID = Object.fromEntries(ML_TOPICS.map(t => [t.id, t]))

import mlPapers from './mlPapers.json'
const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 }
const ML_PAPER_BY_ID = Object.fromEntries(mlPapers.map(p => [p.id, p]))
// mlPapers.json dates look like "14-Oct-2026"
export function mlPaperTime(paperId) {
  const d = ML_PAPER_BY_ID[paperId]?.date || ''
  const m = d.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/)
  return m ? new Date(+m[3], MONTHS[m[2]] ?? 0, +m[1]).getTime() : 0
}

// Year the test was held (from the date, e.g. "14-Oct-2026" → "2026").
export function mlPaperYear(paperId) {
  const p = ML_PAPER_BY_ID[paperId]
  const m = (p?.date || '').match(/(\d{4})$/)
  return m ? m[1] : (p?.year ? String(p.year) : '')
}
export const ML_YEARS = [...new Set(mlPapers.map(p => mlPaperYear(p.id)))].filter(Boolean).sort().reverse()
