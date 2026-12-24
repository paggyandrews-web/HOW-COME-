import { useEffect, useState } from 'react'

/* The Malayalam section bank, the Full 100 (all-subject) bank and the topic-wise
 * book questions (src/data/pyqExtra, one file per subject) are big, so
 * Bookmarks and the Saved/Mistakes quiz only load them when the person has a
 * saved id that isn't in the English + mock banks. Loaded once per visit. */

let base = null       // Malayalam + Full 100
let withBooks = null  // the above + topic-wise book questions
let basePending = null
let booksPending = null

const BOOK_FILES = import.meta.glob('../data/pyqExtra/*.json')

function loadBase() {
  if (!basePending) {
    basePending = Promise.all([
      import('../data/mlQuestions.json'),
      import('../data/fullQuestions.json'),
    ]).then(([ml, full]) => (base = [...ml.default, ...full.default]))
      .catch(e => { basePending = null; throw e })
  }
  return basePending
}

function loadBooks() {
  if (!booksPending) {
    booksPending = Promise.all([loadBase(), ...Object.values(BOOK_FILES).map(load => load())])
      .then(([list, ...files]) => {
        // a question that sits in two subjects is in both files
        const byId = new Map()
        files.forEach(f => f.default.forEach(q => { if (!byId.has(q.id)) byId.set(q.id, q) }))
        return (withBooks = [...list, ...byId.values()])
      })
      .catch(e => { booksPending = null; throw e })
  }
  return booksPending
}

/** Topic-wise book questions of one subject (used by PyqSubject). */
export function loadBookQuestions(slug) {
  const load = BOOK_FILES[`../data/pyqExtra/${slug}.json`]
  return load ? load().then(m => m.default) : Promise.resolve([])
}

/** ids: the ids being looked for. The book questions load only if one of them isn't in the smaller banks.
 *  knownIds: ids the caller already has (English + mock banks). */
export async function loadExtraQuestions(ids = [], knownIds = null) {
  if (withBooks) return withBooks
  const list = base || await loadBase()
  const have = new Set(list.map(q => q.id))
  return ids.some(id => !have.has(id) && !knownIds?.has(id)) ? loadBooks() : list
}

/** Returns { extra, loading }. Starts loading only when `needed` is true. */
export function useExtraQuestions(needed, ids, knownIds) {
  const [extra, setExtra] = useState(withBooks)
  const wanted = needed ? ids.join() : ''
  useEffect(() => {
    if (!needed) return
    let alive = true
    loadExtraQuestions(ids, knownIds).then(list => { if (alive) setExtra(list) }).catch(() => {})
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needed, wanted])
  return { extra: extra || [], loading: needed && !extra }
}
