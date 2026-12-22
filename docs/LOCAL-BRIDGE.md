# Local Bridge: Linux diagnostic pilot

Status: optional native messaging host. The published pilot supports diagnostics, bounded echo and explicitly granted small text files. This development candidate adds local metadata inspection, literal search, separately granted directory listing and a minimal system summary. No unrestricted filesystem access, shell, remote automation, network or external AI routing. The host is launched per request by Chromium. No background daemon. Requires native Linux Chromium/Chrome/Vivaldi and /usr/bin/python3. Vivaldi Snap and Flatpak do not support native messaging (see Vivaldi help). Browser installation and native permission dialog need manual verification outside CI.

1. Update Superior MI and open Local Bridge. Copy its actual extension ID. Do not copy IDs from documentation or another installation.
2. Use **Download Linux companion** in the Local Bridge view. The installed development build contains an exact matching companion ZIP (also available on its matching SDK page); it is a download only, not an automatic installer. Inspect/extract it into a stable directory under your home directory (not a temporary download). Follow the included README and keep the host file there. Older installed versions may link to the published SDK instead.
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

The grant is created only by the local CLI. Choose a project below your home and 1–12 exact relative non-hidden files; each must be a regular UTF-8 text file of at most 4096 bytes. Maximum eight named projects. The host stores grants in an owner-only projects.json beside the host. No wildcard, recursive listing, absolute path requests, symlink traversal, hardlink aliases or special files in exact file grants. The root's device/inode is checked when reading. Individual file replacement is allowed by the grant's path semantics; only grant files you intend to share locally, and review the content on every read. No guarantee that a selected file is free of secrets. The root path never enters extension results. Grant changes take effect on the next native request; they cannot retroactively erase already returned text. Revoke browser permission and clear/close the local view to remove access and displayed content. No remote AI invocation or automatic sharing.

## Development candidate: project explorer

Update the extension and host together after candidate qualification. Keep the registered host path stable; inspect the new package and preserve only the owner-controlled grant file. Do not overwrite the host while a native request is running. Older hosts remain compatible with diagnostics and existing exact-file reads. New controls become available only after a successful companion test advertises them.

- **Inspect:** selected exact granted file's UTF-8 byte count and line count; same strict read boundary as the existing read operation.
- **Search:** case-sensitive literal text (1–128 UTF-8 bytes, no control characters). Only the selected project's exact granted files are searched; at most 20 line numbers per file. Unavailable or changed files are reported separately. No snippets or content are transmitted by search.
- **System summary:** OS family, architecture and logical CPU count only. No host names, user names, IPs or unique hardware identifiers.
- **List directory:** a separate owner-only local CLI opt-in. Choose a project root and exact text files as usual; add the flag below. This exposes visible file/directory names within that root, **not** additional file contents. Hidden entries, symlinks, special files and hard-linked regular files are omitted. The existing root device/inode and no-follow checks still apply; cross-device directory traversal is rejected. Each directory request scans at most 256 entries and returns up to 48. Partial results are clearly marked; no claim of full enumeration or pagination.

```bash
# Existing grants must be explicitly revoked and recreated to add directory listing.
python3 host.py --projects grant demo "$HOME/Projects/example" README.md src/example.py --list-directory
python3 host.py --projects list
```

In Local Bridge, test the companion, refresh grants, select the project, leave Directory empty to list its root or enter a relative child such as `src`. Read remains limited to the exact file list. Revoking the project removes both kinds of grant. If rolling back to an older host, first revoke and recreate any directory-listing grants without the new flag; old hosts reject the expanded grant record. Keep grant roots narrowly scoped; file names can be sensitive even without content.

Qualification before release: run the Node and Python suites, build both ZIPs, install in a normal Linux Chromium/Vivaldi profile, verify capabilities with both old and new hosts, confirm directory listing fails without the separate flag, verify symlink/path traversal and missing-file rejection, confirm immediate browser permission revocation and re-grant, and verify that demo webpages and external relay endpoints cannot invoke these operations. This candidate is not a hosted device service or an AI-controlled desktop.

See [DCI qualification coverage](DCI-QUALIFICATION.md) for the complete provider-family ledger, including the separate browser-only DCI and native release gates.
