# FixerCtrl website

This repository contains the FixerCtrl public website, built as a static HTML page with its images in `assets/`. It also contains a Client Portal frontend and Supabase backend for private project tracking, stage/step progress, a role-aware recent-updates feed, an optional staff project board alongside the default filtered list, staff-managed site announcements, Staff agreements with a 10-day in-portal signing window, private Staff onboarding documents, scheduled invoice emails, and hosted payments.
The site defaults to dark mode and supports a saved light-mode preference. First-time visitors can choose a theme in a skippable welcome panel that returns after five days using browser storage, not IP-based tracking. It uses X's blue accent and includes a pointer-reactive blue halftone ripple for mouse and touch input; it is disabled when reduced motion is preferred.

## Publish with GitHub Pages

1. In the repository settings, open **Pages** and set the build and deployment source to **GitHub Actions**.
2. Push changes to the `main` branch, or run **Deploy site to GitHub Pages** from the Actions tab.
3. After the workflow succeeds, visit the Pages URL shown in the deployment environment. For this repository, the default URL is `https://splendid905.github.io/fix/`.

The workflow publishes `fixerctrl-site.html` as the site homepage (`index.html`) and includes the files in `assets/` plus the Client Portal frontend files. The public marketing site remains static, with published announcements loaded from Supabase. The Client Portal requires a configured Supabase project and deployed Edge Functions before customers can sign in or submit private requests; apply the ordered database migrations in [supabase/SETUP.md](supabase/SETUP.md) to enable its progress tracker and announcement publishing. Payment and invoice email functions also require external providers and secrets.

See [CLIENT-DESK-PLAN.md](CLIENT-DESK-PLAN.md) for the feature intent and current prices, and [supabase/SETUP.md](supabase/SETUP.md) for backend, Staff agreement, email, scheduled invoice, payment provider, and production security setup. Staff agreement templates require review by South African legal counsel before issue; do not treat them as legal advice or approved legal documents. Do not enable live customer payments until the production readiness checks in that guide pass.

## Add study content

- Shared design tokens (including the spacing scale) are in `assets/css/design-tokens.css`; portal learning styles should use these tokens instead of fixed radii or spacing values.
- Study chapter JSON belongs in `data/chapters/<chapter-id>.json`.
- Chapter question banks belong in `data/questions/<chapter-id>.json`; each bank should contain at least 20 original questions.
- Protocol lessons belong in `data/protocols/<protocol-id>.json`.
- JSON schemas are in `data/schemas/`.
- `assets/js/quiz-engine.js` shuffles questions and options, marks answers locally, and stores attempt history in browser localStorage. Practice marking is not official graded marking.
