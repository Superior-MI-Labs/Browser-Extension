# Installation and updates

Pages publishes a development ZIP and release.json generated from the packaged manifest. Download, extract, enable Developer mode in chrome://extensions (or vivaldi://extensions) and load the extracted extension directory.

For updates, open the toolbar popup, select Updates and choose Check for updates. Approve access to the release metadata host when prompted. The check compares the installed manifest version with public metadata; it sends no browsing content. If newer, download the ZIP, extract into the existing directory and click Reload on the extensions page. Preserve the directory and browser profile to retain extension identity and settings; do not uninstall first. Keep a backup of the previous directory. The SHA-256 on Pages can be used to verify package integrity, not as independent publisher authentication.

No executable updates are downloaded or executed by the extension. Chrome Web Store publishing and its native update channel are future work. No self-hosted CRX signing keys or store listing are configured.

The toolbar icon opens a compact popup. All current features are available in the popup. Expand opens the current view in a normal browser tab. No side panel is used or required.

The toolbar Updates view offers a direct ZIP download when a newer release is detected. After release-site permission is granted, six-hour automatic checks are enabled by default and may be disabled in Updates. The UP badge indicates a newer known release; the last successful check and any later error are shown separately. No background file download or installation occurs. The new alarms permission is used only for periodic checks.

## Development build identity and future automatic updates

Version 0.4.37 is the first versioned candidate containing the standalone desktop and native Browser application; the classic toolbar remains the default. A merged commit is not a published update. The manifest version identifies a candidate; the Git commit and build digest distinguish exact source and bytes. Do not reuse a public version for revised code.

The build normalizes ZIP timestamps and file modes and produces stable ZIP bytes for equivalent source and tooling. Run `npm run build` and `python3 scripts/verify_release.py` to compare the exact extension ZIP, manifest version, metadata digest and bundled native companion/SDK against checked-out sources. Negative fixture tests reject changed code even with recalculated hashes, unexpected or duplicate entries, mismatched companion and metadata, and symlink source. This is consistency evidence, not publisher authentication.

After all independent browser tests pass on a main push, Actions uploads `superior-mi-extension-independent-development-<commit>` containing the exact tested ZIP, release metadata and a commit-bound consistency receipt. This is a developer-only download, not a published or private-paired-qualified release. Earlier development ZIP artifacts may exist before browser testing; do not confuse them with the post-test bundle. Install in the same stable directory and profile after backup and operator review. No automatic file replacement.

Target distribution design: browser-managed signed package updates, not extension-managed executable installation. Use the Chrome Web Store for public distribution when approved; evaluate self-hosted signed CRX for supported Linux/Chromium installations. Development, preview and stable are proposed release tracks, not current selectable update feeds. Do not introduce multiple package identities or change enrollment/redirect bindings without an explicit migration plan. A changed extension ID may require fresh OAuth registration, native host registration, device enrollment and local grants. Never transfer grants just because versions, emails or branding match.

Before implementing unattended updates: qualify browser-native install/update with disposable local signing keys and non-privileged fixtures on the intended browser; prove same-key update, wrong-key rejection, downgrade behavior, storage retention, failure/restart behavior and compatibility with native companion. Keep keys outside source/artifacts and do not create production keys until custody/release controls are approved. Protect promotion of versioned packages and update manifests with existing exact independent/private qualification and designated owner review. Do not put platform account or remote execution authority in the update service. A source hash and TLS alone are not a code-signing system.

## Optional native companion download

The packaged extension includes a static downloadable Linux companion ZIP
built once from the exact candidate's native source and installation guide.
The same bytes are in that build's SDK directory. The Local Bridge download
link in an installed extension points to its bundled ZIP rather than a
potentially newer or older hosted release. The public preview links only to
its matching SDK download. Downloading does not install, launch, register or
grant anything; registration remains a separate user-operated, unprivileged
step. This is a development distribution convenience, not store approval.

## Preview publication approval

The public repository qualifies independent extension behavior (unit/native, package integrity, and actual packaged Chromium). Its public jobs intentionally do not retrieve the private Plugin repository. A successful public run is not cross-repository qualification. The existing Plugin-owned private reviewed-extension qualification must separately PASS for the exact selected Extension revision, using approved immutable inputs. No private source, credentials or private artifacts may be copied to public CI.

For the preview, routine pulls and main pushes validate but never publish. Before requesting publication, review the exact main revision, successful independent and private qualification evidence, and any open review findings. Confirm the existing `github-pages` environment restricts deployment to main and requires the designated owner's approval without administrator bypass. Only then use the existing manual workflow on main, affirmatively selecting `publish_preview` (default false). Confirm the same-run tested package is awaiting the owner's environment review; approve only that exact run after rechecking evidence and scope. A missing, failed, stale, or unverified prerequisite blocks promotion. Do not dispatch or approve a release if protection settings cannot be verified. A live installed-browser or connected session requires separate acceptance; a published ZIP is a development package, not a public remote-access release.

Record the exact tested commits, run identifiers, approval and published result in the existing organization coordination issue. If a release is defective, suspend publication and requalify the approved rollback revision through the same gate; preserve the developer's previous package and installation directory. No automatic update installation, paid service or new secret is required.

## Installed-browser account acceptance

Connection Atlas reports local endpoint states separately from the hosted plugin. Its status refresh reads the existing local registry without reconnecting or granting access. A previous demo request result is historical when a test page disconnects. The current staging account session is short-lived (at most 15 minutes) and ends on browser restart. A previous successful check is a historical receipt, not current authentication. The toolbar and dedicated Account page show the current projected expiry. Automatic renewal, persistent sign-in and shared website/extension sessions are not yet released. The Account page provides a normal link to the staging Superior MI Hub Account Center integration guidance; navigation transfers no extension credentials or account state. Continue managing browser-specific preferences and permissions locally.

For an ordinary operator acceptance check on the installed development package:

1. Record the installed version and confirm both windows use the same normal Vivaldi/Chromium profile, not a private or different profile. Sign in once via the extension Account page. Record the displayed expiry time, not account details or credentials.
2. Immediately open the toolbar and Account page in the second window. Both should report signed in with the same expiry. If one differs, record the elapsed time and surface; do not sign in again until recording the result.
3. Observe the same-profile windows after the displayed expiry; they should report not signed in. Repeat with a normal sign-in, then completely exit and reopen the browser. A new sign-in is expected. Report each result separately.
4. Sign in normally and use the extension sign-out control. Both same-profile windows should report signed out; a historical check may still be present. Do not infer website or provider sign-out from extension sign-out.

A local-only echo result is separate from account persistence and live interoperability. Record pass/fail and version in the coordination issue; do not capture tokens, provider callback URLs, account identifiers or personal information. Do not alter browser permissions or authentication configuration for this acceptance check.
