# Client Portal Deployment Setup

The Client Portal is prepared in the static site and Supabase project files. It does not process real customer data or payments until the setup below is complete. The public Supabase anon key is intended for browser use; the service role key, payment secrets, email API key, and invoice dispatch secret are server-only secrets.

## 1. Create Supabase Project

1. Create a Supabase project in a region appropriate for the business and customer data.
2. Apply `migrations/202611080001_client_desk.sql`, `migrations/202611090001_client_desk_team.sql`, `migrations/202611090002_customer_profile_deletion.sql`, `migrations/202611090003_reclaim_orphaned_profile_email.sql`, `migrations/202611100001_project_progress.sql`, `migrations/202611110001_team_communication_and_fair_assignment.sql`, `migrations/202611110002_staff_direct_messages.sql`, `migrations/202611110003_team_mentions_and_attachments.sql`, `migrations/202611110004_staff_analytics_and_payment_disputes.sql`, `migrations/202611120001_project_message_chat_features.sql`, `migrations/202612270001_site_announcements.sql`, `migrations/202612280001_student_course_environment.sql`, `migrations/202701012300_profile_access_and_user_profiles.sql`, `migrations/202701020001_team_communication_avatars.sql`, `migrations/202701020002_private_project_workflow_tasks.sql`, `migrations/202701030001_admin_approved_portal_memberships.sql`, `migrations/202701040001_staff_agreement_signatures.sql`, `migrations/202701040002_project_participant_avatars.sql`, and `migrations/202701050001_staff_documents_and_agreement_deadline.sql`, in timestamp order using the Supabase CLI or SQL editor. Review and test the migrations in a non-production project first.
3. Enable email-and-password sign-in and customer signups in Supabase Auth, configure email confirmation and Auth rate limits, and set the correct Site URL and allowed redirect URLs. Public registration may request Client or Student access, but does not assign a portal role or grant access. Admins approve each portal role separately from enabling the account.
4. Clients and students can create an account from **New to the portal? Create an Account** on the Client Portal sign-in page. The selected portal is only a request. They confirm their email if email confirmation is enabled, then sign in with their password. An Admin uses **Team Management → Account Access** to approve one or more portals and separately enable access. Until then, database policies block private portal data. Existing magic-link accounts need a password set before they can use password sign-in.
5. Create/invite the owner account through Supabase Auth, or register it through the Client Portal, then promote that account's profile in the Supabase SQL editor:

   ```sql
   update public.client_profiles
   set role = 'owner',
       portal_access = true
   where id = (
     select id from auth.users
     where lower(email) = lower('the-verified-owner-address@example.com')
   )
   returning id, email, role, portal_access;
   ```

   The database role is `owner`; the dashboard labels it **Admin**. The account must exist in `auth.users` so the profile trigger has created its `client_profiles` row. Verify the query returns exactly one row with `portal_access = true`. Admins sign in through the same form as customers; the profile role controls which dashboard they see. Never expose an owner-role control to customers.

   If Auth invitation fails with `client_profiles_email_key`, a profile row may remain after its Auth user was deleted. Check whether the matching profile's id still exists in `auth.users` before changing anything. When the old Auth user is absent, apply the following in the SQL editor, replacing the email with the exact address you are trying to invite. This anonymizes the orphaned profile but retains its project history; then invite the account again and promote its newly created profile.

   ```sql
   do $$
   declare
     old_profile public.client_profiles%rowtype;
     replacement_email text;
   begin
     select * into old_profile
     from public.client_profiles
     where email = 'the-verified-owner-address@example.com'
     for update;
     if not found then raise exception 'No profile found for that email.'; end if;
     if exists (select 1 from auth.users where id = old_profile.id) then
       raise exception 'This profile still has an Auth user; do not anonymize it.';
     end if;

     replacement_email := 'deleted+' || replace(old_profile.id::text, '-', '') || '@deleted.invalid';
     update public.client_profiles
     set email = replacement_email, display_name = 'Deleted customer', role = 'deleted', updated_at = now()
     where id = old_profile.id;
     update public.message_notification_jobs
     set recipient_email = replacement_email,
         status = case when status = 'sent' then 'sent' else 'failed' end,
         claimed_at = null, retry_at = null, last_error = null
     where recipient_email = old_profile.email;
   end;
   $$;
   ```

   The follow-up migration automatically anonymizes such orphaned rows during future Auth invitations. If the Auth user still exists, recover that account through Supabase Auth instead of anonymizing its profile.

