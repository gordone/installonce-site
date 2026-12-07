import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aiSettingsKey, readAiSettings } from '../src/scripts/halo-ai-settings.ts';
const first = '11111111-1111-4111-8111-111111111111';
const second = '22222222-2222-4222-8222-222222222222';
test('new and signed-out accounts never inherit old browser-wide context', () => {
  const data = new Map([['halo.ai-settings.v1', JSON.stringify({provider:'chatgpt', context:'old private notes'})]]);
  const storage = {getItem: key => data.get(key) ?? null};
  assert.deepEqual(readAiSettings(first, storage), {provider:'', context:''});
  assert.deepEqual(readAiSettings(null, storage), {provider:'', context:''});
  data.set(aiSettingsKey(first), JSON.stringify({provider:'claude',context:'first account notes'}));
  assert.equal(readAiSettings(first, storage).context, 'first account notes');
  assert.deepEqual(readAiSettings(second, storage), {provider:'', context:''});
  assert.equal(aiSettingsKey(null), null);
});
test('unreadable or malformed storage cannot restore context', () => {
  assert.deepEqual(readAiSettings(first, {getItem(){throw new Error('blocked');}}), {provider:'',context:''});
  assert.deepEqual(readAiSettings(first, {getItem:()=>'{broken'}), {provider:'',context:''});
});
