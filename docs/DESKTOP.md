# Living Realms for desktop

## Игрокам

Первый запуск Windows — запустите установщик Living Realms для своего пользователя. Сборка без цифровой подписи может вызвать предупреждение Windows. Устанавливайте только из доверенного источника.

Для Linux x64 поместите AppImage в доступную для записи папку, разрешите запуск файла и откройте его. На Arch для монтирования AppImage может понадобиться системный пакет fuse2. Не запускайте игру через sudo. Не распаковывайте образ для обычной игры. Для автообновлений требуется запуск самого AppImage.

1. Введите имя, выберите класс и создайте мир. Сервер работает на компьютере ведущего. Внешняя языковая модель не нужна.
2. Откройте меню клавишей Esc, выберите **Пригласить по ссылке**. Открывается временный туннель Cloudflare к локальной игре. Передайте полную ссылку только друзьям. При задержке регистрации адреса подождите до двух минут и повторите подключение.
3. Гость вставляет ссылку в поле **Ссылка ведущего**, выбирает **Открыть приглашение**, вводит имя и нажимает **Присоединиться**. Короткий код действует в пределах выбранного сервера. В одной партии до шести героев.
4. Для продолжения выберите свой мир. Если у ведущего изменился адрес, он может открыть **Tab → Вернуть героя** и передать каждому гостю отдельную одноразовую личную ссылку на десять минут. Гость открывает её и выбирает **Вернуться к своему герою**.
5. При выходе ведущего в меню сервер продолжает работать. Когда все закончили, нажмите значок версии внизу слева и **Завершить сервер**. Закрытие приложения отключает гостей.

WASD управляет движением. Мышь вращает камеру в режиме обзора, колесо меняет расстояние. E открывает действия рядом, I открывает сумку, J открывает журнал, Tab показывает отряд и чат, M показывает карту. Через **Атлас** можно добраться до повозки и отправиться в другой край. В меню Esc есть переходы между окном и полным экраном.

Игра проверяет обновления при запуске. Загрузка идёт в фоне. Установка ждёт выхода в лобби и завершения сервера, затем через 15 секунд запускается автоматически. **Позже** откладывает её до следующего запуска. Если выпуск недоступен, можно играть и повторить проверку через значок версии.

## Storage and migration

Desktop hosts store SQLite campaigns and endpoint-specific session IDs in the Electron userData directory, normally ~/.config/living-realms on Linux and %APPDATA%/living-realms on Windows. Settings live under the same profile with the stable veyr://game origin. Never package these files or distribute a host's database. Confirm the actual directory in the target environment before recovery. Do not change the package name or origin between releases.

Before installation the updater takes a consistent SQLite snapshot named backup-<timestamp>.sqlite. If the snapshot fails the installation stops. For disaster recovery, exit the game, copy the entire profile to a safe location, move the current campaigns.sqlite and its -wal and -shm companions aside together, and copy the selected snapshot to campaigns.sqlite. Keep the original files until recovery is verified.

An existing host can select **Импортировать миры из atlas.sqlite** in the local lobby and choose their own trusted data/atlas.sqlite. Import assigns the host seat to the local desktop player, preserves room state and character identities, issues fresh codes and skips existing IDs. Use private return links to restore guests. It never copies old browser authentication. Imported rooms retain their existing rolling log. Full searchable decision history starts with new actions. The separate illustrated browser solo campaigns remain available in the browser.

## Build and release

Use Node 24, npm ci and npm run desktop. If the calling shell sets ELECTRON_RUN_AS_NODE, unset it before launching Electron. The desktop build has separate output directories so it cannot replace a running browser host. The build downloads the pinned x64 cloudflared binary and checks SHA-256 before packaging it as a resource. The packaged app starts it only on an invitation request.

