# Installation and updates

Pages publishes a development ZIP and release.json generated from the packaged manifest. Download, extract, enable Developer mode in chrome://extensions (or vivaldi://extensions) and load the extracted extension directory.

For updates, open the toolbar popup, select Updates and choose Check for updates. Approve access to the release metadata host when prompted. The check compares the installed manifest version with public metadata; it sends no browsing content. If newer, download the ZIP, extract into the existing directory and click Reload on the extensions page. Preserve the directory and browser profile to retain extension identity and settings; do not uninstall first. Keep a backup of the previous directory. The SHA-256 on Pages can be used to verify package integrity, not as independent publisher authentication.

No executable updates are downloaded or executed by the extension. Chrome Web Store publishing and its native update channel are future work. No self-hosted CRX signing keys or store listing are configured.

The toolbar icon opens a compact popup. All current features are available in the popup. Expand opens the current view in a normal browser tab. No side panel is used or required.

The toolbar Updates view offers a direct ZIP download when a newer release is detected. After release-site permission is granted, six-hour automatic checks are enabled by default and may be disabled in Updates. The UP badge indicates a newer known release; the last successful check and any later error are shown separately. No background file download or installation occurs. The new alarms permission is used only for periodic checks.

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
