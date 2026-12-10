// Checks WCAG 2.2 contrast for every token pair the UI relies on, in both themes.
// Text pairs need 4.5:1, UI component and focus pairs 3:1. Exits non-zero on failure.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const css = readFileSync(fileURLToPath(new URL('../src/styles/tokens.css', import.meta.url)), 'utf8');

function block(selector) {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
}

const light = block(':root');
const themes = { light, dark: { ...light, ...block(":root[data-theme='dark']") } };

const TEXT = 4.5;
const UI = 3;
const pairs = [
  ...['page', 'surface', 'surface-2'].flatMap((bg) => [
    ['text', bg, TEXT], ['text-2', bg, TEXT], ['accent', bg, TEXT], ['focus', bg, UI], ['control-border', bg, UI],
  ]),
  ['accent-ink', 'accent', TEXT],
  ['good', 'surface', TEXT], ['bad', 'surface', TEXT], ['warn', 'surface', TEXT],
  ['warn', 'warn-bg', TEXT], ['bad', 'bad-bg', TEXT], ['text', 'warn-bg', TEXT], ['text', 'bad-bg', TEXT],
  ...[1, 2, 3, 4, 5].flatMap((n) => ['surface', 'surface-2'].map((bg) => [`series-${n}`, bg, UI])),
];

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

let failed = 0;
for (const [name, t] of Object.entries(themes)) {
  for (const [fg, bg, min] of pairs) {
    const r = ratio(t[fg], t[bg]);
    if (r < min) {
      failed++;
      console.log(`FAIL ${name}: --${fg} ${t[fg]} on --${bg} ${t[bg]} = ${r.toFixed(2)}:1 (needs ${min}:1)`);
    }
  }
}
console.log(failed ? `${failed} pair(s) below WCAG AA.` : `All ${pairs.length * 2} token pairs meet WCAG AA in both themes (series-1 to series-5 checked against surface and surface-2).`);
process.exitCode = failed ? 1 : 0;
