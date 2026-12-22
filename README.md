# Superior MI Browser Extension

**[Live website · Install / Download / Demo](https://superior-mi-labs.github.io/Browser-Extension/)**

Local-first modular browser utilities and an interoperability workspace for Chromium browsers. The current development series includes a communication lab, registered adapters, early Shield domain blocking and an Ollama chat provider. It is a development release.

- [Architecture](docs/ARCHITECTURE.md)
- [Independent extension desktop](docs/DESKTOP.md) — locally packaged candidate with native Shield, Browser, Settings and Account windows; existing controls remain until qualified.
- [Security](SECURITY.md)
- [Roadmap](docs/ROADMAP.md)
- [Distribution](docs/DISTRIBUTION.md)

## Local development
Requires Node.js 22+ and Python 3 for packaging. No runtime npm dependencies.
Run `npm test` and `npm run build`. Load the extension/ directory unpacked from chrome://extensions (or vivaldi://extensions). The build stages the Pages website and an extension ZIP in dist/. The Pages workspace is a separate, clearly labeled local demo; it never accesses the installed extension.

Click the toolbar icon for a compact dashboard. Settings opens the full options workspace for advanced controls. Account opens a normal extension tab for the staging account diagnostic. The toolbar shows actual protection, connection and historical account-check status, never a fictitious signed-in session. Active-page inspection remains available only from the toolbar. No side panel.

## Bridge qualification
Open Connection Atlas in the installed extension, copy its extension ID into [Lab Alpha](https://superior-mi-labs.github.io/Browser-Extension/bridge-lab/alpha.html) and [Lab Beta](https://superior-mi-labs.github.io/Browser-Extension/bridge-lab/beta.html), then approve selected capabilities for both connections in the options workspace. Select a discovered operation (echo, uppercase or text statistics) and send non-sensitive test messages in either direction. Idle worker shutdown requires reconnecting and reapproval.

[Developer SDK](https://superior-mi-labs.github.io/Browser-Extension/sdk/) · [Integration guide](docs/SDK.md). Register installed Chromium extension adapters by ID in Connection Atlas. The public lab and adapters are isolated.

Installable example adapters and the SDK are available on the live developer page. Approved adapters need an explicit link before they can exchange requests.

## Superior MI Shield
Toggle Shield from the toolbar; configure domain lists and exceptions in Settings → Modules → Superior MI Shield. Opt in to local third-party blocking using the small starter list or your own domains, and add site exceptions when needed. No browsing history or ad counts are collected. The declarativeNetRequest permission is required and may trigger browser approval when upgrading.

## AI Chat Bridge
Open AI Chat Bridge from the toolbar shortcut or full options workspace, connect to Ollama on your own computer, select an installed model and chat. See [setup and limitations](docs/AI-CHAT.md). No API key required for the local endpoint. In Connection Atlas, expose the selected model and explicitly link a registered extension adapter to submit isolated prompts. See the SDK guide.

The compact toolbar uses native document scrolling; detailed views remain in the full options workspace.

Ollama chat now streams responses incrementally, with bounded generation and cancellation.

### Existing AI chat handoff
Select ChatGPT, Gemini, Grok or Claude in AI Chat Bridge. Optionally enter a conversation URL, connect and link an approved adapter in Connection Atlas. Review each incoming prompt, copy it into your chat manually, and return a reviewed reply. No chat-page access, API credentials or automatic submission. See the [SDK guide](docs/SDK.md).

### Responsible use
Use this software only with accounts, data and systems you are authorized to access, and comply with applicable service terms and law. This development software is provided as-is, without warranties to the extent permitted by applicable law. Review data before sharing it. Users are responsible for their choices and actions; this notice does not override mandatory legal obligations or third-party rights.

Request-only gateway companion pilot: local echo qualification, not an authenticated remote ChatGPT connection.

Download the [local gateway companion](https://superior-mi-labs.github.io/Browser-Extension/sdk/) for echo-only SDK qualification. No remote authentication or ChatGPT connection yet.

Gateway text frame validation and independent companion deadlines hardened. No production transport yet.

## Browser Tools
Open the toolbar on an ordinary web page and select Browser Tools. Inspect its title and origin, or select non-editable page text before opening the toolbar and choose Read selected text. No automatic collection, storage or external AI access. Uses `activeTab` and `scripting` permissions, not broad website host access.

Open Command Center for searchable local commands, the live capability explorer and metadata-only diagnostics. See [release roadmap](docs/ROADMAP.md). No shell or remote executor.

Connection Atlas now filters endpoint views and monitors/cancels individual in-flight relay requests. Gateway companion supports a dedicated local session tab. No remote browser access is enabled.

Connection Atlas previews the exact directional operations permitted by each eligible link. No new external capabilities.

Connection Atlas distinguishes transport connections from directional authorized operations, supports graph zoom/fit, and shows selected endpoint relationships.

Local Bridge Linux diagnostic pilot: optional native messaging permission, separately installed one-shot host, fixed diagnostic and echo only. [Install/remove guide](docs/LOCAL-BRIDGE.md). No filesystem access or shell.

Local Bridge supports user-created exact-file grants (small UTF-8 text only), no directory scanning or remote access. See [guide](docs/LOCAL-BRIDGE.md).

Gateway companion development identity and optional OAuth callback verification prepared; no live companion authentication or remote transport.

### Browser DCI development candidate

See [Browser DCI](docs/BROWSER-DCI.md) for the new local site-permission
catalog, optional tab/window workbench and separately built debugger diagnostics.
These are candidate features, not a published release or remote AI device route.
