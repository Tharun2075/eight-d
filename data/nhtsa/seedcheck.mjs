// Contrast only: the same shipped parser on the app's own synthetic demo complaints (labelled lines, written for it).
import { draft5W2H, UNKNOWN, FIELD_NAMES } from '../../src/lib/eightd.js';
import { demoCases } from '../../src/lib/seed.js';
const K = Object.keys(FIELD_NAMES);
const c = demoCases(Date.parse('2026-12-18T12:00:00Z'));
const n = c.map((x) => K.filter((k) => draft5W2H({ fields: { description: x.description } })[k] !== UNKNOWN).length);
console.log(`seed (synthetic, description only): n=${n.length} per-case=${n.join(',')} mean=${(n.reduce((a, b) => a + b, 0) / n.length).toFixed(2)}/7`);
