import { useCallback, useEffect, useRef, useState } from 'react'
import { loadTasks, maybeSnapshot, normalizeTasks, saveTasks, serialize, STORAGE_KEY } from './storage.js'
import { today } from './dates.js'

const HISTORY_LIMIT = 100

// Task state with: save on every change, undo/redo, and live sync between open tabs.
export function useTaskStore() {
  const [initial] = useState(loadTasks)
  const [tasks, setTasks] = useState(initial.tasks)
  const [loadWarning, setLoadWarning] = useState(initial.warning)
  const [saveError, setSaveError] = useState(null)
  const [lastSaved, setLastSaved] = useState(null)
  const [history, setHistory] = useState({ past: [], future: [] })
  const historyRef = useRef(history)
  const lastWritten = useRef(null)
  const snapshotDay = useRef(null)
  const tasksRef = useRef(tasks)
  tasksRef.current = tasks

  // Persist synchronously-after-render on every change.
  useEffect(() => {
    const s = serialize(tasks)
    if (s === lastWritten.current) return
    const err = saveTasks(s)
    setSaveError(err)
    if (!err) {
      lastWritten.current = s
      setLastSaved(new Date())
    }
    if (snapshotDay.current !== today() && maybeSnapshot(tasks)) snapshotDay.current = today()
  }, [tasks])

  // Another tab changed the data: adopt it.
  useEffect(() => {
    function onStorage(e) {
      if (e.key !== STORAGE_KEY) return
      if (e.newValue == null) {
        lastWritten.current = serialize([])
        setTasks([])
      } else {
        try {
          const data = JSON.parse(e.newValue)
          const next = normalizeTasks(Array.isArray(data) ? data : data.tasks)
          lastWritten.current = e.newValue
          setTasks(next)
        } catch {
          return
        }
      }
      // Undo history from before the other tab's change no longer applies cleanly.
      historyRef.current = { past: [], future: [] }
      setHistory(historyRef.current)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Warn before closing only if something is genuinely unsaved.
  useEffect(() => {
    if (!saveError) return
    const h = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [saveError])

  // Every change goes through here so it can be undone. `label` is shown in the undo toast.
  const commit = useCallback((updater, label) => {
    const prev = tasksRef.current
    const next = typeof updater === 'function' ? updater(prev) : updater
    if (next === prev) return false
    tasksRef.current = next
    setTasks(next)
    const h = historyRef.current
    historyRef.current = { past: [...h.past, { tasks: prev, label }].slice(-HISTORY_LIMIT), future: [] }
    setHistory(historyRef.current)
    return true
  }, [])

  const undo = useCallback(() => {
    const h = historyRef.current
    if (h.past.length === 0) return null
    const entry = h.past[h.past.length - 1]
    const current = tasksRef.current
    tasksRef.current = entry.tasks
    setTasks(entry.tasks)
    historyRef.current = { past: h.past.slice(0, -1), future: [{ tasks: current, label: entry.label }, ...h.future] }
    setHistory(historyRef.current)
    return entry.label || 'change'
  }, [])

  const redo = useCallback(() => {
    const h = historyRef.current
    if (h.future.length === 0) return null
    const entry = h.future[0]
    const current = tasksRef.current
    tasksRef.current = entry.tasks
    setTasks(entry.tasks)
    historyRef.current = { past: [...h.past, { tasks: current, label: entry.label }], future: h.future.slice(1) }
    setHistory(historyRef.current)
    return entry.label || 'change'
  }, [])

  return {
    tasks,
    commit,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undoLabel: history.past.length ? history.past[history.past.length - 1].label : null,
    saveError,
    lastSaved,
    loadWarning,
    dismissLoadWarning: () => setLoadWarning(null),
  }
}
