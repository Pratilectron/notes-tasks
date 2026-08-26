# Notes & Tasks OS — Work tracker

Use this file as the **organized backlog**. Implementation status lives in `all_data.md`.

*Last updated: 2026-08-26*

---

## How to work this file

1. Pick the **highest open P0/P1** unless a later phase is explicitly requested.
2. After shipping, mark the item done here **and** update `all_data.md` if behavior/API/schema changed.
3. **Phase 2 (collaboration)** is a full spec at the bottom. Do not start it until Phase 1 items you care about are done — it is a product migration, not a side quest.

| Phase | Name | Status |
|-------|------|--------|
| 0 | Single-user workspace + auth + JSON sync | **Shipped** |
| 1 | Harden product (sync, editors, ops, polish) | **In progress** — see backlog |
| 2 | Collaboration + messaging + Co-Buddies | **Deferred** — spec below |

---

## Phase 1 backlog (from 2026-08-26 codebase audit)

### P0 — correctness / ops

- [ ] **Login verification UX** — Password login always mints a new EmailJS code and overwrites CLI-seeded `temp_code`. After `php bin/reset-install.php --confirm`, users must `--show-code` *after* submitting login (or wait for email). Options: surface the code in a safe local-dev path, or skip email in a `DEV_LOGIN_CODE` mode.
- [x] **Composer vs frontend `vendor/`** — Frontend libs are in `assets/vendor/`; Composer uses gitignored `/vendor/`.
- [ ] **Keep Docker `assets/vendor/` in sync** — Frontend JS 404s if rsync skips that folder. Confirm `assets/vendor/` exists on the deploy path after sync.

### P1 — sync & editors

- [ ] **Last-write-wins collisions** — Two browsers editing the same note/task within 1.2s: the typing client keeps local fields and can overwrite the other. Decide: shorter preserve window, field-level merge, or accept and document.
- [ ] **`updatedAt` consistency** — Task Quill sets `updatedAt`; many other task mutations (`toggleTaskDone`, drag, priority) do not. Remote signature may miss those changes if only metadata moved. Set `updatedAt` on every task mutation (or include `done`/`priority`/`groupId` in the signature).
- [ ] **Mixed IDs** — `Date.now()` numbers vs string `ws-` / `g-` ids. Prefer UUID strings for all new entities.
- [ ] **Presence is unused** — Server broadcasts `presence`; UI ignores it. Either show “other tab online” or drop the event to avoid false expectations.

### P2 — product polish

- [ ] **Tailwind Play CDN warning** — `assets/vendor/tailwind.js` logs “should not be used in production”. Build a static CSS (PostCSS/CLI) and drop the runtime compiler.
- [ ] **Google Fonts CDN** — `style.css` `@import` from Google; offline PWA may flash fallback fonts. Self-host Inter + Fira Code or drop the import.
- [ ] **HTTP local** — Password fields on `http://notes-tasks.local`. Optional mkcert + HTTPS vhost (independent of PWA).
- [ ] **Service worker** — Vendor scripts still cache-first (stale-while-revalidate). Bump `CACHE_NAME` whenever vendored JS/CSS changes, or network-first those too.
- [ ] **Monolith split** — `app.js` ~3590 lines. Optional later: `app-auth.js` / `app-editors.js` without changing behavior.
- [ ] **Native SQL tables unused** — `workspaces`, `workspace_members`, `tasks`, `notes` created but never written. Either start dual-writing (prep for Phase 2) or stop creating them to avoid false “we have collaboration tables” reads. Native `notes` table lacks `group_id` (client has `groupId`).

### P3 — tests & hygiene

- [ ] PHP unit/smoke beyond `test-realtime.php` (auth register/login/verify, save/get_state, purge).
- [ ] Browser check list for note + task Quill two-window sync (manual is fine until e2e exists).
- [ ] Confirm `REALTIME_SECRET` is not the default `change-me-realtime-secret` in any shared env.
- [ ] Superadmin performance panel is snapshot-only; no action unless we want live refresh.

### Shipped recently (do not reopen unless regressing)

- [x] Alpine `getActiveNoteWorkspaceGroups` crash → getter `activeNoteWorkspaceGroups`
- [x] Note Quill mount in DOM; remote signature sync without re-click
- [x] Task Quill same pattern + `syncAllRichTextEditors` after cloud pull
- [x] WS `state_changed` always pulls (not only when version > last)
- [x] SW v6 network-first `app.js` / `index.html`
- [x] Factory reset CLI + seed superadmin
- [x] Public GitHub repo + README/license
- [x] Split frontend `assets/vendor/` from Composer `/vendor/`

---

## Suggested next implementation order (Phase 1)

