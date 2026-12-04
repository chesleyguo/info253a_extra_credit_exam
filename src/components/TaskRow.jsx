import { memo } from 'react'
import Menu from './Menu.jsx'
import { formatDue, formatLongDate, diffDays } from '../lib/dates.js'
import { describeRecurrence } from '../lib/recurrence.js'
import { PRIORITY_LABEL, snoozeOptions } from '../lib/tasks.js'

function TaskRow({ task, todayStr, actions, showDoneDate }) {
  const { onToggle, onEdit, onReschedule, onDelete, onDuplicate, onCopy, onTag, onPerson } = actions
  const overdue = !task.done && task.due && task.due < todayStr
  const dueToday = !task.done && task.due === todayStr
  const dueText = task.due ? formatDue(task.due, todayStr) : ''
  const checkboxId = `done-${task.id}`

  return (
    <li className={`task ${task.done ? 'is-done' : ''} ${overdue ? 'is-overdue' : ''} prio-${task.priority}`} data-task-id={task.id}>
      <input
        id={checkboxId}
        type="checkbox"
        className="task-check"
        checked={task.done}
        onChange={(e) => onToggle(task.id, e.target.checked)}
        aria-label={`${task.done ? 'Mark not done' : 'Mark done'}: ${task.title}`}
      />
      <div className="task-body">
        <button type="button" className="task-title" onClick={() => onEdit(task.id)} title="Edit (e)">
          {task.priority > 0 && (
            <span className={`prio-dot p${task.priority}`} aria-label={`${PRIORITY_LABEL[task.priority]} priority`} role="img" />
          )}
          <span className="task-title-text">{task.title}</span>
        </button>
        <div className="task-meta">
          {task.due && !task.done && (
            <span
              className={`chip due ${overdue ? 'overdue' : ''} ${dueToday ? 'today' : ''}`}
              title={formatLongDate(task.due)}
            >
              {dueText}
            </span>
          )}
          {task.done && showDoneDate && task.completedAt && (
            <span className="chip">Done {doneLabel(task.completedAt, todayStr)}</span>
          )}
          {task.recurrence && (
            <span className="chip repeat" title="Repeats">
              ↻ {describeRecurrence(task.recurrence)}
            </span>
          )}
          {task.owner && (
            <button type="button" className="chip person" onClick={() => onPerson(task.owner)} title={`Show everything with ${task.owner}`}>
              → {task.owner}
            </button>
          )}
          {task.tags.map((tag) => (
            <button type="button" key={tag} className="chip tag" onClick={() => onTag(tag)} title={`Filter by #${tag}`}>
              #{tag}
            </button>
          ))}
          {task.notes.trim() && (
            <span className="chip notes" title={task.notes.slice(0, 300)}>
              ✎ notes
            </span>
          )}
        </div>
      </div>
      <div className="task-actions">
        {!task.done && (
          <Menu
            label={`Reschedule: ${task.title}`}
            buttonContent={<span aria-hidden="true">⏱</span>}
            items={snoozeOptions(todayStr).map((o) => ({
              label: o.label,
              hint: o.due ? shortDate(o.due, todayStr) : '',
              onSelect: () => onReschedule(task.id, o.due, o.label),
            }))}
          >
            {(close) => (
              <label className="menu-date">
                <span>Pick a date</span>
                <input
                  type="date"
                  defaultValue={task.due || ''}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && e.currentTarget.value) {
                      onReschedule(task.id, e.currentTarget.value)
                      close()
                    }
                  }}
                  onBlur={(e) => {
                    if (e.currentTarget.value && e.currentTarget.value !== (task.due || '')) {
                      onReschedule(task.id, e.currentTarget.value)
                    }
                  }}
                />
              </label>
            )}
          </Menu>
        )}
        <Menu
          label={`More actions: ${task.title}`}
          buttonContent={<span aria-hidden="true">⋯</span>}
          items={[
            { label: 'Edit', hint: 'e', onSelect: () => onEdit(task.id) },
            { label: 'Copy as text', hint: 'c', onSelect: () => onCopy(task.id) },
            { label: 'Duplicate', onSelect: () => onDuplicate(task.id) },
            'divider',
            { label: 'Delete', hint: '⌫', danger: true, onSelect: () => onDelete(task.id) },
          ]}
        />
      </div>
    </li>
  )
}

function localDay(isoTimestamp) {
  const d = new Date(isoTimestamp)
  if (Number.isNaN(d.getTime())) return null
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function doneLabel(ts, ref) {
  const day = localDay(ts)
  if (!day) return ''
  const n = diffDays(day, ref)
  if (n === 0) return 'today'
  if (n === 1) return 'yesterday'
  return formatLongDate(day)
}

function shortDate(iso, ref) {
  const n = diffDays(ref, iso)
  if (n <= 1) return ''
  return new Date(iso + 'T00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

export { localDay }
export default memo(TaskRow)
