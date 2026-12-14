import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, statSync, createReadStream } from 'node:fs';
import { join } from 'node:path';
const version = JSON.parse(readFileSync('package.json')).version;
for (const [target, metadata, name] of [
  ['linux', 'latest-linux.yml', 'Living-Realms-linux-x86_64.AppImage'],
  ['win', 'latest.yml', 'Living-Realms-' + version + '-win-x64.exe'],
]) {
  if (process.argv[2] && process.argv[2] !== target) continue;
  const read = (name) => readFileSync(join('release', name), 'utf8');
  const source = read(metadata);
  const value = (key) => source.match(new RegExp('^' + key + ': (.+)$', 'm'))?.[1]?.trim();
  assert.equal(value('version'), version);
  assert.equal(value('path'), name);
  const hash = createHash('sha512');
  for await (const bytes of createReadStream(join('release', name))) hash.update(bytes);
  assert.equal(value('sha512'), hash.digest('base64'));
  if (target === 'win') assert.ok(statSync(join('release', name + '.blockmap')).size > 0);
  else assert.match(source, /blockMapSize: [1-9]/);
  const config = read(target + '-unpacked/resources/app-update.yml');
  assert.match(config, /provider: github/);
  assert.match(config, /owner: parkhomr/);
  assert.match(config, /repo: DND/);
  assert.ok(!config.includes('127.0.0.1'));
  console.log(name, 'matches version, SHA-512, block map and GitHub feed');
}
