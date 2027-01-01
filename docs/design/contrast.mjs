// node docs/design/contrast.mjs  →  checks the colour pairs in tokens.css (WCAG AA)
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../../client/src/styles/tokens.css', import.meta.url), 'utf8');
const [light, dark] = css.split('@media (prefers-color-scheme: dark)');
const vars = (s) => Object.fromEntries([...s.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const L = ['high', 'medium', 'low', 'none'];
const text = [['ink', 'bg'], ['ink', 'surface'], ['ink', 'surface-2'], ['ink-2', 'bg'], ['ink-2', 'surface'], ['ink-2', 'surface-2'], ['on-accent', 'accent'], ['ink', 'mark'], ...L.map((l) => ['ink', `${l}-bg`])];
const shape = [['line-strong', 'surface'], ['focus', 'surface'], ['focus', 'bg'], ...L.flatMap((l) => [[l, 'surface'], [l, `${l}-bg`]])];
let bad = 0;
for (const [name, v] of [['light', vars(light)], ['dark', { ...vars(light), ...vars(dark) }]]) {
  for (const [pairs, min] of [[text, 4.5], [shape, 3]]) for (const [a, b] of pairs) {
    const r = ratio(v[a], v[b]);
    if (r < min) { bad++; console.log(`FAIL ${name}: ${a} on ${b} is ${r.toFixed(2)}, needs ${min}`); }
  }
}
console.log(bad ? `${bad} pairs fail` : 'All colour pairs pass WCAG AA in light and dark');
process.exitCode = bad ? 1 : 0;
