# Project memory

## Product intent & audience

- AcademyFlow: an academy/school attendance and call-management app, staff-facing (trackers, operators, admins).
- Quick Roll Number Entry on attendance page: large roll input, Enter-to-mark-present, green confirmation + Undo, red errors for unknown/duplicate rolls, live Present/Absent/Not-Marked counts, post-submission lock-out.
- Parent Calls page: class-wise call-job management — All Classes filter or class selection, status counts scoped to selection (Pending/In Progress/Completed/No Answer), jobs grouped by class/section, class overview grid with "Done" badge, finish-then-move flow, search/status filters. All from live student/call-job records.

## Brand personality & voice

- Functional/administrative tone; workflow tool for staff.

## Visual design & UX direction

- Stack: React + Vite (frontend unchanged in recent work; runs on demo data).
- Immediate-feedback patterns: green confirmations, red errors, live counts, completion banners with next-step CTA.

## Decisions, constraints & rationale

- Repo: https://github.com/rearahad238-stack/acadmy.flow.git (main). Git blocked in workspace; migration via downloaded archive, exact structure/lockfile preserved.
- Backend architecture added: D1 database + Cloudflare Worker API. 10-table schema preserved; new migration `migrations/0002_fixes.sql` adds an 11th append-only `audit_events` table (actor, role, before/after details; no update/delete paths).
- Call jobs snapshot student name, class, section, parent name/phone at creation so later edits don't distort history.
- Re-verifying an absent student restores cancelled jobs to pending (attempts reset) instead of failing uniqueness; live jobs untouched. Verified-absent on INSERT handled via Worker (idempotent create/restore); trigger handles UPDATE away from verified-absent.
- DB-level guards: attendance DELETE blocked after session submission; session submission rejected unless present+absent+unmarked equals roster count.
- Worker auth: login route with PBKDF2 (100k iterations, per-user salt, constant-time compare), signed 12-hour tokens, identical errors for unknown email/wrong password.
- Write routes (students CRUD, attendance marks, session submit, verifications, call jobs/notes, settings) with validation + audit writes; role enforcement with role re-read from DB per request (deactivation takes effect immediately); students delete/settings admin-only.
- CORS locked to exact `FRONTEND_ORIGIN` secret (was wildcard). Secrets needed: `AUTH_TOKEN_SECRET`, `FRONTEND_ORIGIN`.
- Supabase dependency present in frontend but unused; demo login only, no env vars read in frontend.
- Build/type checks pass for Worker and frontend; nothing executed or deployed per instruction.

## Open questions & assumptions

- Pending deployment steps (user action): apply `0002_fixes.sql` to D1, set `AUTH_TOKEN_SECRET` and `FRONTEND_ORIGIN`, deploy Worker.
- Frontend still runs on demo data; wiring frontend to the Worker API is the natural next step, plus Supabase→D1/auth cutover.
- Assumption: operator should visually verify class-wise Parent Calls flow in preview.