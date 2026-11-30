# Superior MI Browser Extension

**[Live website · Install / Download / Demo](https://superior-mi-labs.github.io/Browser-Extension/)**

Local-first modular browser utilities and an interoperability workspace for Chromium browsers. v0.1.3 is a development foundation, not a finished AI bridge or ad blocker.

- [Architecture](docs/ARCHITECTURE.md)
- [Security](SECURITY.md)
- [Roadmap](docs/ROADMAP.md)
- [Distribution](docs/DISTRIBUTION.md)

## Local development
Requires Node.js 22+ and Python 3 for packaging. No runtime npm dependencies.
Run `npm test` and `npm run build`. Load the extension/ directory unpacked from chrome://extensions (or vivaldi://extensions). The build stages the Pages website and an extension ZIP in dist/. The Pages workspace is a separate, clearly labeled local demo; it never accesses the installed extension.

Click the toolbar icon for the primary interface. All current features work inside it; Expand opens the current view in a regular tab. No side-panel permission or layout changes.
