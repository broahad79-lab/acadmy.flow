# Project memory

## Product intent & audience

- AcademyFlow: an academy/school attendance management app.
- Core feature verified: Quick Roll Number Entry on the attendance page (large roll-number input, Enter-to-mark-present, green confirmation with student name + Undo, red errors for unknown/duplicate rolls, live Present/Absent/Not-Marked counts, lock-out after submission).
- Current task scope: migration and verification only — no code changes, no redesign, no new features.

## Brand personality & voice

- Not explicitly stated; inferred product tone is functional/administrative (attendance workflow tool).

## Visual design & UX direction

- Stack: React + Vite.
- Attendance page includes a dedicated Quick Entry tab with large input and immediate visual feedback (green confirmation, red errors, live counts, post-submission lock-out).
- No design changes are in scope for this project phase.

## Decisions, constraints & rationale

- Repository source: https://github.com/rearahad238-stack/acadmy.flow.git (main branch).
- Git commands blocked in workspace; migration performed via downloaded repository archive instead of `git clone`, then copied into project directory preserving exact folder structure and lockfile.
- Dependencies installed from existing lockfile (no starter template).
- No code modifications during cloning or verification.
- Build result: TypeScript check passes; production build passes (~1584 modules).
- Environment variables: none required. App runs entirely on demo/sample data, including a demo login. Supabase client library is listed as a dependency but not wired into code yet; no env vars are read.

## Open questions & assumptions

- Assumption: preview will load normally because build passes and platform reports no errors (dev server couldn't be launched directly from sandbox terminal).
- Natural next step if real persistence is desired: connect Supabase (currently unused) and add required environment variables/configuration.
- No backend/auth integration beyond demo login is currently active.