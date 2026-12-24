import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import pyqTopics from '../data/pyqTopics.json'
import fullQuestions from '../data/fullQuestions.json'
import fullPapers from '../data/fullPapers.json'
import gkExplanations from '../data/gkExplanations.json'
import SignupGate from '../components/SignupGate'
import PracticeSet from '../components/PracticeSet'
import ListControls, { matchesQuery } from '../components/ListControls'
import { useAuth } from '../contexts/AuthContext'
import { useResults } from '../hooks/useResults'
import { loadBookQuestions } from '../utils/extraQuestions'

/* Subject -> Topic -> Subtopic practice built from the Full 100 papers and the topic-wise PDF books
 * (book questions no Full 100 paper has: src/data/pyqExtra/<slug>.json, loaded when the subject opens).
 * Grouping comes from src/data/pyqTopics.json (tools/pyq_topics/build.py).
 *   /subjects/:slug                 topics of one subject
 *   /subjects/:slug/:topic          one topic + its subtopics
 *   /subjects/:slug/:topic/:sub     one subtopic
 * Full 100 questions have no explanations; the few written for topic practice are in
 * src/data/gkExplanations.json (by question id) and show only here. */

export const PYQ_SUBJECTS = pyqTopics.subjects
const SUBJECT_BY_SLUG = Object.fromEntries(PYQ_SUBJECTS.map(s => [s.slug, s]))
const Q_BY_ID = Object.fromEntries(fullQuestions.map(q => [q.id, gkExplanations[q.id] ? { ...q, explanation: gkExplanations[q.id] } : q]))
const MEDIUM_BY_PAPER = Object.fromEntries(fullPapers.map(p => [p.id, p.medium]))
const mediumOf = id => Q_BY_ID[id]?.medium || MEDIUM_BY_PAPER[Q_BY_ID[id]?.paperId]

const booksLoaded = new Set()

// Adds the subject's book questions to Q_BY_ID; 'ready' | 'loading' | 'error'
function useBookQuestions(slug) {
  const [state, setState] = useState({ slug: null, error: false })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!slug || booksLoaded.has(slug)) return
    let alive = true
    loadBookQuestions(slug).then(list => {
      list.forEach(q => { Q_BY_ID[q.id] = gkExplanations[q.id] ? { ...q, explanation: gkExplanations[q.id] } : q })
      booksLoaded.add(slug)
      if (alive) setState({ slug, error: false })
    }).catch(() => { if (alive) setState({ slug, error: true }) })
    return () => { alive = false }
  }, [slug, attempt])
  const status = !slug || booksLoaded.has(slug) ? 'ready' : state.slug === slug && state.error ? 'error' : 'loading'
  return { status, retry: () => { setState({ slug: null, error: false }); setAttempt(n => n + 1) } }
}

const MEDIUM_KEY = 'cs-pyq-medium'
const MEDIUMS = [['all', 'All'], ['M', 'മലയാളം'], ['E', 'English']]

function readMedium() {
  try {
    const v = localStorage.getItem(MEDIUM_KEY)
    return v === 'M' || v === 'E' ? v : 'all'
  } catch { return 'all' }
}

// The saved medium, falling back to "all" where this page has no question in it
// (most Full 100 papers are Malayalam medium, so English is often empty).
function useMedium(allIds) {
  const [saved, setSaved] = useState(readMedium)
  const counts = useMemo(() => {
    const c = { all: allIds.length, M: 0, E: 0 }
    allIds.forEach(id => { const m = mediumOf(id); if (m in c) c[m]++ })
    return c
  }, [allIds])
  function setMedium(v) {
    setSaved(v)
    try { localStorage.setItem(MEDIUM_KEY, v) } catch { /* private mode */ }
  }
  const medium = counts[saved] ? saved : 'all'
  return { medium, setMedium, counts }
}

const inMedium = medium => id => medium === 'all' || mediumOf(id) === medium

export function chapterIds(ch) {
  return [...new Set([...(ch.q || []), ...(ch.rest || []), ...ch.subs.flatMap(s => s.q)])]
}

