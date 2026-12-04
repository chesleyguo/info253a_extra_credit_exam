import { addDays, isValidISODate, nextWeekday, WEEKDAYS, today as todayFn, toISODate, parseISODate } from './dates.js'

// Quick-add syntax, e.g. "Send budget to finance @Maria #work !high fri every week"
//   @name        person it belongs to / you are waiting on (use _ for spaces: @Jane_Doe)
//   #tag         tag
//   !high !med !low (or !1 !2 !3)
//   due date     today, tomorrow, mon..sun, next week, in 3 days, 2026-12-24, 12/24
//   repeat       daily, weekly, monthly, yearly, weekdays, every 2 weeks, every friday
// Symbols (@ # !) are recognised anywhere. Date and repeat words are only read
// from the END of the text, so "Plan Monday standup" keeps its title intact.

const PRIORITY = { high: 3, h: 3, '1': 3, med: 2, medium: 2, m: 2, '2': 2, low: 1, l: 1, '3': 1 }
const SHORT_DAYS = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 }

function weekdayIndex(word) {
  const w = word.toLowerCase()
  const full = WEEKDAYS.indexOf(w)
  if (full >= 0) return full
  return w in SHORT_DAYS ? SHORT_DAYS[w] : -1
}

function parseDateWords(words, ref) {
  // returns { due, used } where used = number of trailing words consumed
  const n = words.length
  const lw = words.map((w) => w.toLowerCase())
  const last = lw[n - 1]
  if (n >= 3 && lw[n - 3] === 'in' && /^\d+$/.test(lw[n - 2])) {
    const k = Number(lw[n - 2])
    if (/^days?$/.test(last)) return { due: addDays(ref, k), used: 3 }
    if (/^weeks?$/.test(last)) return { due: addDays(ref, 7 * k), used: 3 }
  }
  if (n >= 2 && lw[n - 2] === 'next' && last === 'week') return { due: nextWeekday(ref, 1), used: 2 }
  if (n >= 2 && lw[n - 2] === 'next' && weekdayIndex(last) >= 0) {
    return { due: nextWeekday(ref, weekdayIndex(last)), used: 2 }
  }
  if (last === 'today' || last === 'tod') return { due: ref, used: 1 }
  if (last === 'tomorrow' || last === 'tmr' || last === 'tmrw') return { due: addDays(ref, 1), used: 1 }
  if (last === 'tonight') return { due: ref, used: 1 }
  if (weekdayIndex(last) >= 0) {
    const wd = weekdayIndex(last)
    const due = parseISODate(ref).getDay() === wd ? ref : nextWeekday(ref, wd)
    const used = n >= 2 && (lw[n - 2] === 'on' || lw[n - 2] === 'by' || lw[n - 2] === 'due') ? 2 : 1
    return { due, used }
  }
  if (isValidISODate(last)) {
    const used = n >= 2 && ['on', 'by', 'due'].includes(lw[n - 2]) ? 2 : 1
    return { due: last, used }
  }
  const md = /^(\d{1,2})\/(\d{1,2})$/.exec(last)
  if (md) {
    const r = parseISODate(ref)
    let d = new Date(r.getFullYear(), Number(md[1]) - 1, Number(md[2]))
    if (d.getMonth() === Number(md[1]) - 1 && d.getDate() === Number(md[2])) {
      if (toISODate(d) < ref) d = new Date(r.getFullYear() + 1, Number(md[1]) - 1, Number(md[2]))
      const used = n >= 2 && ['on', 'by', 'due'].includes(lw[n - 2]) ? 2 : 1
      return { due: toISODate(d), used }
    }
  }
  return null
}

function parseRepeatWords(words, ref) {
  const n = words.length
  const lw = words.map((w) => w.toLowerCase())
  const last = lw[n - 1]
  const simple = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year', annually: 'year', weekdays: 'weekday' }
  if (simple[last]) return { recurrence: { unit: simple[last], every: 1 }, used: 1 }
  if (n >= 2 && lw[n - 2] === 'every') {
    const unit = last.replace(/s$/, '')
    if (['day', 'week', 'month', 'year', 'weekday'].includes(unit)) {
      return { recurrence: { unit, every: 1 }, used: 2 }
    }
    if (weekdayIndex(last) >= 0) {
      const wd = weekdayIndex(last)
      const due = parseISODate(ref).getDay() === wd ? ref : nextWeekday(ref, wd)
      return { recurrence: { unit: 'week', every: 1 }, due, used: 2 }
    }
  }
  if (n >= 3 && lw[n - 3] === 'every' && /^\d+$/.test(lw[n - 2])) {
    const unit = last.replace(/s$/, '')
    const every = Number(lw[n - 2])
    if (['day', 'week', 'month', 'year'].includes(unit) && every >= 1) {
      return { recurrence: { unit, every }, used: 3 }
    }
  }
  return null
}

export function parseQuickAdd(input, ref = todayFn()) {
  const result = { title: '', due: null, priority: 0, tags: [], owner: '', recurrence: null }
  const tokens = input.trim().split(/\s+/).filter(Boolean)
  const kept = []
  for (const tok of tokens) {
    let m
    if ((m = /^#([A-Za-z][\w-]*)$/.exec(tok))) {
      const tag = m[1].toLowerCase()
      if (!result.tags.includes(tag)) result.tags.push(tag)
    } else if ((m = /^@([A-Za-z][\w.'-]*)$/.exec(tok))) {
      result.owner = m[1].replace(/_/g, ' ')
    } else if ((m = /^!(\w+)$/.exec(tok)) && PRIORITY[m[1].toLowerCase()] !== undefined) {
      result.priority = PRIORITY[m[1].toLowerCase()]
    } else if (/^!{1,3}$/.test(tok)) {
      result.priority = tok.length // ! low, !! medium, !!! high
    } else {
      kept.push(tok)
    }
  }
  // Peel date / repeat phrases off the end (at most one of each), keeping at least one title word.
  let words = kept
  for (let pass = 0; pass < 2; pass++) {
    if (words.length > 1 && !result.recurrence) {
      const r = parseRepeatWords(words, ref)
      if (r && words.length - r.used >= 1) {
        result.recurrence = r.recurrence
        if (r.due && !result.due) result.due = r.due
        words = words.slice(0, words.length - r.used)
        continue
      }
    }
    if (words.length > 1 && !result.due) {
      const d = parseDateWords(words, ref)
      if (d && words.length - d.used >= 1) {
        result.due = d.due
        words = words.slice(0, words.length - d.used)
        continue
      }
    }
  }
  result.title = words.join(' ')
  if (result.recurrence && !result.due) result.due = ref
  return result
}
