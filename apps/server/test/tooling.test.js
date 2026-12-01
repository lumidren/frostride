// Checks on how the server is run by the npm scripts. Findings (ENG-…) are in docs/ENGINEERING.md.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = fileURLToPath(new URL('..', import.meta.url));
const repoRoot = path.resolve(serverDir, '../..');
const scripts = JSON.parse(readFileSync(path.join(serverDir, 'package.json'), 'utf8')).scripts;

test('ENG-1: npm run dev keeps the server running while it writes its database', async (t) => {
  // Run the dev script's node command for 3 seconds and count restarts. The data
  // folder sits in the repository's data/ folder (ignored by git), as it does in
  // development, so the server's own database writes happen inside the repository.
  mkdirSync(path.join(repoRoot, 'data'), { recursive: true });
  for (const old of readdirSync(path.join(repoRoot, 'data')).filter((n) => n.startsWith('eng1-'))) {
    try {
      rmSync(path.join(repoRoot, 'data', old), { recursive: true, force: true });
    } catch {}
  }
  const dataDir = mkdtempSync(path.join(repoRoot, 'data', 'eng1-'));
  // Best effort: Windows can keep the database file locked for a moment after
  // the server is killed. A folder left behind sits in data/, which git ignores.
  t.after(() => {
    try {
      rmSync(dataDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
    } catch {}
  });
  const env = { ...process.env, PORT: '0', DATA_DIR: dataDir };
  delete env.NODE_TEST_CONTEXT;
  const windows = process.platform === 'win32';
  const child = spawn(process.execPath, scripts.dev.split(' ').slice(1), { cwd: serverDir, env, stdio: ['ignore', 'pipe', 'pipe'], detached: !windows });
  let restarts = 0;
  child.stdout.on('data', (d) => (restarts += (String(d).match(/Restarting/g) ?? []).length));
  await new Promise((r) => setTimeout(r, 3000));
  // Stop the watcher and the server it started (killing only the watcher leaves the server running).
  const exited = new Promise((r) => child.once('exit', r));
  if (windows) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
  else process.kill(-child.pid, 'SIGTERM');
  await exited;
  assert.equal(restarts, 0, `the dev server restarted ${restarts} times in 3 s without any source change`);
});

test('ENG-14: one release version, from the root package.json, everywhere', async () => {
  const root = JSON.parse(readFileSync(path.join(repoRoot, 'package.json'), 'utf8')).version;
  assert.match(root, /^\d+\.\d+\.\d+$/);
  const workspaces = ['apps/server', 'apps/shipper', 'apps/driver', 'apps/admin', 'apps/site', 'packages/data', 'packages/ui'];
  for (const w of workspaces) {
    assert.equal(JSON.parse(readFileSync(path.join(repoRoot, w, 'package.json'), 'utf8')).version, root, `${w}/package.json`);
  }
  const { VERSION } = await import('../src/app.js');
  assert.equal(VERSION, root, 'the server reports the root version');
  for (const app of ['shipper', 'driver']) {
    const gradle = readFileSync(path.join(repoRoot, 'android', app, 'build.gradle.kts'), 'utf8');
    assert.doesNotMatch(gradle, /versionName\s*=\s*"/, `android/${app} types its own version`);
    assert.match(gradle, /versionName\s*=\s*frostrideVersion/, `android/${app} reads the root version`);
  }
});
