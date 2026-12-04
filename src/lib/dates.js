// Date helpers. Due dates are stored as local calendar dates ("YYYY-MM-DD"),
// never as UTC timestamps, so a task due "today" stays due today in every time zone.

const pad = (n) => String(n).padStart(2, '0')

export function toISODate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseISODate(s) {
  if (typeof s !== 'string') return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  // Reject impossible dates such as 2026-02-31.
  if (d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return null
  return d
}

export function isValidISODate(s) {
  return parseISODate(s) !== null
}

export function today() {
  return toISODate(new Date())
}

export function addDays(iso, n) {
  const d = parseISODate(iso)
  d.setDate(d.getDate() + n)
  return toISODate(d)
}

export function addMonths(iso, n, anchorDay) {
  const d = parseISODate(iso)
  const day = anchorDay || d.getDate()
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  target.setDate(Math.min(day, lastDay)) // Jan 31 + 1 month = Feb 28/29, not Mar 3
  return toISODate(target)
}

export function diffDays(a, b) {
  // whole calendar days from a to b
  const da = parseISODate(a)
  const db = parseISODate(b)
  return Math.round((db - da) / 86400000)
}

export const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

// Next occurrence of a weekday strictly after the given date.
export function nextWeekday(fromIso, weekday) {
  const d = parseISODate(fromIso)
  let delta = (weekday - d.getDay() + 7) % 7
  if (delta === 0) delta = 7
  return addDays(fromIso, delta)
}

export function formatDue(iso, ref = today()) {
  if (!iso) return ''
  const n = diffDays(ref, iso)
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n === -1) return 'Yesterday'
  if (n < -1) return `${-n} days overdue`
  const d = parseISODate(iso)
  if (n < 7) return d.toLocaleDateString(undefined, { weekday: 'long' })
  const sameYear = d.getFullYear() === parseISODate(ref).getFullYear()
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}

export function formatLongDate(iso) {
  const d = parseISODate(iso)
  if (!d) return ''
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}

// Lower-case phrase for sentences: "today", "tomorrow", "Monday", "Dec 24".
export function dueOn(iso, ref = today()) {
  const n = diffDays(ref, iso)
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n < 0 || n >= 7) return formatLongDate(iso)
  return formatDue(iso, ref)
}
