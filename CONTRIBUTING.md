# Contributing

Three workstreams run in parallel, each planned as an OpenSpec change under `openspec/changes/`. Each one owns its own files. Keeping to these boundaries is what lets the three branches merge without conflicts.

## Who owns what

| Change | Owns |
|---|---|
| `setup-site-and-engine` (A) | `package.json`, `package-lock.json`, `astro.config.mjs`, `deploy-paths.mjs`, `deploy-paths.d.mts`, `tsconfig.json`, `svelte.config.js`, `vitest.config.ts`, `playwright.config.ts`, `.github/**`, `README.md`, `CONTRIBUTING.md`, `docs/**`, `scripts/**`, `src/engine/**`, `src/workers/**`, `src/lib/**`, `src/components/ui/**`, `src/layouts/**`, `src/styles/**`, `src/pages/index.astro`, `src/pages/404.astro`, `src/pages/[harness].astro`, `tests/**` except the feature folders below |
| `add-sizing-comparison` (B) | `src/features/sizing/**`, `src/pages/sizing.astro`, `tests/unit/sizing/**`, `tests/e2e/sizing*` |
| `add-prop-firm-simulator` (C) | `src/features/prop/**`, `src/pages/prop-firm.astro`, `tests/unit/prop/**`, `tests/e2e/prop*`, and one line per ruleset in `src/engine/rules/registry.ts` |

A created `src/pages/sizing.astro` and `src/pages/prop-firm.astro` as placeholders. From the end of A's task group 1, B and C own them.

## Dependencies

All planned dependencies are installed by A. If B or C needs a new package, open a small separate pull request that changes only `package.json` and the lockfile, so the lockfile has a single writer.

## The engine contract

`src/engine/types.ts` is the contract between the engine and the feature tools. Feature code imports from `src/engine/index.ts` (types, defaults, `runSimulation`, `runBatch`) and from nothing else inside `src/engine`.

- **Additive optional fields:** allowed. Note them in the pull request description.
- **Any other change** (renaming, removing, changing a type or a meaning): needs sign-off from the owners of all three changes before it merges.

All rates and percentages in the contract are fractions: `0.01` means 1%.

## Writing

Every piece of interface text follows `docs/writing.md`. Run `npm run lint:copy` before pushing. CI runs it too.

## Checks before a pull request

```
npm run check
npm test
npm run lint:copy
npm run build
npm run test:e2e
```

## Visual baselines

The audit spec (`tests/e2e/audit.spec.ts`) compares screenshots against baselines in `tests/e2e/audit.spec.ts-snapshots/`. Baselines must come from CI, never from a local run: font and canvas rendering differ between a development machine and the ubuntu CI runner, so locally generated PNGs fail or flake there.

To regenerate them after an intentional layout change:

1. Let CI generate them with the **Update visual baselines** workflow (`.github/workflows/update-visual-baselines.yml`): pushes to the change branch run it automatically, and once the workflow is on the default branch it can also be dispatched manually with mode `update`.
2. Download the `visual-baselines` artifact from that run and review the PNG diff.
3. Commit the PNG files into `tests/e2e/audit.spec.ts-snapshots/`.
4. Optionally dispatch the same workflow with mode `compare` to verify the committed baselines pass in CI.

Screenshot comparisons only run in CI. Locally, the audit spec still runs its overflow and accessibility checks, and running it locally with `--update-snapshots` writes PNGs that must be deleted, not committed.
