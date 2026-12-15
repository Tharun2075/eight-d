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
    // The save failed: drop the edit (unless newer text was typed) so it stops hiding later server values.
    failed(stepId, field, value) { this.saved(stepId, field, value); },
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

// The one write path of the 8D form: field saves, approve/reopen, draftD2 and the Assist cards (5-Why,
// corrective actions) all go through it, so the server's read-modify-write never sees two saves at once.
// A failed field save releases its edit so later server values show again; a reply for an issue the user
// has already left is dropped (returns null) instead of being shown on the new one.
export function createWriter({ invoke, edits, queue = createQueue(), currentKey = () => undefined, onState }) {
  return (name, payload = {}) => {
    const issueKey = currentKey();
    const field = payload.action?.type === 'setField' ? payload.action : null;
    return queue(async () => {
      try {
        const r = await invoke(name, issueKey ? { issueKey, ...payload } : payload);
        if (currentKey() !== issueKey) return null;
        if (field) edits.saved(field.stepId, field.field, field.value);
        if (r?.state) onState?.(edits.overlay(r.state));
        return r;
      } catch (e) {
        if (currentKey() !== issueKey) return null;
        if (field) edits.failed(field.stepId, field.field, field.value);
        throw e;
      }
    });
  };
}

// Field error map without one field's entry; the same object when that field has no error (no re-render).
export function withoutKey(errs, key) {
  if (!(key in errs)) return errs;
  const { [key]: _, ...rest } = errs;
  return rest;
}
