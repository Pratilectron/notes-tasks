# Next Phase Master Prompt (Collaboration + Messaging + Co-Buddies)

Use this exact prompt for the next implementation phase. Treat it as a production migration spec, not a prototype.

## Mission
Upgrade this app into a multi-user collaborative system with:

1. Workspace collaboration between users.
2. Invite flow by email or URL token, with recipient acceptance.
3. Workspace collaborator management for workspace admins/owners.
4. Instant and persisted messaging between users.
5. A social relation system named Co-Buddies (friend system).

The system must remain fast, secure, and backward-compatible with current auth/state behaviors.

## Non-Negotiable Product Requirements

### Collaboration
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

### Messaging
1. Direct messaging between users must be realtime and persisted.
2. Workspace channel messaging must be realtime and persisted.
3. Messages must include sender, recipient/channel, timestamp, and read status.
4. Delivery UX expectations:
   - incoming message appears instantly if online
   - unread counters persist across refresh/login
   - history can be paginated or lazy-loaded

### Co-Buddies (Friend System)
1. Users can send co-buddy requests.
2. Recipient can accept/decline.
3. Users can remove a co-buddy.
4. Optional block/unblock behavior should be scaffolded.
5. Buddy relation should integrate with messaging and invite suggestions.

## Architectural Requirements

1. Keep current realtime approach as layered fallback:
   - primary: WebSocket realtime server
   - fallback: SSE state stream
   - fallback: polling
2. Keep storage driver compatibility (sqlite/mysql).
3. Avoid giant JSON blobs for new collaboration features; use native relational tables.
4. Maintain strict server-side authorization checks on all sensitive actions.
5. Keep API responses consistent with existing style:
   - success boolean
   - error string
   - payload fields

## Data Model (New Tables)

Add these tables for both sqlite and mysql schema management paths.

### Collaboration Core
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

### Messaging Core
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

### Co-Buddies Core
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

## API Surface (New Actions)

Implement new action handlers in api.php with strict auth and role checks.

### Workspace Collaboration Actions
1. workspace_invite_create
2. workspace_invite_list
3. workspace_invite_accept
4. workspace_invite_decline
5. workspace_invite_revoke
6. workspace_collaborators_list
7. workspace_collaborator_role_update
8. workspace_collaborator_remove

### Messaging Actions
1. conversations_list
2. conversation_open_or_create_direct
3. conversation_messages_list
4. message_send
5. message_mark_read
6. message_edit
7. message_delete

### Co-Buddies Actions
1. buddy_request_send
2. buddy_request_list
3. buddy_request_accept
4. buddy_request_decline
5. buddy_remove
6. buddies_list
7. buddy_block
8. buddy_unblock

### Realtime Actions / Events
Extend websocket message protocol and server routes for:
1. chat_subscribe
2. chat_unsubscribe
3. chat_message_send
4. chat_message_receive event
5. buddy_presence_update event
6. invite_received event

## Security Rules

1. Never trust client role claims; resolve role from DB each request.
2. Invite tokens must be cryptographically secure and expirable.
3. Workspace admin actions must reject non-admin/non-owner users.
4. Direct messages only between permitted participants.
5. All SQL operations must use prepared statements.
6. Add audit log entries for:
   - invite create/accept/revoke
   - collaborator role changes/removals
   - buddy request accepted/declined

## Performance Rules

1. Add indexes for every frequent filter/join key:
   - workspace_id
   - username
   - conversation_id
   - created_at
   - status
2. Paginate message history endpoints.
3. Push minimal payload events over realtime channels.
4. Keep denormalized counters optional and recompute safely if stale.

## Required File Change Map

### Edit (existing)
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
4. schema.sql
   - add all mysql table definitions and indexes for new entities
5. realtime-server.php
   - add room channels for conversations/workspaces
   - add broadcast logic for chat and invite events
   - add presence heartbeat/ping events

### Create (new)
1. collaboration.md
   - API contract and permission matrix documentation
2. realtime-protocol.md
   - websocket event contract (request/response/event payloads)
3. migrations-notes.md
   - migration order and rollback steps

### Optional Create (if splitting app complexity)
1. app-collaboration.js
2. app-messaging.js
3. app-buddies.js

If split files are created, wire them from index.html and keep app.js as orchestrator.

### Delete / Decommission
1. Do not delete current fallback sync yet.
2. Decommission old code only after parity tests pass for:
   - collaboration roles
   - invite acceptance
   - message delivery and persistence
   - buddy request lifecycle

## Implementation Order (Strict)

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

## Acceptance Criteria

1. User A invites User B to workspace, User B accepts, access is granted instantly.
2. Workspace admin can downgrade/remove collaborator and action is enforced immediately.
3. Direct messages appear in realtime and remain after refresh.
4. Workspace channel messages appear in realtime and remain after refresh.
5. Co-buddy request flow works end-to-end with accept/decline/remove.
6. Unauthorized users cannot perform admin actions.
7. Realtime failure does not break functionality (fallback still works).

## Testing Checklist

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

## Delivery Rules

1. Keep changes incremental and reviewable.
2. Avoid breaking existing auth/session behavior.
3. Keep all user-facing failures actionable.
4. Log every admin-sensitive mutation in audit logs.

End of master prompt.