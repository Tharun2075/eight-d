import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoCases, rootCausePage, HERO_PART } from '../src/lib/seed.js';
import * as svc from '../src/services.js';
import { mockIo, issue } from './mock-io.js';

// The demo site as seedDemo leaves it: QA-1..QA-10 in seed order, root-cause pages for closed cases.
function demoWorld() {
  const cases = demoCases(Date.parse('2026-11-18'));
  const issues = cases.map((c, i) => issue(i + 1, `QA-${i + 1}`, 'QA', c.summary, c.labels, c.closed ? 'Done' : 'Open'));
  const pages = cases.flatMap((c, i) => {
    if (!c.rootCause) return [];
    const pg = rootCausePage(`QA-${i + 1}`, c);
    return [{ content: { title: pg.title, _links: { webui: `/spaces/QA/pages/${700 + i}` }, metadata: { labels: { results: pg.labels.map((name) => ({ name })) } } }, excerpt: '' }];
  });
  const hero = cases.findIndex((c) => c.ref === 'demo-hero');
  return { cases, issues, pages, heroKey: `QA-${hero + 1}` };
}

test('demo data: the hero (BR-4417) finds a closed BR-4417 past case with approved root cause and a cited Confluence page', async () => {
  const { cases, issues, pages, heroKey } = demoWorld();
  const io = mockIo({ issues, pages });
  cases.forEach((c, i) => io.put(String(i + 1), c.state));
  const res = await svc.findSimilar(io, heroKey);
  const past = res.rows.find((r) => r.status === 'Done');
  assert.ok(past, `a closed past case is among ${res.rows.map((r) => r.key)}`);
  const pc = cases[Number(past.key.slice(3)) - 1];
  assert.ok(pc.labels.includes(HERO_PART));
  assert.match(past.rootCause, /die/i);
  assert.ok(past.citations.some((c) => c.url.endsWith(`/browse/${past.key}`)));
  assert.ok(past.citations.some((c) => c.url.includes('/wiki/spaces/QA/pages/') && c.title.startsWith(`Root cause ${past.key}:`)));
  // The hero keeps its old seed position, so SQ-9 stays SQ-9 on a fresh site.
  assert.equal(heroKey, 'QA-9');
});

test('similar: every row carries its source label, Jira/Confluence search or Jira GraphQL search', async () => {
  const { cases, issues, pages, heroKey } = demoWorld();
  const viaJira = await svc.findSimilar(mockIo({ issues, pages }), heroKey);
  assert.ok(viaJira.rows.length >= 1);
  assert.equal(viaJira.sourceLabel, 'Jira/Confluence search');
  for (const r of viaJira.rows) assert.equal(r.source, 'Jira/Confluence search');
  const pastKey = `QA-${cases.findIndex((c) => c.ref === 'demo-hero-past') + 1}`;
  const graph = { related: async () => [pastKey] };
  const viaGraph = await svc.findSimilar(mockIo({ issues, pages, graph }), heroKey);
  assert.deepEqual(viaGraph.rows.map((r) => r.key), [pastKey]);
  assert.equal(viaGraph.sourceLabel, 'Jira GraphQL search');
  for (const r of viaGraph.rows) assert.equal(r.source, 'Jira GraphQL search');
});

test('seed: the BR-4417 past case gets a root-cause page labelled br-4417', () => {
  const c = demoCases(Date.parse('2026-11-18')).find((x) => x.ref === 'demo-hero-past');
  assert.ok(c && c.closed);
  const pg = rootCausePage('QA-10', c);
  assert.deepEqual(pg.labels.slice(0, 2), ['root-cause', 'br-4417']);
  assert.match(pg.body, /Part family BR-4417/);
});

test('Rovo action: the live Rovo input shape (issueKey + context) for SQ-9 returns SQ-10 with its root-cause page', async () => {
  const { keyFrom } = await import('../src/index.js');
  const sq9 = issue(9, 'SQ-9', 'SQ', 'Burr on BR-4417 lot L2240', ['BR-4417', 'eightd-demo'], 'Open');
  const sq10 = issue(10, 'SQ-10', 'SQ', 'Past burr on BR-4417', ['BR-4417', 'eightd-demo', 'lot-l2240', 'machine-pr3'], 'Done');
  const pages = [{ content: { title: 'Root cause SQ-10', _links: { webui: '/spaces/SQ/pages/10' }, metadata: { labels: { results: [{ name: 'root-cause' }] } } }, excerpt: '' }];
  const payload = { issueKey: 'SQ-9', context: { cloudId: 'dd88985e-d553-4cef-9139-13f68cb3f533', moduleKey: 'eightd-coach', jira: { issueKey: 'SQ-9' } } };
  const key = keyFrom(payload);
  assert.equal(key, 'SQ-9');
  const res = await svc.findSimilar(mockIo({ issues: [sq9, sq10], pages }), key);
  assert.ok(res.rows.some((r) => r.key === 'SQ-10'), `rows: ${res.rows.map((r) => r.key)}`);
  assert.equal(res.rows.find((r) => r.key === 'SQ-10').source, 'Jira/Confluence search');
});
