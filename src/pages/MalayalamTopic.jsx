import { useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import mlQuestions from '../data/mlQuestions.json'
import SignupGate from '../components/SignupGate'
import PracticeSet from '../components/PracticeSet'
import { useAuth } from '../contexts/AuthContext'
import { ML_TOPIC_BY_ID, mlPaperTime, mlPaperYear } from '../data/mlTopics'

export default function MalayalamTopic() {
  const { topicId } = useParams()
  const { user } = useAuth()
  const [search] = useSearchParams()
  const year = search.get('year') || ''
  const topic = ML_TOPIC_BY_ID[topicId]
  const pool = useMemo(() =>
    mlQuestions.filter(q => q.topicId === topicId && (!year || mlPaperYear(q.paperId) === year))
      .sort((a, b) => mlPaperTime(b.paperId) - mlPaperTime(a.paperId) || (a.questionNumber || 0) - (b.questionNumber || 0)),
  [topicId, year])

  if (!topic) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-center">
        <p className="text-sm mb-3" style={{ color: 'var(--text2)' }}>This topic isn't in the app.</p>
        <Link to="/malayalam/topics" style={{ color: 'var(--accent)' }}>See all Malayalam topics</Link>
      </div>
    )
  }
  if (!user) {
    return <SignupGate title="Sign up to practise Malayalam by topic" subtitle="Malayalam questions grouped by the PSC Regional Language syllabus need an account." />
  }
  return (
    <PracticeSet
      pool={pool}
      backTo={'/malayalam/topics' + (year ? '?year=' + year : '')}
      backLabel="All Malayalam topics"
      exitLabel="Back to this topic"
      wholeSet="Practise every question in this topic"
      title={<h1 className="display" style={{ fontSize: '1.6rem', lineHeight: 1.2 }}>{topic.name}</h1>}
      subtitle={`${pool.length} PSC questions${year ? ` from ${year}` : ''} with verified Malayalam explanations`}
    />
  )
}
