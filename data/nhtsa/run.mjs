// Runs the SHIPPED parser (imported unchanged from src/lib/eightd.js) on the 50 sampled complaints.
// Usage: node run.mjs   -> results.csv, results-values.jsonl
import { readFileSync, writeFileSync } from 'node:fs';
import { draft5W2H, FIELD_NAMES, UNKNOWN } from '../../src/lib/eightd.js';

const KEYS = Object.keys(FIELD_NAMES); // what, where, when, who, why, how, howMany
const CREATED = '2026-12-18T12:00:00.000Z'; // a new Jira work item's creation time (fallback for "when")
const rows = readFileSync('sample50.jsonl', 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
const out = [['odino', 'ldate', 'components', 'words',
  ...KEYS.map((k) => `text_${k}`), 'text_filled', 'text_unknown_fields',
  ...KEYS.map((k) => `jira_${k}`), 'jira_filled', 'jira_unknown_fields'].join(',')];
const vals = [];
for (const r of rows) {
  // Mode "text": only the complaint text pasted as the description (what the parser reads by itself).
  const t = draft5W2H({ fields: { description: r.cdescr } });
  // Mode "jira": the same text in a new work item whose summary is NHTSA's own vehicle + component line.
  const summary = `${r.make} ${r.model} ${r.year}: ${r.components.join(', ')}`;
  const j = draft5W2H({ fields: { summary, description: r.cdescr, created: CREATED } });
  const f = (d) => KEYS.map((k) => (d[k] === UNKNOWN ? 0 : 1));
  const tf = f(t), jf = f(j);
  out.push([r.odino, r.ldate, q(r.components.join('; ')), r.cdescr.split(/\s+/).filter(Boolean).length,
    ...tf, tf.reduce((a, b) => a + b, 0), q(t.missing.join(' ')),
    ...jf, jf.reduce((a, b) => a + b, 0), q(j.missing.join(' '))].join(','));
  vals.push({ odino: r.odino, summary, text: Object.fromEntries(KEYS.map((k) => [k, t[k]])), jira: Object.fromEntries(KEYS.map((k) => [k, j[k]])) });
}
writeFileSync('results.csv', out.join('\n') + '\n');
writeFileSync('results-values.jsonl', vals.map((v) => JSON.stringify(v)).join('\n') + '\n');
console.log('wrote', rows.length, 'rows');
