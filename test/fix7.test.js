import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGraphReader, cloudIdOf, RELATED_QUERY } from '../src/graph.js';
import * as svc from '../src/services.js';
import { mockIo, issue } from './mock-io.js';

const CLOUD = '11d4ec04-97d6-44e5-9aba-dc3d9d5e2ae4';

// Live 2026-12-15: without cloudId AGG answered "Missing field argument 'cloudId'" (PITFALLS 37).
test('graph reader sends the site cloudId and the part-family JQL', async () => {
  const sent = [];
  const reader = makeGraphReader(async (query, variables) => {
    sent.push({ query, variables });
    return { data: { eightd_relatedIssues: { issueSearch: { edges: [{ node: { key: 'SQ-10' } }] } } } };
  }, {}, CLOUD);
  assert.ok(reader, 'a reader exists when a cloudId is given');
  assert.deepEqual(await reader.related(['BR-4417']), ['SQ-10']);
  assert.equal(sent[0].variables.cloudId, CLOUD);
  assert.equal(sent[0].variables.jql, 'labels in ("BR-4417") ORDER BY created DESC');
  assert.match(sent[0].query, /issueSearch\(cloudId: \$cloudId, issueSearchInput: \{jql: \$jql\}/);
  assert.match(sent[0].query, /@optIn\(to: "JiraSpreadsheetComponent-M1"\)/);
  assert.match(sent[0].query, /^query eightd_related\(/);
});

test('graph reader: no cloudId means no reader (Jira fallback), errors are named truthfully', async () => {
  assert.equal(makeGraphReader(async () => ({}), {}, null), null);
  const bad = makeGraphReader(async () => ({ errors: [{ message: 'boom' }] }), {}, CLOUD);
  await assert.rejects(bad.related(['X']), /^Error: Jira GraphQL search: boom/);
  assert.doesNotMatch(RELATED_QUERY, /teamworkGraph/i);
});

test('cloudIdOf: resolver context, Rovo payload context, or the Rovo installContext', () => {
  assert.equal(cloudIdOf({ cloudId: CLOUD }), CLOUD);
  assert.equal(cloudIdOf({}, { context: { cloudId: CLOUD } }), CLOUD);
  assert.equal(cloudIdOf({ installContext: `ari:cloud:jira::site/${CLOUD}` }), CLOUD);
  assert.equal(cloudIdOf(undefined), null);
});

const world = () => {
  const open = issue(9, 'SQ-9', 'SQ', 'Mixed revisions BR-4417', ['BR-4417'], 'Open');
  const past = issue(10, 'SQ-10', 'SQ', 'Past BR-4417 mix-up', ['BR-4417']);
  return { issues: [open, past] };
};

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
