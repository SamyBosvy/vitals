<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules (Vitals)

- Two workspaces, fixed ids in `src/lib/constants.ts`: the real one and the demo. Every data table carries `workspace_id`; RLS lets anonymous visitors read demo rows only and lets nobody write them. Why: the public demo must be enforced by the database, not the UI.
- Routes live under `src/routes/$mode/` where mode is `demo` or `app`; the layout is `ssr: false` and gates `app` on the session. Why: one set of screens serves both workspaces.
- Scores, alerts, expansion candidates and retention are pure functions in `src/lib/health.ts`, assembled by `src/lib/derive.ts`; the app and the daily score job both call them. Never duplicate these rules in SQL or components. Why: one source of truth, covered by `src/test/rules.test.ts`.
- Reads use the browser client under RLS (`src/lib/data.ts`). Server functions exist only for work that needs secrets or admin rights: access management, AI drafts, score snapshots.
- The owner role comes only from the `OWNER_EMAIL` secret, checked in `prepareSetup` (`src/lib/access.functions.ts`); invites grant `csm` or `viewer` only. `allowed_emails` is written by server code only, and the `auth.users` trigger refuses emails that are not listed.
- Writes go through `useWorkspace().guard()` and `.save()`, which show the demo/view-only toast and a failure toast on any error. Never report success without checking `{ error }`.
- UI copy is written inline as `t("English", "Français")`; every new string needs both. Stored demo dates are relative to `workspaces.demo_anchor` and shifted on load.
- Dialogs use `src/components/Modal.tsx` (scrolling body, pinned footer). Why: the main button must stay visible on every phone.
- The offline worker is registered only by `src/lib/pwa.ts`, never in previews or dev. Fonts are self-hosted; add no third-party scripts or trackers.
- AI is limited to `draftOutreach` (`src/lib/draft.functions.ts`) and `accountBrief` (`src/lib/brief.functions.ts`); both load their facts from the database under the user's access rules and never write. The account brief is written from the data by rules first (`AccountBrief.tsx`); "Rewrite with AI" works in the real workspace only, and each line ends with a source tag that opens the matching tab.
- Value review (`src/lib/value.ts`, `src/components/ValueTab.tsx`) is computed only from account data; missing data shows "Not enough data". The merchant view and PDF use the merchant's language (`makeT`/`makeFormat`) and never show revenue, health or alerts.
- `signal_history` is written only by the `signals_history` trigger: update `signals` and the history follows. Never write to it from the app.
- The task titled "Prepare value review" links to the account's Value tab; marking the review prepared sets `accounts.value_review_on` and ticks that task.
- `/about` is the public product page; its "Take the tour" button and the demo banner start a 5-step tour (`src/components/Tour.tsx`) whose step lives in sessionStorage, so it survives page changes in the demo only.
- The account Timeline (`src/lib/timeline.ts`) is assembled from existing rows (activities, alert states, playbook runs, outcomes, products, goals, score history); it adds no table. A score drop entry is one per episode of a 10+ point fall over 14 days.
- "What would make this green?" uses `pathToGreen` in `health.ts`, which recomputes the full score with drivers skipped, so component caps stay exact. Never add up driver points to predict a score.
- Renewal forecast (`src/lib/forecast.ts`): commit = green, at risk = amber + red, expected = revenue × `RENEW_CHANCE` by band, upside = the first expansion estimate. The chances are shown in a tooltip; change them only there.
- Call prep (`/$mode/prep/$id`) is the phone-first screen before a merchant call; its talking points come from `talkingPoints` in `src/lib/prep.ts` (money and relationship risks first, max 3).
- Ctrl/Cmd+K opens `SearchPalette` (accounts, contacts, pages). Contacts are fetched only when the palette opens.
- Tasks without a playbook have `run_id = null` ("Other tasks"). Cancelling a playbook sets `playbook_runs.status = 'cancelled'` and deletes only its open tasks; finished tasks stay as history. Only the CS Lead reassigns task owners.
- Accounts list filters and sorting live in `src/lib/accountFilter.ts`. Saved views are kept in the browser (localStorage, per workspace); the built-in views are code. Searching matches merchant names and contacts (name, role, email).
- Account notes are activities with type "note" (body in `summary`, up to 2000 chars, author and date from the row); rules in `src/lib/notes.ts`. Only the author or the CS Lead can edit or delete a note. `accounts.notes` is kept as the single "Pinned summary".
- Retention breakdowns (Dashboards) live in `src/lib/retentionBreakdown.ts` and use the same period as the Revenue retention card. CSM = the account's current owner. Tenure = contract start to renewal date. Groups under 3 renewals are flagged as small samples.
- Win-back (`/$mode/winback`, rules in `src/lib/winback.ts`): churned accounts, ready from 3 to 18 months after churn; "Went out of business" and "Acquired" are never targeted. The Win-back playbook is a `playbook_templates` row with key `win_back` (seeded as data in both workspaces). The `win_back` draft situation is only offered for churned accounts, and only churned accounts lose the other situations.
- Workload balancing (`/$mode/workload`, rules in `src/lib/workload.ts`): load points per account are set in `LOAD`. Suggestions never move accounts renewing within 90 days, in a running playbook, or with open alerts. Only the CS Lead can apply moves; open tasks owned by the previous owner can move with the account.
- Today's summary line (`src/lib/todaySummary.ts`): "at-risk renewals" means amber or red accounts renewing within 90 days, the same rule as the Accounts `risk=90` preset it links to. It follows the CSM picker.
- Audit log (`audit_log`, migration 0003, page `/$mode/audit`, rules in `src/lib/audit.ts`): rows are written only by the `audit_changes()` trigger on accounts, signals and renewal_outcomes (watched fields are the trigger arguments) and are read-only to clients. Outside the demo only the CS Lead (owner role) can read it. No-op updates are not logged. Demo entries are seeded data.
- Signal tile colours (`src/lib/signalStatus.ts`) mirror the health-score thresholds in `health.ts`; change both together. NPS and logins per week are shown but not scored, so they stay neutral.
- In-app bell (`src/components/Bell.tsx`, rules in `src/lib/bell.ts`): alerts have no timestamp, so "new" means open alerts not in the set saved at the last "mark as seen" (localStorage per workspace and user). On the first visit the open alerts become that baseline, so the badge never opens on "99+". CSMs see their own book; the CS Lead and the demo see everyone's.
- Internal one-pager (`src/lib/onePager.ts` builds the HTML, `src/components/openOnePager.ts` fills it): opens in a new window and prints, like the value review PDF; marked internal, never for the merchant.
- Print: global `@media print` rules in `styles.css` hide navigation, buttons and inputs inside `main`; use `print:hidden` for anything else that should not print. Dashboard cards take an optional `csv` prop for their export button.
- Theme: "system" (default), "light" or "dark", saved as `vitals-theme`. A tiny inline script in `__root.tsx` applies it before paint; `LangProvider` follows device changes while on "system".
- Keyboard shortcuts: global "g"+letter and "?" in `src/components/Shortcuts.tsx` (map in `src/lib/shortcuts.ts`); page keys (j/k/o/x/e/s on Today) live on the page and stay quiet while a "g" sequence is pending, while typing, or while a dialog is open.
- Demo portfolio cache (`src/lib/data.ts`): the raw demo rows are kept in localStorage (`vitals-demo-cache-v1`) for the same day and shown at once while fresh data loads. Never cache the real workspace in the browser. Dashboards' score history is fetched with parallel pages (`allParallel`); trend maths stays in `trends.ts`, not SQL.
- Sidebar "Team" group (Workload, Audit log) shows for the CS Lead and in the demo. Workload leaves members whose title contains "Lead" out of the balance and the gap by default.
- Resolve and snooze save through `saveAlertStates` (`dialogs.tsx`), which offers an 8-second "Undo": new rows are deleted again, existing rows get their previous status, date and note back.
- Motion stays subtle: `CountUp` on numeric stat tiles and fade-ins use `motion-reduce` so "reduce motion" turns them off.
- Laptop layout: the sidebar can shrink to icons (`vitals-sidebar` in localStorage). The account page puts "Why this score" in a sticky right rail from `xl`; below `xl` it stays next to the chart. The Accounts table scrolls inside its own box so its header and merchant column stay pinned. Today's "Quick look" (`QuickLook.tsx`, eye button or Space) shows an account in a side sheet without leaving the inbox.
- Automations (`src/lib/automation.ts`, Settings → Automations): three rules (red → At-risk rescue, 90 days before renewal → Renewal prep, main contact left → Main contact change). Toggles live under `automations` inside `settings.expansion_rules` (no schema change), so the expansion-rules save keeps them. The daily score job starts the planned playbooks (`started_by` null); "Run now" does the same from the browser for the CS Lead. One playbook per account, never a running one, never the same one within 60 days.
- Health model check (`/$mode/model`, rules in `src/lib/modelCheck.ts`): each recorded renewal against the stored score closest to 60 days before (90–30 day window); amber or red = warning, churned or downgraded = bad outcome. Demo pre-renewal scores are seeded data. Dashboards' trend only loads the last 90 days of scores and includes churned accounts, so past risk is not hidden by survivorship.
- Expansion pipeline (`src/lib/pipeline.ts`): stages come from Expansion playbook runs, no extra table. Pitched = run still open within 90 days; won = a new product went live within 90 days of the start; lost = cancelled, or finished or past 90 days with no product. Win rate counts deals started in the last 12 months. Demo won/lost runs are seeded data.
- Complaints (`complaints` table, migration 0004; tab on the account page, rules in `src/lib/complaints.ts`): one row per merchant complaint with PSD2 deadlines (15 business days, 35 exceptional; weekends skipped, holidays not modelled). Editors of the account write them, as with activities. The model check compares churn for renewals with and without a complaint in the 90 days before. Demo complaints are seeded data.
- First-run checklist (`SetupChecklist.tsx`, Today): CS Lead only, real workspace only; every step is read from the data (accounts, products, contacts, TPV and signals, a second member, an automation), and it can be hidden on this device (`vitals-setup-hidden`).
- Weekly digest (`src/lib/digest.ts`): the daily score job sends it on Mondays (UTC) through `sendEmail` in `access.server.ts`: red accounts, at-risk renewals inside 90 days and overdue tasks; CSMs get their own book, the CS Lead the whole workspace, viewers nothing. Until a Resend domain is verified only the account owner's address receives mail. Settings shows a preview.
- Calendar (`/$mode/calendar`, helpers in `src/lib/calendar.ts`): open tasks, renewals and on-track goal dates on a Monday-first month grid; "Add to my calendar" downloads an .ics of the next 6 months for the chosen owner (no server feed, so nothing about merchants leaves the browser unasked).
- Handover notes: changing an account's owner (account edit or Workload moves) saves a note "Handover: A → B. …" on the account (`handoverText` in `dialogs.tsx`), so the new owner sees the context in Notes and the Timeline.
- @mentions (`src/lib/mentions.ts`): "@Full Name" in an account note. The bell lists notes from the last 30 days that mention you (real workspace only), with their own seen-set in localStorage (`vitals-mentions-<user>`). No extra table.
- Lifecycle card (Dashboards, `src/lib/lifecycle.ts`): accounts and revenue per stage, each row opens the filtered Accounts list; time to first payment = contract start to the first month with TPV, median over contracts of the last 12 months.
- Team targets (`src/lib/targets.ts`, Settings → Team targets, Dashboards → Targets): GRR, NRR and red-share targets stored under `targets` in `settings.expansion_rules`. Always save that JSON through `rulesJson()` so expansion rules, automations and targets never overwrite each other.
- Multi-location merchants (`accounts.parent_id`, migration 0005; rules in `src/lib/groups.ts`): one level only, a location points to its group account; a group cannot itself be a location. The account page shows the group with roll-up revenue, TPV, average score and red count. Demo groups (Brasserie Flagey, Kapsalon Prinsengracht) are seeded data.
- Signal freshness (`staleDays` in `signalStatus.ts`): signals older than 30 days get a banner on the Signals tab and a clock next to the health badge in Accounts. Six demo accounts have older signals on purpose.
- Merchant survey (`/survey/$id?k=…`, `src/lib/survey.functions.ts`): public page with one CSAT (1–5) and one recommend (0–10) question. The link token is an HMAC of the account id with the service key (`survey.server.ts`), so links can't be guessed and no table is needed. Answers upsert `signals` (csat, nps as +100/0/−100, as_of today) so the history trigger records them, and the comment becomes a note. Real workspace only; "Survey link" on the account page copies it.
- "Today" (`todayIso` in `data.ts`) is the user's local date, not UTC, so a Sydney morning shows the right day. Server jobs keep UTC. The `$mode` layout routes on the stored session (`getSession`) and shows the splash while it checks.
- Revenue at risk over time counts past renewals from renewal_outcomes (at previous_revenue): renewal_date has already moved to next year once an account renewed.
- The Monday digest is sent only by the scheduled job (`snapshotScores({ fromJob: true })`). `refreshScores` (after saving signals, imports or weights) stores scores and runs automations but never sends email. Why: every refresh on a Monday used to re-send the digest to the whole team.
- Search: only /about is indexed (index, follow + canonical, listed in public/sitemap.xml). Every other page inherits noindex from __root (the deepest route's robots tag wins). robots.txt lets crawlers fetch / so they can read its noindex, plus /about and the preview image; LinkedInBot may fetch everything for link previews.
