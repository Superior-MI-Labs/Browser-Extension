# Security boundary — desktop engine

This isolated development build has a Manifest V3 action popup, local pages, no privileged browser permissions, no host permissions, no background worker, no content scripts, no externally connectable interface, no device/native access and no update URL. CSP only allows packaged scripts; connect-src none and object-src none. No authentication or external API links. Its extension identity and presentation storage must remain separate from the existing release during development.

All registered apps are packaged and trusted at build time; declared capability names provide a narrow framework API, **not** a JavaScript security sandbox. Never interpret a registry descriptor as authorization to reach browser APIs. When real applications are commissioned, create distinct privileged service ownership, validate requests and user consent, and add only approved least-privilege capabilities. No remote modules or app-controlled arbitrary messages.

The store only accepts known app IDs, finite rectangles, allowlisted theme fields, fixed wallpaper and style values. It has no secrets or browser content. Cross-surface updates are same-origin local presentation updates; simultaneous edits are last-write-wins, not a distributed session. A storage failure is visible as Not saved. Clear or migrate only the versioned presentation record on explicit request; no legacy data import.

No security or remote-control feature claims in this branch. The existing production extension and independent website are unchanged.
