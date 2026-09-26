import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NOTICE_TAG, askForNotices, canAskForNotices, resetAsked, showNotice } from './notices';

const COPY = { title: 'The match is on', body: 'They have joined.' };

interface Raised {
  title: string;
  options: NotificationOptions;
  onclick: (() => void) | null;
  close: () => void;
}

/** A Notification with whatever permission and prompt the case wants. */
function stubNotification(
  permission: NotificationPermission,
  requestPermission: () => unknown = () => Promise.resolve(permission),
): Raised[] {
  const raised: Raised[] = [];
  const Fake = vi.fn(function (this: Raised, title: string, options: NotificationOptions) {
    this.title = title;
    this.options = options;
    this.onclick = null;
    this.close = vi.fn();
    raised.push(this);
  });
  vi.stubGlobal('Notification', Object.assign(Fake, { permission, requestPermission }));
  return raised;
}

beforeEach(() => {
  resetAsked();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('asking for notifications (PLAY-29)', () => {
  it('asks once, while nobody has answered', () => {
    const request = vi.fn().mockResolvedValue('granted');
    stubNotification('default', request);

    expect(canAskForNotices()).toBe(true);
    askForNotices();
    askForNotices();
    expect(request).toHaveBeenCalledTimes(1);
    expect(canAskForNotices()).toBe(false);
  });

  it('does not ask a player who has already said yes or no', () => {
    for (const answer of ['granted', 'denied'] as const) {
      const request = vi.fn();
      stubNotification(answer, request);
      askForNotices();
      expect(request).not.toHaveBeenCalled();
    }
  });

  it('does nothing where the browser has no notifications at all', () => {
    expect(canAskForNotices()).toBe(false);
    expect(() => {
      askForNotices();
    }).not.toThrow();
  });

  it('takes a prompt that throws, or rejects, as an answer', async () => {
    stubNotification('default', () => {
      throw new TypeError('needs a gesture');
    });
    expect(() => {
      askForNotices();
    }).not.toThrow();

    resetAsked();
    stubNotification('default', () => Promise.reject(new Error('refused')));
    askForNotices();
    await Promise.resolve();
  });

  it('copes with the callback form old Safari has', () => {
    stubNotification('default', () => undefined);
    expect(() => {
      askForNotices();
    }).not.toThrow();
  });
});

describe('raising a notification (PLAY-29)', () => {
  it('raises one under the game tag once it is allowed', () => {
    const raised = stubNotification('granted');
    showNotice(COPY);

    expect(raised).toHaveLength(1);
    expect(raised[0].title).toBe(COPY.title);
    expect(raised[0].options).toEqual({ body: COPY.body, tag: NOTICE_TAG });
  });

  it('brings the game forward and clears itself when it is clicked', () => {
    const focus = vi.fn();
    vi.stubGlobal('window', { focus });
    const raised = stubNotification('granted');
    showNotice(COPY);

    raised[0].onclick?.();
    expect(focus).toHaveBeenCalled();
    expect(raised[0].close).toHaveBeenCalled();
  });

  it('raises nothing without permission', () => {
    for (const answer of ['default', 'denied'] as const) {
      const raised = stubNotification(answer);
      showNotice(COPY);
      expect(raised).toHaveLength(0);
    }
  });

  it('raises nothing, and says nothing, where the browser has no notifications', () => {
    expect(() => {
      showNotice(COPY);
    }).not.toThrow();
  });

  it('swallows a constructor that refuses, the way Chrome on Android does', () => {
    const Refusing = vi.fn(function () {
      throw new TypeError('Illegal constructor');
    });
    vi.stubGlobal('Notification', Object.assign(Refusing, { permission: 'granted' }));
    expect(() => {
      showNotice(COPY);
    }).not.toThrow();
  });
});
