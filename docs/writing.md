# Writing for this site

These rules cover every piece of text a visitor reads: labels, help text, metric explanations, messages, page
copy and the README. `npm run lint:copy` enforces the mechanical ones. The rest is on the reviewer.

## Rules

1. **Say what the thing is.** A label names the quantity: "Risk per trade", not "Your risk". A heading names the
   content: "Maximum drawdown", not "How bad can it get?".
2. **Every number has a unit.** `1%`, `$500`, `20 pips`, `250 trading days`. Put the unit in the input's suffix
   and in every result.
3. **One sentence per metric.** Every result metric has one plain sentence saying what it measures, written so
   a trader who has never seen the tool understands it. For example: "Share of simulated paths where the balance
   fell to your ruin level."
4. **Sentence case.** Capitalise the first word and proper nouns only, in headings, buttons and labels.
5. **No emoji, no exclamation marks.**
6. **No hype and no filler.** Cut words that sell instead of inform. See `scripts/banned-phrases.txt`. If a
   sentence still says the same thing after deleting a word, delete it.
7. **Be direct about bad news.** "This edge loses money on average after costs." Don't soften results.
8. **Messages say what happened and what was done about it.** "This link is incomplete or damaged. Loaded your
   last draft instead."
9. **Numbers in text match numbers on screen.** Never round differently in a sentence than in the table next
   to it.
10. **No advice voice.** The site shows what the simulation produced under the user's assumptions. It does not
    tell anyone what to trade.

## Words to use

| Use | Not |
|---|---|
| paths | scenarios, simulations (when you mean paths) |
| risk per trade | position risk, exposure |
| drawdown | DD (in visible text) |
| breach level | liquidation level, kill switch |
| expected net result | profit potential, ROI |
| evaluation | challenge |
| funded account | live account, real account |

## How the linter works

`scripts/lint-copy.mjs` scans `src/**/*.{astro,svelte,md,mdx}`, the string literals in `src/**/*.ts`, and
`README.md`. It fails on:

- emoji;
- an exclamation mark in visible text (not code operators such as `!==`);
- any phrase in `scripts/banned-phrases.txt` (case-insensitive, matched as whole words).

Code comments, test files and the harness pages are skipped. To allow a line on purpose, add
`lint-copy-ignore` in a comment on that line and give the reason in the pull request.
