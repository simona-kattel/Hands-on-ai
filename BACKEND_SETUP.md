# Hands On AI Phase 1 backend setup

The existing application is Next.js 12.1.5 with the Pages Router. The backend is integrated into `src/pages/api`; the current landing page, course page, and contact form layout are preserved.

## 1. Configure Supabase

Create a Supabase project and copy `.env.example` to `.env.local`. Set:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or current `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
- `SUPABASE_SERVICE_ROLE_KEY` (or current server-only `SUPABASE_SECRET_KEY`)

Never prefix a secret key with `NEXT_PUBLIC_`. `.env.local` is ignored by Git.
`NEXT_PUBLIC_SUPABASE_URL` must be the project origin (for example, `https://YOUR_PROJECT_REF.supabase.co`), without `/rest/v1`. The client helper trims a trailing `/rest/v1` if it is present.

Apply the migration from the repository root with Supabase CLI:

```sh
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

The migration seeds only the 1-Day and 3-Day courses and creates private storage buckets. Review the SQL before applying it to an existing database. No migration is applied automatically by this repository.

## 2. Bootstrap the first SUPER_ADMIN

1. Register a normal user through Supabase Auth or the server registration endpoint and confirm the email.
2. Set a one-time, high-entropy `SUPER_ADMIN_BOOTSTRAP_TOKEN` on the server environment.
3. POST `{ "email": "confirmed-admin@example.com" }` to `/api/admin/bootstrap-super-admin` with `Authorization: Bearer <token>`.
4. Remove `SUPER_ADMIN_BOOTSTRAP_TOKEN` from the environment immediately afterward.

The bootstrap route refuses to create a second initial administrator. Thereafter, only a SUPER_ADMIN may manage role rows through trusted administration.

## 3. Authentication endpoints

- `POST /api/auth/register` — `{ name, email, password }`; creates only a STUDENT.
- `POST /api/auth/login` — `{ email, password }`.
- `POST /api/auth/logout`.
- `GET /api/auth/me`.
- `POST /api/auth/password-reset` — `{ email }`; configure the redirect allow-list in Supabase and optionally `PASSWORD_RESET_REDIRECT_URL`.
- `POST /api/auth/update-password` — `{ password }`, using the reset session.

Set `EMAIL_CONFIRMATION_REDIRECT_URL` to an allowed site URL in Supabase Auth settings to control where registration confirmation links return.

Sessions use Supabase Auth cookies. The current API handlers set secure, HTTP-only, same-site cookies in production.

## 4. Website forms and email

The existing contact form now persists booking requests and questions in Supabase and records admin notifications. Feedback persists in Supabase; the homepage reads only resolved public feedback from `/api/feedback/public`.

Booking requests and questions are saved in Supabase and notify `handsonainp@gmail.com` through the server-side Resend API. Configure `RESEND_API_KEY` and a verified `RESEND_FROM_EMAIL` in the server environment. Email requests use Resend idempotency keys so retrying the same form request does not send a second alert. Without those two settings the submission is still saved, and the API and form explicitly report that email delivery is not configured; they do not claim it was sent. Keep both values server-only.

## 5. Admin and storage APIs

Admin endpoints require an ADMIN or SUPER_ADMIN session. They cover records/analytics, notification updates, protected course/module/page editing, signed downloads, and authorized note review. Sensitive note review is written to `admin_audit_log`.

Table privileges are granted by role and combined with RLS ownership/admin policies. Correct-answer and explanation columns are never granted to authenticated PostgREST clients; scoring uses the server-only service-role client after API handlers validate the cookie session, role, and record ownership. The SUPER_ADMIN-only `/api/admin/roles` endpoint lists and assigns/removes administrator roles. Student submission upload URLs are issued by `/api/admin/storage/upload-url` only after membership is checked; `groupId` is required for the `student-submissions` bucket.

For storage uploads, request a signed upload token from `POST /api/admin/storage/upload-url`, then upload with the Supabase Storage client. Upload URL requests restrict MIME types and size; policies restrict paths and operations. Signed download URLs expire after 60 seconds.

Certificate PDFs use the existing `public/images/certificate.png` as the template. The student must own a completed enrollment and have a passing final assessment of at least 60%. The authenticated profile supplies the printed name.

## 6. Phase 1 APIs

- Courses: `GET /api/courses`, `GET /api/courses/:courseId` (requires enrollment).
- Enrollments: `GET|POST /api/enrollments`.
- Progress: `GET|POST /api/progress`.
- Notes: `GET|POST /api/notes`; admins review via `GET /api/admin/notes/:noteId`.
- Groups: `GET|POST /api/groups`, `POST /api/groups/members`, `GET|POST /api/groups/submissions`.
- Assessment: `GET|POST|PUT /api/assessments/:courseId`; the server calculates scores and keeps answer keys out of retrieval responses.
- Certificates: `POST|GET /api/certificates/:enrollmentId`.
- Public forms: `POST /api/contact-request`, `POST /api/feedback`.
- Admin records and analytics: `GET /api/admin?resource=...`, `PATCH /api/admin?resource=...`.
- Course management: protected `GET|POST|PUT /api/admin/courses`; protected module/page upsert and ordering at `/api/admin/courses/modules?kind=module|page`.

## 7. Checks and limits

Run `npm run lint`, `npx tsc --noEmit`, and `npm run build`. This project uses TypeScript 4.6, so Zod is pinned to the 3.x line.

### Live setup completed

The migrations `202612020001_phase1_backend.sql` and `202612020002_scoped_rls_grants.sql` were applied to the linked `hands on ai` Supabase project. The remote catalog was checked for all 20 tables, five enums, RLS policies, helper/trigger functions, three private buckets, realtime publication membership, and the two course seed rows. The server SDK and `GET /api/courses` returned the 1-Day and 3-Day courses.

`supabase db lint --linked --schema public --fail-on error` passed. Including the pre-existing Supabase `storage` schema reports dynamic-SQL analyzer errors in built-in `storage.list_objects_with_delimiter` and `storage.search`; no project migration functions were flagged.

No Auth users exist in the project yet, so two-account isolation tests and signed-in student/admin flows remain untested. Valid public form submissions, registration emails, and admin notifications were not generated during verification. Create and confirm the intended administrator account, set a one-time bootstrap token, call the endpoint in section 2, and remove the token. Do not send valid public forms as test data in production.
