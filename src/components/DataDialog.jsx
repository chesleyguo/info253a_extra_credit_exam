import { useRef, useState } from 'react'
import Modal from './Modal.jsx'
import { loadSnapshots, normalizeTasks } from '../lib/storage.js'
import { compareOpen, tasksToText } from '../lib/tasks.js'
import { formatLongDate, today } from '../lib/dates.js'

export function downloadFile(name, text, type) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function mergeTasks(existing, incoming) {
  const byId = new Map(existing.map((t) => [t.id, t]))
  let added = 0
  let updated = 0
  for (const t of incoming) {
    const cur = byId.get(t.id)
    if (!cur) {
      byId.set(t.id, t)
      added++
    } else if ((t.updatedAt || '') > (cur.updatedAt || '')) {
      byId.set(t.id, t)
      updated++
    }
  }
  return { tasks: [...byId.values()], added, updated }
}

export default function DataDialog({ tasks, lastSaved, saveError, onReplace, onClose, notify }) {
  const fileRef = useRef(null)
  const [pending, setPending] = useState(null) // { name, tasks }
  const [error, setError] = useState('')
  const snapshots = loadSnapshots()
  const open = tasks.filter((t) => !t.done)

  function exportJSON() {
    downloadFile(`tasks-backup-${today()}.json`, JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), tasks }, null, 2), 'application/json')
    notify(`Downloaded a backup of ${tasks.length} task${tasks.length === 1 ? '' : 's'}`)
  }

  function exportText() {
    downloadFile(`tasks-${today()}.txt`, tasksToText([...open].sort(compareOpen), `Open tasks — ${formatLongDate(today())}`), 'text/plain')
  }

  async function onFile(e) {
    setError('')
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const data = JSON.parse(text)
      const list = normalizeTasks(Array.isArray(data) ? data : data?.tasks)
      if (list.length === 0) {
        setError('No tasks were found in that file.')
        return
      }
      setPending({ name: file.name, tasks: list })
    } catch {
      setError('That file is not a task backup (expected a .json file exported from this app).')
    }
  }

  return (
    <Modal title="Backup & restore" onClose={onClose}>
      <section className="data-section">
        <p className={saveError ? 'error' : 'muted'} role={saveError ? 'alert' : undefined}>
          {saveError
            ? saveError
            : `${tasks.length} task${tasks.length === 1 ? '' : 's'} saved in this browser${lastSaved ? ` · last saved ${lastSaved.toLocaleTimeString('en-US')}` : ''}.`}
        </p>
        <div className="row wrap">
          <button type="button" className="btn primary" onClick={exportJSON}>
            Download backup (.json)
          </button>
          <button type="button" className="btn" onClick={exportText}>
            Download open tasks as text
          </button>
        </div>
      </section>

      <section className="data-section">
        <h3>Restore from a backup file</h3>
        <input ref={fileRef} type="file" accept="application/json,.json" onChange={onFile} className="sr-only" id="import-file" />
        <label htmlFor="import-file" className="btn">
          Choose file…
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        {pending && (
          <div className="import-box">
            <p>
              <strong>{pending.name}</strong> has {pending.tasks.length} task{pending.tasks.length === 1 ? '' : 's'}.
            </p>
            <div className="row wrap">
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  const r = mergeTasks(tasks, pending.tasks)
                  onReplace(r.tasks, `Imported ${r.added} new, ${r.updated} updated`)
                  setPending(null)
                }}
              >
                Merge with my tasks
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  onReplace(pending.tasks, `Replaced all tasks with ${pending.name}`)
                  setPending(null)
                }}
              >
                Replace my tasks
              </button>
              <button type="button" className="btn ghost" onClick={() => setPending(null)}>
                Cancel
              </button>
            </div>
            <p className="hint">Either way you can undo it.</p>
          </div>
        )}
      </section>

      <section className="data-section">
        <h3>Automatic daily snapshots</h3>
        {snapshots.length === 0 ? (
          <p className="muted">A snapshot is taken automatically on each day you use the app; the last 7 are kept.</p>
        ) : (
          <ul className="snapshots">
            {snapshots.map((s) => (
              <li key={s.date}>
                <span>
                  {formatLongDate(s.date)} · {s.tasks.length} tasks
                </span>
                <button
                  type="button"
                  className="btn small"
                  onClick={() => onReplace(normalizeTasks(s.tasks), `Restored snapshot from ${formatLongDate(s.date)}`)}
                >
                  Restore
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Modal>
  )
}
