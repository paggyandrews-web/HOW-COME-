import { useBookmarks } from '../hooks/useBookmarks'
import ReportQuestionButton from './ReportQuestionButton'

/** Report + bookmark icons shown on a question card. */
export default function QuestionTools({ question, className = '' }) {
  const { toggle, isBookmarked } = useBookmarks()
  const saved = isBookmarked(question.id)
  return (
    <div className={`flex items-center gap-2 shrink-0 ${className}`}>
      <ReportQuestionButton key={question.id} question={question} />
      <button type="button"
        onClick={() => toggle(question.id)}
        title={saved ? 'Remove bookmark' : 'Bookmark this question'}
        aria-label={saved ? 'Remove bookmark' : 'Bookmark this question'}
        aria-pressed={saved}
        className="shrink-0 text-base transition-transform active:scale-125 cursor-pointer"
        style={{ lineHeight: 1 }}>
        {saved ? '🔖' : '🏷️'}
      </button>
    </div>
  )
}
