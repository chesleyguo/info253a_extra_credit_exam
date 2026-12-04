import { useEffect, useRef, useState } from 'react'
import { addDays, nextWeekday, isValidISODate } from '../lib/dates.js'
import { PRIORITY_LABEL } from '../lib/tasks.js'
import { EDIT_DRAFT_KEY, writeJSON } from '../lib/storage.js'

const REPEAT_PRESETS = [
  { value: '', label: 'Does not repeat' },
  { value: 'day:1', label: 'Daily' },
  { value: 'weekday:1', label: 'Every weekday (Mon–Fri)' },
  { value: 'week:1', label: 'Weekly' },
  { value: 'week:2', label: 'Every 2 weeks' },
  { value: 'month:1', label: 'Monthly' },
  { value: 'month:3', label: 'Every 3 months' },
  { value: 'year:1', label: 'Yearly' },
]

export function taskToDraft(t) {
  return {
    title: t?.title || '',
    notes: t?.notes || '',
    due: t?.due || '',
    priority: t?.priority || 0,
    owner: t?.owner || '',
    tags: (t?.tags || []).join(', '),
    repeat: t?.recurrence ? `${t.recurrence.unit}:${t.recurrence.every}` : '',
  }
}

export function draftToFields(d) {
  const [unit, every] = d.repeat ? d.repeat.split(':') : []
  return {
    title: d.title.trim(),
    notes: d.notes,
    due: d.due && isValidISODate(d.due) ? d.due : null,
    priority: Number(d.priority) || 0,
    owner: d.owner.trim(),
    tags: d.tags
      .split(/[,\s]+/)
      .map((x) => x.replace(/^#/, '').trim().toLowerCase())
      .filter(Boolean),
    recurrence: unit ? { unit, every: Number(every) || 1 } : null,
  }
}

// Modal editor. Unsaved edits are written to storage as you type, so a closed tab
// or a crash brings you back to the same half-finished edit.
export default function TaskEditor({ open, taskId, initialDraft, original, restored, people, tags, todayStr, onSave, onDelete, onCopy, onClose }) {
  const dialogRef = useRef(null)
  const titleRef = useRef(null)
  const [draft, setDraft] = useState(initialDraft)
  const [error, setError] = useState('')
  const originalDraft = useRef(original)

  useEffect(() => {
    const d = dialogRef.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      setTimeout(() => titleRef.current?.focus(), 0)
    }
    if (!open && d.open) d.close()
  }, [open])

  const dirty = JSON.stringify(draft) !== JSON.stringify(originalDraft.current)

  useEffect(() => {
    writeJSON(EDIT_DRAFT_KEY, dirty ? { taskId, draft } : null)
  }, [draft, dirty, taskId])

  const set = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }))

  function save(e) {
    e?.preventDefault()
    if (!draft.title.trim()) {
      setError('Give the task a title.')
      titleRef.current?.focus()
      return
    }
    if (draft.due && !isValidISODate(draft.due)) {
      setError('That due date is not a real date.')
      return
    }
    writeJSON(EDIT_DRAFT_KEY, null)
    onSave(draftToFields(draft))
  }

  function requestClose() {
    if (dirty && !window.confirm('Discard your changes to this task?')) return
    writeJSON(EDIT_DRAFT_KEY, null)
    onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      className="editor"
      aria-labelledby="editor-heading"
      onCancel={(e) => {
        e.preventDefault()
        requestClose()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save(e)
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) requestClose()
      }}
    >
      <form onSubmit={save} className="editor-form" noValidate>
        <header className="editor-head">
          <h2 id="editor-heading">{taskId ? 'Edit task' : 'New task'}</h2>
          <button type="button" className="icon-btn" onClick={requestClose} aria-label="Close">
            ✕
          </button>
        </header>
        {restored && <p className="notice">Restored your unsaved changes from last time.</p>}

        <label className="field">
          <span>Title</span>
          <input ref={titleRef} value={draft.title} onChange={set('title')} maxLength={500} required autoComplete="off" />
        </label>

        <div className="field">
          <label htmlFor="ed-due">Due date</label>
          <div className="row wrap">
            <input id="ed-due" type="date" value={draft.due} onChange={set('due')} />
            <div className="quick-dates" role="group" aria-label="Quick due dates">
              <button type="button" className="btn small" onClick={() => setDraft((d) => ({ ...d, due: todayStr }))}>Today</button>
              <button type="button" className="btn small" onClick={() => setDraft((d) => ({ ...d, due: addDays(todayStr, 1) }))}>Tomorrow</button>
              <button type="button" className="btn small" onClick={() => setDraft((d) => ({ ...d, due: nextWeekday(todayStr, 1) }))}>Next Mon</button>
              {draft.due && (
                <button type="button" className="btn small ghost" onClick={() => setDraft((d) => ({ ...d, due: '' }))}>Clear</button>
              )}
            </div>
          </div>
        </div>

        <div className="grid2">
          <label className="field">
            <span>Repeats</span>
            <select value={draft.repeat} onChange={set('repeat')}>
              {REPEAT_PRESETS.some((p) => p.value === draft.repeat) ? null : (
                <option value={draft.repeat}>Every {draft.repeat.split(':')[1]} {draft.repeat.split(':')[0]}s</option>
              )}
              {REPEAT_PRESETS.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </label>
          <fieldset className="field prio-field">
            <legend>Priority</legend>
            <div className="segmented">
              {PRIORITY_LABEL.map((label, i) => (
                <label key={label} className={Number(draft.priority) === i ? 'on' : ''}>
                  <input type="radio" name="priority" value={i} checked={Number(draft.priority) === i} onChange={() => setDraft((d) => ({ ...d, priority: i }))} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        {draft.repeat && !draft.due && <p className="hint">Repeating tasks without a date start today.</p>}

        <div className="grid2">
          <label className="field">
            <span>Belongs to / waiting on</span>
            <input value={draft.owner} onChange={set('owner')} list="people-list" placeholder="e.g. Maria (leave empty if it’s yours)" maxLength={100} autoComplete="off" />
            <datalist id="people-list">
              {people.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </label>
          <label className="field">
            <span>Tags</span>
            <input value={draft.tags} onChange={set('tags')} placeholder="work, home" list="tags-list" autoComplete="off" />
            <datalist id="tags-list">
              {tags.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </label>
        </div>

        <label className="field">
          <span>Notes</span>
          <textarea value={draft.notes} onChange={set('notes')} rows={5} placeholder="Links, context, what “done” means…" />
        </label>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <footer className="editor-foot">
          <div className="row">
            {taskId && (
              <button type="button" className="btn danger ghost" onClick={() => { writeJSON(EDIT_DRAFT_KEY, null); onDelete() }}>
                Delete
              </button>
            )}
            {taskId && (
              <button type="button" className="btn ghost" onClick={() => onCopy(draftToFields(draft))}>
                Copy as text
              </button>
            )}
          </div>
          <div className="row">
            <button type="button" className="btn" onClick={requestClose}>
              Cancel
            </button>
            <button type="submit" className="btn primary" title="Ctrl/⌘ + Enter">
              Save
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  )
}
