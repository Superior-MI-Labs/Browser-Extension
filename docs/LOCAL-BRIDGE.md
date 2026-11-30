# Local Bridge: Linux diagnostic pilot

Status: optional native messaging host, diagnostic and bounded echo only. Version 0.4.6 adds explicitly granted small text files; no broad directory access, shell, browser automation, network or external AI routing. The host is launched per request by Chromium. No background daemon. Requires native Linux Chromium/Chrome/Vivaldi and /usr/bin/python3. Vivaldi Snap and Flatpak do not support native messaging (see Vivaldi help). Browser installation and native permission dialog need manual verification outside CI.

1. Update Superior MI and open Local Bridge. Copy its actual extension ID. Do not copy IDs from documentation or another installation.
2. Download the Linux companion ZIP from the SDK page, inspect/extract into a stable directory under your home directory (not a temporary download). Keep the host file there.
3. Identify the browser user-data directory. In Vivaldi, open vivaldi://about, find Profile Path, and use the parent of the profile folder (for example ~/.config/vivaldi, not ~/.config/vivaldi/Default). For Chrome use chrome://version and the same rule. Custom profile paths vary.
4. In the extracted companion directory run:

```bash
read -r -p 'Superior MI extension ID: ' SMI_EXTENSION_ID
read -r -p 'Browser user-data directory (absolute path): ' SMI_PROFILE
python3 install.py --extension-id "$SMI_EXTENSION_ID" --user-data-dir "$SMI_PROFILE"
```

No sudo. Installer creates only a user-level NativeMessagingHosts registration with the exact extension origin and marks the extracted host executable. It refuses to overwrite an existing registration. Restart the browser if needed.

5. Open Local Bridge, grant optional native messaging permission, select Test companion, then Send native echo. Expect protocol 1 and diagnostic/echo; the updated 0.4.6 host also advertises projects.list and projects.read. Do not send sensitive text.
6. Revoke browser permission to stop access. To remove the manifest, run from the same directory using the same values:

```bash
python3 install.py --uninstall --extension-id "$SMI_EXTENSION_ID" --user-data-dir "$SMI_PROFILE"
```

Remove the extracted host directory separately when no longer needed. If the extension ID or host path changes, remove the old registration after review before installing again. No automatic registration, privilege escalation or unattended upgrades.

References: https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging ; https://help.vivaldi.com/desktop/install-update/install-vivaldi-on-flatpak/ ; https://help.vivaldi.com/desktop/install-update/install-vivaldi-for-snap/

## Exact local file grants (v0.4.6)
Use the updated host and extension together. In the extracted companion directory, run the following example, substituting your actual project root and selected relative text files:

```bash
python3 host.py --projects grant demo "$HOME/Projects/example" README.md src/example.py
python3 host.py --projects list
python3 host.py --projects revoke demo
```

The grant is created only by the local CLI. Choose a project below your home and 1–12 exact relative non-hidden files; each must be a regular UTF-8 text file of at most 4096 bytes. Maximum eight named projects. The host stores grants in an owner-only projects.json beside the host. No wildcard, recursive listing, absolute path requests, symlink traversal, hardlink aliases or special files. The root's device/inode is checked when reading. Individual file replacement is allowed by the grant's path semantics; only grant files you intend to share locally, and review the content on every read. No guarantee that a selected file is free of secrets. The root path never enters extension results. Grant changes take effect on the next native request; they cannot retroactively erase already returned text. Revoke browser permission and clear/close the local view to remove access and displayed content. No remote AI invocation or automatic sharing.
