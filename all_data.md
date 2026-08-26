# Notes & Tasks OS — App Data & Feature Registry

> Living document for agents and humans. Document **what is implemented**, not plans.
> Plans and backlog live in `tasks.md`.

*Last updated: 2026-08-26*

---

## Project overview

**Notes & Tasks OS** is a self-hosted, offline-capable PWA: workspace Kanban boards + Quill notes, session auth, SQLite/MySQL storage, and WebSocket (Workerman) sync with polling fallback.

| Layer | Tech |
|-------|------|
| Frontend | Alpine.js, Tailwind Play CDN (`assets/vendor/tailwind.js`), Quill, Phosphor icons |
| Backend | PHP 8.x (`api.php`) session auth + JSON API |
| Storage | SQLite default (`data/app.sqlite`) or MySQL (superadmin / env) |
| Realtime | Workerman WS (`realtime-server.php`) + Channel IPC + `get_state_meta` polling |
| PWA | `manifest.json`, `sw.js` cache `notes-tasks-os-v7` |
| Git | https://github.com/Pratilectron/notes-tasks (`main`, SSH host `github-personal`) |

**Edit here:** `/Users/topnotch/Desktop/SystemOS/Notes&Tasks`  
**Docker mount:** `/var/dev/notes-tasks` (host: `codnetwork/dev/notes-tasks`)  
**Dev URL:** `http://notes-tasks.local`  
**Post-edit:** rsync Desktop → Docker mount (see `commands.md`)

This is **not** a Netlify-primary app. PHP + nginx in Docker is the running stack.

---

## File map

```
index.html              UI shell (Alpine templates) — stays at nginx web root
app.js                  All client logic (~3590 lines, single Alpine store)
api.php                 JSON API (auth, admin, state, realtime config)
style.css               Theme tokens + components; Google Fonts CDN import
sw.js                   Service worker (network-first app.js/index.html)
manifest.json           PWA manifest
realtime-server.php     Workerman WS :2346 + HTTP publish :2347 + Channel :2206
lib/realtime-lib.php    Token HMAC, notify, config (`NOTES_TASKS_ROOT`)
bin/reset-install.php   CLI factory reset + seed superadmin
bin/test-realtime.php   Smoke test
bin/update_phosphor.sh  Refresh Phosphor font cache
sql/schema.sql          MySQL reference (includes unused collaboration tables)
assets/vendor/          Alpine, Quill, Tailwind, Phosphor (committed)
composer.json           workerman/workerman + workerman/channel
vendor/                 Composer PHP packages only (gitignored)
data/                   Runtime DB, logs, storage config (gitignored content)
.env                    Secrets (not in git); copy from .env.example
README.md / LICENSE / SECURITY.md / CONTRIBUTING.md
commands.md             Dev/deploy commands
local_note.md           Agent/dev architecture (this project’s ops/API/DB)
design.md               UI tokens, layout, views
all_data.md             This file
tasks.md                Backlog + deferred collaboration spec
```

CLI: `php bin/reset-install.php --confirm` / `--show-code`.

---

## Core data model (client + `user_states`)

**Source of truth for the running app is a JSON blob**, not the native `workspaces` / `tasks` / `notes` tables.

Stored in `localStorage` key `notes_os_db` and persisted via `save_state` into `user_states` (`workspaces_json`, `tasks_json`, `notes_json`, `active_workspace_id`, plus legacy `payload_json`).

```json
{
  "workspaces": [{
    "id": "ws-...",
    "name": "",
    "icon": "💼",
    "color": "#0070f3",
    "groups": [{ "id": "g-...", "name": "", "color": "#..." }]
  }],
  "tasks": [{
    "id": 1234567890,
    "workspaceId": "ws-...",
    "groupId": "g-...",
    "title": "",
    "done": false,
    "priority": "low|medium|high|urgent",
    "dueDate": "YYYY-MM-DD|",
    "description": "<p>Quill HTML</p>",
    "positionOrder": 1,
    "updatedAt": "ISO-8601 (set on Quill text-change; not on every mutation)"
  }],
  "notes": [{
    "id": 1234567890,
    "workspaceId": "ws-...",
    "groupId": "" ,
    "title": "",
    "content": "<p>Quill HTML</p>",
    "isPinned": false,
    "lastEdited": "ISO-8601"
  }],
  "activeWorkspaceId": "ws-..."
}
```

