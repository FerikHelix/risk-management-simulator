// Copy linter: fails on emoji, exclamation marks and banned phrases in visible text.
// See docs/writing.md. Usage: node scripts/lint-copy.mjs [files...]  (defaults to the whole site)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const VISIBLE_ATTRS = new Set([
  'aria-label', 'aria-description', 'title', 'placeholder', 'alt', 'label', 'help', 'explanation',
  'description', 'caption', 'summary', 'content',
]);
const SKIP = [/[\\/]components[\\/]harness[\\/]/, /\[harness\]\.astro$/];
const EMOJI = /\p{Extended_Pictographic}/u;

export function loadBanned(text = readFileSync(join(ROOT, 'scripts', 'banned-phrases.txt'), 'utf8')) {
  return text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}

/** Blank everything except visible text, keeping newlines so offsets map to the same lines. */
function blank(s) {
  return s.replace(/[^\n]/g, ' ');
}

/** Keeps only string literal contents from code; comments and code become spaces. */
export function maskCode(src) {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (c === '/' && n === '/') {
      const end = src.indexOf('\n', i);
      const stop = end === -1 ? src.length : end;
      out += blank(src.slice(i, stop));
      i = stop;
    } else if (c === '/' && n === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end === -1 ? src.length : end + 2;
      out += blank(src.slice(i, stop));
      i = stop;
    } else if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      let body = '';
      while (j < src.length && src[j] !== c) {
        if (src[j] === '\\') {
          body += '  ';
          j += 2;
          continue;
        }
        if (c === '`' && src[j] === '$' && src[j + 1] === '{') {
          let depth = 1;
          let k = j + 2;
          while (k < src.length && depth > 0) {
            if (src[k] === '{') depth++;
            else if (src[k] === '}') depth--;
            k++;
          }
          body += maskCode(src.slice(j + 2, k - 1)).padStart(k - j, ' ');
          j = k;
          continue;
        }
        if (c !== '`' && src[j] === '\n') break; // unterminated: treat as code
        body += src[j];
        j++;
      }
      out += ' ' + body + (j < src.length ? ' ' : '');
      i = j + 1;
    } else {
      out += c === '\n' ? '\n' : ' ';
      i++;
    }
  }
  return out.slice(0, src.length);
}

/** Visible text of Astro/Svelte markup: text nodes, visible attributes, string literals in {expressions}. */
export function maskMarkup(src) {
  let s = src;
  // frontmatter and <script> bodies are code; <style> and comments are invisible
  s = s.replace(/^---\r?\n[\s\S]*?\r?\n---/, (m) => maskCode(m));
  s = s.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (_m, a, body, b) => blank(a) + maskCode(body) + blank(b));
  s = s.replace(/<style\b[\s\S]*?<\/style>/gi, blank);
  s = s.replace(/<!--[\s\S]*?-->/g, blank);
  let out = '';
  let i = 0;
  while (i < s.length) {
    if (s[i] === '{') {
      const end = matchBrace(s, i);
      out += ' ' + maskCode(s.slice(i + 1, end)) + ' ';
      i = end + 1;
    } else if (s[i] === '<' && /[A-Za-z/!]/.test(s[i + 1] ?? '')) {
      const end = tagEnd(s, i);
      out += maskTag(s.slice(i, end + 1));
      i = end + 1;
    } else {
      out += s[i];
      i++;
    }
  }
  return out;
}

function matchBrace(s, i) {
  let depth = 0;
  for (let k = i; k < s.length; k++) {
    if (s[k] === '{') depth++;
    else if (s[k] === '}' && --depth === 0) return k;
  }
  return s.length - 1;
}

function tagEnd(s, i) {
  let k = i + 1;
  let quote = null;
  while (k < s.length) {
    const ch = s[k];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '{') k = matchBrace(s, k);
    else if (ch === '>') return k;
    k++;
  }
  return s.length - 1;
}

function maskTag(tag) {
  let out = blank(tag);
  const attr = /([A-Za-z_:][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)'|\{)/g;
  let m;
  while ((m = attr.exec(tag))) {
    const name = m[1].toLowerCase();
    if (m[2] === '{') {
      const start = m.index + m[0].length - 1;
      const end = matchBrace(tag, start);
      const code = maskCode(tag.slice(start + 1, end));
      out = out.slice(0, start + 1) + code + out.slice(end);
      attr.lastIndex = end + 1;
    } else if (VISIBLE_ATTRS.has(name)) {
      const value = m[3] ?? m[4];
      const start = m.index + m[0].length - 1 - value.length;
      out = out.slice(0, start) + value + out.slice(start + value.length);
    }
  }
  return out;
}

/** Markdown: everything except fenced code, inline code, HTML comments and link targets. */
export function maskMarkdown(src) {
  return src
    .replace(/```[\s\S]*?```/g, blank)
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/`[^`\n]*`/g, blank)
    .replace(/\]\(([^)]*)\)/g, (m) => blank(m))
    .replace(/!\[/g, ' ['); // image syntax, not an exclamation mark
}

export function lintText(file, src, banned = loadBanned()) {
  const ext = extname(file);
  const masked =
    ext === '.ts' || ext === '.js' || ext === '.mjs' ? maskCode(src)
    : ext === '.md' || ext === '.mdx' ? maskMarkdown(src)
    : maskMarkup(src);
  const srcLines = src.split('\n');
  const lines = masked.split('\n');
  const patterns = banned.map((p) => ({
    phrase: p,
    re: new RegExp(`(^|[^\\p{L}\\p{N}])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?=$|[^\\p{L}\\p{N}])`, 'iu'),
  }));
  const problems = [];
  lines.forEach((line, idx) => {
    if (srcLines[idx]?.includes('lint-copy-ignore')) return;
    if (EMOJI.test(line)) problems.push({ line: idx + 1, message: `emoji "${line.match(EMOJI)[0]}"` });
    if (/!/.test(line)) problems.push({ line: idx + 1, message: 'exclamation mark in visible text' });
    for (const { phrase, re } of patterns) {
      if (re.test(line)) problems.push({ line: idx + 1, message: `banned phrase "${phrase}"` });
    }
  });
  return problems;
}

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc);
    else if (/\.(astro|svelte|ts|md|mdx)$/.test(name) && !name.endsWith('.d.ts')) acc.push(p);
  }
  return acc;
}

function main(argv) {
  const files = argv.length ? argv : [...walk(join(ROOT, 'src')), join(ROOT, 'README.md')];
  const banned = loadBanned();
  let count = 0;
  for (const f of files) {
    if (SKIP.some((re) => re.test(f))) continue;
    let src;
    try {
      src = readFileSync(f, 'utf8');
    } catch {
      continue; // e.g. README.md not written yet
    }
    for (const p of lintText(f, src, banned)) {
      count++;
      console.log(`${relative(ROOT, f).split(sep).join('/')}:${p.line}  ${p.message}`);
    }
  }
  console.log(count ? `${count} copy problem(s). See docs/writing.md.` : 'Copy check passed.');
  return count ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = main(process.argv.slice(2));
}