function toPool(ids, ch, subName) {
  return ids.map(id => Q_BY_ID[id]).filter(Boolean).map(q => ({ ...q, topic: ch.name, subtopic: subName || '' }))
}

const explainedLabel = pool => {
  const n = pool.filter(q => q.explanation).length
  return n ? `${n} with Malayalam explanation` : 'answer key only'
}

const lc = s => s.toLowerCase()

export default function PyqSubject() {
  const { slug, topic, sub } = useParams()
  const { user } = useAuth()
  const subject = SUBJECT_BY_SLUG[slug]
  const chapter = subject && topic ? subject.chapters.find(c => lc(c.id) === topic) : null
  const subtopic = chapter && sub ? chapter.subs.find(s => lc(s.id) === sub) : null
  const books = useBookQuestions(user && subject ? subject.slug : null)

  if (!subject || (topic && !chapter) || (sub && !subtopic)) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-center">
        <p className="text-sm mb-3" style={{ color: 'var(--text2)' }}>This topic isn't in the app.</p>
        <Link to="/subjects" style={{ color: 'var(--accent)' }}>See all subjects</Link>
      </div>
    )
  }
  if (!user) {
    return <SignupGate title={`Sign up to practise ${subject.name}`} subtitle="Topic-wise PSC questions need an account." />
  }
  if (books.status !== 'ready') {
    return (
      <div className="max-w-2xl mx-auto px-4 py-5" aria-busy={books.status === 'loading'}>
        <BackLink to="/subjects" label="All subjects" />
        <h1 className="display" style={{ fontSize: '1.6rem', lineHeight: 1.2 }}>{subject.name}</h1>
        {books.status === 'loading' ? (
          <div className="mt-5 space-y-2.5">{[0, 1, 2, 3, 4].map(i => <div key={i} className="skeleton" style={{ height: 58, borderRadius: 16 }} />)}</div>
        ) : (
          <div className="mt-5 text-sm" style={{ color: 'var(--text2)' }}>
            <p className="mb-3">Couldn't load the questions. Check your internet and try again.</p>
            <button onClick={books.retry} className="btn-solid h-10 px-5 rounded-full font-semibold">Try again</button>
          </div>
        )}
      </div>
    )
  }
  if (subtopic) return <SubtopicPage subject={subject} chapter={chapter} subtopic={subtopic} />
  if (chapter) return <ChapterPage subject={subject} chapter={chapter} />
  return <SubjectPage subject={subject} />
}

function MediumPicker({ medium, setMedium, counts }) {
  return (
    <div className="flex items-center gap-2 mt-3 flex-wrap">
      <span className="text-xs" style={{ color: 'var(--text2)' }}>Medium</span>
      {MEDIUMS.map(([key, label]) => {
        const active = medium === key
        const empty = !counts[key]
        return (
          <button key={key} onClick={() => setMedium(key)} aria-pressed={active} disabled={empty}
            className="h-7 px-2.5 rounded-full text-xs font-semibold"
            style={{
              opacity: empty ? 0.4 : 1,
              background: active ? 'var(--accent-soft)' : 'transparent',
              color: active ? 'var(--accent)' : 'var(--text2)',
              border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
            }}>
            {label} <span style={{ opacity: 0.7, fontVariantNumeric: 'tabular-nums' }}>{counts[key]}</span>
          </button>
        )
      })}
    </div>
  )
}

