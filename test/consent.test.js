import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import YAML from 'yaml';
import { storageKey } from '../src/lib/eightd.js';
import { overview } from '../src/services.js';
import { mockIo } from './mock-io.js';

// Atlassian bug ECO-2005: an asUser call from an MCP client can fail with "User consent required"
// (@forge/api NeedsAuthenticationError) even after consent. Inside Rovo Chat the platform must see this
// error unchanged to show its consent prompt, and an MCP call cannot be told apart, so the code never catches it.
const SENTENCE = 'Eight-D needs your one-time consent. Open Eight-D in Rovo Chat once (Ask Rovo, then @8D Coach, any request, and accept), then try again. This is Atlassian bug ECO-2005.';

function consentError() {
  const e = new Error('User consent required');
  e.name = 'NEEDS_AUTHENTICATION_ERR';
  e.status = 401;
  return e;
}

test('(fix5) listOpen8Ds overview rethrows the consent error unchanged, never an empty list', async () => {
  const io = mockIo();
  io.store.set(storageKey('100'), { issueId: '100', issueKey: 'QA-1', steps: {} });
  const err = consentError();
  io.jira = async () => { throw err; };
  await assert.rejects(overview(io), (e) => e === err);
});

test('(fix5) every MCP tool description tells the user the one-time consent step', () => {
  const m = YAML.parse(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8')).modules;
  const tools = m['rovo:mcp'][0].tools;
  assert.equal(tools.length, 6);
  for (const key of tools) {
    const d = m.action.find((a) => a.key === key).description;
    assert.ok(d.includes(SENTENCE), `${key} description lacks the consent sentence`);
    assert.ok(d.length <= 255, `${key} description is ${d.length} chars (Forge limit 255)`);
  }
});
