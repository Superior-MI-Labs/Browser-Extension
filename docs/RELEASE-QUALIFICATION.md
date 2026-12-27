# Desktop Engine V1 release qualification

This is the forward acceptance checklist, not a release declaration. The sole development branch is `rebuild/desktop-engine`. Preserve the legacy main channel and independently deployed website, plugin and identity service. No application migration, elevated browser permissions or production distribution is implied.

## Candidate evidence

Record the exact commit, version, workflow run and SHA-256 receipt of the tested archive. A passing historical checkpoint is not evidence for a new artifact. Build and qualify with the existing isolated Chromium workflow, Node tests and reproducible archive. Only the desktop ZIP and receipt are distribution candidates; test fixtures are never installed as the desktop. The build now writes and verifies two archives from the same source snapshot, compares bytes within the same toolchain, and includes a source tree digest plus CI source commit in the receipt. Packaging tests reject unexpected manifest fields, weakened CSP, unapproved permissions, symlinks and out-of-scope package paths. This is a boundary check, not a substitute for source review.

## Required before accepting V1

| Area | Acceptance evidence |
| --- | --- |
| Foundation and package | Exact manifest, strict CSP, approved permissions, no test fixtures/legacy/cross-repo imports, deterministic ZIP and source receipt. |
| Desktop usability | Actual popup and expanded tab, stable task order, all lifecycle operations, pointer and keyboard arrangements, virtual desktops, compact-to-expanded continuity, no clipped essential controls at representative sizes. |
| Accessibility | Keyboard focus and navigation, visible feedback, meaningful labels and status, contrast and reduced motion checks, manual review of compact/full surfaces. Base contrast checker alone is not sufficient. |
| Runtime and persistence | Simultaneous views, worker and browser restart, independent normal profiles, durable settings/data, denied requests, recovery archive and stale epoch fencing, upgrade from the previous qualified rebuild preserving data. |
| Apps and services | Install, enable, disable, uninstall, dependencies, revocable contexts, policy denial, service reconciliation after fault/restart. No unreviewed privileged app. |
| System health | Expected grants, stale diagnostic rejection, save failure versus read, archive status and redacted report; check no user values, account identifiers or raw archives are exported. |
| Identity | The live gates in [Account qualification](ACCOUNT-QUALIFICATION.md), including actual two-account switching and isolation, canonical subject and exact development binding. Only then integrate and qualify real login and logout behavior. Offline fixture passes do not satisfy this gate. |
| Release operations | Reviewed install/upgrade and rollback instructions, versioned qualification evidence and release notes, deliberate user acceptance and separately approved distribution channel. |

Milestones 2, 4, 5, 6, 7 and 8 have qualified development checkpoints through 0.12.0 (run 52055433236). The 0.13.0 qualification candidate expands browser coverage for keyboard focus, narrow/short layouts and enlarged text, forced-colors/reduced-motion, and an in-place upgrade using the pinned qualified 0.12.0 source archive on the same unpacked path and profile. A second normal profile must get independent local storage and installation ID. Browser evidence is pending. Final manual accessibility review, live identity and release acceptance remain open. See [manual installation, upgrade and rollback](INSTALL-UPGRADE.md). Manual installation of the qualified branch build is supported for testing; upgrading or downgrading across schema additions is not guaranteed safe. Export compatible desktop configuration first (not app-data backup); preserve the original unpacked development package and profile. Use temporary separate browser profiles and disable the frozen legacy extension during tests. Never test recovery by corrupting the user's actual profile.

## Efficient execution

Run fast deterministic tests and build locally for each cohesive patch; let branch CI qualify the actual browser artifact. Batch manual usability and final regression at a stable candidate, record deferred tests explicitly, and do not repeatedly poll CI or re-run live account flow without a material reason. Real authorization, destructive recovery behavior, migration and release acceptance cannot be skipped. If authentication remains blocked, keep producing truthful local-only development milestones rather than implying full V1 completion.
