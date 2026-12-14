import { useEffect, useState } from 'react'

/* The Malayalam section bank and the Full 100 (all-subject) bank are big, so
 * Bookmarks and the Saved/Mistakes quiz only load them when the person has a
 * saved id that isn't in the English + mock banks. Loaded once per visit. */

let cache = null
let pending = null

export function loadExtraQuestions() {
  if (cache) return Promise.resolve(cache)
  if (!pending) {
    pending = Promise.all([
      import('../data/mlQuestions.json'),
      import('../data/fullQuestions.json'),
    ]).then(([ml, full]) => (cache = [...ml.default, ...full.default]))
  }
  return pending
}

/** Returns { extra, loading }. Starts loading only when `needed` is true. */
export function useExtraQuestions(needed) {
  const [extra, setExtra] = useState(cache)
  useEffect(() => {
    if (!needed || extra) return
    let alive = true
    loadExtraQuestions().then(list => { if (alive) setExtra(list) })
    return () => { alive = false }
  }, [needed, extra])
  return { extra: extra || [], loading: needed && !extra }
}
