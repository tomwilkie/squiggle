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

  it.each(['granted', 'denied'] as const)(
    'does not ask a player who has already answered %s',
    (answer) => {
      const request = vi.fn();
      stubNotification(answer, request);
      askForNotices();
      expect(request).not.toHaveBeenCalled();
    },
  );

  it('does nothing where the browser has no notifications at all', () => {
    expect(canAskForNotices()).toBe(false);
    expect(() => {
      askForNotices();
    }).not.toThrow();
  });

  it('takes a prompt that throws as an answer', () => {
    stubNotification('default', () => {
      throw new TypeError('needs a gesture');
    });
    expect(() => {
      askForNotices();
    }).not.toThrow();
    expect(canAskForNotices()).toBe(false);
  });

  it('takes a prompt that rejects as an answer', async () => {
    // An unhandled rejection would fail the run, so settling quietly is the pass.
    stubNotification('default', () => Promise.reject(new Error('refused')));
    askForNotices();
    await Promise.resolve();
    expect(canAskForNotices()).toBe(false);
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

  it.each(['default', 'denied'] as const)('raises nothing when permission is %s', (answer) => {
    const raised = stubNotification(answer);
    showNotice(COPY);
    expect(raised).toHaveLength(0);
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
