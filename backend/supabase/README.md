# School portal database setup

The API expects the existing `public.profiles` table used by `/api/auth/login` to contain `email`, `role`, `title`, and `can_login`. Apply `schema.sql` to the Supabase project before using the academic and finance endpoints.

## Configure environment

Set these values in `backend/.env`:

```env
PORT=5300
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVER_ONLY_SERVICE_ROLE_KEY
```

Set the public values in `client/.env.local` for Supabase Realtime:

```env
VITE_API_URL=http://localhost:5300/api
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```

Never put `SUPABASE_SERVICE_ROLE_KEY` in the client environment or commit a real `.env` file. The backend verifies each bearer token, checks the role and teaching allocation, then uses the server-only key for authorized database operations.

## School records to configure

1. Create rows in `classes` and `subjects`.
2. Add active student rows in `students`, linking `auth_user_id` to the student's Supabase Auth user and setting `class_id` and guardian contact details.
3. Add `teacher_assignments` rows using the teacher's exact `profiles.email`, class, subject, and `active = true`.
4. Add Supabase Auth users and matching `profiles` records for every portal account. Supported school roles include `admin`, `student`, `parent`/`guardian`, `teacher`, `examination_officer`, `finance`/`finance_officer`, and `librarian`.
5. Create an exam in the Examination Officer portal and choose its required teacher allocations. Teachers then load marksheets from their assigned exam rows.

The SQL creates the private `homework-files` bucket and adds `fee_accounts` to the `supabase_realtime` publication. Confirm database changes are enabled for that table in the Supabase Realtime settings.

The same migration creates `school_site_content` and `school_site_photos`. After applying it, sign in as an admin, open the Admin dashboard's **Website** tab, and save the homepage content, subjects, activities, contact details, and map search. Upload JPG, PNG, or WebP school photos with captions and alt text. The public homepage reads this content from `/api/public/site`; images are delivered with expiring signed URLs from the private `school-site-media` bucket. A valid backend `SUPABASE_SERVICE_ROLE_KEY` is required for server-side media signing and uploads.

School updates are published from Admin > Communications and appear in the public noticeboard as well as student/family views. Student-family messages are private per student and are visible only to the linked family and authorized school staff.

## Data safeguards

- Teachers can post homework or marks only for active class/subject allocations.
- Marksheets are generated from active student registrations; the API rejects students outside the selected class.
- Exam processing checks every active student against every required class-subject row and refuses incomplete exams.
- Students and guardians can read exam marks only after the Examination Officer releases results.
- Fee payment recording runs in one database function, rejects overpayments, creates a receipt number, updates the fee balance, and emits the balance change for Realtime.

Portal writes and reads require this schema and populated school records; they do not fall back to seeded demo data for the academic and finance workflows.
