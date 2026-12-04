import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appIdFromContext, fullPagePath, createEdits, createQueue } from '../src/lib/uistate.js';
import { normalize, reducer } from '../src/lib/eightd.js';

const ENV = '63eab3b5-4b16-49d5-937e-5f96f8a929b6';
const JUDGE = '5748cc80-19d9-4290-8f02-0ca6e14d585d';
const MAIN = 'f753cecd-d0ad-48d6-a7a0-58834ff31188';
const ctxOf = (app) => ({ environmentId: ENV, localId: `ari:cloud:ecosystem::extension/${app}/${ENV}/static/eightd-panel` });

test('Open full 8D links to the running copy, not the main app', () => {
  assert.equal(fullPagePath(ctxOf(JUDGE), 'SQ-9'), `/jira/apps/${JUDGE}/${ENV}/issue/SQ-9`);
  assert.equal(fullPagePath(ctxOf(MAIN), 'SQ-9'), `/jira/apps/${MAIN}/${ENV}/issue/SQ-9`);
  assert.equal(appIdFromContext({ localId: 'odd' }), MAIN); // fallback only when unparsable
});

test('a save reply does not wipe a field typed after the save started', async () => {
  let server = normalize(undefined, '10009', 'SQ-9');
  const edits = createEdits();
  const queue = createQueue();
  let shown = server;
  let release;
  const gate = new Promise((r) => { release = r; });
  // Same flow as Workspace.jsx: type -> blur saves via the queue -> reply is overlaid with unsaved edits.
  const save = (field, value) => queue(async () => {
    if (field === 'closure') await gate; // closure reply is slow
    server = reducer(server, { type: 'setField', stepId: 'D8', field, value });
    edits.saved('D8', field, value);
    shown = edits.overlay(server);
  });
  edits.type('D8', 'closure', 'Closed: die reworked');
  const s1 = save('closure', 'Closed: die reworked');
  edits.type('D8', 'recognition', 'Thanks to the press team'); // typed while the closure save is in flight
  shown = edits.overlay(shown);
  release(); await s1;
  assert.equal(shown.steps.D8.fields.recognition, 'Thanks to the press team');
  assert.equal(shown.steps.D8.fields.closure, 'Closed: die reworked');
  await save('recognition', 'Thanks to the press team');
  assert.equal(server.steps.D8.fields.recognition, 'Thanks to the press team');
  assert.equal(server.steps.D8.fields.closure, 'Closed: die reworked');
});
