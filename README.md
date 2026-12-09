# Vitals

**Customer success for a payments company's merchant portfolio.** Vitals shows CSMs which merchants need them today, why, and what to do next: health scores with plain-word reasons, ranked alerts, playbooks, value reviews, expansion candidates and renewals. English and French throughout.

> Invite-only app with a public read-only demo ("Northwind Payments", 150 fictional merchants in France, Belgium, Ireland, the Netherlands and Spain).

## What it does

| Area | What a CSM gets |
| --- | --- |
| **Today** | Alerts grouped by merchant and ranked by revenue, severity and renewal date; a "Top 5 to act on today"; tasks due. |
| **Health score** | 0–100 from TPV trend, product adoption, support and complaints, engagement, billing and chargebacks. Every point lost is explained ("−15: TPV down 28% over 3 months"). The CS Lead can change the weights. |
| **Alerts** | Score drop, TPV drop, renewal at risk, no contact, main contact left, billing overdue, chargebacks above 1%. Snooze or resolve with a note. |
| **Account page** | Score history, signals and their history, products, value review, activity, contacts, playbooks, notes. |
| **Value review** | What the merchant gained in a period (payments processed and growth, channel mix, products added, support, CSAT, chargebacks, goals), plus the renewal and expansion case. A merchant view in the merchant's language exports to a one-page PDF. |
| **Playbooks** | Onboarding, at-risk rescue, renewal prep (90/60/30 days, with a value review at 60), main contact change, expansion. |
| **Expansion** | Rule-based candidates (e.g. card reader above €15k/month without online checkout) with the estimated extra revenue and how it is estimated. |
| **Renewals** | Board by quarter; record Renewed, Expanded, Downgraded or Churned with a reason. |
| **Dashboards** | Health distribution, revenue at risk, GRR and NRR with formulas, product adoption, goals met vs missed, value reviews prepared, churn reasons, CSM workload. |
| **AI drafts** | Outreach emails in the merchant's language, from the account's own data only, labelled "AI draft, review before sending". Vitals never sends email. |

## Built to be trusted

- **Row-level security on every table.** Anonymous visitors can read only the demo workspace; nobody can write to it.
- **Invite-only.** The owner role comes only from a server-side secret; invites grant CSM or Viewer.
- **CSMs edit only the accounts they own**; the CS Lead edits everything.
- **GDPR:** business contact data only, full export (JSON + CSV), account deletion, no analytics or trackers.
- **Accessible:** WCAG 2.2 AA colours, bands always carry a label, 48 px tap targets, installable on phone and desktop.

## Tech

TanStack Start (React, TypeScript), Tailwind CSS, Lovable Cloud (Postgres, auth, edge functions), Resend for invite emails, Lovable AI gateway for drafts. Scoring, alerts, expansion rules, retention and the value review are pure functions with unit tests (`src/lib/health.ts`, `src/lib/value.ts`, `src/test/`).

## How I built this

I wrote the product spec from my experience running complaints and merchant support in payments, built the first version with Lovable, then reviewed every screen as a CS lead would and shipped the upgrades through GitHub with tests. Decisions that are not obvious from the code are recorded in [`AGENTS.md`](AGENTS.md).

— Samy Bosvy