1. Login-code / local-dev verify path (P0)
2. Task `updatedAt` + signature completeness (P1)
3. ~~Document or split Composer `vendor/`~~ (done: `assets/vendor/` vs Composer `/vendor/`)
4. Tailwind static build (P2) when you want a clean console
5. Only then: Phase 2 collaboration

---

## Phase 2 — Master prompt (Collaboration + Messaging + Co-Buddies)

**Deferred.** Treat as a production migration spec, not a prototype. Current app remains per-user JSON in `user_states`.

### Mission

Upgrade this app into a multi-user collaborative system with:

1. Workspace collaboration between users.
2. Invite flow by email or URL token, with recipient acceptance.
3. Workspace collaborator management for workspace admins/owners.
4. Instant and persisted messaging between users.
5. A social relation system named Co-Buddies (friend system).

The system must remain fast, secure, and backward-compatible with current auth/state behaviors.

### Non-Negotiable Product Requirements

#### Collaboration
1. Users can invite collaborators to a workspace.
2. Invite can be initiated by:
   - email target (if registered user exists by email)
   - share URL token (invite link)
3. Recipient can accept or decline invite.
4. Workspace owner/admin can:
   - list collaborators
   - change collaborator role
   - revoke collaborator access
   - view pending invites
   - cancel pending invites
5. Workspace roles:
   - owner
   - admin
   - member
   - viewer
6. Permissions must be role-based and enforced server-side for all collaboration endpoints.

#### Messaging
1. Direct messaging between users must be realtime and persisted.
2. Workspace channel messaging must be realtime and persisted.
3. Messages must include sender, recipient/channel, timestamp, and read status.
4. Delivery UX expectations:
   - incoming message appears instantly if online
   - unread counters persist across refresh/login
   - history can be paginated or lazy-loaded

#### Co-Buddies (Friend System)
1. Users can send co-buddy requests.
2. Recipient can accept/decline.
3. Users can remove a co-buddy.
4. Optional block/unblock behavior should be scaffolded.
5. Buddy relation should integrate with messaging and invite suggestions.

### Architectural Requirements

1. Keep current realtime approach as layered fallback:
   - primary: WebSocket realtime server
   - fallback: SSE state stream *(not built yet — add as part of this phase or drop from spec)*
   - fallback: polling *(exists today)*
2. Keep storage driver compatibility (sqlite/mysql).
3. Avoid giant JSON blobs for new collaboration features; use native relational tables.
4. Maintain strict server-side authorization checks on all sensitive actions.
5. Keep API responses consistent with existing style:
   - success boolean
   - error string
   - payload fields

**Cutover note:** Today `user_states` JSON is the live store. Phase 2 must migrate (or dual-write) into `workspaces` / `workspace_members` / `tasks` / `notes` and add the tables below. Align native `notes.group_id` with the client.

### Data Model (New Tables)

Add these tables for both sqlite and mysql schema management paths.

#### Collaboration Core
1. workspaces_collaborators
   - workspace_id
   - username
   - role (owner/admin/member/viewer)
   - invited_by
   - joined_at
   - status (active/revoked)
2. workspace_invites
   - id
   - workspace_id
   - token (unique, secure)
   - invite_type (email/link)
   - target_email nullable
   - target_username nullable
   - invited_by
   - role_to_grant
   - expires_at
   - accepted_at nullable
   - declined_at nullable
   - revoked_at nullable
   - created_at

Existing stub: `workspace_members` (workspace_id, username, role, joined_at) — extend or replace consistently; do not leave two sources of membership.

#### Messaging Core
1. conversations
   - id
   - type (direct/workspace)
   - workspace_id nullable
   - created_by
   - created_at
2. conversation_participants
   - conversation_id
   - username
   - joined_at
   - last_read_message_id nullable
   - muted (0/1)
3. messages
   - id
   - conversation_id
   - sender_username
   - body
   - body_format (text/markdown)
   - created_at
   - edited_at nullable
   - deleted_at nullable
4. message_delivery
   - message_id
   - username
   - delivered_at nullable
   - read_at nullable

#### Co-Buddies Core
1. buddy_requests
   - id
   - requester_username
   - recipient_username
   - status (pending/accepted/declined/cancelled)
   - created_at
   - resolved_at nullable
2. buddies
   - username_a
   - username_b
   - created_at
3. buddy_blocks (optional, but scaffold now)
   - blocker_username
   - blocked_username
   - created_at

### API Surface (New Actions)

Implement new action handlers in api.php with strict auth and role checks.

#### Workspace Collaboration Actions
1. workspace_invite_create
2. workspace_invite_list
3. workspace_invite_accept
4. workspace_invite_decline
5. workspace_invite_revoke
6. workspace_collaborators_list
7. workspace_collaborator_role_update
8. workspace_collaborator_remove

