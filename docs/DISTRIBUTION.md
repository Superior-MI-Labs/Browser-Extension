# Installation and updates

Pages publishes a development ZIP and release.json generated from the packaged manifest. Download, extract, enable Developer mode in chrome://extensions (or vivaldi://extensions) and load the extracted extension directory.

For updates, open the toolbar popup, select Updates and choose Check for updates. Approve access to the release metadata host when prompted. The check compares the installed manifest version with public metadata; it sends no browsing content. If newer, download the ZIP, extract into the existing directory and click Reload on the extensions page. Preserve the directory and browser profile to retain extension identity and settings; do not uninstall first. Keep a backup of the previous directory. The SHA-256 on Pages can be used to verify package integrity, not as independent publisher authentication.

No executable updates are downloaded or executed by the extension. Chrome Web Store publishing and its native update channel are future work. No self-hosted CRX signing keys or store listing are configured.

The toolbar icon opens a compact popup. All current features are available in the popup. Expand opens the current view in a normal browser tab. No side panel is used or required.

The toolbar Updates view offers a direct ZIP download when a newer release is detected. After release-site permission is granted, six-hour automatic checks are enabled by default and may be disabled in Updates. The UP badge indicates a newer known release; the last successful check and any later error are shown separately. No background file download or installation occurs. The new alarms permission is used only for periodic checks.
