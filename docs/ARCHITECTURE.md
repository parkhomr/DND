# Architecture

## Runtime and modules

The existing local modular monolith remains: strict TypeScript, React 19/Vite, Express 5, Zod and Node SQLite. Production serves the built interface from Express. No new runtime dependency was required for the update.

| Module                                   | Responsibility                                                                           |
| ---------------------------------------- | ---------------------------------------------------------------------------------------- |
| `src/lib/types.ts`, `living-types.ts`    | Original domain plus plans, objects, NPC simulation, adventures, properties and factions |
| `src/lib/content.ts`, `abilities.ts`     | Public Russian world, items, ability/talent catalogues                                   |
| `src/lib/world.ts`                       | Resolve authored/generated locations, live geography, NPC presence and known objects     |
| `src/components/LivingView.tsx`          | World tabs, adventure board and unfinished-plan controls                                 |
| `server/plan-schema.ts`, `schemas.ts`    | Strict external inputs, discriminated primitives, shared AI JSON schema                  |
| `server/actions.ts`                      | Plan preconditions, resource reservation, staged checks and allowlisted effects          |
| `server/demo-plans.ts`, `interpreter.ts` | Offline plan recipes, original intent parsing, bounded model contexts                    |
| `server/living-world.ts`                 | Server-only NPC lore, hydration, site/adventure templates, schedules and economy         |
| `server/rules.ts`                        | Crypto dice, checks, XP, game time, original agendas and witness memory                  |
| `server/combat.ts`, `abilities.ts`       | Tactical movement/LoS, enemy turns, statuses, hazards, abilities and talents             |
| `server/engine.ts`                       | Dispatch plans, original commands and structured combat actions                          |
| `server/ai.ts`                           | Optional Responses adapter, health, retries, schema validation and usage meters          |
| `server/store.ts`                        | SQLite owner isolation, backups, migrations, transactions, projections and accounting    |
| `server/app.ts`                          | HTTP validation, session cookies, origin/rate checks, action locks and orchestration     |

## Action lifecycle

1. Validate request and session ownership. Reject concurrent actions and stale versions; recognize processed request IDs before a paid interpretation request.
2. For text, ask the provider for a composable plan or explicit constraint. Ordinary supported commands can use the original intent path. Provider failures use the offline plan adapter/parser with a visible notice.
3. Begin an immediate SQLite transaction and repeat version/idempotency checks. Validate the current stage against actual state. A maximum of one skill check supports concrete consequences on the matching target; checks alone cannot grant unspecified effects.
4. Reserve the sum of all costs before rolling. Resolve only this stage: checks, finite transfers, objects, conditions, relationships, hiring, property, factions, adventures, travel, notes or combat. Geographic transitions require their own stage. The model never supplies DCs, random results, executable code or database updates.
5. Consume attempt materials, apply validated successful effects, or retain the failed stage for a later attempt. Three failed attempts end the plan; cancellation keeps past changes. Advance time and process deterministic schedules.
6. Assert resource/equipment invariants and atomically write campaign plus processed request ID. Any exception rolls back related state.
7. Optional dialogue prose is grounded in committed events and stored separately. Prose failure cannot repeat a roll or reverse mechanics. Provider spend is recorded separately from save snapshots, including attempts made before a mechanical rejection.
8. Return a public projection with secrets, NPC possessions/knowledge, pending rumors, hidden clues/loot and unvisited generated layouts removed.

## Simulation and causality

`World.living` is an additive schema-2 aggregate. It stores generated geography/layouts, object IDs and mutations, NPC state, faction resources/operations, persistent adventure phases, properties, temporary conditions and plan progress. Original world flags, quests and combat remain intact.

Large time advances run in slices of at most 60 game minutes. Hourly routines update presence; faction operations run every six hours; opportunities/property revenue use two-hour intervals; wages and leases use daily deadlines. No wall-clock worker or per-NPC model polling runs while the game is idle. Income and faction/trade production are explicit server-authored sources; transfers, payouts, theft and gifts use finite owners rather than fabricated balances.

Generated sites are seeded from campaign identity, origin and generation index. Their connected exits, layout, biome, caches and camps persist. Destroying a bridge removes both travel directions. Opening a passage adds a persistent connection; no fresh illustration is generated per action.

Adventures store premise, participants, location, evidence, target, phase, attempts, payer, reward, deadline and solution. Choice of template reacts to original quest flags and wanted level; witnessed deaths can become investigation variants after delayed news reaches the archive. Progress requires the stored clue and a relevant present target/location. Rewards leave an actual faction treasury once. This is a finite authored structure library with shared resolution tags, not arbitrary model-authored quest logic.

## Knowledge boundaries

Private lore lives in the server module. NPC dialogue gets that person's memories, goals, voice, local knowledge and committed dialogue outcome; it receives no global summary or other NPC's private memories. Crime memories go to actual living witnesses. Witnessed public news is queued for city delivery after 120 minutes; remote woodland residents do not acquire it automatically. This is a small explicit rumor network, not a general social-knowledge graph.

Interpretation gets a pruned player-visible scene/context, known targets, nearby objects, available abilities and adventure/plan information. User text and supplied context remain untrusted. Notes record statements in the chronicle and cannot create mechanical world facts. Narrative language and numeric-claim checks are conservative heuristics; semantic consistency is not guaranteed by schema validation.

## Persistence and upgrade safety

SQLite uses WAL, foreign keys and a busy timeout. Each campaign is a versioned JSON aggregate; named saves are independent snapshots. Request IDs are unique per campaign. Session cookies are HttpOnly and SameSite strict; campaign ownership is checked on every read/action/save. A process-local lock covers interpretation through mechanical/prose completion. Production randomness is crypto-based; test injection has no HTTP or environment switch.

A legacy disk database with campaigns and no `living_migrations` table is backed up with `VACUUM INTO` before metadata tables are added. `ensureLiving` hydrates missing state without resetting existing hero/world values. Old raw snapshots are not mass rewritten. Loads hydrate them and increment the current version. `ai_usage` is owner/campaign scoped and deliberately outside snapshots, so loading a bookmark cannot rewind spend.

This model supports one local server process. It has no distributed action lease, account recovery, internet authentication, general schema migration framework or save import. See the multiplayer plan before expanding deployment scope.

## Provider behavior

The server uses Responses with strict JSON schema and `store: false`, validates returned JSON again with Zod, and exposes only safe status codes. A configured key starts in `configured`; valid structured output establishes `connected`; validation/HTTP/timeout errors set `unavailable`. Explicit health checks use an owner-specific accounting trace and a 60-second cooldown.

Timeout: default 12s, bounded 1–20s. Retry: one for 429/5xx, none for authentication, timeout or schema errors. Input cap: 20k characters; output caps: 2,200 plan tokens, 900 intent/prose tokens, 64 health tokens. Reported usage persists; optional custom rates yield estimates. There is no live-provider acceptance evidence yet.