6. The project progress migration seeds a standard workflow (Discovery through Post-launch Support) and its steps for existing and new projects. Project progress is calculated from completed steps. Admins can assign each step to a freelancer already on that project's team and set a due date. Admins and assigned freelancers update work status; customers can approve steps in review or request changes. Each change is recorded in the existing project activity feed and synced to open portal sessions through Supabase Realtime. Apply this migration before relying on the progress tracker. No demo customer or project is created in production.

7. Staff onboarding requires a signed agreement before Staff project, communication, and payment-query data is available. First create/invite the Auth account, approve the Staff portal, and enable portal access under **Team Management → Account Access**. Prepare either a separate **Employee** or **Independent Contractor** agreement with the legal particulars and counsel-approved client non-solicitation period. An authorized Admin electronically signs for the Employer when issuing it; the agreement then appears in Staff onboarding and **Documents**, with an in-portal action alert and Documents badge. The staff member must sign through their authenticated account using their matching full legal name within 10 days of issue. The database rejects late signatures and expires pending agreements; Staff data remains gated until an Admin issues a replacement and the staff member signs it. Expiration is a signature deadline only and does not automatically terminate employment. Both signatures, timestamps, and a SHA-256 document hash are stored with an immutable agreement snapshot. There is no email or browser/device push notification. Admins must obtain South African legal counsel’s review of the exact agreement and restraint period before issuing; the portal’s templates are drafts, not legal advice or a guarantee of enforceability. Assign the signed staff member to individual projects under each project’s **Project team** controls. Staff can then post client-visible status/next-step updates, messages, and project files; they cannot access invoices, quotes, payment settings, private notes, or unassigned projects. An account with multiple approved portals can switch from its account menu without signing out. Removing Staff approval removes project assignments and unassigns internal tasks. Admins can revoke access for any account; database policies immediately block protected data, and open sessions refresh membership and agreement changes through Supabase Realtime.

7a. The **Documents** page also has a private Staff records area for proof of bank account, identity, tax, and other important documents. It accepts JPG, PNG, WebP, or PDF files up to 10 MB in the private `staff-private-documents` bucket. Staff can upload and read only their own documents; Admin/Owner accounts can review Staff uploads; Clients and project teammates cannot access them. Upload access is available to an approved Staff account during agreement onboarding so the employee can submit records before signing. These files are not automatically deleted. Establish and follow a lawful retention/deletion schedule, minimize collection of financial and identity data, and communicate the handling policy before using this for real employee records.

8. The staff communication workspace has a shared group conversation and private one-to-one conversations. Row-level security lets active, signed staff read group messages and only the direct messages they sent or received; customers cannot access either staff channel. Apply `202611110002_staff_direct_messages.sql` to enable direct messages and the staff directory. `202701020001_team_communication_avatars.sql` enables staff directory photos; `202701040002_project_participant_avatars.sql` extends private photo access only to participants sharing an authorized project and provides the minimal identity data needed for project-message avatars. Users can always read their own profile photo; unrelated clients and non-participating staff cannot read each other’s photos.

9. Apply `202611110003_team_mentions_and_attachments.sql` to enable tagged group messages and private attachments. Only tagged teammates receive an in-portal notification; untagged group messages do not create notifications. Attachments are limited to JPG, PNG, WebP, or PDF files up to 10 MB and are removed after 30 days. Deploy `cleanup-team-message-attachments` and set a unique server-side secret in Supabase Functions:

   ```sh
   supabase functions deploy cleanup-team-message-attachments
   supabase secrets set TEAM_ATTACHMENT_CLEANUP_SECRET=<same-long-random-secret>
   ```

   Enable `pg_cron`, `pg_net`, and Vault if they are not already enabled. Store the same cleanup secret and the function URL in Vault; do not put either value in the website or source code. Replace the project URL below with the Supabase project URL:

   ```sql
   select vault.create_secret('<same-long-random-secret>', 'team_attachment_cleanup_secret');
   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/cleanup-team-message-attachments', 'team_attachment_cleanup_url');

   select cron.schedule(
     'team-message-attachment-cleanup',
     '0 * * * *',
     $$
       select net.http_post(
         url := (select decrypted_secret from vault.decrypted_secrets where name = 'team_attachment_cleanup_url'),
         headers := jsonb_build_object(
           'Content-Type', 'application/json',
           'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'team_attachment_cleanup_secret')
         ),
         body := '{}'::jsonb
       );
     $$
   );
   ```

   The portal hides attachments at their 30-day expiry. The hourly job then removes the stored file and its metadata. Verify the scheduled job in Supabase Cron and check its invocation history after the first run.

