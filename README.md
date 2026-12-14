# Vitals

**Customer success for a payments company's merchant portfolio.** Vitals shows CSMs which merchants need them today, why, and what to do next: health scores with plain-word reasons, ranked alerts, playbooks, value reviews, expansion candidates and renewals. English and French throughout.

> **Live:** [vitals-cs.lovable.app](https://vitals-cs.lovable.app) · **[Open the demo](https://vitals-cs.lovable.app/demo/today)** (no account needed) · [What is Vitals?](https://vitals-cs.lovable.app/about)
>
> Invite-only app with a public read-only demo ("Northwind Payments", 150 fictional merchants in France, Belgium, Ireland, the Netherlands and Spain).

## What it does

| Area | What a CSM gets |
| --- | --- |
| **Today** | One-line summary (at-risk renewals and revenue at stake), alerts grouped by merchant and ranked by revenue, severity and renewal date, a "Top 5 to act on today", bulk snooze and resolve, tasks due. A bell shows new alerts, overdue tasks and renewals entering 90 days. |
| **Health score** | 0–100 from TPV trend, product adoption, support and complaints, engagement, billing and chargebacks. Every point lost is explained ("−15: TPV down 28% over 3 months"). The CS Lead can change the weights. |
| **Alerts** | Score drop, TPV drop, renewal at risk, no contact, main contact left, billing overdue, chargebacks above 1%. Snooze or resolve with a note. |
| **Account page** | Score history with "what would make this green?", signals coloured against their thresholds, products, value review, a 360 timeline, contacts, playbooks, dated and authored notes, a call prep card for phone, and an internal one-pager to print. |
| **Value review** | What the merchant gained in a period (payments processed and growth, channel mix, products added, support, CSAT, chargebacks, goals), plus the renewal and expansion case. A merchant view in the merchant's language exports to a one-page PDF. |
| **Playbooks** | Onboarding, at-risk rescue, renewal prep (90/60/30 days, with a value review at 60), main contact change, expansion. |
| **Expansion** | Rule-based candidates (e.g. card reader above €15k/month without online checkout) with the estimated extra revenue and how it is estimated. |
| **Renewals** | Board and forecast by quarter (commit, at risk, upside); record Renewed, Expanded, Downgraded or Churned with a reason. |
| **Win-back** | Churned merchants ready to approach again (3 to 18 months after churn), with revenue lost, an opening angle per churn reason, a playbook and a draft. |
| **Dashboards** | Portfolio trends, revenue at risk over time, GRR and NRR with breakdowns by segment, country, sector and CSM, churn by tenure, product adoption, goals, value reviews prepared, churn reasons and CSM workload. Every card exports to CSV; pages print cleanly. |
| **CS Lead tools** | Workload balancing (load points per CSM, suggested moves, before and after) and an audit log written by database triggers: who changed owners, revenue, stages, signals or outcomes, and when. |
| **AI drafts** | Outreach emails in the merchant's language, from the account's own data only, labelled "AI draft, review before sending". Vitals never sends email. |

## Built to be trusted

- **Row-level security on every table.** Anonymous visitors can read only the demo workspace; nobody can write to it.
- **Invite-only.** The owner role comes only from a server-side secret; invites grant CSM or Viewer.
- **CSMs edit only the accounts they own**; the CS Lead edits everything.
- **GDPR:** business contact data only, full export (JSON + CSV), account deletion, no analytics or trackers.
- **Accessible:** WCAG 2.2 AA colours, bands always carry a label, 48 px tap targets, keyboard shortcuts (press `?`), dark mode that follows the device, installable on phone and desktop.

## Tech

TanStack Start (React, TypeScript), Tailwind CSS, Lovable Cloud (Postgres, auth, edge functions), Resend for invite emails, Lovable AI gateway for drafts. Scoring, alerts, expansion rules, retention and the value review are pure functions with unit tests (`src/lib/health.ts`, `src/lib/value.ts`, `src/test/`).

## How I built this

I wrote the product spec from my experience running complaints and merchant support in payments, built the first version with Lovable, then reviewed every screen as a CS lead would and shipped the upgrades through GitHub with tests. Decisions that are not obvious from the code are recorded in [`AGENTS.md`](AGENTS.md).

— Samy Bosvy
