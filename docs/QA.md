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

## Open-world co-op — 2026-12-14

- `npm test`: **88 passed**, including six new overworld rules/API tests. API tests use independent cookies, concurrent requests and an actual on-disk database restart.
- `npm run build`: **passed** after the final mobile connection-status fix (includes TypeScript checking).
- Browser regression suite: 11 existing scenarios passed on the initial full run. The campaign-library scenario was updated to expect the implemented co-op lobby instead of the old placeholder and passed on rerun. The new co-op scenario passed after correcting its SVG selector, then was extended and passed again after fixing mobile connection-status visibility. All 13 scenarios have passing results; they were not rerun together after the final CSS change.
- Final co-op browser scenario: two independent desktop/mobile contexts; invitation join; independent keyboard/touch movement; click-to-walk; shared chat and quest narration; offline/online polling recovery; saved-room reconnection; no horizontal mobile overflow or desktop runtime errors.
- Screenshots: `overworld-desktop.png`, `overworld-mobile.png`.
- Test servers stopped after each run. No public deployment or live AI calls were performed. Original solo screenshots regenerated by regression tests were restored to avoid unrelated binary changes.

Scope: a finite authored 1–5-player co-op adventure, separate from solo campaigns. No claim of unrestricted action simulation, recoverable accounts, internet hosting, cross-browser verification or production-scale networking.

## Local co-op verification — 2026-12-15

All 90 rules and API tests passed. Both co-op Chromium scenarios passed in one run. One used separate desktop and mobile sessions and exercised reconnection. The other blocked external browser traffic, disabled the browser randomUUID helper to simulate HTTP LAN use, checked a single key tap and a custom d20 action, then walked to each objective. It resolved the detective case before the main story and finished the haunting afterward. All three appeared completed in the journal. Alternative endings and their persistent gameplay effects were checked in rules tests.

## Real-time co-op verification — 2026-12-15

The production build and 96 automated tests passed. Chromium completed the two-client invite, movement, shared scene and independent skip test, the offline three-story playthrough including entering and leaving the tavern, and the real-time guardian encounter with interruption, movement and truce. The two-client test passed again after changing touch input and queuing. The public tunnel test exercised a separate guest cookie, fractional movement and local synchronization. Campaign access on the guest endpoint returned 404.

A synthetic five-player, one-guardian run of 10,000 director ticks took about 9 ms in this workspace. This measures the decision function alone and excludes rendering, database access, network and browser costs. No measurements from remote player regions were obtained.

## Atlas co-op verification — 2026-12-15

All 97 rules and API tests passed. The geography test uses the movement collision rules to check routes from every stop to every local destination. The regional story test covers all eight regions, shared rewards, truce, observation, repeated choices, and return travel.

Four Chromium scenarios passed. The desktop and mobile players split up and reunited in the crystal caverns. The atlas scenario rendered all eight new regions, resolved the moon gardens choice, checked the recorded result, walked back to the wagon and returned to Veyr. The original quest playthrough and real-time combat scenarios also passed. A guest using the public tunnel joined a separate room and traveled independently while the local host saw the position change. This did not measure latency from other countries.

## Desktop 1.2.0 — 2026-12-15

- TypeScript and production bundles passed. The local suite passed 99 tests including importing a pre-desktop world without changing its source, six independent authenticated seats, reconnecting, rejecting a seventh player and rejecting incompatible protocols. Four Chromium co-op scenarios passed including returning to persistent journal history after reload.
- Linux x64 AppImage and Windows x64 NSIS built. The Windows installer was cross-built on Linux using the builder NSIS reader. Both metadata files match the actual installer SHA-512 digests, block maps and GitHub provider. Native Windows execution and the remote Actions workflow remain unverified.
- A local range server offered 1.2.1 to a packaged 1.2.0 Linux client. On the final run six range responses transferred 347,752 bytes for a 160,420,740-byte image. The temporary build differed primarily in version metadata. A content-heavy update will have a different ratio. The test explicitly attempted installation in a room and waited longer than the countdown. The game stayed active. On returning to the lobby it created a SQLite backup, automatically replaced the AppImage, and relaunched. The test compared final hashes, checked the restarted application's archive, then opened the installed contents in the same profile. The selected graphics preset, hero and position survived. The local test feed was never published.
- Two separate packaged clients used a real Quick Tunnel. After allowing the address to propagate, the guest joined and both character models appeared. The guest kept moving while the host was in the lobby. The updater lock stayed on until the host explicitly stopped the relay. The original browser servers were left alone.
- The test toggled the window mode buttons under Xvfb. An isolated four-second software-rendered sample measured about 18 WebGL frames per second with a 1440×900 viewport and 691×432 internal buffer. It does not establish GPU performance at 1080p. Hyprland, native Wayland, Windows desktop behavior and real international latencies need their own tests.
