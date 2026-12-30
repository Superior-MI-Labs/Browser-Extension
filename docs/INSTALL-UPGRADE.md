# Manual development installation, upgrade and rollback

This applies only to the independent Desktop Engine build on the rebuild branch.
It is not a production release, an update to the frozen legacy extension, or an
account-integrated version. The website and plugin are unaffected.

## Get and verify a qualified candidate

1. Open the successful Desktop engine development qualification workflow run for
   the exact source commit. Download its `superior-mi-desktop-qualified-<commit>`
   artifact. It contains the extension ZIP and development receipt; the outer
   Actions artifact is not the extension itself.
2. Extract the outer archive. Compare the receipt's version, source commit (if
   present), and SHA-256 with the intended candidate. On Linux, run
   `sha256sum superior-mi-desktop-development.zip` and compare the entire digest
   to `sha256` in `development-receipt.json`. A digest checks byte identity to
   the trusted receipt, not authorship or code signing.
3. Extract the inner ZIP into a dedicated folder, such that `manifest.json`
   is at that folder's root. Do not load the unshipped account qualification
   fixtures, source checkout, legacy folder, or the outer archive.

## First install

Use a separate normal browser profile for development testing; a private window
is not an independent installation. Disable the legacy Superior MI extension
in that profile to avoid confusing the two. Open the browser's Extensions
management page (for example `vivaldi://extensions` or
`chrome://extensions`), enable Developer mode and select Load unpacked.
Select the extracted desktop folder and pin Superior MI Desktop (Development).
The first launch offers local entry. The toolbar opens the mini desktop and
Expand opens the full extension-local tab. Account sign-in remains unavailable
until separately qualified.

## Update the same development installation

- Identify the actual source folder of the installed unpacked development
  extension and record its version. Export configuration through System >
  Backup and keep the original ZIP/receipt. A configuration backup does not
  include app-specific data, credentials, sessions or installation identity.
- If preserving app data is important, use the browser's supported profile
  backup method while it is closed. Browser profiles contain sensitive data;
  keep backups private and do not upload them for support.
- Extract the new inner ZIP into a separate staging folder and verify it.
  Close the development browser profile before replacing the contents of the
  **same dedicated unpacked folder**. Preserve the folder path and profile;
  loading from a different path or uninstalling can create a different
  extension identity or remove local storage. Do not overlay unrelated files
  or replace any other extension directory.
- Reopen the profile and explicitly select **Reload** for the correct unpacked
  extension on the Extensions management page. A browser restart alone can
  leave an older background worker in place. Confirm the expected version
  before opening either surface. Verify local entry/pause,
  themes, open layouts, installed/disabled apps and local data before
  continuing. System > Health can help diagnose read/save/service availability.

Only upgrades from versions explicitly covered by exact artifact qualification
are tested. Never automatically substitute the legacy extension or another
profile. If a record is unreadable, the startup recovery screen provides
explicit review and confirmation; it will not overwrite an unsupported schema.

## Rollback

Do not uninstall a development extension just to resolve a failed upgrade.
Keep the browser closed before restoring the previous dedicated package path.
If a version has written new schema fields, a downgrade may discard them,
and a previously recovered generation may be incompatible with older writers.
Use a separately verified compatible browser-profile backup when needed;
restore configuration only when the compatible backup review succeeds. Never
try recovery on the only copy of valuable local data. If uncertain, stop and
test the previous candidate in a separate disposable profile first.

No background updater, release signing, browser-store listing or automatic
promotion to frozen main is configured.


0.14.0 preserves the unpacked folder path and original local storage keys. Account login remains unavailable. If a previously retained account-selection marker is encountered, the separate locked screen will not expose any account or local data until you explicitly choose the local workspace. Do not downgrade a future account-enabled install to an older local-only build as a way to access account data; qualify the downgrade path first.
