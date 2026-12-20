# Triage Compass — explainable Jira triage for humans and agents

A Forge app that ranks a project's open Jira issues by a deterministic,
explainable score (priority, due date, blockers, ownership, hot labels,
staleness) and says what to do next. The same ranking is available three ways:

1. **Issue panel** (`jira:issuePanel`, UI Kit) — score for the open issue plus
   the top of its project queue, with reasons.
2. **Rovo agent** (`rovo:agent`) — ask "What should we work on next?" in chat.
3. **MCP tools** (`rovo:mcp`) — other agents call `triage-project`,
   `explain-issue`, and `list-blockers` as tools.

No Forge LLM calls and no external APIs: every point traces to a Jira field,
so the ranking is auditable and costs nothing per run. Read-only
(`read:jira-work` is the only scope), and every Jira call runs as the viewing
user, so it can only ever see issues that user can already see.

Built for Atlassian Codegeist 2026 (Apps for Software Teams).

## For judges / trying it without building

1. Open the installation link from the submission and install the app on a
   Jira Cloud site you administer. No configuration and no API keys.
2. Use a project with a few open issues. For a meaningful queue in minutes,
   create the five seed issues in [`scripts/seed-issues.json`](scripts/seed-issues.json)
   (see "Seed data" below) in a scratch project.
3. Open any issue and click **Triage Compass** in the issue panel: you get
   that issue's score band (Now / Next / Soon / Later), the top reasons, the
   recommended next action, and the top of the project queue.
4. On a site with Rovo enabled, ask the **Triage Compass** agent
   "What should our team work on next in KAN?" (use your project key), or add
   the three MCP tools (`triage-project`, `explain-issue`, `list-blockers`)
   to an agent in Rovo Studio. The agent chat needs Rovo; the panel works on
   any Jira Cloud site.

## Build and install it yourself

Prerequisites: Node.js 22.23.4+ (22.x) or 24.22.1+ (24.x), an Atlassian
account, and a Jira Cloud site you administer (a free developer site works
for the panel; Rovo agent chat needs a site with Rovo enabled).

```bash
npm install
npm install -g @forge/cli@16   # or use npx @forge/cli@16
forge login                    # email + Atlassian API token with Forge scopes
forge register                 # registers your copy and writes the real app id into manifest.yml
forge lint                     # manifest/scope validation (requires login)
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product jira
```

Notes:

- The `app.id` in this repo's `manifest.yml` is an all-zeros **placeholder**
  kept on purpose. `forge register` rewrites it with your own app id in your
  working copy; deploy/install will not work until it does. An app id is an
  identifier, not a credential, but each fork must register its own — do not
  reuse someone else's.
- No secrets live in this repo: no API tokens, no `.env`. The Forge CLI keeps
  your login outside the repo, and `.forge/` is git-ignored. Never commit a
  token.
- Re-running `forge register` on an already-registered app issues a **new**
  app id and disconnects the old one from its environments and installations,
  so run it once per fork.

Then open any issue in that site and click **Triage Compass** in the issue
panel.

## Seed data

`scripts/seed-issues.json` describes five issues that exercise every scoring
signal. Create them in a scratch project (e.g. `KAN`) before demoing:

| # | Summary | Type / priority | Due | Labels | Assignee |
|---|---------|-----------------|-----|--------|----------|
| 1 | Checkout returns 500 for saved cards | Bug / Highest | yesterday | `incident`, `customer` | unassigned |
| 2 | Migrate payment token storage | Task / High | +2 days | `security` | you |
| 3 | Enable one-click reorder | Story / Medium | +10 days | — | you |
| 4 | Update onboarding email copy | Task / Low | +21 days | — | you |
| 5 | Flaky search indexing job | Bug / High | +5 days | `regression` | you |

Set due dates relative to the day you demo, and link #2 as **blocking** #3
(issue link type "blocks"). Expected result: #1 leads the queue (overdue,
unassigned, incident), #2 is promoted because it blocks #3, and #3 is
deprioritised with "chase blocker" as its next action. Staleness points need
an issue untouched for 7+ days, which cannot be backdated — that signal is
optional for a fresh demo.

## Share an installation link

```bash
forge deploy -e production
```

Then in the Atlassian developer console: open the app → **Distribution** →
**Edit** under Distribution controls → choose **Sharing** (not "Sharing
within organization") → fill in app details → **Save changes** → select Jira
→ copy the installation link. The app must stay unlicensed and not submitted
to Marketplace for link sharing to work; anyone with the link who admins a
site can install it.

## How scoring works

`src/lib/scoring.js` is a pure function of Jira fields — no LLM, no network:

- Priority: Highest 30 / High 22 / Medium 12 / Low 5 / Lowest 2.
- Due date: overdue 28, due in ≤2 days 22, ≤7 days 12, ≤14 days 5, none 4.
- Links: +8 per open issue blocked (max 24); −5 per open blocker (max −15).
- Unassigned: +10. Hot labels: `incident`/`outage` 18, `security` 16,
  `blocker` 14, `customer` 12, `regression` 10. Bug: +6.
- Staleness: no update in 7 / 14 / 30 days → +3 / +7 / +12.
- Total is capped at 100; bands are Now ≥70, Next ≥50, Soon ≥30, else Later.
  Done issues are banded Done. Ties break by issue key, so ranking is stable.

Open issues are fetched with `POST /rest/api/3/search/jql` (explicit
`fields`, `nextPageToken` paging, capped at the 300 least-recently-updated
open issues per project).

## Test

```bash
npm test       # 15 unit/consistency tests (node --test), no network needed
npm run lint   # syntax check of backend, scoring, and tests
forge lint     # full Forge manifest validation (requires forge login)
```

## Layout

- `manifest.yml` — panel + agent + MCP modules, three shared actions, one scope.
- `src/index.js` — action handlers (Jira REST `POST /rest/api/3/search/jql`)
  and the panel resolver; identical handlers back the agent and MCP tools.
- `src/lib/scoring.js` — pure scoring/ranking/formatting, unit-tested.
- `src/frontend/index.jsx` — UI Kit panel.
- `test/` — scoring tests plus manifest/seed consistency checks.
- `scripts/seed-issues.json` — demo data described above.

## License

MIT — see [LICENSE](LICENSE).