function useOutcomes() {
  const { user } = useAuth()
  const { getAllResults, getLastOutcomes } = useResults()
  const [outcomes, setOutcomes] = useState(null)
  useEffect(() => {
    let alive = true
    getAllResults().then(r => { if (alive) setOutcomes(getLastOutcomes(r)) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])
  return outcomes
}

function ProgressRow({ to, name, desc, ids, outcomes, index }) {
  const total = ids.length
  let right = 0, wrong = 0
  if (outcomes) ids.forEach(id => { const r = outcomes[id]; if (r) r.correct ? right++ : wrong++ })
  const done = right + wrong
  const pct = n => (total ? (n / total) * 100 : 0)
  return (
    <li style={index ? { borderTop: '1px solid var(--border)' } : undefined}>
      <Link to={to} className="flex items-center gap-3 px-4 py-3"
        style={{ color: 'var(--text)', textDecoration: 'none', touchAction: 'manipulation' }}>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold leading-snug">{name}</div>
          {desc && <div className="text-xs mt-0.5 leading-snug" style={{ color: 'var(--text2)' }}>{desc}</div>}
          <div className="flex items-center gap-2 mt-1.5">
            <div className="flex flex-1 h-1.5 rounded-full overflow-hidden gap-[2px]" style={{ background: 'var(--bg2)', maxWidth: 160 }}
              role="img" aria-label={`${right} right, ${wrong} wrong, ${total - done} not attempted`}>
              <div style={{ width: pct(right) + '%', background: 'var(--ok)' }} />
              <div style={{ width: pct(wrong) + '%', background: 'var(--bad)' }} />
            </div>
            <span className="text-[11px] shrink-0" style={{ color: 'var(--text2)', fontVariantNumeric: 'tabular-nums' }}>
              {outcomes ? `${done}/${total} done` : `${total} questions`}
            </span>
          </div>
        </div>
        <span className="shrink-0 text-xs font-bold rounded-full px-2 py-0.5"
          style={{ background: 'var(--accent-soft)', color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>
          {total}
        </span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ color: 'var(--text2)' }}><path d="m9 18 6-6-6-6" /></svg>
      </Link>
    </li>
  )
}

function BackLink({ to, label }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-sm mb-3" style={{ color: 'var(--text2)', textDecoration: 'none' }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
      {label}
    </Link>
  )
}

const TOPIC_SORTS = [
  { value: '', label: 'Default order' },
  { value: 'az', label: 'Name A–Z' },
  { value: 'most', label: 'Most questions' },
  { value: 'least', label: 'Fewest questions' },
  { value: 'todo', label: 'Least practised' },
  { value: 'wrong', label: 'Most mistakes' },
]

function SubjectPage({ subject }) {
  const allIds = useMemo(() => [...new Set(subject.chapters.flatMap(chapterIds))], [subject])
  const { medium, setMedium, counts } = useMedium(allIds)
  const outcomes = useOutcomes()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('')
  const keep = inMedium(medium)
  const allRows = subject.chapters
    .map(ch => ({ ch, ids: chapterIds(ch).filter(keep) }))
    .filter(r => r.ids.length)
  const total = new Set(allRows.flatMap(r => r.ids)).size
  const stat = (ids, wantWrong) => ids.reduce((n, id) => {
    const r = outcomes?.[id]
    return n + (wantWrong ? (r && !r.correct ? 1 : 0) : (r ? 1 : 0))
  }, 0)
  const rows = allRows.filter(r => matchesQuery(query, r.ch.name, r.ch.desc, ...r.ch.subs.map(s => s.name)))
  if (sort === 'az') rows.sort((a, b) => a.ch.name.localeCompare(b.ch.name))
  else if (sort === 'most') rows.sort((a, b) => b.ids.length - a.ids.length)
  else if (sort === 'least') rows.sort((a, b) => a.ids.length - b.ids.length)
  else if (sort === 'todo') rows.sort((a, b) => stat(a.ids) / a.ids.length - stat(b.ids) / b.ids.length)
  else if (sort === 'wrong') rows.sort((a, b) => stat(b.ids, true) - stat(a.ids, true))

  return (
    <div className="max-w-2xl mx-auto px-4 py-5">
      <BackLink to="/subjects" label="All subjects" />
      <h1 className="display" style={{ fontSize: '1.6rem', lineHeight: 1.2 }}>{subject.name}</h1>
      <p className="text-sm mt-1.5" style={{ color: 'var(--text2)' }}>
        {allRows.length} topics · {total} PSC questions · PSC final answer key
      </p>
      <MediumPicker medium={medium} setMedium={setMedium} counts={counts} />
      <div className="mt-4">
        <ListControls query={query} setQuery={setQuery} placeholder="Search topics..."
          sort={sort} setSort={setSort} sortOptions={TOPIC_SORTS} />
      </div>
      {rows.length > 0 && <ul className="card rounded-2xl overflow-hidden">
        {rows.map((r, i) => (
          <ProgressRow key={r.ch.id} index={i} to={`/subjects/${subject.slug}/${lc(r.ch.id)}`}
            name={r.ch.name} desc={r.ch.subs.length ? `${r.ch.subs.length} ${r.ch.subs.length === 1 ? 'subtopic' : 'subtopics'}` : null} ids={r.ids} outcomes={outcomes} />
        ))}
      </ul>}
      {!rows.length && (
        <p className="text-sm mt-6 text-center" style={{ color: 'var(--text2)' }}>
          {allRows.length ? `No topics match "${query.trim()}"` : 'No questions in this medium yet.'}
        </p>
      )}
    </div>
  )
}

function ChapterPage({ subject, chapter }) {
  const allIds = useMemo(() => chapterIds(chapter), [chapter])
  const { medium, setMedium, counts } = useMedium(allIds)
  const keep = inMedium(medium)
  const pool = useMemo(() => {
    const subOf = {}
    chapter.subs.forEach(s => s.q.forEach(id => { if (!subOf[id]) subOf[id] = s.name }))
    return allIds.filter(keep).map(id => Q_BY_ID[id]).filter(Boolean)
      .map(q => ({ ...q, topic: chapter.name, subtopic: subOf[q.id] || '' }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter, medium])
  const subs = chapter.subs.map(s => ({ s, ids: s.q.filter(keep) })).filter(r => r.ids.length)

  return (
    <PracticeSet
      key={chapter.id + medium}
      pool={pool}
      backTo={`/subjects/${subject.slug}`}
      backLabel={subject.name}
      exitLabel="Back to this topic"
      wholeSet="Practise every question in this topic"
      title={<>
        <h1 className="display" style={{ fontSize: '1.6rem', lineHeight: 1.2 }}>{chapter.name}</h1>
        <p className="text-sm mt-1.5" style={{ color: 'var(--text2)' }}>{chapter.desc}</p>
        <p className="text-sm mt-1" style={{ color: 'var(--text2)' }}>{pool.length} PSC questions · {explainedLabel(pool)}</p>
        <MediumPicker medium={medium} setMedium={setMedium} counts={counts} />
      </>}
      footer={outcomes => subs.length > 0 && (
        <section className="mt-7" aria-labelledby="subtopics-heading">
          <div className="flex items-baseline justify-between gap-3 mb-2.5">
            <h2 id="subtopics-heading" className="text-[15px] font-semibold">Subtopics</h2>
            <span className="text-xs" style={{ color: 'var(--text2)' }}>Practise one part at a time</span>
          </div>
          <ul className="card rounded-2xl overflow-hidden">
            {subs.map((r, i) => (
              <ProgressRow key={r.s.id} index={i} to={`/subjects/${subject.slug}/${lc(chapter.id)}/${lc(r.s.id)}`}
                name={r.s.name} ids={r.ids} outcomes={outcomes} />
            ))}
          </ul>
        </section>
      )}
    />
  )
}

function SubtopicPage({ subject, chapter, subtopic }) {
  const { medium, setMedium, counts } = useMedium(subtopic.q)
  const pool = useMemo(() => toPool(subtopic.q.filter(inMedium(medium)), chapter, subtopic.name),
    [subtopic, chapter, medium])
  return (
    <PracticeSet
      key={subtopic.id + medium}
      pool={pool}
      backTo={`/subjects/${subject.slug}/${lc(chapter.id)}`}
      backLabel={chapter.name}
      exitLabel="Back to this subtopic"
      wholeSet="Practise every question in this subtopic"
      title={<>
        <h1 className="display" style={{ fontSize: '1.6rem', lineHeight: 1.2 }}>{subtopic.name}</h1>
        <p className="text-sm mt-1.5" style={{ color: 'var(--text2)' }}>{subject.name} · {pool.length} PSC questions · {explainedLabel(pool)}</p>
        <MediumPicker medium={medium} setMedium={setMedium} counts={counts} />
      </>}
    />
  )
}
