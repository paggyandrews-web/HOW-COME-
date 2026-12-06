// After `vite build`: write dist/mock-schedule.json — a tiny list of the daily mock tests
// (id, number, go-live time, main topics). The daily_mock_reminder Cloud Function reads it
// at 7 PM to write that day's notification. Built from src/data, so it stays in step with
// whatever mocks are pushed — nothing to update by hand. (2026-12-06)
import { readFileSync, writeFileSync } from 'node:fs'

const papers = JSON.parse(readFileSync(new URL('../src/data/modelPapers.json', import.meta.url), 'utf8'))
const questions = JSON.parse(readFileSync(new URL('../src/data/modelQuestions.json', import.meta.url), 'utf8'))

const out = papers
  .filter(p => p.type === 'daily' && p.status !== 'draft' && p.publishedAt)
  .map(p => {
    const qs = questions.filter(q => q.paperId === p.id)
      .sort((a, b) => (a.questionNumber || 0) - (b.questionNumber || 0))
      .slice(0, p.questionCount || undefined)
    const count = {}
    qs.forEach(q => { if (q.topic) count[q.topic] = (count[q.topic] || 0) + 1 })
    const topics = Object.keys(count).sort((a, b) => count[b] - count[a])
    return {
      id: p.id, mockNumber: p.mockNumber, title: p.title, publishedAt: p.publishedAt,
      questions: qs.length, minutes: p.durationMinutes || 15, topics,
    }
  })

writeFileSync('dist/mock-schedule.json', JSON.stringify(out))
console.log(`mock-schedule.json: ${out.length} daily mocks`)