- npm run dist:linux builds release/Living-Realms-linux-x86_64.AppImage and latest-linux.yml. A stable filename keeps the launch path unchanged.
- npm run dist:win builds a per-user x64 NSIS installer, its differential block map and latest.yml. Windows is the primary build environment. On Linux the pinned builder's NSIS reader extracts the uninstaller without Wine.
- npm run test:update on Linux builds two versions and tests the actual updater using a temporary local range server. With no graphical session use xvfb-run -a npm run test:update. Keep release/upgrade private. The test modifies the feed in a copy of the installed resources only. The shipped app always uses the GitHub provider.
- The Windows installer test runs on an ephemeral native Windows Actions runner. It installs in a temporary directory, upgrades silently and compares the installed app archive with the target before reopening the profile. Do not run it on a personal Windows installation.
- After a Linux build, node scripts/desktop-coop.mjs explicitly opens a temporary public test tunnel and launches two independent profiles. Use an isolated X display. A Quick Tunnel has no availability or international latency guarantee.

The workflow builds on main, pull requests, manual dispatch and version tags. For a release, update package.json and package-lock.json to the same stable version, commit and push a matching vX.Y.Z tag. Only the tag push publishes. Both platform jobs must pass. The publish job stages a draft in parkhomr/DND and makes it latest after all artifacts are uploaded. Keep the older release assets available for differential updates. A test tag or prerelease must never become latest. No client-side GitHub token is needed. The first public release must exist before the live feed can answer a check.

The current installers are unsigned. The release pipeline depends on the trusted repository, protected tags, HTTPS and update metadata hashes. Restrict tag publishing and configure a trusted Windows signing identity on the Windows packaging runner before wider distribution. A checksum alone does not authenticate the publisher.

## Compatibility and regression checks

GAME_PROTOCOL is the multiplayer compatibility boundary. Compatible patch builds can play together. Breaking changes must increment it before release. The desktop host rejects missing or conflicting protocol headers on room endpoints before mutation. A client checks the status response before accepting an invitation. The renderer runs local content with sandboxing and context isolation. The main process accepts only explicitly supported actions from its own top frame. A remote guest URL cannot supply game scripts or select an updater feed.

Use npm test and GAME_DIST=desktop-out-web npm run test:e2e -- tests/overworld.e2e.ts after npm run desktop:web and Playwright Chromium installation. For native release verification run both installers on clean accounts, connect Windows and Linux peers, exercise fullscreen and pointer capture, publish a newer approved stable version, and confirm progress appears but installation waits while the party is playing. Disconnect all guests, stop hosting, and verify the new version, character position, inventory and journal after restart. Check offline startup separately.

## Implementation roadmap

| Phase | Implemented in this desktop pass                                                        | Open work                                                                            |
| ----- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1     | Sandboxed renderer, preload, custom scheme, loopback host, NSIS and AppImage            | Native Windows and Wayland matrix verification                                       |
| 2     | Full-window view, shortcuts, inventory, journal, party, map and menu overlays           | Key rebinding, separate borderless mode, skill-tree UI                               |
| 3     | Clock-driven lighting, changing weather intensity, graphics presets and custom controls | Character rig overhaul, camera collision, positional music, ambient occlusion        |
| 4     | Nine existing explorable maps, added timber, window boxes and architectural details     | Large districts, agriculture and settlement redesign                                 |
| 5     | Patrol movement synced to host time, local combat director                              | Daily professions, wildlife simulation and faction events                            |
| 6     | Existing wagon travel and enterable houses                                              | Multi-level dungeons, stairs, underground passages                                   |
| 7     | Six-player shared world, return links, local imports, version gates and host protection | Dedicated relay option, more geographical network tests                              |
| 8     | Tracked objectives and persistent searchable dialogue, decisions, journeys and ideas    | Companion history, codex and detailed failure states                                 |
| 9     | Fantasy setting                                                                         | Cyberpunk, post-apocalyptic, science fiction and western worlds remain unimplemented |
| 10    | Automated upgrade testing and staged releases                                           | Public release validation, signing and hardware performance matrix                   |

Graphics settings in Esc → Графика apply to the 3D view and persist on this machine. Four presets and individual controls adjust resolution, draw distance, grass, anti-aliasing, shadows, weather particles and the frame cap. Software rendering automatically limits resolution and disables shadows. One in-game day lasts twenty minutes. The host clock also drives patrols and variations in precipitation.
