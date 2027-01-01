// My Planner — plain logic, no React or Firebase, so it is easy to check.
//
// Everything lives in ONE small object on the student's own users/{uid}
// document (field `planner`), so it must stay small: done topics are dropped
// after a day, habit ticks after HABIT_DAYS_KEPT, and the 100-day chart stores
// at most 100 dates.

export const MAX_TODOS = 10
export const TODO_MAX_LENGTH = 120
export const CHALLENGE_DAYS = 100
export const DAILY_QUESTIONS = 20
const HABIT_DAYS_KEPT = 14

// auto: ticked from saved quiz / mock results, never by hand.
export const HABITS = [
  { id: 'questions', label: `${DAILY_QUESTIONS} questions`, auto: true, to: '/quiz' },
  { id: 'mock', label: 'Mock test', auto: true, to: '/mock' },
  { id: 'study', label: 'Studied 2 hours' },
  { id: 'revision', label: 'Revised an old topic' },
  { id: 'news', label: 'Read the newspaper' },
  { id: 'noreels', label: 'No reels while studying' },
  { id: 'sleep', label: 'Slept well' },
]
const STUDY_HABITS = ['study', 'revision']

export const REWARDS = {
  7: 'ഇഷ്ടമുള്ള പലഹാരം വാങ്ങിക്കഴിക്കൂ.',
  21: 'ഒരു സിനിമ കാണൂ. നിങ്ങൾ അത് അർഹിക്കുന്നു!',
  50: 'കൂട്ടുകാരോടൊപ്പം പകുതി ദിവസം പുറത്തുപോകൂ.',
  100: 'വീട്ടുകാരോട് പറയൂ, ഈ ചാർട്ട് കാണിച്ചുകൊടുക്കൂ!',
}

// Local (device timezone) date string, same rule as useStreak — NOT UTC.
export function dayStr(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function addDays(day, n) {
  const [y, m, d] = day.split('-').map(Number)
  return dayStr(new Date(y, m - 1, d + n))
}

export function emptyPlanner() {
  return { todos: [], habits: [], start: null, days: [], celebrated: 0, updatedAt: 0 }
}

export function normalise(raw) {
  const p = { ...emptyPlanner(), ...(raw || {}) }
  for (const k of ['todos', 'habits', 'days']) if (!Array.isArray(p[k])) p[k] = []
  return p
}

// { 'YYYY-MM-DD': { questions, mocks } } from saved quiz results.
export function activityByDay(results) {
  const out = {}
  for (const r of results || []) {
    const when = new Date(r?.date)
    if (isNaN(when)) continue
    const a = (out[dayStr(when)] ||= { questions: 0, mocks: 0 })
    a.questions += r.total || 0
    if (r.mode === 'full100' || String(r.mode || '').startsWith('mock')) a.mocks++
  }
  return out
}

export function habitsOn(p, day) {
  return p.habits.find(h => h.d === day)?.h || []
}

export function isHabitDone(p, activity, habit, day) {
  if (habit.id === 'questions') return (activity[day]?.questions || 0) >= DAILY_QUESTIONS
  if (habit.id === 'mock') return (activity[day]?.mocks || 0) > 0
  return habitsOn(p, day).includes(habit.id)
}

// A day counts for the 100-day chart if the student practised in the app,
// ticked a study habit, or finished a topic.
function studiedOn(p, activity, day) {
  return (activity[day]?.questions || 0) > 0
    || habitsOn(p, day).some(id => STUDY_HABITS.includes(id))
    || p.todos.some(t => t.doneOn === day)
}

// Drops old entries and brings the 100-day chart up to date. Days before
// yesterday can only be added (from saved results), never taken away.
export function refresh(p, activity, today) {
  const yesterday = addDays(today, -1)
  const next = {
    ...p,
    todos: p.todos.filter(t => !t.doneOn || t.doneOn >= yesterday),
    habits: p.habits.filter(h => h.h.length && h.d > addDays(today, -HABIT_DAYS_KEPT)),
  }
  if (p.start && p.days.length < CHALLENGE_DAYS) {
    const days = new Set(p.days)
    Object.keys(activity).forEach(d => { if (d >= p.start && d <= today) days.add(d) })
    for (const d of [yesterday, today]) {
      if (d < p.start) continue
      if (studiedOn(next, activity, d)) days.add(d)
      else days.delete(d)
    }
    next.days = [...days].sort().slice(0, CHALLENGE_DAYS)
  }
  return next
}

export function addTodo(p, text, today, id) {
  const clean = text.trim().slice(0, TODO_MAX_LENGTH)
  if (!clean || openCount(p, today) >= MAX_TODOS) return p
  return { ...p, todos: [...p.todos, { id, text: clean, addedOn: today, doneOn: null }] }
}

export function toggleTodo(p, id, today) {
  return { ...p, todos: p.todos.map(t => (t.id === id ? { ...t, doneOn: t.doneOn ? null : today } : t)) }
}

export function removeTodo(p, id) {
  return { ...p, todos: p.todos.filter(t => t.id !== id) }
}

// Topics on today's list: unfinished ones (from any day) and those finished today.
export function todosFor(p, today) {
  return p.todos.filter(t => !t.doneOn || t.doneOn === today)
}
function openCount(p, today) { return todosFor(p, today).length }

export function toggleHabit(p, id, day) {
  const had = habitsOn(p, day)
  const h = had.includes(id) ? had.filter(x => x !== id) : [...had, id]
  return { ...p, habits: [...p.habits.filter(x => x.d !== day), { d: day, h }] }
}

export function startChallenge(p, today) {
  return { ...p, start: today, days: [], celebrated: 0 }
}

// Highest reward day reached but not celebrated yet, or 0.
export function newMilestone(p) {
  const reached = Object.keys(REWARDS).map(Number).filter(n => p.days.length >= n)
  const top = reached.length ? Math.max(...reached) : 0
  return top > (p.celebrated || 0) ? top : 0
}
