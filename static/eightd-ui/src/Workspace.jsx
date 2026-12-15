// Lazy chunk: the full 8D form loads only when a work item is opened on the full page.
import React, { useEffect, useRef, useState } from 'react';
import { invoke } from '@forge/bridge';
import Button from '@atlaskit/button/new';
import TextArea from '@atlaskit/textarea';
import Lozenge from '@atlaskit/lozenge';
import Tabs, { Tab, TabList } from '@atlaskit/tabs';
import SectionMessage from '@atlaskit/section-message';
import { SimilarCard, FiveWhyCard, CorrectiveActionsCard, ReportCard } from './Assist.jsx';
import { Loading, ErrorMsg, Saved, ContainmentClock } from './ui.jsx';
import { STEPS, progress, currentStep, gateProblems, SAFETY_MESSAGE } from '../../../src/lib/eightd.js';
import { createEdits, createWriter, withoutKey } from '../../../src/lib/uistate.js';
import { GateMessage, IsIsNotEditor, CausesEditor, VerificationEditor, LookAcrossEditor } from './Structured.jsx';

const LABELS = {
  roles: 'Team roles', champion: 'Champion (role)', what: 'What', where: 'Where', when: 'When',
  who: 'Who detects', why: 'Why it matters', how: 'How', howMany: 'How many', actions: 'Actions',
  verification: 'Verification', fiveWhys: '5 Whys', causeCategory: 'Cause category (6M)', escapePoint: 'Escape point', evidence: 'Evidence',
  implementation: 'Implementation', validation: 'Validation', systemChanges: 'System changes',
  lessons: 'Lessons learned', closure: 'Closure', recognition: 'Team recognition',
};

