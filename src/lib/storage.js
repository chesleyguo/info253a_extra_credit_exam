import { isValidISODate, today } from './dates.js'
import { normalizeRecurrence } from './recurrence.js'

export const STORAGE_KEY = 'taskmanager:v1'
export const SNAPSHOT_KEY = 'taskmanager:snapshots'
export const QUICKADD_DRAFT_KEY = 'taskmanager:draft:quickadd'
export const EDIT_DRAFT_KEY = 'taskmanager:draft:edit'

export function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

const str = (v, max = 5000) => (typeof v === 'string' ? v.slice(0, max) : '')

// Turns anything (old data, imported files, hand-edited JSON) into a valid task or null.
export function normalizeTask(raw) {
  if (!raw || typeof raw !== 'object') return null
  const title = str(raw.title, 500).trim()
  if (!title) return null
  const now = new Date().toISOString()
  const done = Boolean(raw.done)
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    title,
    notes: str(raw.notes, 20000),
    done,
    completedAt: done ? str(raw.completedAt, 40) || now : null,
    due: isValidISODate(raw.due) ? raw.due : null,
    priority: [0, 1, 2, 3].includes(raw.priority) ? raw.priority : 0,
    tags: Array.isArray(raw.tags)
      ? [...new Set(raw.tags.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim().toLowerCase().slice(0, 40)))]
      : [],
    owner: str(raw.owner, 100).trim(),
    recurrence: normalizeRecurrence(raw.recurrence),
    createdAt: str(raw.createdAt, 40) || now,
    updatedAt: str(raw.updatedAt, 40) || now,
  }
}

export function normalizeTasks(list) {
  if (!Array.isArray(list)) return []
  const seen = new Set()
  const out = []
  for (const raw of list) {
    const t = normalizeTask(raw)
    if (!t) continue
    if (seen.has(t.id)) t.id = newId()
    seen.add(t.id)
    out.push(t)
  }
  return out
}

export function serialize(tasks) {
  return JSON.stringify({ version: 1, tasks })
}

// Returns { tasks, warning }. Never throws, never silently discards unreadable data.
export function loadTasks() {
  let raw
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    return { tasks: [], warning: 'This browser is blocking storage (private mode?). Changes will not be kept after you close the tab — use Export to save a copy.' }
  }
  if (raw == null) return { tasks: [], warning: null }
  try {
    const data = JSON.parse(raw)
    const list = Array.isArray(data) ? data : data && data.tasks
    return { tasks: normalizeTasks(list), warning: null }
  } catch {
    const key = `${STORAGE_KEY}:unreadable:${Date.now()}`
    try {
      localStorage.setItem(key, raw)
    } catch {
      /* ignore */
    }
    return { tasks: [], warning: `Saved data could not be read. The original was kept under "${key}" so nothing is lost.` }
  }
}

export function saveTasks(serialized) {
  try {
    localStorage.setItem(STORAGE_KEY, serialized)
    return null
  } catch (e) {
    return e && e.name === 'QuotaExceededError'
      ? 'Browser storage is full, so your latest changes are NOT saved. Export a backup now.'
      : 'Your latest changes could not be saved in this browser. Export a backup now.'
  }
}

// One automatic snapshot per day (last 7 days) in case something goes badly wrong.
export function loadSnapshots() {
  try {
    const list = JSON.parse(localStorage.getItem(SNAPSHOT_KEY) || '[]')
    return Array.isArray(list) ? list.filter((s) => s && isValidISODate(s.date) && Array.isArray(s.tasks)) : []
  } catch {
    return []
  }
}

export function maybeSnapshot(tasks) {
  const date = today()
  const list = loadSnapshots()
  if (list.some((s) => s.date === date)) return true
  if (tasks.length === 0) return false
  const next = [{ date, tasks }, ...list].slice(0, 7)
  try {
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(next))
    return true
  } catch {
    return false // snapshots are best effort
  }
}

export function readJSON(key, fallback) {
  try {
    const v = localStorage.getItem(key)
    return v == null ? fallback : JSON.parse(v)
  } catch {
    return fallback
  }
}

export function writeJSON(key, value) {
  try {
    if (value == null || value === '') localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* ignore */
  }
}
