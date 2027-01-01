import { useCallback, useEffect, useRef, useState } from 'react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { useAuth } from '../contexts/AuthContext'
import { db } from '../firebase/config'
import { useResults } from './useResults'
import { activityByDay, dayStr, newMilestone, normalise, refresh } from '../utils/planner'

// Per-user key, so two students sharing a phone never see each other's plan.
export const plannerKey = uid => `cs-planner:${uid}`

function readLocal(uid) {
  try { return normalise(JSON.parse(localStorage.getItem(plannerKey(uid)) || 'null')) } catch { return normalise(null) }
}

export function usePlanner() {
  const { user } = useAuth()
  const uid = user?.uid
  const { getAllResults } = useResults()
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [planner, setPlanner] = useState(null)
  const [activity, setActivity] = useState({})
  const [today, setToday] = useState(dayStr)
  const [milestone, setMilestone] = useState(0)
  const [saveFailed, setSaveFailed] = useState(false)
  // Latest values for handlers, so quick taps never work on an old copy.
  const live = useRef({ planner: null, activity: {} })
  const loadId = useRef(0)

  const commit = useCallback((next, { save = true } = {}) => {
    const hit = newMilestone(next)
    if (hit) { next = { ...next, celebrated: hit }; save = true; setMilestone(hit) }
    if (save) {
      next = { ...next, updatedAt: Date.now() }
      try { localStorage.setItem(plannerKey(uid), JSON.stringify(next)) } catch {}
      // mergeFields replaces the whole `planner` field (so removed items really
      // go) and leaves every other field on the user document alone.
      setDoc(doc(db, 'users', uid), { planner: next }, { mergeFields: ['planner'] })
        .then(() => setSaveFailed(false))
        .catch(() => setSaveFailed(true))
    }
    live.current.planner = next
    setPlanner(next)
  }, [uid])

  // Nothing can be edited until the account copy has been read: otherwise a
  // new phone would start empty and overwrite the student's real planner.
  const load = useCallback(async () => {
    if (!uid) return
    const id = ++loadId.current
    try {
      const [snap, results] = await Promise.all([getDoc(doc(db, 'users', uid)), getAllResults()])
      if (id !== loadId.current) return
      const remote = normalise(snap.exists() ? snap.data().planner : null)
      const local = readLocal(uid)
      const base = local.updatedAt > remote.updatedAt ? local : remote
      const act = activityByDay(results)
      const now = dayStr()
      const next = refresh(base, act, now)
      live.current.activity = act
      setActivity(act)
      setToday(now)
      commit(next, { save: base !== remote || next.days.join() !== base.days.join() })
      setStatus('ready')
    } catch {
      if (id === loadId.current && !live.current.planner) setStatus('error')
    }
    // getAllResults is a new function every render; uid is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, commit])

  useEffect(() => {
    live.current = { planner: null, activity: {} }
    setPlanner(null)
    setStatus('loading')
    load()
    // Reopening the app next morning, or after a quiz: fresh day, fresh ticks.
    const onShow = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onShow)
    return () => { loadId.current++; document.removeEventListener('visibilitychange', onShow) }
  }, [load])

  // change: planner => planner
  const update = useCallback(change => {
    if (!live.current.planner) return
    loadId.current++ // a reload still in flight must not undo this tap
    const now = dayStr()
    setToday(now)
    commit(refresh(change(live.current.planner), live.current.activity, now))
  }, [commit])

  const retry = () => { setStatus('loading'); load() }

  return { status, planner, activity, today, milestone, clearMilestone: () => setMilestone(0), saveFailed, update, retry }
}
