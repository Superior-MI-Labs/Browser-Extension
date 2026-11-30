# Superior MI Browser Extension

**[Live website · Install / Download / Demo](https://superior-mi-labs.github.io/Browser-Extension/)**

Local-first modular browser utilities and an interoperability workspace for Chromium browsers. v0.3.3 includes a communication lab, registered adapters, early Shield domain blocking and an Ollama chat provider. It is a development release.

- [Architecture](docs/ARCHITECTURE.md)
- [Security](SECURITY.md)
- [Roadmap](docs/ROADMAP.md)
- [Distribution](docs/DISTRIBUTION.md)

## Local development
Requires Node.js 22+ and Python 3 for packaging. No runtime npm dependencies.
Run `npm test` and `npm run build`. Load the extension/ directory unpacked from chrome://extensions (or vivaldi://extensions). The build stages the Pages website and an extension ZIP in dist/. The Pages workspace is a separate, clearly labeled local demo; it never accesses the installed extension.

Click the toolbar icon for the primary interface. All current features work inside it; Expand opens the current view in a regular tab. No side-panel permission or layout changes.

## Bridge qualification
Open Connection Atlas in the installed extension, copy its extension ID into [Lab Alpha](https://superior-mi-labs.github.io/Browser-Extension/bridge-lab/alpha.html) and [Lab Beta](https://superior-mi-labs.github.io/Browser-Extension/bridge-lab/beta.html), then approve selected capabilities for both connections in the toolbar. Select a discovered operation (echo, uppercase or text statistics) and send non-sensitive test messages in either direction. Idle worker shutdown requires reconnecting and reapproval.

[Developer SDK](https://superior-mi-labs.github.io/Browser-Extension/sdk/) · [Integration guide](docs/SDK.md). Register installed Chromium extension adapters by ID in Connection Atlas. The public lab and adapters are isolated.

Installable example adapters and the SDK are available on the live developer page. Approved adapters need an explicit link before they can exchange requests.

## Superior MI Shield
Open Modules → Superior MI Shield in the toolbar. Opt in to local third-party blocking using the small starter list or your own domains, and add site exceptions when needed. No browsing history or ad counts are collected. The declarativeNetRequest permission is required and may trigger browser approval when upgrading.

## AI Chat Bridge
Open AI Chat Bridge in the toolbar, connect to Ollama on your own computer, select an installed model and chat. See [setup and limitations](docs/AI-CHAT.md). No API key required for the local endpoint. In Connection Atlas, expose the selected model and explicitly link a registered extension adapter to submit isolated prompts. See the SDK guide.

The toolbar uses native document scrolling, sticky navigation and a return-to-top control. All views remain accessible in constrained popup heights.

Ollama chat now streams responses incrementally, with bounded generation and cancellation.
