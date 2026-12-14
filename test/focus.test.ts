import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FocusIntentStore } from '../src/core/focus.js';
import type { StateAdapter } from '../src/core/types.js';

function createMemoryAdapter(): StateAdapter {
  const map = new Map<string, unknown>();
  return {
    get<T>(key: string, defaultValue: T): T {
      return map.has(key) ? (map.get(key) as T) : defaultValue;
    },
    update(key: string, value: unknown): void {
      if (value === undefined) {
        map.delete(key);
      } else {
        map.set(key, value);
      }
    },
  };
}

describe('FocusIntentStore', () => {
  it('consumes a matching focus intent once and preserves non-matching intents', async () => {
    const store = new FocusIntentStore(createMemoryAdapter(), 15_000);
    await store.setIntent(
      {
        projectId: '~/Projects/app-a',
        storedPath: '~/Projects/app-a',
        action: 'newWindow',
      },
      1_000
    );

    assert.equal(await store.consumeIfMatches([], 1_500), undefined);

    // Another window with a different project does not consume the intent
    const otherWindow = await store.consumeIfMatches(['~/Projects/app-b'], 2_000);
    assert.equal(otherWindow, undefined);

    // Target window consumes it once
    const matched = await store.consumeIfMatches(['~/Projects/app-a'], 3_000);
    assert.equal(matched?.projectId, '~/Projects/app-a');
    assert.equal(matched?.action, 'newWindow');

    // Subsequent reads return undefined
    const secondRead = await store.consumeIfMatches(['~/Projects/app-a'], 4_000);
    assert.equal(secondRead, undefined);
  });

  it('expires stale intents after ttlMs', async () => {
    const store = new FocusIntentStore(createMemoryAdapter(), 5_000);
    await store.setIntent(
      {
        projectId: '~/Projects/app-a',
        storedPath: '~/Projects/app-a',
        action: 'switch',
      },
      1_000
    );

    const expired = await store.consumeIfMatches(['~/Projects/app-a'], 10_000);
    assert.equal(expired, undefined);
  });
});
