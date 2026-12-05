# Project memory

## Product intent & audience

- AcademyFlow: an academy/school attendance and call-management app, staff-facing (trackers, operators, admins).
- Quick Roll Number Entry on attendance page: large roll input, Enter-to-mark-present, green confirmation + Undo, red errors for unknown/duplicate rolls, live Present/Absent/Not-Marked counts, post-submission lock-out.
- Parent Calls page: class-wise call-job management — All Classes filter or class selection, status counts scoped to selection (Pending/In Progress/Completed/No Answer), jobs grouped by class/section, class overview grid with "Done" badge, finish-then-move flow, search/status filters.

## Brand personality & voice

- Functional/administrative tone; workflow tool for staff.

## Visual design & UX direction

- Stack: React + Vite frontend, currently on demo data.
- Immediate-feedback patterns: green confirmations, red errors, live counts, completion banners with next-step CTA.

## Decisions, constraints & rationale

- Repo: https://github.com/rearahad238-stack/acadmy.flow.git (main). Git blocked in workspace; migration via downloaded archive, exact structure/lockfile preserved.
- Backend: D1 database + Cloudflare Worker API. 11 tables (10 base + `audit_events` via `0002_fixes.sql`) + `0003` migrations for auth/throttle/audit fixes.
- Call jobs snapshot student name, class, section, parent name/phone at creation so later edits don't distort history.
- Re-verifying an absent student restores cancelled jobs to pending (attempts reset); live jobs untouched. Verified-absent on INSERT via Worker (idempotent create/restore); trigger handles UPDATE away from verified-absent.
- Auth: PBKDF2 (100k iters, per-user salt, constant-time compare), signed 12-hour tokens, identical errors for unknown email/wrong password. Role re-read from DB per request; students delete/settings admin-only.
- Staff password provisioning/reset: admin-only routes, same PBKDF2 hashing, min 10 chars with letters+digits, hashes never returned.
- Login rate limiting: `login_throttle` table — 5 failed attempts → 15-min lock, 429 error, auto-expiry, reset on success.
- setMarks: single DB transaction per request; returns 409 if session locked concurrently.
- Attendance totals enforced by DB triggers: present/absent counts must match real attendance rows for date/class/section; unmarked = roster − marked. Supersedes earlier note that row-level reconciliation wasn't enforced.
- Audit entity types corrected for staff/settings/auth events; login, settings, student CRUD no longer mislabelled as call jobs (existing rows migrated).
- CORS locked to exact `FRONTEND_ORIGIN` secret. Secrets needed: `AUTH_TOKEN_SECRET`, `FRONTEND_ORIGIN`.
- Known limitation: password reset doesn't revoke existing tokens until 12-hr expiry (token-version revocation deferred).
- Supabase dependency present in frontend but unused.

## Open questions & assumptions

- Pending user actions: seed staff passwords, apply migrations `0002_fixes.sql` + `0003`, set `AUTH_TOKEN_SECRET`/`FRONTEND_ORIGIN`, deploy Worker. Optional: token-version field for immediate revocation after password reset.
- Frontend still on demo data; wiring to Worker API is next step, with a snake_case→camelCase mapping layer.
- Assumption: operator should visually verify class-wise Parent Calls flow in preview.