import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTaskStore } from './lib/useTaskStore.js'
import { addDays, diffDays, dueOn, formatDue, formatLongDate, today as getToday } from './lib/dates.js'
import {
  compareOpen,
  createTask,
  deleteTasks,
  followUpMessage,
  matchesQuery,
  rescheduleMany,
  setDone,
  taskToText,
  updateTask,
} from './lib/tasks.js'
import { EDIT_DRAFT_KEY, QUICKADD_DRAFT_KEY, readJSON, writeJSON } from './lib/storage.js'
import TaskRow from './components/TaskRow.jsx'
import TaskEditor, { taskToDraft } from './components/TaskEditor.jsx'
import QuickAdd from './components/QuickAdd.jsx'
import HelpDialog from './components/HelpDialog.jsx'
import DataDialog from './components/DataDialog.jsx'
import Modal from './components/Modal.jsx'

const VIEWS = [
  { id: 'all', label: 'All tasks', icon: '☰' },
  { id: 'today', label: 'Today', icon: '◉' },
  { id: 'upcoming', label: 'Upcoming', icon: '▤' },
  { id: 'waiting', label: 'Waiting on others', short: 'Waiting', icon: '⇄' },
  { id: 'done', label: 'Done', icon: '✓' },
]

// Re-check the date every minute so "today" and "overdue" stay right if the tab is left open overnight.
function useToday() {
  const [t, setT] = useState(getToday)
  useEffect(() => {
    const tick = () => setT(getToday())
    const i = setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(i)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return t
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through */
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch {
    return false
  }
}

function isTyping(el) {
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

function clip(text, n = 48) {
  return text.length > n ? text.slice(0, n - 1).trimEnd() + '…' : text
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

function inView(t, view, ref) {
  switch (view) {
    case 'today':
      return !t.done && !!t.due && t.due <= ref
    case 'upcoming':
      return !t.done && !!t.due && t.due > ref
    case 'waiting':
      return !t.done && !!t.owner
    case 'done':
      return t.done
    default:
      return !t.done
  }
}

function exampleTasks(ref) {
  return [
    { title: 'Reply to landlord about the lease renewal', due: addDays(ref, -2), priority: 3, tags: ['home'] },
    { title: 'Weekly status update to the team', due: ref, recurrence: { unit: 'week', every: 1 }, tags: ['work'] },
    { title: 'Send signed contract back', due: addDays(ref, 1), owner: 'Maria', tags: ['work'], notes: 'She said she would send it Monday.' },
    { title: 'Review slides for Thursday', due: addDays(ref, 3), priority: 2, tags: ['work'] },
    { title: 'Pay credit card bill', due: addDays(ref, 5), recurrence: { unit: 'month', every: 1 }, tags: ['money'] },
    { title: 'Fix the leaking tap', owner: 'Building manager', tags: ['home'] },
    { title: 'Book dentist appointment', priority: 1 },
  ].map(createTask)
}

export default function App() {
  const store = useTaskStore()
  const { tasks, commit } = store
  const todayStr = useToday()
  const [params, setParams] = useSearchParams()
  const view = VIEWS.some((v) => v.id === params.get('view')) ? params.get('view') : 'all'
  const urlQ = params.get('q') || ''
  // The search box is driven by local state (instant typing); the URL follows so refresh/back keep it.
  const [q, setQ] = useState(urlQ)
  const tagFilter = params.get('tag') || ''
  const personFilter = params.get('person') || ''

  const [toast, setToast] = useState(null)
  const [editor, setEditor] = useState(null) // { taskId, draft, original, restored }
  const [showHelp, setShowHelp] = useState(false)
  const [showData, setShowData] = useState(false)
  const [copyFallback, setCopyFallback] = useState(null)
  const [quickAddKey, setQuickAddKey] = useState(0)
  const [navOpen, setNavOpen] = useState(false)
  const quickAddRef = useRef(null)
  const searchRef = useRef(null)
  const listRef = useRef(null)
  const pendingFocus = useRef(null)
  const toastTimer = useRef(null)

  const updateParams = useCallback(
    (changes, replace = false) => {
      if ('q' in changes) setQ(changes.q || '')
      const next = new URLSearchParams(params)
      for (const [k, v] of Object.entries(changes)) {
        if (v) next.set(k, v)
        else next.delete(k)
      }
      if (next.get('view') === 'all') next.delete('view')
      setParams(next, { replace })
    },
    [params, setParams],
  )

  useEffect(() => {
    if (document.activeElement !== searchRef.current) setQ(urlQ)
  }, [urlQ])

  // ---------- notifications ----------
  const notify = useCallback((message, opts = {}) => {
    clearTimeout(toastTimer.current)
    const t = { id: Date.now(), message, ...opts }
    setToast(t)
    toastTimer.current = setTimeout(() => setToast((cur) => (cur && cur.id === t.id ? null : cur)), opts.undo ? 8000 : 4000)
  }, [])

  const doUndo = useCallback(() => {
    const label = store.undo()
    if (label) notify(`Undone: ${label}`, { redo: true })
    else notify('Nothing to undo')
  }, [store, notify])

  const doRedo = useCallback(() => {
    const label = store.redo()
    if (label) notify(`Redone: ${label}`, { undo: true })
    else notify('Nothing to redo')
  }, [store, notify])

  // ---------- derived data ----------
  const filtered = useMemo(
    () =>
      tasks.filter(
        (t) => matchesQuery(t, q) && (!tagFilter || t.tags.includes(tagFilter)) && (!personFilter || t.owner === personFilter),
      ),
    [tasks, q, tagFilter, personFilter],
  )

  const counts = useMemo(() => {
    const c = { all: 0, today: 0, upcoming: 0, waiting: 0, done: 0, overdue: 0 }
    for (const t of tasks) {
      for (const v of VIEWS) if (inView(t, v.id, todayStr)) c[v.id]++
      if (!t.done && t.due && t.due < todayStr) c.overdue++
    }
    return c
  }, [tasks, todayStr])

  const { tagCounts, people } = useMemo(() => {
    const tagCounts = new Map()
    const peopleMap = new Map()
    for (const t of tasks) {
      if (t.done) continue
      for (const tag of t.tags) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1)
      if (t.owner) peopleMap.set(t.owner, (peopleMap.get(t.owner) || 0) + 1)
    }
    return {
      tagCounts: [...tagCounts.entries()].sort((a, b) => a[0].localeCompare(b[0])),
      people: [...peopleMap.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    }
  }, [tasks])

  const groups = useMemo(() => {
    const open = filtered.filter((t) => !t.done).sort(compareOpen)
    const overdue = open.filter((t) => t.due && t.due < todayStr)
    const dueToday = open.filter((t) => t.due === todayStr)
    const g = (key, title, list, extra = {}) => ({ key, title, tasks: list, ...extra })
    switch (view) {
      case 'today':
        return [g('overdue', 'Overdue', overdue, { tone: 'danger' }), g('today', 'Today', dueToday)]
      case 'upcoming': {
        const byDate = new Map()
        for (const t of open.filter((t) => t.due && t.due > todayStr)) {
          if (!byDate.has(t.due)) byDate.set(t.due, [])
          byDate.get(t.due).push(t)
        }
        return [...byDate.entries()].map(([d, list]) => {
          const n = diffDays(todayStr, d)
          const title = n <= 6 ? `${formatDue(d, todayStr)} · ${formatLongDate(d)}` : formatLongDate(d)
          return g(d, title, list)
        })
      }
      case 'waiting': {
        const byPerson = new Map()
        for (const t of open.filter((t) => t.owner)) {
          if (!byPerson.has(t.owner)) byPerson.set(t.owner, [])
          byPerson.get(t.owner).push(t)
        }
        return [...byPerson.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([person, list]) => g(`p:${person}`, person, list, { person }))
      }
      case 'done': {
        const done = filtered
          .filter((t) => t.done)
          .sort((a, b) => ((a.completedAt || '') < (b.completedAt || '') ? 1 : -1))
        return [g('done', 'Completed', done, { done: true })]
      }
      default: {
        const tomorrow = addDays(todayStr, 1)
        const week = addDays(todayStr, 7)
        return [
          g('overdue', 'Overdue', overdue, { tone: 'danger' }),
          g('today', 'Today', dueToday),
          g('tomorrow', 'Tomorrow', open.filter((t) => t.due === tomorrow)),
          g('week', 'Next 7 days', open.filter((t) => t.due > tomorrow && t.due <= week)),
          g('later', 'Later', open.filter((t) => t.due > week)),
          g('nodate', 'No date', open.filter((t) => !t.due)),
        ]
      }
    }
  }, [filtered, view, todayStr])

  const visibleTasks = useMemo(() => groups.flatMap((g) => g.tasks), [groups])
  const visibleCount = visibleTasks.length

  useEffect(() => {
    document.title = counts.today > 0 ? `(${counts.today}) Tasks` : 'Tasks'
  }, [counts.today])

  // ---------- focus handling ----------
  // Remember where keyboard focus was so it lands on the neighbouring task after a task disappears.
  const rememberFocus = useCallback(
    (id) => {
      const active = document.activeElement
      const row = active && active.closest ? active.closest('[data-task-id]') : null
      if (!row || row.getAttribute('data-task-id') !== id) return
      pendingFocus.current = visibleTasks.findIndex((t) => t.id === id)
    },
    [visibleTasks],
  )

  useLayoutEffect(() => {
    if (pendingFocus.current == null) return
    const rows = listRef.current ? [...listRef.current.querySelectorAll('.task-title')] : []
    const i = Math.min(pendingFocus.current, rows.length - 1)
    pendingFocus.current = null
    if (i >= 0) rows[i].focus()
    else quickAddRef.current?.focus()
  })

  // ---------- task actions ----------
  const byId = useCallback((id) => tasks.find((t) => t.id === id), [tasks])

  const handleCopy = useCallback(
    async (text, what) => {
      const ok = await copyText(text)
      if (ok) notify(`Copied ${what} — paste it into an email or chat`)
      else setCopyFallback(text)
    },
    [notify],
  )

  const actions = useMemo(
    () => ({
      onToggle(id, done) {
        const t = byId(id)
        if (!t) return
        rememberFocus(id)
        const r = setDone(tasks, id, done)
        commit(r.tasks, done ? `complete “${clip(t.title)}”` : `reopen “${clip(t.title)}”`)
        if (done && r.next) notify(`Done. Next one is due ${dueOn(r.next.due, todayStr)}`, { undo: true })
        else notify(done ? `Completed “${clip(t.title)}”` : `Reopened “${clip(t.title)}”`, { undo: true })
      },
      onEdit(id) {
        const t = byId(id)
        if (!t) return
        const d = taskToDraft(t)
        setEditor({ taskId: id, draft: d, original: d, restored: false })
      },
      onReschedule(id, due) {
        const t = byId(id)
        if (!t || t.due === (due || null)) return
        rememberFocus(id)
        commit(rescheduleMany(tasks, [id], due || null), `reschedule “${clip(t.title)}”`)
        notify(due ? `Moved “${clip(t.title)}” to ${dueOn(due, todayStr)}` : `Removed the date from “${clip(t.title)}”`, { undo: true })
      },
      onDelete(id) {
        const t = byId(id)
        if (!t) return
        rememberFocus(id)
        commit(deleteTasks(tasks, [id]), `delete “${clip(t.title)}”`)
        notify(`Deleted “${clip(t.title)}”`, { undo: true })
      },
      onDuplicate(id) {
        const t = byId(id)
        if (!t) return
        const copy = createTask({ ...t, title: `${t.title} (copy)` })
        const idx = tasks.findIndex((x) => x.id === id)
        commit([...tasks.slice(0, idx + 1), copy, ...tasks.slice(idx + 1)], `duplicate “${clip(t.title)}”`)
        notify('Duplicated', { undo: true })
      },
      onCopy(id) {
        const t = byId(id)
        if (t) handleCopy(taskToText(t, todayStr), 'the task')
      },
      onTag(tag) {
        updateParams({ tag })
      },
      onPerson(person) {
        updateParams({ person })
      },
    }),
    [byId, tasks, commit, notify, todayStr, rememberFocus, handleCopy, updateParams],
  )

  const defaultDue = view === 'today' ? todayStr : null

  function addTask(fields) {
    const t = createTask({
      ...fields,
      due: fields.due || (fields.recurrence ? todayStr : null),
      owner: fields.owner || (view === 'waiting' && personFilter ? personFilter : fields.owner),
      tags: tagFilter && !fields.tags.includes(tagFilter) ? [...fields.tags, tagFilter] : fields.tags,
    })
    if (!t) return
    commit([t, ...tasks], `add “${clip(t.title)}”`)
    const visible = inView(t, view, todayStr) && matchesQuery(t, q) && (!personFilter || t.owner === personFilter)
    if (visible) notify(`Added “${clip(t.title)}”`, { undo: true })
    else {
      const where = inView(t, 'today', todayStr) ? 'today' : inView(t, 'upcoming', todayStr) ? 'upcoming' : 'all'
      notify(`Added “${clip(t.title)}” — it’s in ${VIEWS.find((v) => v.id === where).label}`, {
        undo: true,
        action: { label: 'Show', run: () => setParams(where === 'all' ? {} : { view: where }) },
      })
    }
  }

  function saveEditor(fields) {
    const id = editor.taskId
    const due = fields.due || (fields.recurrence ? todayStr : null)
    if (id && byId(id)) {
      commit(updateTask(tasks, id, { ...fields, due }), `edit “${clip(fields.title)}”`)
      notify('Saved', { undo: true })
    } else {
      addTask({ ...fields, due })
      if (!id) {
        writeJSON(QUICKADD_DRAFT_KEY, null)
        setQuickAddKey((k) => k + 1)
      }
    }
    setEditor(null)
  }

  function rescheduleGroup(list, due, label) {
    commit(rescheduleMany(tasks, list.map((t) => t.id), due), `move ${plural(list.length, 'task')} to ${label}`)
    notify(`Moved ${plural(list.length, 'task')} to ${label}`, { undo: true })
  }

  // Restore an editor that was open (with unsaved changes) when the tab was closed.
  useEffect(() => {
    const saved = readJSON(EDIT_DRAFT_KEY, null)
    if (!saved || !saved.draft || typeof saved.draft.title !== 'string') return
    const t = saved.taskId ? tasks.find((x) => x.id === saved.taskId) : null
    const original = t ? taskToDraft(t) : taskToDraft(null)
    setEditor({ taskId: t ? t.id : null, draft: { ...original, ...saved.draft }, original, restored: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---------- keyboard ----------
  useEffect(() => {
    function onKey(e) {
      if (e.defaultPrevented) return
      if (document.querySelector('dialog[open]')) return
      const typing = isTyping(e.target)
      const mod = e.metaKey || e.ctrlKey
      if (mod && !e.altKey && e.key.toLowerCase() === 'z' && !typing) {
        e.preventDefault()
        if (e.shiftKey) doRedo()
        else doUndo()
        return
      }
      if (mod && !e.altKey && e.key.toLowerCase() === 'y' && !typing) {
        e.preventDefault()
        doRedo()
        return
      }
      if (typing || mod || e.altKey) return
      if (e.target.closest && e.target.closest('[role="menu"]')) return

      const rowEl = document.activeElement?.closest?.('[data-task-id]')
      const rowId = rowEl?.getAttribute('data-task-id')
      const titles = listRef.current ? [...listRef.current.querySelectorAll('.task-title')] : []
      const idx = rowEl ? titles.findIndex((b) => rowEl.contains(b)) : -1

      switch (e.key) {
        case 'n':
        case 'a':
          e.preventDefault()
          quickAddRef.current?.focus()
          return
        case '/':
          e.preventDefault()
          searchRef.current?.focus()
          searchRef.current?.select()
          return
        case '?':
          e.preventDefault()
          setShowHelp(true)
          return
        case 'j':
        case 'ArrowDown':
          if (titles.length) {
            e.preventDefault()
            titles[Math.min(idx + 1, titles.length - 1)].focus()
          }
          return
        case 'k':
        case 'ArrowUp':
          if (titles.length) {
            e.preventDefault()
            titles[Math.max(idx - 1, 0)].focus()
          }
          return
        case 'Escape':
          if (q || tagFilter || personFilter) updateParams({ q: null, tag: null, person: null }, true)
          return
        default:
      }
      if (/^[1-5]$/.test(e.key)) {
        e.preventDefault()
        const v = VIEWS[Number(e.key) - 1].id
        updateParams({ view: v })
        return
      }
      if (!rowId) return
      const t = tasks.find((x) => x.id === rowId)
      if (!t) return
      switch (e.key) {
        case 'x':
          e.preventDefault()
          actions.onToggle(rowId, !t.done)
          break
        case 'e':
          e.preventDefault()
          actions.onEdit(rowId)
          break
        case 't':
          if (!t.done) {
            e.preventDefault()
            actions.onReschedule(rowId, todayStr)
          }
          break
        case 's':
          if (!t.done) {
            e.preventDefault()
            actions.onReschedule(rowId, addDays(todayStr, 1))
          }
          break
        case 'c':
          e.preventDefault()
          actions.onCopy(rowId)
          break
        case 'Delete':
        case 'Backspace':
          e.preventDefault()
          actions.onDelete(rowId)
          break
        default:
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [actions, tasks, todayStr, q, tagFilter, personFilter, updateParams, doUndo, doRedo])

  // ---------- render ----------
  const currentView = VIEWS.find((v) => v.id === view)
  const hasFilters = Boolean(q || tagFilter || personFilter)
  const viewHeading = personFilter && view === 'all' ? `Everything with ${personFilter}` : currentView.label

  function copyVisible() {
    const parts = groups
      .filter((g) => g.tasks.length)
      .map((g) => `${g.title}\n${g.tasks.map((t) => taskToText(t, todayStr)).join('\n')}`)
    handleCopy(`${viewHeading} — ${formatLongDate(todayStr)}\n\n${parts.join('\n\n')}`, `${plural(visibleCount, 'task')}`)
  }

  return (
    <div className="app">
      <a href="#main" className="skip-link">
        Skip to tasks
      </a>
      <header className="topbar">
        <button
          type="button"
          className="icon-btn nav-toggle"
          aria-label="Show filters"
          aria-expanded={navOpen}
          onClick={() => {
            setNavOpen((o) => !o)
            window.scrollTo({ top: 0 })
          }}
        >
          ≡
        </button>
        <h1 className="brand">Tasks</h1>
        <div className="search">
          <label htmlFor="search" className="sr-only">
            Search tasks
          </label>
          <input
            id="search"
            ref={searchRef}
            type="search"
            placeholder="Search  ( / )"
            value={q}
            onChange={(e) => updateParams({ q: e.target.value }, true)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                updateParams({ q: null }, true)
                e.currentTarget.blur()
              }
              if (e.key === 'Enter' || e.key === 'ArrowDown') {
                const first = listRef.current?.querySelector('.task-title')
                if (first) {
                  e.preventDefault()
                  first.focus()
                }
              }
            }}
            autoComplete="off"
          />
        </div>
        <div className="top-actions">
          <span
            className={`save-status ${store.saveError ? 'bad' : ''}`}
            title={store.lastSaved ? `Last saved ${store.lastSaved.toLocaleTimeString('en-US')}` : ''}
            role="status"
          >
            {store.saveError ? '⚠ Not saved' : '✓ Saved'}
          </span>
          <button type="button" className="icon-btn" onClick={doUndo} disabled={!store.canUndo} aria-label="Undo" title={store.undoLabel ? `Undo ${store.undoLabel} (Ctrl/⌘+Z)` : 'Undo'}>
            ↶
          </button>
          <button type="button" className="icon-btn" onClick={doRedo} disabled={!store.canRedo} aria-label="Redo" title="Redo (Ctrl/⌘+Shift+Z)">
            ↷
          </button>
          <button type="button" className="btn small" onClick={() => setShowData(true)}>
            Backup
          </button>
          <button type="button" className="icon-btn" onClick={() => setShowHelp(true)} aria-label="Keyboard shortcuts and help" title="Help (?)">
            ?
          </button>
        </div>
      </header>

      {store.loadWarning && (
        <div className="banner warn" role="alert">
          <span>{store.loadWarning}</span>
          <button type="button" className="btn small" onClick={store.dismissLoadWarning}>
            OK
          </button>
        </div>
      )}
      {store.saveError && (
        <div className="banner danger" role="alert">
          <span>{store.saveError}</span>
          <button type="button" className="btn small" onClick={() => setShowData(true)}>
            Back up now
          </button>
        </div>
      )}

      <div className="layout">
        <nav className={`sidebar ${navOpen ? 'open' : ''}`} aria-label="Views and filters">
          <ul className="views">
            {VIEWS.map((v, i) => (
              <li key={v.id}>
                <button
                  type="button"
                  className={`view-btn ${view === v.id ? 'active' : ''}`}
                  aria-current={view === v.id ? 'page' : undefined}
                  onClick={() => {
                    updateParams({ view: v.id })
                    setNavOpen(false)
                  }}
                  title={`${v.label} (${i + 1})`}
                >
                  <span className="view-icon" aria-hidden="true">{v.icon}</span>
                  <span className="view-label">{v.short || v.label}</span>
                  {v.id !== 'done' && counts[v.id] > 0 && (
                    <span className={`count ${v.id === 'today' && counts.overdue > 0 ? 'danger' : ''}`}>{counts[v.id]}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
          {people.length > 0 && (
            <section className="side-section">
              <h2>People</h2>
              <ul>
                {people.map(([p, n]) => (
                  <li key={p}>
                    <button
                      type="button"
                      className={`side-filter ${personFilter === p ? 'active' : ''}`}
                      aria-pressed={personFilter === p}
                      onClick={() => {
                        updateParams({ person: personFilter === p ? null : p })
                        setNavOpen(false)
                      }}
                    >
                      <span>→ {p}</span>
                      <span className="count">{n}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {tagCounts.length > 0 && (
            <section className="side-section">
              <h2>Tags</h2>
              <ul>
                {tagCounts.map(([tag, n]) => (
                  <li key={tag}>
                    <button
                      type="button"
                      className={`side-filter ${tagFilter === tag ? 'active' : ''}`}
                      aria-pressed={tagFilter === tag}
                      onClick={() => {
                        updateParams({ tag: tagFilter === tag ? null : tag })
                        setNavOpen(false)
                      }}
                    >
                      <span>#{tag}</span>
                      <span className="count">{n}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </nav>

        <main id="main" className="main" tabIndex={-1}>
          {view !== 'done' && (
            <QuickAdd
              key={quickAddKey}
              ref={quickAddRef}
              todayStr={todayStr}
              defaultDue={defaultDue}
              defaultDueLabel="today’s list"
              onAdd={addTask}
              onDetails={(parsed) => {
                const d = taskToDraft({ ...parsed, due: parsed.due || '' })
                setEditor({ taskId: null, draft: d, original: d, restored: false })
              }}
            />
          )}

          <div className="view-head">
            <h2>
              {viewHeading}
              <span className="muted"> · {plural(visibleCount, 'task')}</span>
            </h2>
            <div className="row">
              {visibleCount > 0 && (
                <>
                  <button type="button" className="btn small ghost" onClick={copyVisible} title="Copy this list as plain text">
                    Copy list
                  </button>
                  <button type="button" className="btn small ghost hide-mobile" onClick={() => window.print()}>
                    Print
                  </button>
                </>
              )}
            </div>
          </div>

          {hasFilters && (
            <div className="filters" aria-label="Active filters">
              {q && (
                <button type="button" className="chip removable" onClick={() => updateParams({ q: null })} aria-label={`Clear search ${q}`}>
                  “{q}” ✕
                </button>
              )}
              {tagFilter && (
                <button type="button" className="chip tag removable" onClick={() => updateParams({ tag: null })} aria-label={`Remove tag filter ${tagFilter}`}>
                  #{tagFilter} ✕
                </button>
              )}
              {personFilter && (
                <button type="button" className="chip person removable" onClick={() => updateParams({ person: null })} aria-label={`Remove person filter ${personFilter}`}>
                  → {personFilter} ✕
                </button>
              )}
              <button type="button" className="link-btn" onClick={() => updateParams({ q: null, tag: null, person: null })}>
                Clear all
              </button>
            </div>
          )}

          <div ref={listRef}>
            {tasks.length === 0 ? (
              <div className="empty welcome">
                <h3>Nothing here yet</h3>
                <p>Type a task above and press Enter. You can add a date, a person and tags in the same line:</p>
                <ul className="examples">
                  <li><code>Renew passport next week</code></li>
                  <li><code>Send contract @Maria #work fri</code> — Maria owns it; it shows under “Waiting on others”</li>
                  <li><code>Water plants every 3 days</code></li>
                  <li><code>Pay rent monthly !high</code></li>
                </ul>
                <p className="muted">Everything saves automatically in this browser. Press <kbd>?</kbd> for shortcuts.</p>
                <button type="button" className="btn" onClick={() => { commit(exampleTasks(todayStr), 'add example tasks'); notify('Added example tasks', { undo: true }) }}>
                  Try it with example tasks
                </button>
              </div>
            ) : visibleCount === 0 ? (
              <div className="empty">
                {hasFilters ? (
                  <>
                    <p>No tasks match these filters in {currentView.label}.</p>
                    <button type="button" className="btn" onClick={() => updateParams({ q: null, tag: null, person: null })}>
                      Clear filters
                    </button>
                  </>
                ) : (
                  <p>
                    {{
                      all: 'All clear. Nothing open.',
                      today: counts.upcoming ? 'Nothing due today. Have a look at Upcoming.' : 'Nothing due today.',
                      upcoming: 'Nothing scheduled ahead. Tasks with a future date show up here.',
                      waiting: 'You’re not waiting on anyone. Add @name to a task to track what other people owe you.',
                      done: 'Completed tasks show up here.',
                    }[view]}
                  </p>
                )}
              </div>
            ) : (
              groups
                .filter((g) => g.tasks.length > 0)
                .map((g) => (
                  <section key={g.key} className={`group ${g.tone || ''}`} aria-labelledby={`grp-${g.key}`}>
                    <div className="group-head">
                      <h3 id={`grp-${g.key}`}>
                        {g.title} <span className="count">{g.tasks.length}</span>
                      </h3>
                      <div className="row wrap">
                        {g.key === 'overdue' && (
                          <>
                            <button type="button" className="btn small" onClick={() => rescheduleGroup(g.tasks, todayStr, 'today')}>
                              Move all to today
                            </button>
                            <button type="button" className="btn small ghost" onClick={() => rescheduleGroup(g.tasks, addDays(todayStr, 1), 'tomorrow')}>
                              Tomorrow
                            </button>
                          </>
                        )}
                        {g.person && (
                          <>
                            <button type="button" className="btn small" onClick={() => handleCopy(followUpMessage(g.person, g.tasks), `a follow-up for ${g.person}`)}>
                              Copy follow-up
                            </button>
                            <a
                              className="btn small ghost"
                              href={`mailto:?subject=${encodeURIComponent(g.tasks.length === 1 ? `Following up: ${g.tasks[0].title}` : 'Following up')}&body=${encodeURIComponent(followUpMessage(g.person, g.tasks))}`}
                            >
                              Email
                            </a>
                          </>
                        )}
                        {g.done && (
                          <button
                            type="button"
                            className="btn small ghost"
                            onClick={() => {
                              const ids = g.tasks.map((t) => t.id)
                              commit(deleteTasks(tasks, ids), `clear ${plural(ids.length, 'completed task')}`)
                              notify(`Cleared ${plural(ids.length, 'completed task')}`, { undo: true })
                            }}
                          >
                            Clear {hasFilters ? 'these' : 'all'}
                          </button>
                        )}
                      </div>
                    </div>
                    <ul className="task-list">
                      {g.tasks.map((t) => (
                        <TaskRow key={t.id} task={t} todayStr={todayStr} actions={actions} showDoneDate={view === 'done'} />
                      ))}
                    </ul>
                  </section>
                ))
            )}
          </div>
        </main>
      </div>

      <div className="toast-region" aria-live="polite" aria-atomic="true">
        {toast && (
          <div className="toast" key={toast.id} onMouseEnter={() => clearTimeout(toastTimer.current)}>
            <span>{toast.message}</span>
            {toast.action && (
              <button type="button" className="toast-btn" onClick={() => { toast.action.run(); setToast(null) }}>
                {toast.action.label}
              </button>
            )}
            {toast.undo && store.canUndo && (
              <button type="button" className="toast-btn" onClick={doUndo}>
                Undo
              </button>
            )}
            {toast.redo && store.canRedo && (
              <button type="button" className="toast-btn" onClick={doRedo}>
                Redo
              </button>
            )}
            <button type="button" className="toast-close" onClick={() => setToast(null)} aria-label="Dismiss">
              ✕
            </button>
          </div>
        )}
      </div>

      {editor && (
        <TaskEditor
          key={`${editor.taskId || 'new'}-${editor.restored}`}
          open
          taskId={editor.taskId}
          initialDraft={editor.draft}
          original={editor.original}
          restored={editor.restored}
          people={people.map(([p]) => p)}
          tags={tagCounts.map(([t]) => t)}
          todayStr={todayStr}
          onSave={saveEditor}
          onClose={() => setEditor(null)}
          onCopy={(fields) => handleCopy(taskToText({ ...byId(editor.taskId), ...fields }, todayStr), 'the task')}
          onDelete={() => {
            const id = editor.taskId
            setEditor(null)
            actions.onDelete(id)
          }}
        />
      )}
      {showHelp && <HelpDialog onClose={() => setShowHelp(false)} />}
      {showData && (
        <DataDialog
          tasks={tasks}
          lastSaved={store.lastSaved}
          saveError={store.saveError}
          notify={notify}
          onClose={() => setShowData(false)}
          onReplace={(list, label) => {
            commit(list, label.charAt(0).toLowerCase() + label.slice(1))
            notify(label, { undo: true })
            setShowData(false)
          }}
        />
      )}
      {copyFallback && (
        <Modal title="Copy this text" onClose={() => setCopyFallback(null)}>
          <p className="muted">Your browser blocked automatic copying. Select the text and copy it.</p>
          <textarea className="copy-box" readOnly value={copyFallback} rows={10} onFocus={(e) => e.target.select()} autoFocus />
        </Modal>
      )}
    </div>
  )
}
