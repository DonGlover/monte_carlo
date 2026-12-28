#!/usr/bin/env node
// Ensures the better-sqlite3 native addon matches the ABI of the runtime
// that is about to use it.
//
// better-sqlite3 compiles to a single .node binary that matches exactly one
// NODE_MODULE_VERSION, and this project needs two of them:
//   - `npm start`                → Electron's ABI
//   - `npm test` / `npm run audit` → system Node's ABI
// Manually flipping back and forth is error-prone (it used to be a documented
// manual step), so the pre-test / pre-start hooks call this script. It checks
// the current state and only rebuilds when there is a mismatch — a no-op in
// the common case.
//
// Usage: node scripts/ensure-native.js <node|electron>

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
// Marker lives inside node_modules so it is cleaned on reinstall and never
// shows up as an untracked file. A stale marker only costs one extra rebuild.
const markerPath = path.join(root, 'node_modules', '.better-sqlite3-built-for');

const target = process.argv[2];
if (target !== 'node' && target !== 'electron') {
  console.error('Usage: node scripts/ensure-native.js <node|electron>');
  process.exit(1);
}

function readMarker() {
  try {
    return fs.readFileSync(markerPath, 'utf-8').trim();
  } catch {
    return null;
  }
}

function writeMarker(value) {
  try {
    fs.writeFileSync(markerPath, value);
  } catch {
    // Non-fatal: worst case the next run rebuilds again.
  }
}

function run(cmd, args) {
  console.log(`[ensure-native] ${cmd} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    // On Windows, npm/npx are .cmd shims and only resolve via a shell.
    shell: process.platform === 'win32',
  });
  if (res.error || res.status !== 0) {
    console.error(`[ensure-native] command failed: ${cmd} ${args.join(' ')}`);
    process.exit(res.status == null ? 1 : res.status);
  }
}

function moduleLoads() {
  try {
    // NOTE: require() alone is NOT sufficient — better-sqlite3 loads its
    // native .node binding lazily on the first Database instantiation, so a
    // mismatched ABI only throws there.
    const Database = require('better-sqlite3');
    const probe = new Database(':memory:');
    probe.close();
    return true;
  } catch {
    return false;
  }
}

if (target === 'node') {
  // This process IS the system Node — the runtime the tests use. If the
  // module loads, the ABI already matches; nothing to do.
  if (moduleLoads()) {
    writeMarker('node');
    process.exit(0);
  }
  console.log('[ensure-native] better-sqlite3 does not load under system Node — rebuilding for the Node ABI.');
  run('npm', ['rebuild', 'better-sqlite3']);
  if (!moduleLoads()) {
    console.error('[ensure-native] better-sqlite3 still fails to load after rebuild.');
    process.exit(1);
  }
  writeMarker('node');
  process.exit(0);
}

// target === 'electron': the module cannot be loaded inside this Node
// process, so track what we last built for with a marker file. A stale
// marker only costs one redundant rebuild.
if (readMarker() === 'electron') {
  process.exit(0);
}
console.log('[ensure-native] rebuilding better-sqlite3 for the Electron ABI.');

// Use the @electron/rebuild LIBRARY API rather than its CLI: the CLI pulls in
// `yargs/yargs` (an extensionless CJS shim) which Node >= 25 misclassifies as
// ESM and crashes on ("require is not defined in ES module scope").
async function main() {
  const { rebuild } = require('@electron/rebuild');
  const electronVersion = require('electron/package.json').version;
  const result = rebuild({
    // NB: buildPath is the PROJECT ROOT (the dir containing package.json +
    // node_modules), not the node_modules dir — despite what the d.ts
    // comment says; the CLI passes the root and resolves node_modules itself.
    buildPath: root,
    electronVersion,
    onlyModules: ['better-sqlite3'],
    force: true,
  });
  result.lifecycle.on('error', (mod, err) => {
    console.error(`[ensure-native] rebuild error for ${mod}:`, err);
  });
  await result;
  writeMarker('electron');
}

main().catch((err) => {
  console.error('[ensure-native] Electron ABI rebuild failed:', err && err.message ? err.message : err);
  process.exit(1);
});
