# Security and privacy

No telemetry, external messages, content scripts, native messaging, broad host permissions or AI access in v0.1. The optional GitHub Pages host permission is only requested by the update button. Chrome host permissions operate at origin scope; the checker itself fetches only the fixed release metadata URL, without credentials or redirects. The installed extension uses local storage for preferences and recent metadata-only activity. Echo message content is not persisted. The Pages demo is isolated in memory. All executable code ships in the extension package.

Do not expose a generic eval or remote shell. Treat page content and AI output as untrusted. Future adapters require per-endpoint and per-resource authorization, user confirmation for consequential actions, bounded execution, revocation and tests. Report security issues privately to the maintainers.

Since v0.1.3, the alarms permission schedules release metadata checks only after optional origin access has been granted. No automatic installation, browsing data upload, or remotely hosted executable code.
