# LIVING REALMS · Живые миры

**Desktop edition** · [Installation, multiplayer, save migration and releases](docs/DESKTOP.md)

Launch the Linux AppImage or the Windows installer once. The desktop edition opens the real-time 3D co-op lobby and checks for updates on startup. The host can invite five friends. For development use Node 24, `npm ci` and `npm run desktop`.

## Browser edition

A Russian-language RPG with illustrated solo campaigns and a playable open-world co-op mode set in **Вейр**, a city that hears bells beneath the ground. Create a character, pursue or ignore three opening mysteries, and change a persistent world through exploration, negotiation, trade and tactical combat.

The **Living World update** extends the existing game with validated multi-stage action plans, recurring adventures, NPC routines, faction operations, scene objects, property and new combat abilities. It runs offline; an optional OpenAI adapter can compose supported mechanics from natural Russian.

![A plan unfolding at the causeway](docs/action-plan-desktop.png)

## Run the browser version locally

Requires **Node.js 22.13+**, npm and a modern browser. Node provides SQLite; no external database or API key is required.

```sh
npm install
npm run dev
```

Open **http://127.0.0.1:5173**. Vite proxies `/api` to Express on port 3001. Use the same hostname and browser profile to retain your anonymous session. Actions save automatically to `data/realms.sqlite`.

For a production build served by one local process:

```sh
npm run build
npm start
```

Open **http://127.0.0.1:3001**. Both modes bind to loopback by default. Stop an older server if its port is occupied. Production supports `HOST` and `PORT`; the development proxy uses port 3001. Nothing is deployed by these commands.

## Host 3D co-op online from your PC

