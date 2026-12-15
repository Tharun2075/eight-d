import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appIdFromContext, fullPagePath, createEdits, createQueue, createWriter, withoutKey } from '../src/lib/uistate.js';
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

// Fake resolver with the same read-modify-write as src/index.js: read, wait, write back the whole state.
function fakeServer() {
  const db = { 'SQ-9': normalize(undefined, '10009', 'SQ-9'), 'SQ-10': normalize(undefined, '10010', 'SQ-10') };
  const tick = () => new Promise((r) => setTimeout(r, 5));
  const invoke = async (name, { issueKey, ...p }) => {
    const before = db[issueKey];
    await tick();
    let next = before;
    if (name === 'dispatch') next = reducer(before, p.action);
    if (name === 'saveFiveWhy') next = reducer(before, { type: 'setField', stepId: 'D4', field: 'fiveWhys', value: p.text });
    db[issueKey] = next;
    return { state: next };
  };
  return { db, invoke };
}

test('(a) a 5-Why save and a field save at the same moment both survive', async () => {
  const { db, invoke } = fakeServer();
  const write = createWriter({ invoke, edits: createEdits(), currentKey: () => 'SQ-9' });
  // Workspace blur save and FiveWhyCard "Use as D4 draft" fired together; both use the one writer.
  await Promise.all([
    write('dispatch', { action: { type: 'setField', stepId: 'D4', field: 'escapePoint', value: 'Die worn 0.3 mm' } }),
    write('saveFiveWhy', { text: '1. Burr on edge' }),
  ]);
  assert.equal(db['SQ-9'].steps.D4.fields.escapePoint, 'Die worn 0.3 mm');
  assert.equal(db['SQ-9'].steps.D4.fields.fiveWhys, '1. Burr on edge');
});

test('(b) a failed field save stops hiding later server values', async () => {
  const { db, invoke } = fakeServer();
  const edits = createEdits();
  let shown = null;
  let fail = true;
  const flaky = (n, p) => (fail ? Promise.reject(new Error('network')) : invoke(n, p));
  const write = createWriter({ invoke: flaky, edits, currentKey: () => 'SQ-9', onState: (s) => { shown = s; } });
  edits.type('D2', 'what', 'typed then lost');
  await assert.rejects(write('dispatch', { action: { type: 'setField', stepId: 'D2', field: 'what', value: 'typed then lost' } }), /network/);
  fail = false;
  db['SQ-9'] = reducer(db['SQ-9'], { type: 'setField', stepId: 'D2', field: 'what', value: 'Coach draft' }); // draftD2 / another user
  await write('getState');
  assert.equal(shown.steps.D2.fields.what, 'Coach draft');
});

test('(e) a reply for the issue the user has left is dropped', async () => {
  const { invoke } = fakeServer();
  let current = 'SQ-9';
  const shown = [];
  const write = createWriter({ invoke, edits: createEdits(), currentKey: () => current, onState: (s) => shown.push(s.issueKey) });
  const p = write('dispatch', { action: { type: 'setField', stepId: 'D1', field: 'roles', value: 'QE lead' } });
  current = 'SQ-10'; // user opens another work item while the SQ-9 save is in flight
  assert.equal(await p, null);
  assert.deepEqual(shown, []);
  await write('getState');
  assert.deepEqual(shown, ['SQ-10']);
});

test('(fix5 b) the issue-switch load waits behind an earlier write', async () => {
  const order = [];
  let release;
  const gate = new Promise((r) => { release = r; });
  const invoke = async (name) => {
    order.push(`start ${name}`);
    if (name === 'dispatch') await gate;
    order.push(`end ${name}`);
    return { state: { issueKey: 'SQ-9', steps: {} } };
  };
  const write = createWriter({ invoke, edits: createEdits(), currentKey: () => 'SQ-9' });
  const save = write('dispatch', { action: { type: 'setField', stepId: 'D1', field: 'roles', value: 'QE lead' } });
  const load = write('getState', { issueKey: 'SQ-9' }); // Workspace useEffect on issue switch
  await Promise.resolve();
  assert.deepEqual(order, ['start dispatch']);
  release();
  await Promise.all([save, load]);
  assert.deepEqual(order, ['start dispatch', 'end dispatch', 'start getState', 'end getState']);
});

test('(fix5 c) typing in a box clears only that box\'s "Not saved" message', () => {
  const errs = { 'D2.what': 'Not saved: network', 'D2.where': 'Not saved: network' };
  assert.deepEqual(withoutKey(errs, 'D2.what'), { 'D2.where': 'Not saved: network' });
  assert.equal(withoutKey(errs, 'D3.actions'), errs); // nothing to clear: same object, no re-render
  assert.deepEqual(errs, { 'D2.what': 'Not saved: network', 'D2.where': 'Not saved: network' }); // input untouched
});
