import { addDays, addMonths, parseISODate } from './dates.js'

export const UNITS = ['day', 'weekday', 'week', 'month', 'year']

export function normalizeRecurrence(r) {
  if (!r || typeof r !== 'object') return null
  if (!UNITS.includes(r.unit)) return null
  const every = Math.max(1, Math.min(365, Math.floor(Number(r.every) || 1)))
  return { unit: r.unit, every: r.unit === 'weekday' ? 1 : every }
}

export function describeRecurrence(r) {
  if (!r) return ''
  if (r.unit === 'weekday') return 'Every weekday'
  if (r.every === 1) {
    return { day: 'Daily', week: 'Weekly', month: 'Monthly', year: 'Yearly' }[r.unit]
  }
  return `Every ${r.every} ${r.unit}s`
}

function step(iso, r, anchorDay) {
  switch (r.unit) {
    case 'day':
      return addDays(iso, r.every)
    case 'weekday': {
      let d = addDays(iso, 1)
      while ([0, 6].includes(parseISODate(d).getDay())) d = addDays(d, 1)
      return d
    }
    case 'week':
      return addDays(iso, 7 * r.every)
    case 'month':
      return addMonths(iso, r.every, anchorDay)
    case 'year':
      return addMonths(iso, 12 * r.every, anchorDay)
    default:
      return addDays(iso, 1)
  }
}

// Next due date after completing a recurring task on `completedOn`.
// Keeps the original rhythm (a Monday task stays on Mondays) and never
// schedules into the past, so a task that slipped does not reappear overdue.
export function nextDueDate(due, recurrence, completedOn) {
  const r = normalizeRecurrence(recurrence)
  if (!r) return null
  const base = due || completedOn
  const anchorDay = parseISODate(base).getDate()
  let next = step(base, r, anchorDay)
  let guard = 0
  while (next <= completedOn && guard < 5000) {
    next = step(next, r, anchorDay)
    guard++
  }
  return next
}
