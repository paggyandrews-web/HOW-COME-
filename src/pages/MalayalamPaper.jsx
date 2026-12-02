import { useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import mlPapers from '../data/mlPapers.json'
import mlQuestions from '../data/mlQuestions.json'
import SignupGate from '../components/SignupGate'
import PracticeSet from '../components/PracticeSet'
import { useAuth } from '../contexts/AuthContext'

export default function MalayalamPaper() {
  const { paperId } = useParams()
  const { user } = useAuth()
  const paper = mlPapers.find(p => p.id === paperId)
  const pool = useMemo(() =>
    mlQuestions.filter(q => q.paperId === paperId)
      .sort((a, b) => (a.questionNumber || 0) - (b.questionNumber || 0)),
  [paperId])

  if (!paper) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-center">
        <p className="text-sm mb-3" style={{ color: 'var(--text2)' }}>This paper isn't in the app.</p>
        <Link to="/malayalam/papers" style={{ color: 'var(--accent)' }}>See all Malayalam papers</Link>
      </div>
    )
  }
  if (!user) {
    return <SignupGate title="Sign up to practise Malayalam papers" subtitle="Malayalam section PYQs with verified explanations need an account." />
  }
  return (
    <PracticeSet
      pool={pool}
      backTo="/malayalam/papers"
      backLabel="All Malayalam papers"
      exitLabel="Back to this paper"
      wholeSet="Practise the whole section in order"
      fullRounds
      title={<h1 className="display" style={{ fontSize: '1.6rem', lineHeight: 1.1 }}>{paper.post}</h1>}
      subtitle={`${paper.paperCode}${paper.date ? `, held on ${paper.date}` : ''} — ${pool.length} Malayalam questions (Q${paper.mlRange})`}
    />
  )
}
