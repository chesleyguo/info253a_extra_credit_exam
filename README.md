# Tasks — a task manager worth keeping

Run it: `npm install`, then `npm run dev` (or `npm run build` and `npm run preview`). Everything runs in the browser; nothing is sent anywhere.

## What it is built around

**Never losing work**
- Every change is saved to the browser the moment it happens, and the header shows whether it was saved. If saving ever fails (storage full, private mode), a red banner says so, the tab warns before closing, and a backup button is right there.
- Every change can be undone and redone (toast "Undo" button, or Ctrl/⌘+Z and Ctrl/⌘+Shift+Z), including deletes, bulk moves and imports.
- Open tabs stay in sync: a change in one tab shows up in the others.
- Half-typed work survives a closed tab: the quick-add box and an open editor with unsaved changes come back after a reload ("Restored your unsaved changes").
- **Backup**: download a JSON backup or a plain-text list, restore by merging or replacing (undoable), and restore any of the last 7 automatic daily snapshots. Unreadable saved data is set aside, never overwritten.

**Work that involves other people**
- Give a task an owner (`@Maria` in quick add, or the "Belongs to / waiting on" field). "Waiting on others" groups open items by person.
- For people who never open the app: "Copy follow-up" writes a ready-to-paste check-in message, "Email" opens it in your mail app, and any task or list can be copied as plain text or printed.

**Work that repeats, slips and piles up**
- Repeating tasks (daily, weekdays, weekly, every N days/weeks/months, yearly). Completing one keeps it in Done and schedules the next occurrence on the same rhythm, never in the past.
- Overdue tasks are grouped at the top with "Move all to today / tomorrow". Every task has a one-click reschedule menu (today, tomorrow, this weekend, next week, in a month, a picked date, no date).
- Views: All (grouped Overdue / Today / Tomorrow / Next 7 days / Later / No date), Today, Upcoming (by date), Waiting on others, Done. Search, tag and person filters live in the URL, so refresh and the back button keep them. "Today" stays correct if the tab is left open overnight.

**Fast entry**
- Quick add understands `Send invoice @Maria #work !high fri every week` and shows what it understood before you press Enter. Date and repeat words are only read at the end of the text, so "Plan Monday standup" keeps its title.
- "Details" opens the full editor (date, repeat, priority, owner, tags, notes).

**Keyboard and phone**
- Shortcuts: `n` new, `/` search, `j`/`k` move, `x` complete, `e` edit, `t` today, `s` snooze to tomorrow, `c` copy, Delete, `1`–`5` views, `?` help. Menus and dialogs work with arrows, Tab and Esc.
- On a phone the layout becomes one column with large touch targets, a scrolling view bar and full-screen editor. Dark mode follows the system.

---

## Assignment: INFO 153A/253A Extra Credit Exam
### A task manager worth keeping

**Date:** Friday, December 4, 2026 (Week 14 lab)
**Duration:** 50 minutes in class; Canvas submission by 11:30 PM
**Points:** 10 bonus points, all or nothing
**AI Tools:** ENCOURAGED. Use ChatGPT, Claude, Gemini, Copilot, anything.

---

Build a task manager that a busy person would actually keep using.

You have built one before in this course. This one has to be far better. We are not giving you a feature list. A basic add, complete and delete app will not pass, and neither will a merely good one.

Picture the person using it. They do not work alone: some of what they track belongs to other people, and some of those people will never open this app. Their work repeats, slips and piles up. They live on the keyboard some days and on their phone on others. They have lost work to a browser tab before and do not forgive it.

Think about what that person needs that they would never think to ask for. Decide what matters most, and build that well.

**Everything you ship must work.** A feature that is present and broken counts against you, so a short list done properly beats a long list done badly.

You pass if your app clears a quality bar we set before the exam. The bar is high on purpose: this is extra credit, and most submissions are not expected to clear it. We will publish the bar and the checklist behind it after grading.

## The only fixed rules

- React, in this starter (`npm install`, `npm run dev`). No backend: the app runs entirely in the browser.
- Use only the packages already in `package.json`.
- It must build with `npm run build` and open at `/`.
- Create your repo from this template, push your work, and submit the repo URL on bCourses by 11:30 PM. If the repo is private, add `kayashaolu` as a collaborator and make sure the invite is sent before you submit.