IDs: workspaces/groups often string prefixes (`ws-`, `g-`); new notes/tasks often `Date.now()` numbers. Mixed types are tolerated by `===` only when both sides match.

### Workspaces (implemented)
- Create, edit, delete, duplicate
- Emoji icon + accent color
- Column groups: add, rename, delete, reorder left/right
- Delete group: reassign tasks to remaining group, or drop them if last group
- Duplicate maps group IDs for tasks/notes
- Sidebar progress meter (done / total)
- Context menu: edit, duplicate, export, complete-all, delete

### Tasks (implemented)
- Kanban per workspace; drag-drop between columns and reorder within a column (`positionOrder`)
- Priority: low / medium / high / urgent
- Due dates + overdue highlight; urgent count badge
- Quill description in slide-over (`#task-rt-editor` stays in DOM; metadata uses `x-if`)
- Clone, move to another workspace, complete-all (workspace or column)
- Column: rename, delete, clear done
- Drawer: title, priority, group, due date, done toggle

### Notes (implemented)
- Quill editor; mount `#note-rt-editor-mount` **stays in DOM** (`x-show`), header uses `x-if="activeNote"`
- Pin/unpin
- Filter tabs: **all / pinned / grouped** (not “recent”)
- Resizable split pane (`notes_os_pane_width`, min 250px)
- Clone, move to another workspace (clears `groupId` on move)
- Assign note to workspace + column (`groupId`)
- Word count from stripped HTML
- Remote refresh without re-click via `activeNoteRemoteSignature` watcher

---

## Themes & UI

| Theme | ID | Notes |
|-------|-----|-------|
| Vercel Light | `vercel-light` | Default light tokens in `:root` |
| Vercel Dark | `vercel-dark` | Default app theme |
| System24 | `system24` | CRT scanline, phosphor colors, Fira Code |

- Sidebar collapse (desktop) / drawer (mobile `<768`)
- Mobile `viewMode`: `board` | `notes`
- Global search: workspaces, tasks, notes (capped 5/8/8)
- Context menus: workspace, group, task, note, empty canvas
- Toasts (~3.5s)
- Onboarding: first-time vs manual; blank vs sample data
- Smart suggestions strip (overdue, empty columns, templates)
- Built-in workspace templates: Developer Sprint, Creative Design, Academic
- Account modal tabs: profile, security, admin (role), superadmin (role)
- Superadmin sidebar: storage, logs, performance snapshot
- PWA installable; SW network-first for `app.js` + `index.html`

localStorage keys:

| Key | Purpose |
|-----|---------|
| `notes_os_db` | Workspace JSON |
| `notes_os_theme` | Theme id |
| `notes_os_sys24` | System24 color config |
| `notes_os_pane_width` | Notes pane px |
| `notes_os_trusted_devices` | Device tokens keyed by identity |
| `notes_os_onboarding_<username>` | Onboarding completed flag |

---

## Authentication & security

### Auth flow
1. **Register** → 6-digit EmailJS code (10 min). First account with no existing admin/superadmin gets `superadmin`.
2. **Login** uses `identity` (username **or** email) + password.
3. Trusted device (max 5, UA hash + token hash): skip email code.
4. Otherwise **always** issues a new email code (overwrites any CLI-seeded `temp_code`).
5. Session cookie: `HttpOnly`, `SameSite=Lax`, `Secure` only if HTTPS.

### Roles
| Role | Capabilities |
|------|-------------|
| `user` | Own JSON workspace state |
| `admin` | User CRUD, suspend, reset password, revoke devices |
| `superadmin` | Admin + storage driver, audit logs, bootstrap flag |

`can_bootstrap_superadmin` is true when no superadmin exists yet (logged-in user can become one via panel).

