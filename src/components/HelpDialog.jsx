import Modal from './Modal.jsx'

const SHORTCUTS = [
  ['n', 'New task (focus the add box)'],
  ['/', 'Search'],
  ['j / k  or  ↓ / ↑', 'Move between tasks'],
  ['x', 'Complete / reopen the selected task'],
  ['e  or  Enter', 'Edit the selected task'],
  ['t', 'Move the selected task to today'],
  ['s', 'Snooze the selected task to tomorrow'],
  ['c', 'Copy the selected task as text'],
  ['Delete / Backspace', 'Delete the selected task (undoable)'],
  ['1 – 5', 'Switch view: All, Today, Upcoming, Waiting on, Done'],
  ['Ctrl/⌘ + Z', 'Undo'],
  ['Ctrl/⌘ + Shift + Z', 'Redo'],
  ['Ctrl/⌘ + Enter', 'Save in the task editor'],
  ['Esc', 'Close a dialog or menu, clear the search'],
  ['?', 'Show this help'],
]

const SYNTAX = [
  ['tomorrow, fri, next week, in 3 days, 12/24, 2026-12-24', 'Due date (at the end of the text)'],
  ['daily, weekly, weekdays, monthly, every 2 weeks, every friday', 'Repeats (at the end of the text)'],
  ['@Maria  or  @Jane_Doe', 'Belongs to someone else / you are waiting on them'],
  ['#work', 'Tag'],
  ['!high  !med  !low   (or !!! !! !)', 'Priority'],
]

export default function HelpDialog({ onClose }) {
  return (
    <Modal title="Shortcuts & quick add" onClose={onClose} className="help">
      <h3>Quick add</h3>
      <p className="muted">
        Type naturally, e.g. <code>Send budget to finance @Maria #work !high fri</code>. You see what was understood before you press
        Enter.
      </p>
      <table className="kbd-table">
        <tbody>
          {SYNTAX.map(([k, v]) => (
            <tr key={k}>
              <td><code>{k}</code></td>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Keyboard</h3>
      <table className="kbd-table">
        <tbody>
          {SHORTCUTS.map(([k, v]) => (
            <tr key={k}>
              <td><kbd>{k}</kbd></td>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Your data</h3>
      <p className="muted">
        Everything is saved in this browser the moment you change it, and stays in sync across open tabs. Every change can be undone.
        A daily snapshot is kept for a week, and you can export a backup file any time from <strong>Backup</strong>.
      </p>
    </Modal>
  )
}
