// Deterministic, explainable triage scoring. No LLM calls, no external APIs:
// every point is traceable to a Jira field, so judges can audit the ranking.
const DAY = 86400000;
const PRIORITY_POINTS = { highest: 30, high: 22, medium: 12, low: 5, lowest: 2 };
const HOT_LABELS = { incident: 18, outage: 18, security: 16, customer: 12, blocker: 14, regression: 10 };

export function daysBetween(a, b) { return Math.floor((b - a) / DAY); }

const isDone = (status) => status?.statusCategory?.key === 'done';

// Distinct linked-issue keys for one link direction, ignoring links to
// issues already Done. Duplicate link records for the same issue count once.
function linkedKeys(links, direction, issueField) {
  const keys = new Set();
  for (const link of links) {
    const linked = link[issueField];
    if (link.type?.[direction === 'inward' ? 'inward' : 'outward']
        !== (direction === 'inward' ? 'is blocked by' : 'blocks')) continue;
    if (!linked?.key || isDone(linked.fields?.status)) continue;
    keys.add(linked.key);
  }
  return [...keys];
}

export function scoreIssue(issue, now = new Date()) {
  const f = issue.fields || {};
  const reasons = [];
  let score = 0;
  const add = (points, reason) => { if (points) { score += points; reasons.push({ points, reason }); } };

  const priority = (f.priority?.name || 'Medium').toLowerCase();
  add(PRIORITY_POINTS[priority] ?? 10, `Priority is ${f.priority?.name || 'Medium'}`);

  const due = f.duedate ? new Date(`${f.duedate}T23:59:59`) : null;
  if (due && !Number.isNaN(due.getTime())) {
    const dueIn = daysBetween(now, due);
    if (dueIn < 0) add(28, `Overdue by ${-dueIn} day(s)`);
    else if (dueIn <= 2) add(22, `Due in ${dueIn} day(s)`);
    else if (dueIn <= 7) add(12, `Due in ${dueIn} day(s)`);
    else if (dueIn <= 14) add(5, `Due in ${dueIn} day(s)`);
  } else if (!f.duedate) {
    add(4, 'No due date set');
  }

  const links = f.issuelinks || [];
  const blockedBy = linkedKeys(links, 'inward', 'inwardIssue');
  const blocks = linkedKeys(links, 'outward', 'outwardIssue');
  if (blocks.length) add(Math.min(24, blocks.length * 8), `Blocks ${blocks.length} open issue(s)`);
  if (blockedBy.length) add(-Math.min(15, blockedBy.length * 5),
    `Blocked by ${blockedBy.join(', ')} (deprioritised until unblocked)`);

  if (!f.assignee) add(10, 'Unassigned — needs an owner');
  const labels = [...new Set((f.labels || []).map(l => String(l).toLowerCase()))];
  for (const label of labels) if (HOT_LABELS[label]) add(HOT_LABELS[label], `Label "${label}"`);

  const updated = f.updated ? new Date(f.updated) : null;
  if (updated && !Number.isNaN(updated.getTime())) {
    const stale = daysBetween(updated, now);
    if (stale >= 30) add(12, `No update in ${stale} days`);
    else if (stale >= 14) add(7, `No update in ${stale} days`);
    else if (stale >= 7) add(3, `No update in ${stale} days`);
  }
  const type = (f.issuetype?.name || '').toLowerCase();
  if (type === 'bug') add(6, 'Bug (user-facing defect risk)');

  const rawScore = score;
  score = Math.max(0, Math.min(100, score));
  const done = isDone(f.status);
  const band = done ? 'Done'
    : score >= 70 ? 'Now' : score >= 50 ? 'Next' : score >= 30 ? 'Soon' : 'Later';
  return {
    key: issue.key,
    summary: f.summary || '(no summary)',
    status: f.status?.name || 'Unknown',
    priority: f.priority?.name || 'Medium',
    assignee: f.assignee?.displayName || null,
    duedate: f.duedate || null,
    score, rawScore, capped: rawScore !== score, band,
    reasons: reasons.sort((a, b) => Math.abs(b.points) - Math.abs(a.points)),
    nextAction: nextAction({ blockedBy, f, band }),
  };
}

function nextAction({ blockedBy, f, band }) {
  if (band === 'Done') return 'Already done — no action needed.';
  if (blockedBy.length) return `Chase blocker ${blockedBy[0]} first; this issue cannot move yet.`;
  if (!f.assignee) return 'Assign an owner today.';
  if (band === 'Now') return 'Start now; post a status update within one working day.';
  if (band === 'Next') return 'Schedule into the current sprint / this week.';
  if (band === 'Soon') return 'Keep in the queue; review at next triage.';
  return 'Defer; re-check only if priority, due date, or labels change.';
}

export function rankIssues(issues, now = new Date(), limit = 10) {
  return issues.map(i => scoreIssue(i, now))
    .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))
    .slice(0, limit);
}

export function formatBrief(ranked, projectKey) {
  const lines = [projectKey
    ? `Triage Compass — top ${ranked.length} open issue(s) in ${projectKey}, ranked by explainable score:`
    : `Triage Compass — explainable score:`];
  ranked.forEach((r, i) => {
    lines.push(`${i + 1}. [${r.band} · ${r.score}] ${r.key} — ${r.summary} (${r.status}, ${r.priority}${r.assignee ? `, ${r.assignee}` : ', unassigned'}${r.duedate ? `, due ${r.duedate}` : ''})`);
    lines.push(`   Why: ${r.reasons.slice(0, 3).map(x => `${x.reason} (${x.points > 0 ? '+' : ''}${x.points})`).join('; ') || 'baseline'}`);
    lines.push(`   Next: ${r.nextAction}`);
  });
  return lines.join('\n');
}
