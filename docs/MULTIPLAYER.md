# Open-world co-op

Choose **Открытый мир · играть с друзьями** from the main menu (or the party icon in a solo campaign). Create a character and room, then share its 12-character invitation code. Up to six browser sessions can join the same room. One person can also play the entire story alone.

## Host from home over the internet

Run `npm run host` and open **http://127.0.0.1:3107** on the host PC. The command builds the game and opens an outbound Cloudflare Quick Tunnel to a dedicated co-op server. Linux x64 downloads the pinned, checksum-verified cloudflared client on first use. On other platforms install cloudflared on PATH first. No domain, AI key or port forwarding is needed.

Create a world, then click **Пригласить по ссылке**. Friends open the copied HTTPS link, pick their names and classes, then join with the prefilled code. The address without its invite fragment opens the lobby. Anyone with the invitation can claim a seat and make shared choices. Keep the host computer awake and the command running. Ctrl+C stops the server and tunnel.

The new host uses `data/atlas.sqlite`. On first launch it snapshots `data/realtime.sqlite`, falling back to `data/party.sqlite` if present. Changes made on the older server after that point stay separate. Use the same local browser and hostname to resume a world. Guest cookies belong to the temporary domain. If it changes, the host can select **Отряд → Вернуть героя** for each returning guest. Send that private link only to that player. It expires after ten minutes, works once and transfers control from their previous browser. The normal invitation creates a new seat.

Each player sees their own approximate round-trip time to the host. The relay does not guarantee reachability or minimum latency across countries. The host's upload connection and each guest's route matter.

## Nine regions

Open **Атлас · 9 земель** at the starting inn or a regional wagon. Each hero chooses a destination independently. The cards show where party members are and remember each decision. Away from a stop, **Вернуться к повозке** walks you back. Travel is unavailable during combat.

Eight trails lead beyond Veyr to the snowy ridge, marshes, caldera, crystal caverns, salt dunes, coast, amber forest and moon gardens. Each has a lodge, a choice with a shared outcome, and a guardian you can observe or fight. Click the guide, then **Идти сюда** for an assisted route. The original quests resume when you return to Veyr. Defeated heroes recover at their current regional stop.

## Movement and play

Hold WASD or the arrows to walk, combine directions to move diagonally and drag to orbit. **Обзор мышью** captures the mouse for free look. Esc releases it. Scroll to zoom. Clicking the ground uses the selected action. Keys 1–4 choose an action outside combat. **Весь мир** opens the map. Select a destination and choose **Идти сюда** for assisted travel. The full-screen button keeps nearby actions on screen. Enter houses through the front door to see the interior.

The guide leads to the keeper, the trial at the inn and the final decision at the Rift. No seals are required for that route. Existing seal progress still unlocks the older path. Under **Истории**, use **Отслеживать** to switch to the haunting or the detective case. The party sees shared cinematic scenes with individual skip controls. These scenes stage party models together without moving saved characters. Players already in combat stay in control.

Ride for faster travel. Rest restores 40 stamina. The saddle protects up to six potions from defeat. Moon hemp grants +2 to three checks or attacks. Gather herbs in woodland for potions and firewood. Build one shared campfire, rest to restore nearby allies and mounts, then extinguish it before relocating.

## Real-time combat and local decisions

Movement continues during fights. A red circle warns where the guardian will strike. Leave it, block, or interrupt the attack. A successful block exposes the guardian for 3.4 seconds. Attacks recover in 850 ms, block in 4.5 seconds and class techniques in 7.5 seconds. A nearby ally can help flank. A truce reopens negotiations. Guardians evaluate connected targets four times a second while an encounter is active. They consider distance, health, grouping, guard status, recent aggression and randomness. Damage resolves against the positions at impact.

Open **Своё действие · d20** and describe an attempt in Russian or English. The host matches seven intent families, scores the context and rolls a d20. Try distracting an enemy, inspiring friends, bargaining for a discount, scouting, sneaking, healing an injured ally or drawing attention. Class, nearby players, repeated attempts and terrain affect the roll. Some actions spend resources. The optional manual roll leaves consequences up to the table. The local director runs without an AI service or a model download. It cannot interpret arbitrary plans.

## Persistence and networking

The existing SQLite database stores rooms, membership, state and processed action IDs in separate tables. Solo campaigns and their save system are unchanged. Reload the page, enter the open-world screen, and select your saved room to reconnect. The session cookie identifies your character; another browser profile is a separate player. Session recovery/accounts, membership removal and host migration controls are not implemented.

HTTP commands are server-authoritative. A transaction checks membership, loads the latest room state, validates and applies the action, then persists it. Duplicate request IDs from the same member do not repeat actions. The server checks movement distance, walls, water, resources, attack reach and cooldowns. Actions are sequentially resolved against current state, allowing independent players to act without stale global-version retries. The client waits for a version change using long polling with a 2.5-second timeout and older responses cannot overwrite a newer version. Poll failures show a reconnecting notice and retry automatically.

This co-op adventure uses authored storylines and rule-based decisions. Co-op does not yet use the solo AI interpreter, equipment economy, procedural locations, private dialogue or turn-based combat engine. All co-op party information is shared. It is intended for trusted small groups on one server; there is no matchmaking, account recovery, moderation, distributed event delivery or public deployment included.

## Hosting for friends

For players on the same LAN, build and start a server bound to the LAN interface:

```sh
npm run build
HOST=0.0.0.0 npm start
```

All players open `http://<host-LAN-IP>:3001`, then use the same invitation code. Use the same hostname to preserve cookies. The default `npm start` binds only to localhost. For internet play use the temporary host command above. For HTTPS deployments configure `COOKIE_SECURE=true`.

## Verification

`npm test` includes map reachability, movement validation, all main endings, side-quest alternatives, combat cooperation, resource ownership, unauthorized access, duplicate requests, concurrent player movement, and database restart persistence. `tests/overworld.e2e.ts` uses two independent browser contexts (desktop and mobile) to cover joining, keyboard/touch movement, shared chat, quest display and saved-room reconnection.
