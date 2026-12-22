# Browser DCI: local settings and workbench candidate

This candidate extends the installed extension's existing worker and standalone
workspace; it does not add a second gateway, registry, authentication system or
remote tool endpoint. The optional Linux Desktop Bridge remains independent.
The website-only preview and ordinary extension build work without installing
native software. The debugger-enabled development build uses the browser's
required debugger permission and must be considered separately for distribution.

## Site settings versus extension permissions

Chromium's site settings screen includes permissions for extension-origin pages
and ordinary websites. Those are not the same as the browser extension manifest
permissions, device chooser grants, operating-system permissions or DCI routing
grants. A visible Allow state is not authorization to capture data or operate
on behalf of an AI client.

The candidate's complete 33-row catalog is defined in
`extension/site-permission-catalog.js`. These are the exact categories from
the provided Chromium settings list:

| Browser UI category | Supported interface in this candidate |
|---|---|
| Location | Effective content setting, Block/Ask; own-context permission query; one-time local position after explicit browser permission. |
| Camera | Effective content setting, Block/Ask; own-context permission query; visible 20-second local camera preview; no recording/transfer. |
| Microphone | Effective content setting, Block/Ask; own-context permission query; 20-second local microphone test; no recording/playback/transfer. |
| Motion sensors | Own-context permission query and one bounded motion sample where supported. |
| Notifications | Effective content setting, Block/Ask; own-context permission query; fixed local test notification after browser consent. |
| JavaScript | Effective content setting, Allow/Block. |
| Images | Effective content setting, Allow/Block. |
| Pop-ups and redirects | Effective pop-up setting, Allow/Block; not arbitrary redirection policy. |
| Intrusive ads | Browser-managed enforcement; existing Shield request filtering is distinct. |
| Background sync | Own-context permission query where supported; sync job API not implemented. |
| Sound | Per-tab mute/unmute in workbench; site-wide sound policy not exposed. |
| Automatic downloads | Effective content setting, Block/Ask; actual download management not implemented. |
| MIDI device control & reprogram | Own-context MIDI sysex permission query and basic MIDI input/output counts; sysex not requested or sent. |
| USB devices | Browser WebUSB chooser; no opening/sending device data. |
| Serial ports | Browser Web Serial chooser; no port opening or transfer. |
| File editing | File System Access chooser, bounded local text read and reviewed save destination. |
| HID devices | Browser WebHID chooser; no opening or reports. |
| Protected content IDs | Browser DRM/EME policy; no generic per-site extension setter. |
| Clipboard | Effective content setting on Chrome 121+, Block/Ask; own-context clipboard-read query and explicit bounded local text read/write; no background read. |
| Payment handlers | Own-context permission query where supported; payment handler flows not implemented. |
| Insecure content | Browser security policy; no generic extension setter; no weakening of mixed-content security. |
| JavaScript optimization & security | Browser-managed runtime/security policy. |
| Third-party sign-in | Federated Credential Management and browser/account consent; not an auth bypass. |
| Augmented reality | WebXR session-support query; immersive session not started. |
| Virtual reality | WebXR session-support query; immersive session not started. |
| Your device use | Browser-managed device activity; own-context Idle Detection permission query where supported. |
| Window management | Own-context screen dimensions after browser consent; extension workbench separately controls ordinary browser windows. |
| Fonts | Own-context Local Font Access permission query and bounded family names after browser consent. |
| Automatic picture-in-picture | Browser/media-specific feature and policy; no generic per-site extension setter. |
| Scrolling and zooming shared tabs | Capture controller support and selected shared tab consent; not implemented. |
| Web app installations | Browser-mediated application install prompt; no generic silent install. |
| Local network | Browser local-network prompt and host/network rules; no hardware/network scanning or generic per-site setter. |
| Apps on device | Browser-managed installed-app/protocol integration; no arbitrary OS app access. |

The Usage section is not a permission: the website and extension page can
explicitly request their own origin's estimated storage usage and quota.
This is not exact storage measurement of another origin or the entire browser.

Official API references:

- https://developer.chrome.com/docs/extensions/reference/api/contentSettings
- https://developer.chrome.com/docs/extensions/reference/api/permissions
- https://developer.chrome.com/docs/extensions/reference/api/tabs
- https://developer.chrome.com/docs/extensions/reference/api/windows
- https://developer.chrome.com/docs/extensions/reference/api/debugger
- https://developer.mozilla.org/en-US/docs/Web/API/Permissions/query
- https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access

The contentSettings API is narrower than the settings UI. For Chrome variants
and versions exposing different properties, unsupported or failed queries are
shown explicitly rather than manufacturing a permission state. Camera,
microphone, location, notifications, clipboard and automatic-download access
can be inspected and restricted here; enabling new sensitive access must
remain a browser/user consent action. Rules use the exact canonical HTTP(S)
scheme, hostname and port; no wildcards, private browsing, arbitrary patterns,
global defaults, extension URLs, file URLs or silent granting. The API can
clear **all rules owned by this extension for a category**, not remove one
arbitrary rule by pattern. The local UI makes that scope explicit, and clears
its own rules before requesting permission removal. Direct settings changes
outside the app and policy overrides remain under browser authority.

