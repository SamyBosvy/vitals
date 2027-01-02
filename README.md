# Vitals

**Customer success for a payments company's merchant portfolio.** Vitals shows CSMs which merchants need them today, why, and what to do next: health scores with plain-word reasons, ranked alerts, playbooks, value reviews, expansion candidates and renewals. English and French throughout.

> **[Open the live demo](https://vitals.samybosvy.com/demo/today)** (no account needed) · [What is Vitals?](https://vitals.samybosvy.com/about) · **[Watch the 4-minute video](https://www.loom.com/share/19a3df8e54e74a529558b1e9c4f861f2)** · Built by Samy Bosvy ([LinkedIn](https://www.linkedin.com/in/samy-bosvy))
>
> Invite-only app with a public read-only demo ("Northwind Payments", 150 fictional merchants in France, Belgium, Ireland, the Netherlands and Spain).

## The problem

A customer success manager with 50 merchants can't watch all of them. The ones about to leave rarely say so: payments dip, a contact leaves, a complaint drags on. Vitals puts those signs in one place and says who to call first.

## Screens

| Today: what needs you, ranked | Account: why the score is what it is |
| --- | --- |
| ![Today screen with Top 5 merchants to act on and the alert inbox](docs/screenshots/today.png) | ![Account page with health score history and the reasons behind the score](docs/screenshots/account.png) |
| **This week's brief and signals** | **Dashboards: portfolio health and revenue at risk** |
| ![Account brief with what changed and what to do next, each line tagged with its source](docs/screenshots/account-brief.png) | ![Dashboards with health distribution, accounts per band over 90 days and revenue at risk over time](docs/screenshots/dashboards.png) |
| **Health model check: does the score predict churn?** | **On a phone** |
| ![Model check: 86% of churns and downgrades flagged beforehand; churn rate 6% green, 60% amber, 86% red](docs/screenshots/model-check.png) | <img src="docs/screenshots/phone-today.jpg" alt="Today on a phone with the Top 5 as a swipe row and the bottom navigation" width="300"> |

Screens from the public demo (fictional data), 16 Dec 2026.

<details lang="fr">
<summary><strong>Écrans en français</strong> (interface en Français, mêmes écrans)</summary>

| Aujourd'hui : ce qui demande votre attention, par ordre de priorité | Compte : pourquoi le score est ce qu'il est |
| --- | --- |
| ![Écran Aujourd'hui avec les 5 priorités du jour et la boîte d'alertes](docs/screenshots/today-fr.png) | ![Page compte avec l'évolution du score de santé et les raisons du score](docs/screenshots/account-fr.png) |
| **Le point de la semaine et les signaux** | **Tableaux de bord : santé du portefeuille et revenu à risque** |
| ![Le point de la semaine avec ce qui a changé et ce qu'il faut faire, chaque ligne avec sa source](docs/screenshots/account-brief-fr.png) | ![Tableaux de bord avec la répartition de la santé, les comptes par niveau sur 90 jours et le revenu à risque dans le temps](docs/screenshots/dashboards-fr.png) |
| **Vérification du modèle de santé : le score prédit-il les pertes ?** | **Sur téléphone** |
| ![Vérification du modèle : 85,7 % des pertes et baisses signalées à l'avance ; taux de perte 6,3 % vert, 60 % orange, 85,7 % rouge](docs/screenshots/model-check-fr.png) | <img src="docs/screenshots/phone-today-fr.jpg" alt="Aujourd'hui sur téléphone avec les 5 priorités en rangée à faire défiler et la barre de navigation" width="300"> |

Écrans de la démo publique (données fictives), 16 déc. 2026.

</details>

## What it does

- **Today:** the five customers to act on first, ranked by revenue, severity and renewal date
- **Health score:** 0 to 100, with every lost point explained
- **Playbooks:** what to do for onboarding, at-risk accounts, renewals and contact changes
- **Value review:** what the merchant gained, ready for the renewal conversation
- **Model check:** did the score warn about the customers who left?

<details>
<summary><b>Full feature list</b></summary>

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
| **Health model check** | Tests the score against what happened: each recorded renewal against the score about 60 days before. Hit rate, precision, misses, false alarms and churn rate by band, plus whether a complaint in the 90 days before predicts churn. |
| **Automations** | Red account → At-risk rescue; 90 days before renewal → Renewal prep; main contact left → Main contact change. Runs every morning, never twice on the same account, with a preview of what would start today. |
| **Complaints** | A complaint log per merchant with PSD2 response deadlines (15 business days, 35 exceptional), redress paid and outcomes. |
| **Expansion pipeline** | Identified, pitched, won and lost deals from the Expansion playbook and product activations, with the win rate. |
| **Team** | Targets for GRR, NRR and red share per CSM, a lifecycle funnel with time to first payment, a calendar with an .ics export, handover notes, @mentions, a Monday digest email and multi-location merchants with roll-up figures. |
| **Merchant survey** | A signed one-question CSAT/NPS link per merchant; answers update the account's signals. |
| **AI drafts and brief** | A weekly brief on every account ("what changed, what to do next", each line tagged with its source), written by rules and rewritable with AI. Outreach emails in the merchant's language, from the account's own data only, labelled "AI draft, review before sending". Vitals never sends email. |

</details>

## How it works

```mermaid
flowchart TD
    A[Payments, product use, support,<br/>contact and billing signals] --> B[Health score 0 to 100<br/>every lost point explained]
    B --> C[Alerts ranked by revenue,<br/>severity and renewal date]
    C --> D[Top 5 to act on today]
    D --> E{CSM decides}
    E --> F[Playbook, value review<br/>or renewal prep]
    AI[AI draft email or brief] -.->|suggests text, never sends| E
    F --> G[Outcome recorded]
    G --> H[Model check: did the score<br/>see it coming?]
```

In words: signals become a score with reasons, the score becomes a short ranked list, a person decides what to do, and the outcome is used to check whether the score was any good.

## Built to be trusted

- **Row-level security on every table.** Anonymous visitors can read only the demo workspace; nobody can write to it.
- **Invite-only.** The owner role comes only from a server-side secret; invites grant CSM or Viewer.
- **CSMs edit only the accounts they own**; the CS Lead edits everything.
- **GDPR:** business contact data only, full export (JSON + CSV), account deletion, no analytics or trackers.
- **Accessible:** WCAG 2.2 AA colours, bands always carry a label, 48 px tap targets, keyboard shortcuts (press `?`), dark mode that follows the device, installable on phone and desktop.

## Tech

TanStack Start (React, TypeScript), Tailwind CSS, Lovable Cloud (Postgres, auth, edge functions), Resend for invite emails, Lovable AI gateway for drafts and briefs. Scoring, alerts, expansion rules, retention and the value review are pure functions with unit tests (`src/lib/health.ts`, `src/lib/value.ts`, `src/test/`).

## Testing

147 automated tests (Vitest) cover scoring, alerts, forecasts, complaint deadlines, access rules and French formatting. Run them with `bun run test`.

## How I built this

I wrote the product spec from my experience running complaints and merchant support in payments, built the first version with Lovable, then reviewed every screen as a CS lead would and shipped the upgrades through GitHub with tests. Decisions that are not obvious from the code are recorded in [`AGENTS.md`](AGENTS.md).

## Limits

- The 150 merchants are fictional, so the model check shows the method works, not that the score would predict churn in a real portfolio.
- The score weights are a starting point the CS Lead can change. They were not fitted to real customer data.

— Samy Bosvy

© 2026 Samy Bosvy. All rights reserved. See [LICENSE](LICENSE).

Copying, modifying, or distributing the code requires prior permission from Samy Bosvy, subject to existing licences and third-party rights.
