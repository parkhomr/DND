# Живые миры

## Architecture and audit
The pre-desktop baseline is the playable Atlas checkpoint. React routes the browser solo campaign and co-op lobby separately. Three.js Realm3D mounts only the active region. OpenWorld uses authenticated actions and versioned long polling. The host owns combat, decisions, membership and SQLite persistence in server/overworld.ts and server/director.ts. The older story engine in server/engine.ts has independent saves. Keep both playable. See docs/DESKTOP.md for distribution and remaining work.

Desktop uses the existing 3D co-op renderer. Bundle the server with esbuild. Serve only local assets to the sandboxed window. Invitations change the JSON endpoint, never the renderer code or update feed. Keep secrets and installation controls in the main process. Do not enable an AI service for co-op.

## Conventions and verification
Use Russian player text and typed shared contracts. Bump the shared multiplayer protocol when wire formats or simulation semantics become incompatible. Do not change application identity, storage origin or saved coordinate ranges across versions. Never check in databases, tunnel binaries, guest keys or signing secrets.

Use Node 24+, npm ci, npm run check, npm test and npm run test:e2e -- tests/overworld.e2e.ts. Use npm run desktop for development and npm run dist:linux or npm run dist:win for packages. Test a real two-version upgrade with npm run test:update on a desktop. Never release the local test feed. Verify the safe installation gate when hosting and joining. Avoid touching live legacy servers during builds.
