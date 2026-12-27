# Desktop application API v1

The desktop engine owns windows, launcher/taskbar, appearance, workspaces, persistence, local sessions and services. An application supplies its own content, not its own shell or general background authority. Applications are trusted packaged modules reviewed at build time. This API is not a hostile-code sandbox, a remote plugin runtime or a browser permission grant.

## Register an application

Start with [app-template.js](../examples/app-template.js), or see the actual optional Window Lab. The examples directory is deliberately outside the shipped package. Copy the example into the apps directory, choose a unique lowercase ID, and add the descriptor to the static registry in `extension/catalog.js`. Descriptors declare the following:

- `apiVersion: 1` (old descriptors without it normalize to 1; any other version fails registration).
- `id, title, description, icon, version, category, min: [width,height]`.
- `system, defaultInstalled, legacyInstalled`: explicit booleans. Ordinary new optional apps set all three false; system apps are protected.
- `requires`: packaged dependency IDs. Missing dependencies and dependency cycles are errors. Installation and enablement must respect dependencies.
- `capabilities`: only named methods actually needed. The registry rejects unknown capabilities and system-specific capabilities assigned to other apps.
- `data: {version, decode(value)}` if and only if the app declares app-storage. Return a bounded canonical value or null. Do not store credentials, tokens or personal secrets. The worker enforces the 8,192-character per-app bound and decoder.
- `mount(body, ctx)` builds content using DOM helpers and shared tokens. Return cleanup for listeners/resources. Avoid persistent globals and direct browser APIs; the runtime owns durable operations.

## Context surface

`ctx.apiVersion` is always 1. Other methods exist only for the app's capabilities. State changes are async and return `{ok, message?}`; backup export/preview additionally project their specifically named output. No ordinary operation returns the entire worker state or diagnostic envelope. Getters return app-specific data or a detached projection. Use `ctx.onChange(() => render())` for stateful capabilities; the callback receives no state arguments. Re-read your own getters and unsubscribe on cleanup.

| Capability | Methods |
| --- | --- |
| catalog | `apps()`: enabled apps (id, title, description, icon) |
| launch | `open(id)` |
| arrange | `arrange('tile'/'cascade'/'show'/'reset')` |
| appearance | `getTheme(), setTheme(patch)` |
| settings (Appearance only) | `settings.get(), settings.display(patch), settings.theme(type,name,replace)` |
| manage-apps (Apps only) | `catalog(), installation(id,install,{erase}), activation(id,enabled)` |
| app-storage | `storage.get(), storage.save(value)` scoped to the descriptor ID |
| workspace-profiles (Workspace only) | `profiles.list(), profiles.action(type,name,replace)` |
| workspace-desktops (Workspace only) | `desktops.list(), desktops.action(type,id,name)` |
| system-view (System only) | `system.get(), system.checkHealth(), system.notices(type,id), system.pause(), system.exit()` |
| backup (System only) | `backup.export(), backup.preview(text), backup.restore(text,revision)` |
| connection-view (Connections only) | `connections.get(), connections.refresh()` |
| service-probe | `probe()` scoped to the descriptor ID |

Live context availability follows installation, activation, local session, mounted window and active virtual desktop. Closing/removing a window, switching away, returning to welcome, pausing, invalidating the renderer or failed mounting revokes the context. Minimize/hide does not unmount. Revoked actions fail, getters return null or empty lists, and subscriptions stop. A previously accepted worker operation may still finish; guard asynchronous DOM updates with the mount cleanup flag. Scoped UI contexts are an engineering boundary; the worker independently validates requests and all trusted extension code still has its granted extension APIs.

The protected System getter includes a versioned redacted health report; `system.checkHealth()` triggers a read-only inspection, returns the ordinary projected acknowledgment, and updates the getter. Inspected archive presence and serialized size are valid only for the observed revision.

## Service contract and upgrades

The [service template](../examples/service-template.js) is a reference for the existing synchronous local probe contract. Services are registered in the packaged worker, associated with one installed/enabled app, checked against actual browser grants and local session. The manager removes dispatch before disposal and quarantines faulted instances. Probe returns only an explicit boolean and message. Do not add networking, background actions, native access or arbitrary execution to the example. Async and privileged services require new reviewed cancellation, revocation and recovery contracts.

Descriptor version identifies the app, API version identifies the context, and data version identifies the app's stored schema. They are independent. The current decoder accepts the declared data version only; a format upgrade requires an explicit backward-compatible migration and tests before increasing it. Do not bump a data version and silently discard old data. Test registration, installation and dependency policy, mount/minimize/dispose, context revocation, storage validation, browser restart and compact/full-window operation. New framework API behavior must preserve v1 consumers or introduce a deliberately reviewed new API version.
