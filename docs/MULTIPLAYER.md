# Multiplayer continuation plan

The released runtime remains single player. The lobby states that limitation. No incomplete networking or room UI is enabled.

A reliable 1–5 player slice needs these changes before it can be called usable:

1. Add authenticated accounts or recoverable sessions, room ownership/invites, membership authorization and database-backed action leases. Retain campaign version/idempotency checks.
2. Separate the campaign's single hero into independent characters with owned inventories, locations, knowledge and action authority; migrate existing heroes into a one-member room safely.
3. Define room-visible world state and per-character private projections. Derive AI contexts and NPC dialogue from the acting character's knowledge; never broadcast another player's private information.
4. Add event/version synchronization over an authenticated real-time channel. Keep HTTP commands authoritative, serialize world mutations and allow clients to reconnect from a last acknowledged version.
5. Replace solo combat turn assumptions with initiative participants, active-character authorization, disconnect policy and explicit simultaneous-action rules. Shared action plans must record their actor and required participants.
6. Integrate snapshot ownership/restoration and shared-provider budget controls, with explicit room-owner authority over rewinding a shared world.
7. Test two real clients through join, travel, private dialogue, competing commands, combat turns, retries, disconnect/reconnect, expired membership and snapshot restoration. Only then expose the playable lobby.

SQLite aggregates and the local busy set are suitable for the current single process. Multiple server processes require database-backed locking/event delivery and deployment security work. No multiplayer slice was rushed into the Living World update.
