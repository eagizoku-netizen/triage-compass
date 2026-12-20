import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreIssue, rankIssues, formatBrief } from '../src/lib/scoring.js';

const NOW = new Date('2026-12-17T12:00:00');
const issue = (key, fields) => ({ key, fields: { summary: key + ' summary', status: { name: 'To Do' }, ...fields } });
const linkTo = (key, category = 'new') => ({
  type: { outward: 'blocks' },
  outwardIssue: { key, fields: { status: { statusCategory: { key: category } } } },
});

test('overdue unassigned incident bug ranks Now with reasons', () => {
  const r = scoreIssue(issue('KAN-1', { priority: { name: 'Highest' }, duedate: '2026-12-10',
    labels: ['incident'], issuetype: { name: 'Bug' }, updated: '2026-11-01T00:00:00' }), NOW);
  assert.equal(r.band, 'Now'); assert.ok(r.score >= 70);
  assert.ok(r.reasons.some(x => x.reason.includes('Overdue')));
  assert.equal(r.nextAction, 'Assign an owner today.');
});

test('blocked issue is deprioritised and next action chases blocker', () => {
  const r = scoreIssue(issue('KAN-2', { priority: { name: 'High' }, assignee: { displayName: 'A' },
    issuelinks: [{ type: { inward: 'is blocked by' }, inwardIssue: { key: 'KAN-9', fields: { status: { statusCategory: { key: 'indeterminate' } } } } }] }), NOW);
  assert.ok(r.reasons.some(x => x.points < 0));
  assert.match(r.nextAction, /KAN-9/);
});

test('blocking others raises score; done and duplicate links do not count', () => {
  const r = scoreIssue(issue('KAN-4', { priority: { name: 'Medium' }, assignee: { displayName: 'B' },
    issuelinks: [linkTo('KAN-3'), linkTo('KAN-8'), linkTo('KAN-3'), linkTo('KAN-10', 'done')] }), NOW);
  assert.ok(r.reasons.some(x => x.reason.startsWith('Blocks 2')));
});

test('duplicate hot labels count once', () => {
  const r = scoreIssue(issue('KAN-11', { labels: ['incident', 'Incident', 'INCIDENT'] }), NOW);
  assert.equal(r.reasons.filter(x => x.reason.includes('incident')).length, 1);
});

test('done issue is banded Done with no next action', () => {
  const r = scoreIssue(issue('KAN-12', { priority: { name: 'Highest' },
    status: { name: 'Done', statusCategory: { key: 'done' } } }), NOW);
  assert.equal(r.band, 'Done');
  assert.match(r.nextAction, /Already done/);
  assert.doesNotMatch(formatBrief([r]), /open issue/);
});

test('score is capped at 100 and the cap is reported', () => {
  const r = scoreIssue(issue('KAN-13', { priority: { name: 'Highest' }, duedate: '2026-12-01',
    labels: ['incident', 'outage', 'security', 'customer'], issuetype: { name: 'Bug' },
    updated: '2026-10-01T00:00:00',
    issuelinks: [linkTo('KAN-14'), linkTo('KAN-15'), linkTo('KAN-16')] }), NOW);
  assert.equal(r.score, 100);
  assert.ok(r.rawScore > 100);
  assert.equal(r.capped, true);
});

test('invalid dates do not produce NaN scores', () => {
  const r = scoreIssue(issue('KAN-17', { duedate: 'not-a-date', updated: 'garbage' }), NOW);
  assert.ok(Number.isFinite(r.score));
  assert.ok(r.reasons.every(x => Number.isFinite(x.points)));
});

test('ranking is deterministic, tie-broken by key, and respects limit', () => {
  const list = [issue('KAN-5', { priority: { name: 'Low' }, assignee: { displayName: 'C' } }),
                issue('KAN-6', { priority: { name: 'Highest' }, duedate: '2026-12-18' }),
                issue('KAN-3', { priority: { name: 'Low' }, assignee: { displayName: 'C' } })];
  const ranked = rankIssues(list, NOW);
  assert.equal(ranked[0].key, 'KAN-6');
  assert.deepEqual(ranked.slice(1).map(r => r.key), ['KAN-3', 'KAN-5']);
  assert.equal(rankIssues(list, NOW, 2).length, 2);
  assert.match(formatBrief(ranked, 'KAN'), /1\. \[.*\] KAN-6/);
});

test('empty-ish issue still scores within 0..100', () => {
  const r = scoreIssue({ key: 'KAN-7', fields: {} }, NOW);
  assert.ok(r.score >= 0 && r.score <= 100);
});
