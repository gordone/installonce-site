import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('cross-platform optional runtime declarations retain complete root lock records', () => {
  const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  for (const name of ['@emnapi/core', '@emnapi/runtime']) {
    const version = manifest.optionalDependencies[name];
    assert.ok(version, `${name} must remain explicitly declared for clean Linux installs`);
    assert.equal(lock.packages[''].optionalDependencies[name], version);
    const resolved = lock.packages[`node_modules/${name}`];
    assert.ok(resolved, `Windows npm must not prune ${name} from the Linux lockfile`);
    assert.equal(resolved.version, version);
    assert.ok(resolved.resolved && resolved.integrity);
  }
});