10. Admins can enable the **24-hour fair assignment fallback** from **Settings**. It is disabled by default. When enabled, an hourly Supabase Cron job assigns a client request that remains in **Request Received** for at least 24 hours and has no project team. It selects a freelancer with the fewest open project steps, then the freelancer assigned least recently, adds them to the project, and assigns the first unfinished step. Each automated assignment and setting change is recorded in the management audit log, and the assignment is visible in the project activity feed.

   The migration installs and schedules the job when `pg_cron` is available. If it reports that `pg_cron` is unavailable, enable that extension in the Supabase Dashboard, then schedule the job in the SQL Editor:

   ```sql
   select cron.schedule(
     'client-desk-stale-request-assignment',
     '0 * * * *',
     'select public.auto_assign_stale_client_requests()'
   );
   ```

   Do not enable the portal setting until the schedule exists. Staff selection currently considers workload, not skills or leave availability; keep assignment manual when a request requires specialist matching.

11. Apply `202611110004_staff_analytics_and_payment_disputes.sql` for the owner **Analytics & Reports** page, individual staff delivery metrics, and employee-submitted payment queries. Analytics use existing project steps, client profiles, quotes, and invoices; revenue is not attributed to staff because the portal does not track lead or sales ownership. Payment queries record an employee's claimed amount/reference and a management note, but do not calculate payroll or change pay.

