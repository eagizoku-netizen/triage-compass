# Devpost submission draft — Codegeist 2026 (fill bracketed fields at submit time)

- **Project name:** Triage Compass
- **Tagline:** Explainable Jira triage ranking for humans and agents — every point traces to a field.
- **Category:** Apps for Software Teams
- **Bonus prize (one only):** Best app with Atlassian MCP — the three actions
  are exposed as MCP tools via `rovo:mcp` (`triage-project`, `explain-issue`,
  `list-blockers`), so other agents can call the same explainable ranking.
  Best Agents is **not** claimed: one submission may claim at most one bonus
  prize, and the MCP surface is the differentiator (the Rovo agent remains in
  the app and in the demo, it is just not the claimed bonus). Do not tick
  both bonus boxes on the submission form.
- **Installation link:** https://developer.atlassian.com/console/install/d8bf12e3-062c-4323-81cb-16cb7c602c9d?signature=AYABeE84J3pyeqr4mb1sBv1yYqYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB%2BfyXWNtXXMrdbbd2Yk%2BiKgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDN0WOeaXdyNWpbUYmgIBEIA7sFXi%2FETMVLk9%2B42J8KGjDpWxAHFJrwnS8qTCk0BOEIfaVl3v3YG%2FMmaAGDhBEd5f00PqlIsItUQ64pYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFAm4%2BcqAi%2BDlU0GeWTx0%2BeAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMZnUIX5ASlTCVU9ZfAgEQgDvU1HxU91DxfcFBFsHJ8SFdIaiZYGVz8zfHhRn65Q2Uz5qJ65hQMkH6gby2TWRs6U2abtQjUSS1J3GMAAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAXyAqditEO5u0p4%2FpBJDzqwAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAypRwTp7TWU7jMZhJ8CARCAOwQbvU4Q2PR0XZldUNc9v8jWxbf0wyNGdqiRekeB3AOvtfaDaEtXOX8BUirppMwbj%2B7wB2e6jX4B6DDdAgAAAAAMAAAQAAAAAAAAAAAAAAAAAFTj51Cu%2B7xNiNRA2rcGtXn%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLDg2zwbZDaqyawyAULEYFWA9s2rBsbaJK1B9SZQUSJfIWtQ44Idpu6%2BI3NP8vCfhT%2Bb3P20f2dPHvxHcQP2rYjTEA%3D&product=jira — install on a Jira
  Cloud site you administer (product: Jira). No configuration, no API keys.
  Full judge walkthrough (seed data, expected ranking, panel / Rovo agent /
  MCP checks) is in "Try it yourself" below and in the repo README.
- **Video:** https://youtu.be/QbwjeXbj8RE
- **Repository:** https://github.com/eagizoku-netizen/triage-compass

## Inspiration
Every standup starts with the same argument: what do we work on next? Jira
holds the context — priority, due dates, blockers, ownership, staleness — but
nobody reads all of it. AI triage tools ask teams to trust a black box.
Triage Compass ranks the queue with a deterministic score where every point
is explained in plain language, so a human can audit it and an agent can act
on it.

## What it does
- **Issue panel:** the open issue's score and band (Now/Next/Soon/Later), why
  it scored that way, the recommended next action, and the top of the project
  queue.
- **Rovo agent** (needs a site with Rovo activated): ask "What should our
  team work on next in KAN?" and get the ranked brief, with unassigned and
  blocked work called out.
- **MCP tools** (also needs Rovo activated): `triage-project`,
  `explain-issue`, and `list-blockers` are exposed through `rovo:mcp`, so
  other agents can call the same ranking as tools. `list-blockers` returns
  blockers ranked by triage score — the same score as `triage-project`,
  in which blocking other work adds +8 points per blocked issue (max +24).
Scoring weighs priority, due-date pressure (overdue items jump the queue),
issues blocked vs. blocking (blocked work is deprioritised, blockers are
promoted), missing owners, hot labels (incident/security/customer/regression),
and staleness. Blocked items tell you exactly which blocker to chase.

## How we built it (technology requirement)
A single Atlassian Forge app (`manifest.yml` with `jira:issuePanel`,
`rovo:agent`, `rovo:mcp`, shared `action` modules, and one scope,
`read:jira-work`). The three actions fetch open issues via the Jira REST API
(`POST /rest/api/3/search/jql`) as the viewing user and run a pure,
unit-tested scoring library. The identical handlers back the panel resolver,
the agent, and the MCP tools — one implementation, three surfaces. No Forge
LLM calls and no external services, so there is no LLM or external API cost
per run, and it never invents data.

