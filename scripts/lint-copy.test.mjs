import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { lintText } from './lint-copy.mjs';

const fixture = (name) => readFileSync(new URL(`../tests/fixtures/copy/${name}`, import.meta.url), 'utf8');

describe('copy linter', () => {
  it('reports banned phrases, emoji and exclamation marks with line numbers', () => {
    const problems = lintText('Bad.svelte', fixture('Bad.svelte'));
    expect(problems).toEqual(expect.arrayContaining([
      { line: 7, message: 'banned phrase "supercharge"' },
      { line: 8, message: 'exclamation mark in visible text' },
      { line: 8, message: 'emoji "🚀"' },
      { line: 9, message: 'banned phrase "dive into"' },
      { line: 10, message: 'banned phrase "unlock"' },
    ]));
    // code on line 3 ("!==" and a string literal) is not a problem
    expect(problems.some((p) => p.line === 3)).toBe(false);
  });

  it('flags "supercharge your trading" in a component', () => {
    expect(lintText('X.astro', '<p>Supercharge your trading</p>')).toEqual([{ line: 1, message: 'banned phrase "supercharge"' }]);
  });

  it('passes clean source: code operators, comments, class names and styles are ignored', () => {
    expect(lintText('Good.svelte', fixture('Good.svelte'))).toEqual([]);
  });

  it('honours lint-copy-ignore', () => {
    expect(lintText('a.md', 'Stop! <!-- lint-copy-ignore: quoting a user -->')).toEqual([]);
  });

  it('does not treat markdown image syntax as an exclamation mark', () => {
    expect(lintText('a.md', '![Home page](docs/shot.png)')).toEqual([]);
  });

  it('does not treat markdown image syntax as an exclamation mark', () => {
    expect(lintText('a.md', '![Home page](docs/shot.png)')).toEqual([]);
  });

  it('lints markdown prose but not code', () => {
    expect(lintText('a.md', 'Run `if (!x)` here.\n\n```js\nalert("hi!")\n```\nA seamless flow.'))
      .toEqual([{ line: 6, message: 'banned phrase "seamless"' }]);
  });
});
