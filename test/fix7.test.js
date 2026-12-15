import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as graph from '../src/graph.js';
import * as svc from '../src/services.js';
import { mockIo, issue } from './mock-io.js';

const world = () => {
  const open = issue(9, 'SQ-9', 'SQ', 'Mixed revisions BR-4417', ['BR-4417'], 'Open');
  const past = issue(10, 'SQ-10', 'SQ', 'Past BR-4417 mix-up', ['BR-4417']);
  return { issues: [open, past] };
};

// fix8: Atlassian refuses jira.issueSearch to app clients ("not allowed to be called by third party
// oauth clients", forge logs 2026-12-15, PITFALLS 37), so the read is gone.
test('fix8: candidates() makes no graph call and graph.js exports no reader', async () => {
  let calls = 0;
  const io = mockIo({ ...world(), pages: [], graph: { related: async () => { calls += 1; return ['SQ-10']; } } });
  const res = await svc.findSimilar(io, 'SQ-9');
  assert.equal(calls, 0);
  assert.equal(res.sourceLabel, 'Jira/Confluence search');
  assert.deepEqual(res.rows.map((r) => r.key), ['SQ-10']);
  assert.deepEqual(Object.keys(svc.SOURCE_LABELS), ['jira']);
  assert.equal(graph.makeGraphReader, undefined);
  assert.equal(graph.RELATED_QUERY, undefined);
});

// The CQL shape that answered 200 live as the user on one-atlas-nvye (2026-12-15).
test('Confluence search uses the v1 search path with the root-cause + family label CQL', async () => {
  const io = mockIo({ ...world(), pages: [] });
  await svc.findSimilar(io, 'SQ-9');
  const call = io.calls.find((c) => c.product === 'confluence');
  assert.equal(call.method, 'GET');
  assert.ok(call.path.startsWith('/wiki/rest/api/search?cql='));
  const cql = new URLSearchParams(call.path.split('?')[1]).get('cql');
  assert.equal(cql, 'type = page AND label = "root-cause" AND label in ("br-4417") ORDER BY lastmodified DESC');
});

test('Confluence 403 (app not installed in Confluence) is reported, not swallowed', async () => {
  const io = mockIo({ ...world(), pages: [] });
  io.confluence = async () => { throw new Error('confluence returned 403 for GET /wiki/rest/api/search: illegal request passed to XP-Search'); };
  const res = await svc.findSimilar(io, 'SQ-9');
  assert.deepEqual(res.rows.map((r) => r.key), ['SQ-10']);
  assert.equal(res.confluenceNote, svc.CONFLUENCE_NOT_INSTALLED);
  const ok = await svc.findSimilar(mockIo({ ...world(), pages: [] }), 'SQ-9');
  assert.equal(ok.confluenceNote, undefined);
});
