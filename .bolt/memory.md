# Project memory

## Product intent & audience

- AcademyFlow: an academy/school attendance and call-management app.
- Core feature verified: Quick Roll Number Entry on the attendance page (large roll-number input, Enter-to-mark-present, green confirmation with student name + Undo, red errors for unknown/duplicate rolls, live Present/Absent/Not-Marked counts, lock-out after submission).
- Parent Calls page: operators manage phone-call jobs to parents; recently upgraded to class-wise management — All Classes filter or individual class selection, status counts scoped to selection (Pending/In Progress/Completed/No Answer), jobs grouped by class then section, class overview grid (total/pending/completed students, "Done" badge, click to select), finish-then-move flow (completion banner + "Move to next class" button), with search/status filters applied within selection. All data live from student/call-job records; statuses, notes, attempts, last-call time, and call actions unchanged.

## Brand personality & voice

- Not explicitly stated; inferred tone is functional/administrative (staff-facing workflow tool).

## Visual design & UX direction

- Stack: React + Vite.
- Quick Entry tab: large input, immediate feedback (green confirmation, red errors, live counts, post-submission lock-out).
- Parent Calls: dropdown class selector, status count cards, per-section cards with class headings, overview grid, completion banner/CTA, persistent search + status filters.

## Decisions, constraints & rationale

- Repository: https://github.com/rearahad238-stack/acadmy.flow.git (main). Git blocked in workspace; migration done via downloaded archive, copied with exact structure/lockfile; deps installed from lockfile.
- Build verified after Parent Calls rewrite: TypeScript check and production build pass. No other pages touched; no hardcoding of figures.
- App runs entirely on demo/sample data with demo login; Supabase dependency present but not wired, no env vars read.

## Open questions & assumptions

- Assumption: preview loads normally (build passes); operator should visually confirm the new class-wise Parent Calls flow.
- Natural next step for persistence: connect Supabase and add env vars/config.
- No backend/auth beyond demo login is active.