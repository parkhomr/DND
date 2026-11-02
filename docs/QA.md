# QA record — Living World 1.1.0

Final verification: **2026-11-02**, Linux, Node.js **26.10.0**, npm **12.2.0**, Playwright Chromium headless. No live OpenAI key was configured. Test databases were isolated from `data/realms.sqlite`; no user campaign was overwritten for QA.

## Final results

| Check                                                          | Actual result                                                                                                    |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Strict TypeScript                                              | Passed, standalone check and production build                                                                    |
| `npm test`                                                     | **82 passed, 0 failed**, including all 33 original tests                                                         |
| `npm run build`                                                | Passed; optimized Vite production output                                                                         |
| `PLAYWRIGHT_BROWSERS_PATH=/tmp/lr-playwright npm run test:e2e` | **12 passed, 0 failed**, final run 34.8 seconds                                                                  |
| Patch review                                                   | `git diff --check` passed; reviewed authority, ownership, knowledge and provider paths                           |
| Layout review                                                  | Desktop 1440×950 and mobile 390×844; screenshots inspected, no tested horizontal overflow or browser page errors |
| Preview teardown                                               | Test fixtures closed; no listeners remained on 3001, 3101 or 5173                                                |

## Covered mechanics and integration boundaries

Original rules tests remain intact: character archetypes, crypto-dice contract, ability checks/saves, original quests and one-time rewards, travel locks, tactical movement/line of sight, trade/equipment, defeat recovery, witnessed crimes, permanent NPC death, owner isolation, transactions, idempotency, stale versions, snapshots/restarts and mocked AI/privacy behavior.

Added core coverage exercises:

- Multi-turn bribery, failed forgery attempts, materials, unfinished plans, finite loot and clue/lock ordering.
- Atomic rollback for invented resources, overspending combined costs, prototype-shaped IDs, moving before local interaction and splitting theft to bypass limits.
- Equipment ownership, original-command finite theft, actual quest-key ownership and prevention of duplicate gifts after theft.
- Generated geography/layout persistence and bridge destruction/repair in both travel directions.
- Adventure evidence/progression, alternate negotiated heist solution, real faction treasury payout and reward replay rejection; witnessed-death investigation variants.
- NPC hiring, recurring wages, following/leaving, merchant routines, witness knowledge and delayed city rumors with remote knowledge isolation.
- Supply-driven pricing, faction effects, rent, upgrades, expenses, expiry, destroyed-property closure and prevention of income backlog.
- Every new class ability's effect/cost/class restriction, cooldown expiry, talent uniqueness, prepared ambushes, archer positioning, hired support and generated movement hazards.
- Natural Russian ability names and the distinction between requesting an investigation and attacking someone.
- Legacy database backup/hydration and bookmark compatibility; public projection redaction.
- Provider configured/connected/unavailable transitions, strict plan contract, unsupported-action alternatives, bounded retries, timeout handling, owner-specific health accounting, optional cost rates and spend persisting across bookmark restoration.

The six original browser scenarios still pass. Six added scenarios cover real UI object/tool/loot interactions, persistent generated scenes, a staged Russian bribe saved/restored mid-plan, mobile world tabs, API ownership/resource rejection, bridge illustration/travel changes across reload, and actual offline recruitment after a simulated provider outage.

Production uses crypto randomness. New browser scenarios inject deterministic dice into isolated in-memory app fixtures; there is no production HTTP/environment option to select favorable dice. The original browser suite continues to exercise the production server separately.

## Visual review

Inspected the final bridge scene, tactical battlefield with new ability controls, desktop object/adventure screens, staged plan, generated location and mobile people/objects screens. Original gameplay, inventory, map, creator, menu and chronicle screenshots were refreshed by the retained regression scenarios.

Representative artifacts:

- [Staged action](action-plan-desktop.png)
- [Objects](living-objects-desktop.png)
- [Adventures](living-adventures-desktop.png)
- [Generated site](generated-location-desktop.png)
- [Broken bridge](bridge-destroyed-desktop.png)
- [Mobile people](living-people-mobile.png)
- [Mobile objects](living-objects-mobile.png)
- [Combat](combat-desktop.png)

## Practical limits

- **Live provider unverified.** Mocks establish code/contract/error behavior, not real account/model access, latency, cost accuracy or narrative quality. No paid API requests were made.
- Adventure generation has six authored structures and state-dependent variants. Shared resolution tags are simpler than a full case-specific investigation or moral-reasoning engine.
- NPC routines, rumor travel, faction conflicts, disguise and settlement economics are small explicit systems. No unrestricted world mutation, full identity/pursuit simulation, city builder or complete rebellion system.
- Long-session economy/combat balance needs playtesting beyond regression scenarios. Passing tests do not prove every possible composition or narrative consistent.
- Multiplayer is not implemented. The [continuation plan](MULTIPLAYER.md) lists required foundations; single-player reliability was preserved.
- No full accessibility/screen-reader audit, physical audio review, complete device/browser matrix or internet-deployment security assessment.

The update is kept local. The existing GitHub repository currently reports public visibility; no update push or public deployment was performed under this mission's no-publication instruction.