#### Messaging Actions
1. conversations_list
2. conversation_open_or_create_direct
3. conversation_messages_list
4. message_send
5. message_mark_read
6. message_edit
7. message_delete

#### Co-Buddies Actions
1. buddy_request_send
2. buddy_request_list
3. buddy_request_accept
4. buddy_request_decline
5. buddy_remove
6. buddies_list
7. buddy_block
8. buddy_unblock

#### Realtime Actions / Events
Extend websocket message protocol and server routes for:
1. chat_subscribe
2. chat_unsubscribe
3. chat_message_send
4. chat_message_receive event
5. buddy_presence_update event
6. invite_received event

### Security Rules

1. Never trust client role claims; resolve role from DB each request.
2. Invite tokens must be cryptographically secure and expirable.
3. Workspace admin actions must reject non-admin/non-owner users.
4. Direct messages only between permitted participants.
5. All SQL operations must use prepared statements.
6. Add audit log entries for:
   - invite create/accept/revoke
   - collaborator role changes/removals
   - buddy request accepted/declined

### Performance Rules

1. Add indexes for every frequent filter/join key:
   - workspace_id
   - username
   - conversation_id
   - created_at
   - status
2. Paginate message history endpoints.
3. Push minimal payload events over realtime channels.
4. Keep denormalized counters optional and recompute safely if stale.

### Required File Change Map

#### Edit (existing)
1. api.php
   - add schema ensure/migration helpers for new tables
   - add action handlers listed above
   - add authorization helpers (workspace role checks)
   - extend realtime publish hooks for invites/messages/buddy updates
2. app.js
   - add collaboration UI state and methods
   - add invite acceptance flows
   - add collaborator management methods
   - add conversation list + message thread state
   - add message send/read/update handlers
   - add co-buddy request/list/manage methods
   - integrate websocket events for invites/messages/presence
   - keep fallback chain intact (ws -> sse -> polling)
3. index.html
   - add collaboration management panels
   - add invite modal(s)
   - add direct/workspace chat UI
   - add co-buddy panel and request inbox UI
4. sql/schema.sql
   - add all mysql table definitions and indexes for new entities
5. realtime-server.php
   - add room channels for conversations/workspaces
   - add broadcast logic for chat and invite events
   - add presence heartbeat/ping events

#### Create (new)
1. collaboration.md
   - API contract and permission matrix documentation
2. realtime-protocol.md
   - websocket event contract (request/response/event payloads)
3. migrations-notes.md
   - migration order and rollback steps

#### Optional Create (if splitting app complexity)
1. app-collaboration.js
2. app-messaging.js
3. app-buddies.js

If split files are created, wire them from index.html and keep app.js as orchestrator.

#### Delete / Decommission
1. Do not delete current fallback sync yet.
2. Decommission old code only after parity tests pass for:
   - collaboration roles
   - invite acceptance
   - message delivery and persistence
   - buddy request lifecycle

### Implementation Order (Strict)

1. DB schema + migration helpers (sqlite/mysql parity).
2. Authorization helpers + permission checks.
3. Collaboration invite/collaborator API endpoints.
4. Co-buddy request and relation endpoints.
5. Messaging persistence endpoints.
6. Realtime server events for messages/invites/presence.
7. Frontend collaboration panels and UX flows.
8. Frontend messaging UI with unread and history.
9. Frontend co-buddy management UI.
10. Harden fallback behavior and reconnect logic.

### Acceptance Criteria

1. User A invites User B to workspace, User B accepts, access is granted instantly.
2. Workspace admin can downgrade/remove collaborator and action is enforced immediately.
3. Direct messages appear in realtime and remain after refresh.
4. Workspace channel messages appear in realtime and remain after refresh.
5. Co-buddy request flow works end-to-end with accept/decline/remove.
6. Unauthorized users cannot perform admin actions.
7. Realtime failure does not break functionality (fallback still works).

### Testing Checklist

1. Role matrix tests:
   - owner/admin/member/viewer permissions for all collaboration actions
2. Invite token tests:
   - valid, expired, revoked, already accepted
3. Messaging tests:
   - send, receive, read receipts, pagination, reconnect replay
4. Buddy tests:
   - duplicate requests, reciprocal requests, blocked state
5. Realtime tests:
   - websocket up/down behavior
   - SSE fallback path
   - polling fallback path
6. Multi-tab and multi-user concurrent tests.

### Delivery Rules

1. Keep changes incremental and reviewable.
2. Avoid breaking existing auth/session behavior.
3. Keep all user-facing failures actionable.
4. Log every admin-sensitive mutation in audit logs.

End of Phase 2 master prompt.
