import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

// Accessible popup menu: opens from a button, arrow keys move, Esc closes and returns focus.
export default function Menu({ label, buttonContent, buttonClass = 'icon-btn', items, align = 'right', children }) {
  const [open, setOpen] = useState(false)
  const [up, setUp] = useState(false)
  const btnRef = useRef(null)
  const menuRef = useRef(null)
  const id = useId()

  // Open upwards when there is no room below (e.g. the last task on a phone).
  useLayoutEffect(() => {
    if (!open || !btnRef.current || !menuRef.current) return
    const b = btnRef.current.getBoundingClientRect()
    const h = menuRef.current.offsetHeight
    setUp(b.bottom + h + 8 > window.innerHeight && b.top - h - 8 > 0)
  }, [open])

  useEffect(() => {
    if (!open) return
    const first = menuRef.current?.querySelector('[role="menuitem"], input')
    first?.focus()
    function onDown(e) {
      if (!menuRef.current?.contains(e.target) && !btnRef.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  function close(returnFocus = true) {
    setOpen(false)
    if (returnFocus) btnRef.current?.focus()
  }

  function onKeyDown(e) {
    const els = [...menuRef.current.querySelectorAll('[role="menuitem"], input')]
    const i = els.indexOf(document.activeElement)
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      els[(i + 1) % els.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      els[(i - 1 + els.length) % els.length]?.focus()
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <div className="menu-wrap">
      <button
        ref={btnRef}
        type="button"
        className={buttonClass}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={label}
        title={label}
        onClick={() => setOpen((o) => !o)}
      >
        {buttonContent}
      </button>
      {open && (
        <div id={id} ref={menuRef} role="menu" className={`menu menu-${align} ${up ? 'menu-up' : ''}`} onKeyDown={onKeyDown}>
          {items
            .filter(Boolean)
            .map((it, i) =>
              it === 'divider' ? (
                <div key={i} className="menu-divider" role="separator" />
              ) : (
                <button
                  key={it.label}
                  type="button"
                  role="menuitem"
                  className={`menu-item ${it.danger ? 'danger' : ''}`}
                  onClick={() => {
                    close(it.keepFocus !== false)
                    it.onSelect()
                  }}
                >
                  <span>{it.label}</span>
                  {it.hint && <span className="menu-hint">{it.hint}</span>}
                </button>
              ),
            )}
          {children && children(() => close())}
        </div>
      )}
    </div>
  )
}
