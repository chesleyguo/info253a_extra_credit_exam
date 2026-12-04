import { addDays, diffDays, formatLongDate, nextWeekday, today } from './dates.js'
import { describeRecurrence, nextDueDate } from './recurrence.js'
import { newId, normalizeTask } from './storage.js'

export const PRIORITY_LABEL = ['None', 'Low', 'Medium', 'High']

export function createTask(fields) {
  const now = new Date().toISOString()
  return normalizeTask({ ...fields, id: newId(), done: false, createdAt: now, updatedAt: now })
}

export function updateTask(tasks, id, patch) {
  let changed = false
  const next = tasks.map((t) => {
    if (t.id !== id) return t
    const merged = normalizeTask({ ...t, ...patch, id: t.id, createdAt: t.createdAt, updatedAt: new Date().toISOString() })
    if (!merged) return t
    changed = true
    return merged
  })
  return changed ? next : tasks
}

// Completing a repeating task archives this occurrence and schedules the next one.
// Returns { tasks, next } where next is the newly scheduled occurrence (if any).
export function setDone(tasks, id, done) {
  const t = tasks.find((x) => x.id === id)
  if (!t || t.done === done) return { tasks, next: null }
  const now = new Date().toISOString()
  let next = null
  let list = tasks.map((x) => (x.id === id ? { ...x, done, completedAt: done ? now : null, updatedAt: now } : x))
  if (done && t.recurrence) {
    next = createTask({ ...t, due: nextDueDate(t.due, t.recurrence, today()) })
    const idx = list.findIndex((x) => x.id === id)
    list = [...list.slice(0, idx + 1), next, ...list.slice(idx + 1)]
  }
  return { tasks: list, next }
}

export function deleteTasks(tasks, ids) {
  const set = new Set(ids)
  const next = tasks.filter((t) => !set.has(t.id))
  return next.length === tasks.length ? tasks : next
}

export function rescheduleMany(tasks, ids, due) {
  const set = new Set(ids)
  const now = new Date().toISOString()
  return tasks.map((t) => (set.has(t.id) ? { ...t, due, updatedAt: now } : t))
}

export function snoozeOptions(ref = today()) {
  return [
    { label: 'Today', due: ref },
    { label: 'Tomorrow', due: addDays(ref, 1) },
    { label: 'This weekend', due: nextWeekday(addDays(ref, -1), 6) },
    { label: 'Next week', due: nextWeekday(ref, 1) },
    { label: 'In a month', due: addDays(ref, 30) },
    { label: 'No date', due: null },
  ]
}

export function isOverdue(t, ref = today()) {
  return !t.done && t.due && t.due < ref
}

export function compareOpen(a, b) {
  // earliest due first (undated last), then priority, then oldest first
  if (a.due !== b.due) {
    if (!a.due) return 1
    if (!b.due) return -1
    return a.due < b.due ? -1 : 1
  }
  if (a.priority !== b.priority) return b.priority - a.priority
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0
}

export function comparePriorityFirst(a, b) {
  if (a.priority !== b.priority) return b.priority - a.priority
  return compareOpen(a, b)
}

export function matchesQuery(t, q) {
  if (!q) return true
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean)
  const hay = [t.title, t.notes, t.owner, ...t.tags.map((x) => '#' + x)].join(' ').toLowerCase()
  return terms.every((term) => hay.includes(term.replace(/^@/, '')))
}

// Plain text that can be pasted into an email, chat or doc for someone who never opens this app.
export function taskToText(t, ref = today()) {
  const bits = []
  if (t.due) {
    const n = diffDays(ref, t.due)
    bits.push(`due ${formatLongDate(t.due)}${n < 0 ? ` (${-n} day${n === -1 ? '' : 's'} overdue)` : ''}`)
  }
  if (t.owner) bits.push(`owner: ${t.owner}`)
  if (t.priority) bits.push(`${PRIORITY_LABEL[t.priority].toLowerCase()} priority`)
  if (t.recurrence) bits.push(describeRecurrence(t.recurrence).toLowerCase())
  let line = `${t.done ? '[x]' : '[ ]'} ${t.title}${bits.length ? ` — ${bits.join(', ')}` : ''}`
  if (t.notes.trim()) line += '\n' + t.notes.trim().split('\n').map((l) => `    ${l}`).join('\n')
  return line
}

export function tasksToText(list, heading) {
  const body = list.map((t) => taskToText(t)).join('\n')
  return heading ? `${heading}\n\n${body}` : body
}

export function followUpMessage(person, list) {
  const lines = list.map((t) => `• ${t.title}${t.due ? ` (by ${formatLongDate(t.due)})` : ''}`)
  return `Hi ${person},\n\nQuick check-in on ${list.length === 1 ? 'this item' : 'these items'}:\n\n${lines.join('\n')}\n\nCould you let me know where ${list.length === 1 ? 'it stands' : 'they stand'}? Thanks!`
}
