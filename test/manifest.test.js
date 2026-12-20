// Text-level consistency checks between manifest.yml, src/index.js, and the
// seed data. Deliberately dependency-free so `npm test` works before
// `npm install`; full manifest validation is `forge lint` (needs login).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const manifest = read('manifest.yml');
const indexJs = read('src/index.js');

test('manifest declares panel, agent, MCP, actions, functions, one scope', () => {
  for (const mod of ['jira:issuePanel:', 'rovo:agent:', 'rovo:mcp:', 'action:', 'function:']) {
    assert.ok(manifest.includes(mod), `missing module ${mod}`);
  }
  const scopes = manifest.match(/permissions:\n  scopes:\n((?:    - .+\n)+)/);
  assert.ok(scopes, 'permissions.scopes block not found');
  assert.deepEqual(scopes[1].trim().split('\n').map(s => s.trim()), ['- read:jira-work']);
});

test('agent and MCP reference the same three actions, all defined', () => {
  for (const key of ['triage-project', 'explain-issue', 'list-blockers']) {
    // definition (`- key: ...`) + agent actions list + MCP tools list
    const occurrences = manifest.split(key).length - 1;
    assert.ok(occurrences >= 3, `${key} referenced ${occurrences} times`);
  }
  // list-blockers sorts by triage score (rankIssues in src/index.js), not by
  // blocked-issue count; every description must say so.
  assert.match(manifest, /ranked by\s+triage score/);
  assert.doesNotMatch(manifest, /how much work they unblock|unblock the\s+most/);
  assert.match(indexJs, /Blockers in \$\{projectKey\}, by triage score:/);
});

test('every function handler in the manifest is exported from src/index.js', () => {
  const handlers = [...manifest.matchAll(/handler: index\.(\w+)/g)].map(m => m[1]);
  assert.deepEqual(handlers.sort(), ['explainIssue', 'handler', 'listBlockers', 'triageProject']);
  for (const name of handlers) {
    assert.match(indexJs, new RegExp(`export (async function|const) ${name}\\b`));
  }
});

test('Jira calls use route literals, never an interpolated whole path', () => {
  const code = indexJs.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  assert.doesNotMatch(code, /route`[^`]*\$\{(path|issueKey \+|FIELDS\.join)/);
  assert.match(indexJs, /route`\/rest\/api\/3\/search\/jql`/);
  assert.match(indexJs, /route`\/rest\/api\/3\/issue\/\$\{issueKey\}\?fields=\$\{FIELD_LIST\}`/);
});

test('app.rovo metadata fits the documented length limits', () => {
  const tag = manifest.match(/tag: (\S+)/)[1];
  const description = manifest.match(/rovo:\n    tag: \S+\n    description: (.+)/)[1];
  const keywords = [...manifest.matchAll(/keywords:\n((?:      - .+\n)+)/g)][0][1]
    .trim().split('\n').map(s => s.replace('- ', '').trim());
  assert.ok(tag.length <= 8, `tag ${tag} over 8 chars`);
  assert.ok(description.length <= 100, 'description over 100 chars');
  assert.ok(keywords.join('').length <= 50, 'keywords combined over 50 chars');
});

test('seed issues are well-formed demo data', () => {
  const seed = JSON.parse(read('scripts/seed-issues.json'));
  assert.equal(seed.issues.length, 5);
  for (const item of seed.issues) {
    assert.ok(item.summary && item.type && item.priority, JSON.stringify(item));
    assert.ok(Array.isArray(item.labels));
  }
  assert.ok(seed.issues.some(i => i.blocks), 'one seed issue must block another');
  assert.ok(seed.issues.some(i => i.assignee === null), 'one seed issue must be unassigned');
});