Run `npm run host`, open [the local lobby](http://127.0.0.1:3107), create a room and use **Пригласить по ссылке**. Keep the process running for friends. The public link changes after restart. Return guests to their seats using **Отряд → Вернуть героя**. Read [hosting and guest session limits](docs/MULTIPLAYER.md) before a multi-session campaign.

## Play the open-world co-op update

Choose **Открытый мир · играть с друзьями** on the main menu. Create a room and share its invitation code with up to five friends on the same server. Walk with **WASD / arrows**, drag to orbit, or use the touch controls. Each player moves independently and owns their health, gold and potions. Rooms save automatically and can be resumed from the open-world lobby.

Explore nine 64×44 regions connected by wagon routes. Follow **Колокол Пустоты**, a main quest with three endings; investigate **Дом без рассвета**, a horror story; or solve **Последнее письмо**, a detective case. Pursue them in any order, choose peaceful or violent approaches, help allies in guardian battles, or simply explore. The world remains open after the main ending.

The quest arrow leads to a trial and a final choice. Combat runs in real time. A local rules engine resolves seven kinds of improvised actions without an external AI service. Its characters and quest progress are separate from the original solo campaigns. See [multiplayer controls, mechanics and LAN hosting](docs/MULTIPLAYER.md).

## Play the solo Living World update

- Open **Живой мир** for nearby objects, new adventures, NPCs, factions and businesses. The original map, journal, inventory, character sheet and save screens remain available.
- Try `Подкупить Бора за 5 монет` at the causeway: payment and persuasion are separate stages. Continue or cancel the plan; already completed actions remain. Save bookmarks preserve unfinished plans.
- Try `Нанять Ясеня` at the barracks. A paid companion follows the hero and supports combat. Wages recur daily; distrust or unpaid wages can end the contract.
- Buy tools, paper and rope at the market. Locks, disarming, forgery and ambushes use actual possessions. Opening a container transfers its contents once. Evidence must be investigated; reading a locked container reveals no clue.
- Use **Узнать слухи** or talk to the new residents. Six adventure structures cover investigation, diplomacy, heists, defense, exploration and trade. Find evidence, resolve the obstacle and return to the giver. Deadlines, failures, abandonment, alternate resolutions and faction-funded rewards persist.
- Explore **15 authored locations**, including the docks, barracks, archive, causeway, farm and quarry. **Разведать путь** discovers persistent woodland, cave or ruin sites, up to 18 per campaign. Their routes, layouts, caches and camps remain saved. A broken bridge closes travel and changes the illustration.
- Rent, buy or improve property; found a small camp in discovered territory. Income, expenses, lease expiry, supply disruption and prices advance with game time. Destroyed businesses stop earning.
- NPCs have goals, trust, fear, loyalty, possessions and local memories. The merchant closes at night. Witnessed public news spreads through the city after a delay; remote residents do not automatically learn it.
- Each class has two additional combat abilities with costs/cooldowns. Archers, brutes and hexers behave differently; roots, blindness, fire hazards and prepared ambushes affect tactics. Level-ups grant a choice of four talents. Select an enemy and use the ability buttons, or name an ability in Russian.

The original class abilities, three quests, dice tray, equipment, rest, defeat recovery and named saves still work. `I`, `C`, `J`, `M` and `Esc` open the familiar screens; matching Russian keyboard-layout keys work too. Shortcuts are ignored while typing. `Enter` submits an action; `Shift+Enter` adds a line break.

## Optional AI

```sh
cp .env.example .env
```

Edit `.env` locally and restart the server. Only to explicitly opt into the solo adapter, set `ENABLE_SOLO_AI=true`, `OPENAI_API_KEY` and `OPENAI_MODEL` to an available model supporting the Responses API and strict JSON-schema output. Never use a `VITE_` variable for a secret or commit `.env`.

Status distinguishes **demo**, **configured**, **connected** and **unavailable**. Configuring a key does not establish connectivity. The settings screen has an explicit health check; with a key it makes a small provider request, limited to once a minute per session. There are no background paid health pings.

The model proposes a plan of 1–6 stages using 12 validated primitives. The server checks location, ownership, materials, causal checks and costs; it chooses DCs, dice and consequences. One stage resolves per interaction. Unsupported requests receive a constraint and alternatives. Model prose never mutates game state. NPC dialogue receives that NPC's knowledge rather than the entire campaign's secrets.

Provider requests have a default 12-second timeout, configurable between 1 and 20 seconds via `AI_TIMEOUT_MS`. Only 429/5xx responses get one retry. Input context is capped at 20,000 characters; plan output is capped at 2,200 tokens and narrative output at 900. Errors fall back to the authored adapter with a visible notice. Already committed mechanics survive a prose failure.

Settings show persistent session-scoped request/token totals. Optional `AI_INPUT_USD_PER_MILLION` and `AI_OUTPUT_USD_PER_MILLION` enable estimated cost; supply your model's rates. No rates are guessed. Failed requests may be billed without returning usage, so these figures are diagnostics rather than an invoice. Save restoration does not reset API spend.

**No live API key was available for verification.** Provider behavior was tested with mocked responses, failures and timeouts. Live access, latency and narrative quality still need an acceptance pass. Official contract: [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs).

## Saves and upgrades

Existing campaigns and bookmarks load through a lazy schema-2 hydration. Before opening a legacy on-disk database for migration, the server creates a sibling `*.v1-backup-<timestamp>.sqlite` backup using SQLite. Original snapshot rows are preserved; restored snapshots receive the new simulation fields and a new campaign version. Existing hero stats, possessions and world outcomes are retained.

For manual backups, stop the server and copy the database; preserve the browser profile/session cookie too. The chronicle JSON export is a readable record, not an importable save. There is no account recovery after losing the cookie. Anonymous sessions and the single-process lock model are intended for local play.

## Verification

```sh
npm run check
npm test
npm run build
npx playwright install chromium --only-shell
npm run test:e2e
```

The browser suite uses a separate temporary database/server; new scenario fixtures use in-memory SQLite and injected deterministic dice. Production dice use `node:crypto`. For a custom browser cache, set `PLAYWRIGHT_BROWSERS_PATH` consistently; this session used `/tmp/lr-playwright`.

See [actual QA results](docs/QA.md), [architecture](docs/ARCHITECTURE.md), [mechanics and constraints](docs/LIVING_WORLD.md), [asset provenance](docs/ASSETS.md), [rules attribution](public/credits.html), and [remaining work](TODO.md).

## Scope and remaining work

This is a bounded, playable local game. Adventure generation uses six authored structures with state-dependent selection, evidence and consequences; it is not unrestricted story synthesis. Geography uses persistent templates with a campaign cap. Disguise and forged papers are temporary mechanical conditions, not a full identity simulation; following someone prepares stealth rather than a detailed pursuit. Faction organization records an allied network and changes resources, not a complete revolution simulator. A settlement is a small upgradable camp/business, not a city builder. NPC routines and rumor transport are deliberately small deterministic simulations.

The new [open-world co-op mode](docs/MULTIPLAYER.md) supports 1–5 players with independent movement and a shared authored story. Anonymous sessions and invitation codes support trusted groups; recoverable accounts, public matchmaking and integration with solo AI mechanics remain future work. Live-model quality, deeper adventure-specific resolutions, balance over long campaigns, accessibility and broader device/browser testing remain priorities. No public deployment or paid services were used for this update.