// The full 8D form: D1-D8 tabs, fields, approve/reopen and the assist cards.
export default function Workspace({ issueKey, onSummary }) {
  const [state, setState] = useState(null);
  const [safety, setSafety] = useState(false);
  const [active, setActive] = useState('D1');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const base = issueKey ? { issueKey } : {};
  // Unsaved typing is laid over every server reply; every write (fields, steps, Assist cards) runs one at a time
  // through `write`, and replies for an issue the user has left are dropped.
  const edits = useRef(createEdits()).current;
  const current = useRef(issueKey);
  current.current = issueKey;
  const write = useRef(createWriter({ invoke, edits, currentKey: () => current.current, onState: setState })).current;

  useEffect(() => {
    edits.clear(); setFieldErrors({});
    // Through `write`, so this load waits behind earlier writes and a reply for a left issue is dropped.
    write('getState', base).then((r) => {
      if (!r) return;
      setSafety(r.safety); setActive(currentStep(r.state) ?? 'D8');
      onSummary?.(r.summary ?? '');
    }).catch((e) => setError(e.message));
  }, [issueKey]);

  // lock=false for field saves: the text boxes stay enabled so typing in the next box is not lost.
  const run = async (name, payload, lock = true) => {
    const f = payload?.action?.type === 'setField' ? `${payload.action.stepId}.${payload.action.field}` : null;
    if (lock) setBusy(true);
    setError(null);
    try {
      if (!(await write(name, payload))) return; // reply for an issue the user has left
      setSavedAt(new Date().toISOString());
      if (f) setFieldErrors((errs) => withoutKey(errs, f));
    } catch (e) {
      // A failed field save shows on its box; the box keeps the typed text until the next server reply (the edit is released).
      if (f) setFieldErrors((errs) => ({ ...errs, [f]: `Not saved: ${e.message}` })); else setError(e.message);
    } finally { if (lock) setBusy(false); }
  };
  const dispatch = (action) => run('dispatch', { action });
  const setData = (key, value) => dispatch({ type: 'setData', key, value });
  const saveField = (stepId, field, value) => run('dispatch', { action: { type: 'setField', stepId, field, value } }, false);

  if (!state) return <div className="ed-wrap">{error ? <ErrorMsg error={error} /> : <Loading label="Loading 8D" />}</div>;

  const p = progress(state);
  const step = STEPS.find((s) => s.id === active);
  const data = state.steps[active];
  const approved = Boolean(data.approvedBy);
  // Typing again clears that box's "Not saved" message; the next blur saves it again.
  const setLocal = (f, v) => {
    edits.type(active, f, v); setState((s) => edits.overlay(s));
    setFieldErrors((errs) => withoutKey(errs, `${active}.${f}`));
  };

  return (
    <div className="ed-wrap">
      {safety && <SectionMessage appearance="warning" title="Safety"><p>{SAFETY_MESSAGE}</p></SectionMessage>}
      <div className="ed-row"><span className="ed-muted">{p.approved} of {p.total} steps approved ({p.percent}%)</span><Saved at={savedAt} /></div>
      <div className="ed-progress" role="progressbar" aria-valuenow={p.percent} aria-valuemin={0} aria-valuemax={100}>
        <div style={{ width: `${p.percent}%` }} />
      </div>
      <Tabs id="ed-steps" selected={STEPS.findIndex((s) => s.id === active)} onChange={(i) => setActive(STEPS[i].id)}>
        <TabList>{STEPS.map((s) => <Tab key={s.id}>{state.steps[s.id].approvedBy ? `${s.id} ✓` : s.id}</Tab>)}</TabList>
      </Tabs>
      <div className="ed-row"><h3>{step.id}: {step.title}</h3>{approved ? <Lozenge appearance="success">Approved</Lozenge> : <Lozenge>Draft</Lozenge>}</div>
      {step.fields.map((f) => (
        <label key={f} className="ed-field">
          <span>{LABELS[f] ?? f}</span>
          <TextArea value={data.fields[f]} isDisabled={approved || busy} resize="smart" minimumRows={2}
            onChange={(e) => setLocal(f, e.target.value)}
            onBlur={(e) => saveField(active, f, e.target.value)} />
          <ErrorMsg error={fieldErrors[`${active}.${f}`]} />
        </label>
      ))}
      <ErrorMsg error={error} />
      <div className="ed-row">
        {approved ? (
          <Button isDisabled={busy} onClick={() => dispatch({ type: 'reopen', stepId: active })}>Reopen {active}</Button>
        ) : (
          <Button appearance="primary" isDisabled={busy || currentStep(state) !== active || gateProblems(state, active).length > 0}
            onClick={() => dispatch({ type: 'approve', stepId: active })}>Approve {active}</Button>
        )}
        {active === 'D2' && (
          // Automation button: disabled for safety-labelled work items.
          <Button isDisabled={safety || approved || busy} onClick={() => run('draftD2')}>Draft with 8D Coach</Button>
        )}
      </div>
      <GateMessage state={state} stepId={active} />
      {active === 'D3' && <div className="ed-row"><ContainmentClock state={state} /></div>}
      {active === 'D2' && <IsIsNotEditor value={state.data.isIsNot} disabled={approved || busy} onSave={(v) => setData('isIsNot', v)} />}
      {active === 'D4' && <CausesEditor value={state.data.causes} disabled={approved || busy} onSave={(v) => setData('causes', v)} />}
      {active === 'D6' && <VerificationEditor value={state.data.verification} disabled={approved || busy} onSave={(v) => setData('verification', v)} />}
      {active === 'D7' && <LookAcrossEditor list={state.data.lookAcross} fmeaRef={state.data.fmeaRef} disabled={approved || busy}
        onSave={async (v) => { await setData('lookAcross', v.lookAcross); await setData('fmeaRef', v.fmeaRef); }} />}
      {approved && <p className="ed-muted">Approved {data.approvedAt?.slice(0, 10)} by a team member.</p>}
      {['D2', 'D3', 'D4'].includes(active) && <SimilarCard base={base} />}
      {active === 'D4' && <FiveWhyCard base={base} write={write} approved={approved} />}
      {(active === 'D5' || active === 'D6') && (
        <CorrectiveActionsCard base={base} write={write} state={state} onReopen={() => dispatch({ type: 'reopen', stepId: 'D5' })}
          onState={() => write('getState').catch(() => {})} />
      )}
      {active === 'D8' && <ReportCard base={base} write={write} state={state} />}
      <p className="ed-muted">Assistive tool: a person reviews and approves every step.</p>
    </div>
  );
}
