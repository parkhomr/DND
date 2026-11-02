# Living World mechanics

## Safe action vocabulary

Plans have 1–6 stages, each containing 1–4 primitives. A stage permits one meaningful check and advances ten game minutes. A check must support a compatible effect on its target. Travel and combat initiation occupy a separate stage. Each stage is revalidated against current geography, people and resources when continued.

| Primitive      | Server-owned meaning and limits                                                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `check`        | Eight skills map to fixed attributes; engine chooses DC, danger/suspicion modifiers and dice                                                         |
| `transfer`     | Actual hero/present-NPC gold or known items; no remote/treasury withdrawals; theft needs stealth and totals at most nine units, once per victim      |
| `condition`    | Hero disguise, stealth, ambush, ward or forged document; matching check, expiry/charges and real materials/mana                                      |
| `relationship` | Help, threaten, bargain or betray a present NPC; compatible check, bounded trust/fear changes, local memory and possible secret revelation           |
| `object`       | Inspect, unlock, open, disarm, destroy, repair or prepare a trap on a visible local object; causal ordering, tools, finite loot and persistent state |
| `recruit`      | Hire/dismiss Jasen or Oren in person; fixed wages, fear/relationship restrictions and loyalty                                                        |
| `property`     | Rent/buy/upgrade a local property or found a discovered-site camp; actual money/materials, ownership and level cap                                   |
| `faction`      | Support, sabotage, negotiate or organize on faction territory; real costs/checks and existing alliance for organization                              |
| `adventure`    | Offer/accept/settle/abandon a server-authored structure; no direct phase/reward writes                                                               |
| `travel`       | One adjacent open route, with crypt/checkpoint access rules                                                                                          |
| `fact`         | A player note in the chronicle; it does not create inventory, relationships, world rules or authoritative discoveries                                |
| `combat`       | Begin a validated encounter or attack a present living NPC; tactical engine resolves outcomes                                                        |

Example: a bribe transfers five actual coins first, then resolves persuasion on a subsequent turn. A failed negotiation does not silently refund payment. Forgery consumes paper on each attempt; a failed attempt leaves the stage pending. Already spent resources remain spent after cancellation. Saving and restoring stores the entire unfinished plan.

The offline adapter supplies a finite set of Russian recipes to the same execution engine. The optional model can compose those primitives in other valid combinations. No model response can create an item ID, alter SQL, pick arbitrary effect magnitudes or execute code. Unsupported systems receive constraints/alternatives; complex requests are not completed by a generic improvisation roll.

## World and adventures

The original nine locations and three opening quests remain. New routes connect the docks, barracks, archive, causeway, farm and quarry. Exploration adds up to 18 seeded sites in woodland/cave/ruin templates. Each stores geography, battlefield, cache, passage and camp. Reused paintings and deterministic SVG/tile scenes preserve the established style. Bridge destruction has both visible and travel consequences.

Six recurring adventure structures use evidence → obstacle → return phases: investigation, diplomacy, heist, defense, exploration and trade. They offer negotiation, stealth, force or preparation where supported by relevant targets. Completed/failed/abandoned records persist. Rewards draw from faction funds; deadlines and repeated failures can close opportunities. Repeated structures use new evidence records. Murder variations use witnessed deaths and delayed public knowledge, rather than granting NPCs omniscience.

These structures share progress tags; they are not a complete detective reasoning engine or a procedural prose campaign generator. Completing the original story does not disable new opportunities.

## NPCs, factions and money

Ten named NPCs have occupations, goals, distinct voices, private lore and finite resources. Trust/fear/loyalty, local memories, hired state and knowledge are stored. The merchant's night routine closes the market. Hired companions follow and provide modest deterministic combat support; they can refuse, leave or die. Public city rumors arrive after two hours; the distant forest NPC does not automatically hear them.

Faction operations run every six hours and affect resources, supply, stock or guard scrutiny. Supply disruption changes food/rope prices. Trade/diplomacy can restore supply. Rescue and original quest flags affect later operations and adventure selection. Faction organization is a persistent allied network/resource action; a full rebellion, territorial war and internal-politics simulation remain future work.

| Cost or schedule                  | Current value                                                            |
| --------------------------------- | ------------------------------------------------------------------------ |
| Jasen / Oren wages                | 10 / 6 coins per 1,440 minutes; first day paid on hiring                 |
| Property rent                     | 8 coins for 1,440 minutes                                                |
| Authored market property purchase | 80 coins                                                                 |
| Generated camp                    | 60 coins plus rations when founded                                       |
| Property upgrade                  | 35 × current level; maximum level 3                                      |
| Property revenue                  | Every 120 minutes: base 8 + level × 6, minus expenses and supply penalty |
| Recurring property expenses       | 4 coins per revenue interval                                             |
| Faction support/organization      | 10 coins                                                                 |
| Forgery / ambush or repair / ward | Paper / rope / two mana for a warden                                     |

Destroyed businesses stop earning; lease expiry ends income. Transfers and gifts cannot remove the last equipped item. Quest keys and NPC loot have actual owners; theft followed by dialogue cannot duplicate them. Materials/tools are distinct from consumables. Merchant stock and treasury remain validated.

## Combat and builds

Each class retains its original abilities and gains two: warrior cleave/rally, rogue sand/vanish, mage frost/nova, warden roots/bloom. Server checks class, mana, cooldown, target, range and line of sight. Effects include displacement prevention, slow/blind/root conditions, healing, area damage, guard and temporary concealment. Prepared ambushes are consumed once; generated hazards affect actual movement.

Archers can hold ranged positions; brutes and hexers use their own attacks/status pressure. Level-ups grant talent points spent once per talent: vitality, mana capacity, attack precision or observation. Tests cover each added ability, cooldowns, talent ownership and environmental/support effects. Long-session balance and a larger equipment/spell catalogue remain continuation work.