### Account
- Profile update (username/email) requires current password
- Change password revokes trusted devices
- Forget this device / logout all devices / security trust reset
- Suspended users rejected on login/verify; session role stored in `$_SESSION`

### Hardening in `api.php`
- JSON CSP / nosniff / DENY frame / no-referrer (API responses only; HTML is separate)
- `.htaccess` blocks `.env`, most `.json` except `manifest.json`, directory listing
- `data/.htaccess` Deny from all
- Passwords: `password_hash` / `password_verify`
- Realtime tokens: HMAC-SHA256, TTL from env

---

## API actions (`api.php`)

All JSON. Typical shape: `{ success, error?, ... }`. Auth via PHP session cookie.

### Auth
`register`, `verify_code`, `login`, `check_auth`, `logout`, `get_profile`, `update_profile`, `change_password`, `forget_device`, `logout_all_devices`, `security_trust_reset`

### Admin
`admin_list_users` (search/role/status/verified/sort, pagination), `admin_create_user`, `admin_update_user`, `admin_set_user_suspension`, `admin_reset_user_password`, `admin_revoke_user_devices`, `admin_delete_user`

Last admin/superadmin cannot be deleted or fully suspended (guards in API).

### Superadmin
`superadmin_view_logs`, `superadmin_storage_status`, `superadmin_storage_init`, `superadmin_storage_test`, `superadmin_storage_configure`

### State sync
| Action | Purpose |
|--------|---------|
| `save_state` | Persist JSON; `state_version++`; `realtime_notify(..., 'state_changed', { version, timestamp, tab_id })` |
| `get_state` | `{ data: { workspaces, tasks, notes, activeWorkspaceId }, version, timestamp }` |
| `get_state_meta` | version + timestamp only |
| `purge_state` | Delete that user’s `user_states` row |
| `get_realtime_config` | `{ ws_url, token, ttl }` |

No collaboration / messaging / buddy actions exist yet.

---

## Sync & realtime (current)

### Local-first writes
- UI writes `localStorage` immediately
- Cloud save **debounced 450ms** (`cloudSaveDebounceMs`)
- In-flight save retries leftover `pendingCloudPayload`

### WebSocket (primary)
1. After login: `get_realtime_config`
2. Connect `ws://notes-tasks.local/realtime-ws` (nginx → Workerman `:2346`)
3. Client `auth` + HMAC token; then `presence`
4. Server rooms: `user:{username}`; HTTP `/publish` on `:2347` → Channel `:2206` → WS
5. Other tabs get `event: state_changed` → **always** `getCloudState()` (self `tab_id` skipped)
6. Token refresh ~TTL−120s; reconnect exponential backoff; after **4** failures → polling only

Client WS types handled: `auth_ok`, `auth_error`, `event` (`state_changed`). Server also supports `ping`/`pong` and broadcasts `presence` (client does not render presence).

### Fallback
Heartbeat `get_state_meta` every **5s**; full pull when version increases.

### Quill
Unified helpers: `readQuillHtml` / `writeQuillHtml`, `mountNoteEditor` / `mountTaskEditor`, `syncActiveNoteEditorFromState` / `syncActiveTaskEditorFromState`, `syncAllRichTextEditors`.

Protection:
- `noteEditorApplyingRemote` / `taskEditorApplyingRemote` skip local save during remote paste
- Signature skip if content unchanged
- `lastLocalEditAt` + **1200ms** window: incoming cloud state **keeps local** note/task fields if you were typing (last-write-wins, not CRDT)

`applyIncomingCloudState` restores `activeNoteId` / `editingTaskId` when IDs still exist.

---

## Storage backend

### Drivers
- **sqlite** (default): `data/app.sqlite`, WAL
- **mysql**: `STORAGE_DRIVER` / `data/storage.config.json` / superadmin panel (`DB_*` style host/port/db/user/pass)

### Tables (both drivers, created on connect)
`users`, `user_states`, `workspaces`, `workspace_members`, `tasks`, `notes`

