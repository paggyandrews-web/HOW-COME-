import { useState } from 'react'

/**
 * Questions from the topic-wise books that are shown as the original PSC
 * question picture (options A-D are inside the picture). Files are in public/pyq,
 * made by tools/pyq_topics/sync.py, which sets the words on phone-width lines.
 * Tables and drawings keep the printed layout: those open larger on a tap.
 * The card stays white in every theme.
 */
const LINE = 660 // px width of a full phone-width line (W_OUT in tools/pyq_topics/reflow.py)

function Picture({ img, alt }) {
  const [big, setBig] = useState(false)
  const wide = img.w > LINE + 10
  const picture = (
    <img src={`/pyq/${img.src}`} width={img.w} height={img.h} alt={alt} decoding="async"
      style={{ display: 'block', height: 'auto', maxWidth: 'none', width: wide ? (big ? img.w * 0.7 : '100%') : `${Math.min(100, (img.w / LINE) * 100)}%` }} />
  )
  return (
    <div className="rounded-lg" style={{ background: '#fff', padding: 8, maxWidth: wide ? 640 : 460, overflowX: 'auto' }}>
      {wide ? (
        <button type="button" onClick={() => setBig(b => !b)} aria-label={big ? 'Fit question to screen' : 'Enlarge question'}
          style={{ display: 'block', width: big ? 'max-content' : '100%', background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: big ? 'zoom-out' : 'zoom-in' }}>
          {picture}
          <span style={{ display: 'block', marginTop: 6, fontSize: 11, color: '#4b5563' }}>{big ? 'Tap to fit · swipe sideways to read' : 'Tap to enlarge'}</span>
        </button>
      ) : picture}
    </div>
  )
}

export default function QuestionImages({ q, className = '' }) {
  if (!q.images?.length) return null
  return (
    <div className={`space-y-2 ${className}`}>
      {q.images.map((img, i) => (
        <Picture key={img.src} img={img}
          alt={i < q.images.length - 1 ? 'Passage for this question' : `PSC question ${q.questionNumber}, options A to D`} />
      ))}
    </div>
  )
}

/** [letter, text] rows of the options; picture questions have letters only. */
export function optionRows(q) {
  const rows = [['A', q.optionA], ['B', q.optionB], ['C', q.optionC], ['D', q.optionD]]
  return q.images?.length ? rows : rows.filter(([, v]) => v)
}
