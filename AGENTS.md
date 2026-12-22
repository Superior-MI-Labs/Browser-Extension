# Browser Extension coding contract

The worker owns state, the local registry, approvals/routing and local utilities; UI is a projection. The static Pages demo is isolated and has no installed-extension authority. Start with live revision, relevant source/tests and overlapping PRs.

## Load only relevant sections
- Extension desktop/appearance: [local product boundary](docs/DESKTOP.md); all shell, app UI and assets are packaged here. Preserve worker ownership and security/release gates.
- UI/local module: README local setup, relevant [architecture](docs/ARCHITECTURE.md) owner/contract.
- Permissions, identity, provider, bridge or external access: [security](SECURITY.md) and affected architecture/owner contracts.
- Feature sequencing: relevant [roadmap](docs/ROADMAP.md) checkpoint.
- Package/publication: [distribution](docs/DISTRIBUTION.md), exact independent and private paired qualification plus owner approval.

Keep browser/provider permissions explicit, local grants scoped and page/AI data untrusted. No generic executor or silently expanded permission. No publication from a passing unit test alone; follow existing exact release gates.

Node 22+ and Python 3: `npm test`, `npm run build`. Follow existing packaged Chromium checks; dedicate a test profile to UI regressions. No manifest version change merely for docs. Follow [shared agent engineering standard](https://github.com/Superior-MI-Labs/.github/blob/main/docs/architecture/AGENT-CODING.md) with focused context, observed outcomes and exact revision review; no new external authority.