**App read/write path uses only `users` + `user_states`.** Other tables are schema-ready for a future relational/collaboration cutover. Native `notes` SQL table has **no `group_id`**; client notes **do** have `groupId`.

### Legacy
- `data/users.json` migrates into SQLite if users table empty
- `payload_json.db` still honored if present on read

### Audit
- `data/logs/audit.YYYY-MM.log` + `audit.log`
- Superadmin UI: search, level, action, username, limit

---

## Import / export / backup

- Per-workspace JSON export
- Import workspace template JSON (file picker)
- Download import templates (`workspace` / task-bundle style)
- Built-in template gallery
- Full local backup size shown (`getStorageSize`)
- Cleanup modal: local keys and/or remote `purge_state`
- `bin/reset-install.php`: wipe SQLite + seed verified superadmin (CLI only)

---

## Performance panel (superadmin sidebar)

Navigation timing load ms, JS heap MB (Chrome), DOM node count, resource count.

---

## Env vars

| Key | Role |
|-----|------|
| `EMAILJS_SERVICE_ID` / `TEMPLATE_ID` / `PUBLIC_KEY` / `PRIVATE_KEY` | Login/register codes; missing keys log to `data/email_logs.txt` |
| `REALTIME_SECRET` | Token HMAC + HTTP publish auth (default fallback string if unset — change it) |
| `REALTIME_WS_HOST` / `REALTIME_WS_PORT` | Workerman WS bind (default `0.0.0.0:2346`) |
| `REALTIME_HTTP_HOST` / `REALTIME_HTTP_PORT` | Publish bind (default `127.0.0.1:2347`) |
| `REALTIME_PUBLIC_WS_URL` | Optional override; else same-origin `/realtime-ws` |
| `REALTIME_TOKEN_TTL` | Seconds (min 60, default 3600) |
| `STORAGE_DRIVER` | `sqlite` \| `mysql` |

---

## Hidden / deferred / known gaps

| Item | Status |
|------|--------|
| Collaboration, invites, chat, Co-Buddies | **Deferred** — spec in `tasks.md` Phase 2; schema stubs unused |
| Yjs / CRDT Quill | **Not implemented** — debounce + last-write-wins |
| SSE fallback | **Not implemented** — WS then polling only |
| Native relational task/note/workspace rows | Schema exists; **unused** |
| Presence UI | WS `presence` exists; **no client UI** |
| Tailwind production build | **Not implemented** — Play CDN `assets/vendor/tailwind.js` warns in console |
| HTTPS local | Dev is HTTP (`notes-tasks.local`) |
| Automated tests | Only `bin/test-realtime.php`; no unit/e2e suite |
| `composer vendor/` vs frontend libs | **Split** — Composer `/vendor/` (gitignored); frontend `assets/vendor/` |

---

## Changelog

### 2026-08-26 — Repo + docs + inventory
- GitHub: `Pratilectron/notes-tasks` (SSH `github-personal`)
- README, MIT license, SECURITY, CONTRIBUTING, issue templates
- Factory reset CLI; default superadmin email `pratilectron@gmail.com`
- Frontend libs live in `assets/vendor/` (must be rsynced)

### 2026-08-26 — Folder layout
- `assets/vendor/` frontend; `lib/` PHP helpers; `bin/` CLI; `sql/schema.sql`
- Composer `vendor/` is PHP-only and gitignored
- This file rewritten to match running code

### 2026-08-25 — Quill redo + cross-browser sync
- Getter `activeNoteWorkspaceGroups` (Alpine crash on method-in-template)
- Note mount stays in DOM; unified note + task Quill + remote signatures
- `state_changed` always pulls cloud state (not version-gated)
- SW cache v6; network-first `app.js` / `index.html`

### 2026-06-16 — Standalone + realtime
- Moved off ERP path to `codnetwork/dev/notes-tasks` + `notes-tasks.local`
- WS proxied at `/realtime-ws`; Channel IPC for HTTP publish → WS
- Debounced saves, tab_id dedup, polling fallback, reconnect backoff
