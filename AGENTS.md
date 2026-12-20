# Browser Extension coding contract

Read README.md, [architecture](docs/ARCHITECTURE.md), [security](SECURITY.md), [roadmap](docs/ROADMAP.md) and [distribution](docs/DISTRIBUTION.md) for the task. This repository owns the installed extension's local registry, approval/routing and local utilities. The worker owns state; UI is a projection. The static Pages demo remains separately isolated and has no installed-extension authority.

Keep browser and provider permissions explicit, local grants scoped, and untrusted page/AI data separate from instructions. Never introduce a generic executor or silently broaden permissions. Respect the exact independent and private paired qualification and owner approval in DISTRIBUTION.md; do not publish from a passing unit test alone.

With Node 22+ and Python 3: `npm test` and `npm run build`. Follow the existing packaged Chromium checks and use a dedicated test profile for UI regressions. Do not change the manifest version merely for documentation.

## Shared agent-assisted development

Follow the [Superior MI agent-assisted engineering standard](https://github.com/Superior-MI-Labs/.github/blob/main/docs/architecture/AGENT-CODING.md) for coding tasks, within this repository's existing owner, scope and release gates.

- Start from live branch/revision, applicable instructions and relevant source/tests; check ongoing PRs. Clarify the outcome and acceptance evidence; isolate independent changes and keep one owner per responsibility.
- Reproduce or characterize behavior first when feasible; make a focused patch, then run the existing applicable checks. For UI changes, inspect actual local/fixture behavior. Never weaken tests or invent verification.
- Review the exact diff; report revision, checks and actual outcomes, limitations and remaining gates. No new privileges, paid usage, external effects or release authority are granted by these instructions.
