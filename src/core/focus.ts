import type { FocusIntent, StateAdapter } from './types.js';

export const FOCUS_INTENT_KEY = 'projectSwitcher.focusIntent.v1';

/**
 * Coordinates one-shot directory auto-focus across VS Code window reloads and new windows.
 */
export class FocusIntentStore {
  constructor(
    private readonly adapter: StateAdapter,
    private readonly ttlMs = 15_000
  ) {}

  async setIntent(intent: Omit<FocusIntent, 'timestamp'>, now = Date.now()): Promise<void> {
    const record: FocusIntent = {
      ...intent,
      timestamp: now,
    };
    await this.adapter.update(FOCUS_INTENT_KEY, record);
  }

  async consumeIfMatches(
    activeProjectIds: readonly string[],
    now = Date.now()
  ): Promise<FocusIntent | undefined> {
    const intent = this.adapter.get<FocusIntent | undefined>(FOCUS_INTENT_KEY, undefined);
    if (!intent) {
      return undefined;
    }

    if (now - intent.timestamp > this.ttlMs) {
      await this.adapter.update(FOCUS_INTENT_KEY, undefined);
      return undefined;
    }

    if (activeProjectIds.length === 0 || activeProjectIds.includes(intent.projectId)) {
      await this.adapter.update(FOCUS_INTENT_KEY, undefined);
      return intent;
    }

    return undefined;
  }

  async clear(): Promise<void> {
    await this.adapter.update(FOCUS_INTENT_KEY, undefined);
  }
}
