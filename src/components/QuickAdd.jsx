import { forwardRef, useEffect, useMemo, useState } from 'react'
import { parseQuickAdd } from '../lib/parse.js'
import { formatDue, formatLongDate } from '../lib/dates.js'
import { describeRecurrence } from '../lib/recurrence.js'
import { PRIORITY_LABEL } from '../lib/tasks.js'
import { QUICKADD_DRAFT_KEY, readJSON, writeJSON } from '../lib/storage.js'

const QuickAdd = forwardRef(function QuickAdd({ todayStr, defaultDue, defaultDueLabel, onAdd, onDetails }, ref) {
  const [text, setText] = useState(() => {
    const v = readJSON(QUICKADD_DRAFT_KEY, '')
    return typeof v === 'string' ? v : ''
  })

  useEffect(() => {
    writeJSON(QUICKADD_DRAFT_KEY, text)
  }, [text])

  const parsed = useMemo(() => {
    const p = parseQuickAdd(text, todayStr)
    const usedDefault = !p.due && defaultDue
    return { ...p, due: p.due || defaultDue || null, usedDefault }
  }, [text, todayStr, defaultDue])

  const hasText = text.trim().length > 0

  function submit(e) {
    e.preventDefault()
    if (!parsed.title.trim()) return
    const { usedDefault, ...fields } = parsed
    onAdd(fields)
    setText('')
  }

  return (
    <form className="quick-add" onSubmit={submit} aria-label="Add a task">
      <div className="quick-add-row">
        <label htmlFor="quick-add-input" className="sr-only">
          New task
        </label>
        <input
          id="quick-add-input"
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              if (text) setText('')
              else e.currentTarget.blur()
            }
          }}
          placeholder="Add a task…  e.g. “Send invoice @Maria #work fri”"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={500}
          aria-describedby="quick-add-preview"
        />
        <button type="button" className="btn ghost" onClick={() => onDetails(parsed)} title="Add with all the details">
          Details
        </button>
        <button type="submit" className="btn primary" disabled={!parsed.title.trim()}>
          Add
        </button>
      </div>
      <div id="quick-add-preview" className="preview" aria-live="polite">
        {hasText && (
          <>
            <span className="preview-title">“{parsed.title || '…'}”</span>
            {parsed.due && (
              <span className="chip due" title={formatLongDate(parsed.due)}>
                {formatDue(parsed.due, todayStr)}
                {parsed.usedDefault ? ` (${defaultDueLabel})` : ''}
              </span>
            )}
            {parsed.recurrence && <span className="chip repeat">↻ {describeRecurrence(parsed.recurrence)}</span>}
            {parsed.owner && <span className="chip person">→ {parsed.owner}</span>}
            {parsed.tags.map((t) => (
              <span key={t} className="chip tag">#{t}</span>
            ))}
            {parsed.priority > 0 && <span className="chip">{PRIORITY_LABEL[parsed.priority]} priority</span>}
          </>
        )}
      </div>
    </form>
  )
})

export default QuickAdd
