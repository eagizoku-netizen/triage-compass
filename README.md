# Triage Compass — explainable Jira triage for humans and agents

A Forge app that ranks a project's open Jira issues by a deterministic,
explainable score (priority, due date, blockers, ownership, hot labels,
staleness) and says what to do next. The same ranking is available three ways:

1. **Issue panel** (`jira:issuePanel`, UI Kit) — score for the open issue plus
   the top of its project queue, with reasons.
2. **Rovo agent** (`rovo:agent`) — ask "What should we work on next?" in chat.
3. **MCP tools** (`rovo:mcp`) — other agents call `triage-project`,
   `explain-issue`, and `list-blockers` as tools.

No Forge LLM calls and no external APIs, so there is no LLM or external API
cost per run (the Forge platform itself is Atlassian's). Every point traces
to a Jira field, so the ranking is auditable. Read-only
(`read:jira-work` is the only scope), and every Jira call runs as the viewing
user, so it can only ever see issues that user can already see.

Built for Atlassian Codegeist 2026 (Apps for Software Teams).

> Verification status (2026-12-20, update after live-site checks): the
> scoring core and manifest/seed consistency are covered by 15 automated
> tests, all passing (`npm test`). The three surfaces above are implemented
> in one Forge app sharing the same three action handlers; which of them
> have been exercised on a live Jira/Rovo site is stated in the submission
> text and demo video, and is not claimed beyond that here.

## For judges / trying it without building

You need a Jira Cloud site you administer. The issue panel works on any
Jira Cloud site. The Rovo agent and the MCP tools additionally need a site
with **Rovo activated** (Atlassian's Forge docs: "To add a new Agent to
Rovo, you must have Rovo activated" and "To expose tools to Rovo, you must
have Rovo activated"); a free developer site without Rovo can still verify
the panel and the tests, but cannot exercise the agent or MCP surfaces.

### 1. Install

Open the installation link from the submission and install the app on your
site (product: Jira). No configuration and no API keys. If the panel does
not appear on an issue afterwards, confirm the app was installed for Jira
on that site and reload the issue page.

### 2. Create the seed issues (5 minutes, scratch project)

Use an existing project with a few open issues, or create a scratch project
(the examples below assume its key is `KAN`; substitute your key — issue
keys will differ, the ranking order will not). Create these five issues
**in this order**, each with status To Do (any not-Done status), setting
type, priority, due date, labels, and assignee exactly as shown. Due dates
are relative to the day you create them. The same data is in
[`scripts/seed-issues.json`](scripts/seed-issues.json).

| # | Summary | Type / priority | Due | Labels | Assignee |
|---|---------|-----------------|-----|--------|----------|
| 1 | Checkout returns 500 for saved cards | Bug / Highest | yesterday | `incident`, `customer` | unassigned |
| 2 | Migrate payment token storage | Task / High | +2 days | `security` | you |
| 3 | Enable one-click reorder | Story / Medium | +10 days | — | you |
| 4 | Update onboarding email copy | Task / Low | +21 days | — | you |
| 5 | Flaky search indexing job | Bug / High | +5 days | `regression` | you |

Then link #2 as blocking #3: open #2, choose **Link issue** (or **Add →
Linked issue**, depending on your Jira layout), set the link type to
**blocks**, select #3, and save. That link is what promotes #2 (+8) and
deprioritises #3 (−5).

Expected queue for a fresh seed (no staleness points, which need 7+ days
untouched and cannot be backdated):

| Rank | Issue | Band · score | Why |
|------|-------|--------------|-----|
| 1 | #1 Checkout returns 500 | Now · 100 (raw 104, capped) | Highest +30, overdue +28, `incident` +18, `customer` +12, unassigned +10, bug +6 |
| 2 | #2 Migrate payment token storage | Next · 68 | High +22, due in 2 days +22, `security` +16, blocks #3 +8 |
| 3 | #5 Flaky search indexing job | Next · 50 | High +22, due in 5 days +12, `regression` +10, bug +6 |
| 4 | #3 Enable one-click reorder | Later · 12 | Medium +12, due in 10 days +5, blocked by #2 −5 |
| 5 | #4 Update onboarding email copy | Later · 5 | Low +5 |

Scores can differ by a few points if due dates land on different sides of
midnight in your site's timezone or an issue has been untouched for 7+
days; the order above is the check that matters.

### 3. Check the issue panel (no Rovo needed)

Open issue #1 and click **Triage Compass** in the issue panel. You should
see its band and score (Now · 100), the top reasons, the next action
("Assign an owner today."), and the top of the project queue in the order
above. Open #3 to see the blocked case: Later · 12 with next action
"Chase blocker … first".

### 4. Check the Rovo agent (Rovo-activated site only)

1. In Jira, open Rovo chat (**Chat** / **Ask Rovo** in the top menu).
2. In the chat side panel, open the agent selector and go to
   **Browse Agents**, find **Triage Compass**, and click **Enable**.
3. Select the Triage Compass agent and ask:
   "What should our team work on next in KAN?" (use your project key).
   Expected: the ranked brief in the order above, with #1 called out as
   unassigned and #3 as blocked. Also try "Why is KAN-1 ranked where it
   is?" and "Which blockers should we chase first?"

### 5. Check the MCP tools (Rovo-activated site only)

The three actions are exposed as MCP tools via the `rovo:mcp` module
("Triage Compass MCP"). To call them from a custom agent in Rovo Studio:

1. Open Rovo (**Ask Rovo** in the top menu of the site where the app is
   installed).
2. In the Rovo side panel, open the agent selector and choose
   **Create agent**, then **skip to manual step** to open the agent
   configuration.
3. In the **Tools** section choose **Add tools**, scroll to
   **Connected apps**, select **Triage Compass**, tick the three tools —
   **Triage a project** (`triage-project`), **Explain an issue score**
   (`explain-issue`), **List blockers** (`list-blockers`) — and choose
   **Add**.
4. Name the agent (e.g. "Triage Compass tools"), **Publish** it, then chat
   with it and ask it to use each tool, for example:
   - "Use triage-project with projectKey KAN and limit 5" — expected: the
     ranked brief in the order in step 2.
   - "Use explain-issue with issueKey KAN-1" — expected: the full
     point-by-point breakdown (+30/+28/+18/+12/+10/+6, raw 104 capped
     at 100).
   - "Use list-blockers with projectKey KAN" — expected: blockers ranked
     by triage score (for the seed, just #2 at Next · 68; blocking adds
     +8 per blocked issue, capped at +24, inside that score).

External MCP clients are also possible but are disabled by default: a site
or org admin must first enable the tools under **Atlassian Administration
→ Apps → Sites → your site → Connected apps → Triage Compass**, after
which the tools are reachable at the app's Forge MCP endpoint
(`https://mcp.atlassian.com/forge/<appId>`). The Rovo Studio route above
needs no such enablement.

If your site has no Rovo, steps 4–5 cannot be exercised there; step 3
(panel) plus `npm test` in this repo verify the same handlers' scoring
core, since all three surfaces share them.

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

`scripts/seed-issues.json` describes the five seed issues from step 2 of
"For judges" above (table, relative due dates, #2 blocks #3 link, and the
expected ranking all live there so there is one copy to keep in sync).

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
open issues per project). `list-blockers` filters that ranked list to
issues blocking other open work, so its order is triage-score order (the
+8-per-blocked-issue points are part of the score), not a separate
blocked-count ranking.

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
