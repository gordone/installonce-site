import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHaloTurnstile } from '../src/scripts/halo-turnstile.mjs';

test('no widget or script is loaded when no public site key is configured', () => {
  assert.equal(createHaloTurnstile({}, '', () => assert.fail('loaded')), null);
});

test('challenge tokens are single-use, expire and cannot survive removal', async () => {
  const container = {};
  let callbacks;
  const removed = [];
  const challenge = createHaloTurnstile(container, 'test-site-key', async () => ({
    render(_container, options) { callbacks = options; return 'widget'; },
    remove(widget) { removed.push(widget); },
  }));
  await challenge.mount();
  callbacks.callback('first'); assert.equal(challenge.takeToken(), 'first');
  assert.equal(challenge.takeToken(), undefined);
  callbacks.callback('expired'); callbacks['expired-callback']();
  assert.equal(challenge.takeToken(), undefined);
  challenge.remove();
  callbacks.callback('stale'); assert.equal(challenge.takeToken(), undefined);
  assert.deepEqual(removed, ['widget']);
});

test('a failed load shows a retry message and a closed dialog cannot mount late', async () => {
  let resolve;
  let attempts = 0;
  const container = { textContent: '' };
  const challenge = createHaloTurnstile(container, 'test-site-key', () => {
    if (++attempts === 1) return Promise.reject(new Error('test network failure'));
    return new Promise((done) => { resolve = done; });
  });
  await challenge.mount();
  assert.match(container.textContent, /Try again/);
  const retry = challenge.mount(); challenge.remove();
  resolve({ render() { assert.fail('closed dialog was modified'); } });
  await retry;
  assert.equal(container.textContent, '');
});
