// Pure UI helpers shared by the Custom UI (static/eightd-ui) and its node tests.

// Main listing app; used only when the Forge context carries no parsable app id.
export const MAIN_APP_ID = 'f753cecd-d0ad-48d6-a7a0-58834ff31188';

// App id of the running copy, from ctx.localId (ari:cloud:ecosystem::extension/<appId>/<envId>/static/<key>).
// Never hard-code the id: the judge copy differs only by manifest id and must link to itself.
export function appIdFromContext(ctx) {
  const m = /extension\/([0-9a-f-]{36})\//i.exec(ctx?.localId ?? '');
  return m ? m[1] : MAIN_APP_ID;
}

// Router path of the full-page 8D for one work item in the running copy.
export function fullPagePath(ctx, issueKey) {
  return `/jira/apps/${appIdFromContext(ctx)}/${ctx.environmentId}/issue/${issueKey}`;
}

const editKey = (stepId, field) => `${stepId}.${field}`;

// Typed field values the server has not confirmed yet ("D8.recognition" -> text).
// Every save reply is laid over with these, so text typed while an earlier save was in flight survives.
export function createEdits() {
  const pending = new Map();
  return {
    type(stepId, field, value) { pending.set(editKey(stepId, field), value); },
    // The server stored `value`; forget the edit only if nothing newer was typed since.
    saved(stepId, field, value) { if (pending.get(editKey(stepId, field)) === value) pending.delete(editKey(stepId, field)); },
    clear() { pending.clear(); },
    overlay(state) { return overlayEdits(state, pending); },
  };
}

export function overlayEdits(state, pending) {
  if (!state || pending.size === 0) return state;
  const steps = { ...state.steps };
  for (const [k, value] of pending) {
    const [stepId, field] = k.split('.');
    const step = steps[stepId];
    if (!step || step.approvedBy) continue;
    steps[stepId] = { ...step, fields: { ...step.fields, [field]: value } };
  }
  return { ...state, steps };
}

// Runs calls one after another: the server does read-modify-write, so two saves at once could drop one.
export function createQueue() {
  let tail = Promise.resolve();
  return (fn) => {
    const p = tail.then(fn);
    tail = p.catch(() => {});
    return p;
  };
}
