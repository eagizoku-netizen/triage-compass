import api, { route } from '@forge/api';
import ResolverModule from '@forge/resolver';
import { rankIssues, scoreIssue, formatBrief } from './lib/scoring.js';

// Explicit field list: POST /rest/api/3/search/jql returns only issue ids
// unless `fields` is given, and GET issue returns everything by default.
const FIELDS = ['summary', 'status', 'priority', 'assignee', 'duedate', 'created',
  'updated', 'labels', 'issuelinks', 'issuetype', 'project'];
const FIELD_LIST = FIELDS.join(',');
const KEY_RE = /^[A-Z][A-Z0-9_]{1,9}$/;
const ISSUE_RE = /^[A-Z][A-Z0-9_]{1,9}-\d+$/;
// With fields requested, a search/jql page holds at most ~100 issues; page
// with nextPageToken up to this cap so large projects still rank correctly
// without unbounded fetching (action payloads are capped at 5 MB).
const MAX_ISSUES = 300;

// `path` must be a `route` tagged-template result. Interpolating a whole
// path string (route`/rest/api/3/${path}`) throws "Disallowing path
// manipulation attempt" in @forge/api, so every call site builds its own
// route literal with only single values interpolated.
async function jira(path, options = {}) {
  const res = await api.asUser().requestJira(path, {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) throw new Error(`Jira API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

async function fetchOpenIssues(projectKey) {
  const issues = [];
  let nextPageToken;
  do {
    const data = await jira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      body: JSON.stringify({
        // Quoted so a project key that is a JQL reserved word still parses;
        // cleanProjectKey has already restricted the key to [A-Z0-9_].
        jql: `project = "${projectKey}" AND statusCategory != Done ORDER BY updated ASC`,
        fields: FIELDS,
        maxResults: 100,
        ...(nextPageToken ? { nextPageToken } : {}),
      }),
    });
    issues.push(...(data.issues || []));
    nextPageToken = data.isLast ? undefined : data.nextPageToken;
  } while (nextPageToken && issues.length < MAX_ISSUES);
  return { issues: issues.slice(0, MAX_ISSUES), truncated: Boolean(nextPageToken) };
}

async function fetchIssue(issueKey) {
  return jira(route`/rest/api/3/issue/${issueKey}?fields=${FIELD_LIST}`);
}

function cleanProjectKey(raw) {
  const key = String(raw || '').trim().toUpperCase();
  if (!KEY_RE.test(key)) throw new Error(`Invalid project key "${raw}". Use e.g. KAN.`);
  return key;
}

// Action payloads may carry the Atlassian app context (the issue/project
// the user is viewing). Prefer the explicit input; fall back to context so
// "what should we work on next?" works without naming the project.
function projectKeyFrom(payload) {
  return cleanProjectKey(payload?.projectKey || payload?.context?.jira?.projectKey);
}

const truncationNote = (truncated, projectKey) => truncated
  ? `\nNote: ${projectKey} has more than ${MAX_ISSUES} open issues; ranked the ${MAX_ISSUES} least-recently-updated.`
  : '';

// --- Rovo agent / MCP actions (same handlers serve both modules) ---
export async function triageProject(payload) {
  const projectKey = projectKeyFrom(payload);
  const limit = Math.min(25, Math.max(1, Math.floor(Number(payload?.limit)) || 10));
  const { issues, truncated } = await fetchOpenIssues(projectKey);
  if (!issues.length) return `No open issues found in ${projectKey}. The queue is clear.`;
  return formatBrief(rankIssues(issues, new Date(), limit), projectKey)
    + truncationNote(truncated, projectKey);
}

export async function explainIssue(payload) {
  const raw = payload?.issueKey || payload?.context?.jira?.issueKey;
  const issueKey = String(raw || '').trim().toUpperCase();
  if (!ISSUE_RE.test(issueKey)) throw new Error(`Invalid issue key "${raw}". Use e.g. KAN-12.`);
  const r = scoreIssue(await fetchIssue(issueKey));
  return formatBrief([r]) + `\nFull reasons:\n`
    + r.reasons.map(x => `- ${x.reason} (${x.points > 0 ? '+' : ''}${x.points})`).join('\n')
    + (r.capped ? `\nNote: raw points total ${r.rawScore}; the displayed score is capped at 100.` : '');
}

export async function listBlockers(payload) {
  const projectKey = projectKeyFrom(payload);
  const { issues, truncated } = await fetchOpenIssues(projectKey);
  const ranked = rankIssues(issues, new Date(), MAX_ISSUES)
    .filter(r => r.reasons.some(x => x.reason.startsWith('Blocks')));
  if (!ranked.length) return `No open issue in ${projectKey} is blocking other open work.`;
  return `Blockers in ${projectKey}, by triage score:\n`
    + formatBrief(ranked.slice(0, 10), projectKey)
    + truncationNote(truncated, projectKey);
}

// --- Issue panel resolver ---
// @forge/resolver is CommonJS with the class on exports.default; bundlers
// unwrap it, plain Node ESM does not. Accept both shapes.
const Resolver = ResolverModule.default ?? ResolverModule;
const resolver = new Resolver();
resolver.define('getTriage', async (req) => {
  const issueKey = req.context?.extension?.issue?.key;
  if (!issueKey) throw new Error('No issue in context.');
  const issue = await fetchIssue(issueKey);
  const projectKey = issue.fields?.project?.key || issueKey.split('-')[0];
  const { issues } = await fetchOpenIssues(projectKey);
  return { current: scoreIssue(issue), projectKey, queue: rankIssues(issues, new Date(), 5) };
});
export const handler = resolver.getDefinitions();