## Local browser workbench

Optional `tabs` access is requested only by a human in the standalone
workbench. The worker lists at most 200 ordinary non-incognito web tabs:
origin, bounded title, tab/window ID, index, active/pinned/muted/group state.
No raw URL path, query, fragment, page contents, cookies or history in the
result. It does not persist the list or share it with external endpoints.

The following fixed local operations are implemented:

- Create an ordinary HTTP(S) tab or normal window; list and review targets.
- Tab activate, reload, history back/forward, duplicate, pin/unpin,
  mute/unmute, per-tab zoom (50–200%), move within the same window,
  navigate to an explicitly entered ordinary URL, group/ungroup and close.
- Focus, maximize, minimize, restore and resize the selected tab's normal
  browser window; close a window only when it contains exactly one reviewed
  ordinary tab. Multi-tab window closing is intentionally not offered here.
- Re-read selected tab/window metadata and origin before actions; reject
  stale targets, incognito, internal pages, non-web URLs and arbitrary
  methods. Browser-returned completion means the API accepted the request,
  not that a page load, navigation or arbitrary OS operation was verified.

No remote tool dispatch or automated multi-tab sequences. Group metadata
editing, cross-window moving, bookmarks/history/download providers and
remaining browser families require their own qualified adapters.

## Debugger-enabled development build

`npm run build:debugger` creates the standard build and a separate
`dist-debugger/superior-mi-debugger-development.zip` with an explicit required
`debugger` permission and distinct development name. This output is not part
of public Pages distribution. The standard browser extension package never adds
debugger to required or optional permissions. A user choosing the debugger
build sees Chromium's own warning and needs optional tab access as well.

Debugger inspection is one short local session on the reviewed ordinary tab.
It reads only numeric layout metrics and an allowlist of numeric performance
metrics; no arbitrary CDP command or arguments, expressions, page contents,
camera, microphone, cookies, raw network diagnostics or screenshots are
exported. The worker serializes an active attachment, revalidates the target,
stops on navigation, tab close, browser detach, permission removal, explicit
cancellation or a deadline, and detaches in cleanup. A late attachment is
detached before a new inspection can begin; an unconfirmed detach is a fault,
not success. User-visible Chrome warning/stop controls must remain intact.
All other debugger families remain unimplemented. The development build is not
a recommendation to grant debugger permission to all end users.

## Website and extension page device workbench

The shared nonprivileged web provider invokes browser-mediated APIs directly from
a trusted user click in the visible page. No extension manifest permission is
added, no worker dispatch or native companion is needed, and corresponding site
permission states still apply. Supported features are detected rather than
assumed. A single camera or microphone preview expires after 20 seconds, stops
when hidden/closed or cancelled, and discards a stream returned after
cancellation; there is no recording, audio playback or transfer. The user can
choose a text file up to 64 KiB, save entered text through the browser's file
picker, read or write up to 4 KiB of clipboard text, request one location or
motion sample, or choose USB/HID/serial/Bluetooth resources without opening or
sending device commands. Basic MIDI access returns counts without sysex.
Local fonts, authorized screen dimensions, WebXR support and a fixed local
notification are conditional on browser and device support. Outputs stay in the
page, are cleared when hidden or requested and are never routed to an AI.
Real hardware/permission UI qualification is required on the host; chooser
selection is not a qualified protocol-specific I/O adapter.

## Qualification and remaining architecture

Unit fixtures exercise strict schemas, sender and permission boundaries,
exact-origin patterns, no broad or silent access, denied actions, bounded
responses, revocation and debugger cleanup. The existing packaged Chromium
suite exercises website-only/no-grant modes, actual per-port settings, real tab
operations, and the separate debugger candidate on synthetic loopback content.
Fixture-only manifest pre-grants do not prove real browser permission prompts
or a user's installed browser behavior. Exact-head independent browser CI,
paired Hub qualification and the existing release-owner gates remain required.

The first native expansion was independently qualified in PR #65 and is integrated into this combined candidate. See the [121-family qualification ledger](DCI-QUALIFICATION.md) for the current complete scope and partial coverage. These browser DCI modules extend partial
`browser.siteSettings`, `browser.permissions`, `browser.tabs`,
`browser.tabGroups`, `browser.windows`, `browser.navigation`,
`web.storage`, `debug.session`, `debug.page` and `debug.performance`
coverage; none claims a complete family. All other planned browser/web/debugger
and native families retain their original operation-level scope. The existing
host and gateway owners still must qualify device pairing, consent, revocation,
request isolation and per-operation policy before any privileged AI or remote
route. No public release, elevated permissions, native background service,
generic shell or generic debugger transport is established by this candidate.