12. Apply `202612270001_site_announcements.sql` before deploying the announcement UI. It seeds a portal-only welcome message and the currently featured Episode 07 promotion for both public and portal audiences. Public visitors also receive a skippable welcome dialog with theme choices; its five-day reminder is stored in browser storage and is not based on IP address. Owners can create, edit, schedule, pause, and expire announcements from **Announcements** in the Management Portal; audience can be public, signed-in portal, or both. Public site bubbles are one-way, show one announcement at a time, and remember dismissals per browser and announcement. Portal alerts use the existing notification panel. Public pages check for scheduled announcements every two minutes; open portal sessions receive Realtime changes and refresh scheduled announcements every two minutes. The migration applies audience-specific row-level security and adds the announcement table to `supabase_realtime` when that publication exists. There is no AI reply, email blast, or browser push notification.
13. Student accounts can use the **Network Explorer** in the Student Portal to follow sample HTTP, HTTPS, DNS, TCP, UDP, DHCP, ARP, and ICMP exchanges by OSI layer, event, and packet-flow row. The **Learning Course** provides 36 original study chapters mapped across the five N10-009 exam domains, with search, domain filters, explanations, checkpoints, and browser-local chapter progress. **Study Resources** has a separate search for its reference sections, and knowledge-check answers link back to related chapters. These learning features are bundled with the static frontend; chapter progress is stored in the student's browser and is not synced to Supabase. Explorer exchanges are illustrative lesson scenarios only: they do not capture traffic or send packets from the student's device. No additional backend deployment is required for these study features. The content is not affiliated with or endorsed by CompTIA; confirm exam version, objectives, and weights against [CompTIA's official Network+ page](https://www.comptia.org/en-us/certifications/network/).
14. Apply `202701012300_profile_access_and_user_profiles.sql` to enable portal access controls and self-service profiles. Users can edit their name, short bio, and photo on **Profile**; photos are private, limited to JPEG/PNG/WebP and 5 MB, and shown as a circular crop in the site navigation. The first owner account created after applying the migration must be promoted and explicitly enabled with the SQL in step 5 before it can manage other accounts. Configure the `client-profile-photos` private Storage bucket and `client_profiles` Realtime publication through the migration; do not make the photo bucket public.

15. Apply `202701020002_private_project_workflow_tasks.sql` to enable private, project-linked internal tasks. Owners can create tasks from **Calendar**, assign them to active staff already on the project team, set a due date, and update assignments or deadlines later. Owners and the assigned freelancer can read internal task details; customers continue to see only the existing client-facing milestones and project status. Calendar workload counts and in-portal overdue/due-today reminders are derived when the portal loads; they are not email, push, or scheduled notifications.

16. Apply `202701030001_admin_approved_portal_memberships.sql` after all prior migrations. It creates Admin-managed Client, Staff, and Student portal memberships, seeds only the existing enabled profile role for accounts that already have access, and leaves pending accounts without approved memberships. Admins must approve at least one role before enabling access. Users can switch among their approved portals from the account menu without signing out; direct API access is also limited by role membership and the selected portal. Signup portal selection is stored only as a request for the Admin. The migration adds the membership table to `supabase_realtime` when available and gates protected database and Storage access. Existing owner accounts remain separate and are never assignable through signup or the membership RPC.

17. Apply `202701050001_staff_documents_and_agreement_deadline.sql` after the agreement and portal membership migrations. It sets each agreement's signature deadline to 10 days after issue, rejects a signature after that deadline at the database layer, and expires overdue pending agreements when the Staff member or an Admin loads the portal. The deadline is enforced independently of the page timer; no scheduled job is required. The migration creates the private Staff document bucket and row-level access policies. Test the deadline boundary, replacement flow, pending Staff upload, Admin review, and denial of another Staff member's files in a non-production Supabase project.

Saving a project status or next step automatically adds a dated event to the project timeline. Progress-step updates sync to open portal sessions; other changes appear when the Client Portal is opened or refreshed. These progress changes do not send a separate email or require a message.

Customers can request account deletion from the **Delete my Client Portal account** section in their dashboard by re-entering their current password. The server removes the Auth login and anonymizes the profile. Project history, messages, shared files, quotes, and invoices are retained without the customer's name or email. If Auth removal fails after anonymization, portal access stays disabled and the customer can sign in to retry or contact FixerCtrl. The account deletion Edge Function must be deployed for this action to work.

## 2. Configure Public Site Settings

Set `supabaseUrl` and the public `supabaseAnonKey` in `client-desk-config.js`. This file is deployed publicly. The anon key is safe to expose only because the migration enables Row Level Security and grants restricted operations; do not put a service role key here.

The site Content Security Policy permits Supabase connections and the Supabase JS CDN. The SDK URL is pinned to a version and integrity hash in the portal script; update both only after verifying the package release and recomputing SRI. Keep the allowed origins narrow. Set `PORTAL_ALLOWED_ORIGINS` to the exact production origin and any local preview origin, without wildcards, for example `https://splendid905.github.io,http://localhost:4173`.

## 3. Deploy Edge Functions

Deploy the functions from the repository root using the Supabase CLI. `create-payment` and `delete-client-profile` require a signed-in user. `payment-webhook` and `dispatch-invoices` are configured without gateway JWT verification because they perform their own provider-signature or secret-token validation.

Required server secrets:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `PORTAL_SITE_URL` (the site base path, such as `https://splendid905.github.io/fix`)
- `PORTAL_ALLOWED_ORIGINS`
- `RESEND_API_KEY`
- `EMAIL_FROM` (a sender on a verified domain)
- `INVOICE_DISPATCH_SECRET` (a unique random secret, used only by the scheduler)
- `TEAM_ATTACHMENT_CLEANUP_SECRET` (the same unique random secret stored in Vault for the hourly attachment cleanup job)

Set these through Supabase's protected function-secret configuration or an approved secret manager. Do not commit them, place them in GitHub Pages configuration, or paste them into chat.

## 4. Configure Scheduled Email

The `dispatch-invoices` function claims due jobs and sends invoice and message-notification emails. Configure a trusted scheduler, such as Supabase Cron with an HTTP invocation, to POST to:

`https://<project-ref>.supabase.co/functions/v1/dispatch-invoices`

Run it every 5 to 15 minutes. Send this header using the protected scheduler secret:

`Authorization: Bearer <INVOICE_DISPATCH_SECRET>`

The function only claims invoices that have been accepted, are scheduled/sent/overdue, and have reached `email_send_at`. Jobs are claimed with database locks, retried with backoff, and capped at five attempts. Monitor failed jobs and email-provider delivery events; the dashboard must not describe a queued email as delivered.

Invoice email contains the invoice number, amount, due date, and an authenticated Client Portal link. It does not attach a PDF in this first release. Customers see the full quote, invoice schedule, status, and payment options after signing in.

## 5. Configure Payment Providers

Keep the provider rows disabled until the matching credentials and webhooks have been tested. Enable multiple providers only when each one has a working server configuration.

### PayFast

Configure the PayFast integration values in Supabase Function secrets:

- `PAYFAST_MERCHANT_ID`
- `PAYFAST_MERCHANT_KEY` (PayFast requires this value in its hosted-checkout form; it is returned to the browser as a provider form field and must not be reused as an authentication secret)
- `PAYFAST_PASSPHRASE` (if enabled on the merchant account; this remains server-only and is used only to calculate the signature)
- `PAYFAST_SANDBOX` (`true` for sandbox; omit or set `false` for production)

The hosted checkout form is generated server-side and includes a signature. The payment notification is sent to `payment-webhook?provider=payfast`, validated directly with PayFast, and checked against the exact invoice amount and currency before the database marks it paid. Test both successful, cancelled, and invalid notifications in sandbox before enabling production.

### Stripe

Configure `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` as server-only secrets. Register `https://<project-ref>.supabase.co/functions/v1/payment-webhook?provider=stripe` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, and `checkout.session.expired`. The endpoint validates the timestamped Stripe signature and checks the attempt, amount, currency, and paid state; sessions expire after 45 minutes. Test successful checkout, cancellation, expiry, duplicate webhook delivery, and failed/async payment cases before enabling the provider.

### Manual EFT

Enable EFT only after adding the correct public transfer instructions in the Admin dashboard. Customers should see the invoice reference and instructions. FixerCtrl must verify receipt in the bank account before using the admin-only reconciliation action. Never ask a customer to provide card details or banking passwords.

Payment success/cancel redirects are informational only. The verified server webhook is the source of truth. No progress status change triggers a charge; every quote total and milestone schedule must be explicitly accepted.

## 6. Production Readiness Checks

Before using this with real customers:

- Confirm the Terms and privacy page is no longer a draft and has complete operator disclosures and reviewed payment, cancellation, refund, tax, and privacy terms.
- Verify that customer A cannot read customer B's profiles, project rows, messages, invoices, checklist, or files by calling the Supabase API directly.
- Verify that only the admin can see internal notes, internal checklist items, internal attachments, and billing controls; a freelancer can see only assigned projects and non-internal files/messages.
- Test account deletion with no projects and with a full project, quote, invoice, message, and file history. Verify login removal, anonymized retained records, blocked access through an existing session, and no further notifications to the old email.
- Test signed file links expire and unsupported/oversized files are rejected.
- Confirm staff can tag another staff member in the group channel, only that teammate receives a mention notification, and private attachments are readable only by conversation participants.
- Verify anonymous visitors can read only active public/both announcements, customers and freelancers can read only active portal/both announcements, and only owners can create or change records. Test scheduled start/expiry, pausing, internal and HTTPS destinations, public bubble dismissal, and portal alerts for each role.
- Verify expired team attachments disappear from the portal at 30 days and are removed from Supabase Storage by the hourly cleanup job.
- Verify new client/student accounts stay pending, an admin can grant and revoke their access, a revoked existing session loses access to protected portal data, and the user can still read their own access status and sign out. Verify profile edits and private photo uploads, including cross-user Storage denial and file type/size rejection.
- Verify Staff agreements show an in-portal onboarding alert and Documents badge, expire exactly 10 days after issue, reject late signatures, and keep Staff workspace data blocked until reissue and signature. Verify approved unsigned Staff can upload their own onboarding documents, Admin/Owner can read them, Clients and other Staff cannot, and unsupported/oversized files are rejected. Set and test the document retention/deletion schedule before storing real identity or banking records.
- Verify one identity can hold multiple Admin-approved portal roles and switch without signing out; reject unapproved or owner roles in the switch RPC. Verify a Client-only member cannot read Student course data, a Student-only member cannot access owned project records or call Client-only project RPCs, and removing a role blocks that portal's existing data and removes staff assignments as expected.
- Verify staff with no current signed agreement cannot read project, team communication, or payment-query data or call Staff-only functions, even by direct API requests. Verify only the account holder can sign their own current agreement, an Admin must sign for the Employer, snapshots and hashes cannot be changed through client access, issuing a replacement immediately pauses Staff data access, and signing the replacement restores access. Have South African counsel review both agreement types, classification, privacy terms, intellectual-property allocation, and the narrowly scoped client non-solicitation language for the actual business before production use.
- Confirm each freelancer can read and submit only their own payment queries, management can review all queries, and every submission and review appears in the management audit log.
- Test quote acceptance is customer-owned, unexpired, and bound to a milestone schedule whose sum exactly matches the quote total.
- Test a payment callback with a wrong amount/currency, invalid signature, duplicate event, and unknown invoice. All must leave the invoice unpaid.
- Test the scheduler's wrong-token response, retries, duplicate invocations, and delayed invoice send time.
- Verify the production build includes `client-desk.css`, `client-desk.js`, `client-desk-config.js`, and `assets/`.
- Use sandbox/test merchant accounts until these checks pass. The local static preview cannot validate real provider webhooks, auth email delivery, cron scheduling, or RLS isolation.
- The original Client Portal migration was syntax-applied and basic customer/owner role-isolation checks were run in a temporary PostgreSQL 16 instance with mocked Supabase schemas. Mocked PostgreSQL checks do not verify Supabase Auth, Storage, Edge gateway, or provider behavior; validate new migrations and role boundaries in a real non-production Supabase project before launch.

The implementation is a deployment foundation, not a claim that the system is secure by all means or legally ready. The staff agreements are operational templates, not legal advice; do not issue them until a South African legal practitioner has reviewed and approved the exact terms for the actual employer, role, worker classification, and client relationships. Security requires correct account configuration, ongoing monitoring, testing, backups, and timely updates.