## Challenges
Making the score trustworthy: weights had to make overdue incidents beat
merely-high-priority work, while blocked items sink without disappearing.
Keeping one handler set correct across panel, agent, and MCP payload shapes,
and using the current JQL search endpoint with explicit fields.

## Accomplishments
One Forge app implementing three surfaces (issue panel, Rovo agent, MCP
tools) over a single set of three action handlers, with explainable output,
a read-only scope, 15 automated tests (scoring core plus manifest/seed
consistency, all passing), and a seed dataset so judges see a realistic
queue in minutes. Verified live on 2026-12-21: deployed to development and production, installed on a real Jira Cloud site, and the issue panel exercised with seed issues (score, reasons, next action, and ranked queue all displayed). The Rovo agent and MCP tools are registered in the manifest and share the same handlers; they need a Rovo-activated site to exercise, which our test site does not have.

## Try it yourself (judge walkthrough)

You need a Jira Cloud site you administer. The issue panel works on any
Jira Cloud site; the Rovo agent and MCP tools additionally need a site
with **Rovo activated**. Without Rovo you can still verify the panel and
run `npm test` (15 tests) in the repo — all three surfaces share the same
handlers and scoring core.

1. **Install** from the installation link above (product: Jira). No
   configuration, no API keys. If the panel does not appear on an issue,
   confirm the app was installed for Jira on that site and reload the
   issue page.
2. **Create the seed issues** in a scratch project (examples assume key
   `KAN`; substitute yours — keys differ, ranking order does not), in this
   order, each To Do (any not-Done status), with due dates relative to the
   day you create them:
   1. "Checkout returns 500 for saved cards" — Bug / Highest, due
      yesterday, labels `incident` + `customer`, **unassigned**.
   2. "Migrate payment token storage" — Task / High, due +2 days, label
      `security`, assigned to you.
   3. "Enable one-click reorder" — Story / Medium, due +10 days, no
      labels, assigned to you.
   4. "Update onboarding email copy" — Task / Low, due +21 days, no
      labels, assigned to you.
   5. "Flaky search indexing job" — Bug / High, due +5 days, label
      `regression`, assigned to you.

   Then link #2 as blocking #3: open #2 → **Link issue** (or **Add →
   Linked issue**) → link type **blocks** → select #3 → save.
   Expected queue for a fresh seed (staleness needs 7+ days untouched and
   cannot be backdated, so it contributes nothing here):
   #1 Now · 100 (raw 104, capped) → #2 Next · 68 → #5 Next · 50 →
   #3 Later · 12 (blocked by #2) → #4 Later · 5. A few points of drift
   from timezone/midnight boundaries is normal; the order is the check.
3. **Panel (no Rovo needed):** open #1, click **Triage Compass**. Expect
   Now · 100, the reasons (+30 Highest, +28 overdue, +18 `incident`,
   +12 `customer`, +10 unassigned, +6 bug), next action "Assign an owner
   today.", and the queue above. Open #3 for the blocked case
   (Later · 12, "Chase blocker … first").
4. **Rovo agent (Rovo-activated site):** open Rovo chat (**Chat** /
   **Ask Rovo**), open the agent selector → **Browse Agents** → find
   **Triage Compass** → **Enable**. Select it and ask "What should our
   team work on next in KAN?" (your project key). Expect the ranked brief
   above, with #1 unassigned and #3 blocked called out.
5. **MCP tools (Rovo-activated site):** in Rovo, agent selector →
   **Create agent** → **skip to manual step** → **Tools → Add tools** →
   **Connected apps** → **Triage Compass** → tick **Triage a project**
   (`triage-project`), **Explain an issue score** (`explain-issue`), and
   **List blockers** (`list-blockers`) → **Add**, name and **Publish**
   the agent, then ask it to call each tool:
   - `triage-project` with `projectKey` = your key, `limit` = 5 →
     the ranked brief in step 2's order.
   - `explain-issue` with `issueKey` = #1's key → the full breakdown
     (+30/+28/+18/+12/+10/+6, raw 104 capped at 100).
   - `list-blockers` with `projectKey` = your key → blockers ranked by
     triage score (seed: just #2, Next · 68).
   External MCP clients are disabled by default; a site/org admin can
   enable the tools under Atlassian Administration → Apps → Sites →
   your site → Connected apps → Triage Compass, after which they are
   reachable at the app's Forge MCP endpoint. The Rovo Studio route
   above needs no such enablement.

## What we learned
Context beats cleverness: Jira already knows what matters; the job is to
surface it with reasons a team can argue with.

## What's next
Sprint-aware weighting, Confluence decision-log linking, and an optional
"post the brief as a comment" action behind explicit confirmation.
