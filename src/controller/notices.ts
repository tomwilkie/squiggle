/**
 * The browser's system notifications, for the moments a match wants a
 * player who is on another tab (PLAY-29, PLAY-33).
 *
 * A plain module rather than a hook, so what it does where the API is missing,
 * refused or throws is testable without a browser. Every path out of here is
 * silent: a notification is a courtesy, and a game that complained about not
 * being allowed one would be worse than a game that never offered.
 */

/** What one notification says. The view picks the words. */
export interface NoticeCopy {
  readonly title: string;
  readonly body: string;
}

/**
 * One tag for every notice the game raises, so a second replaces the first
 * rather than stacking up beside it.
 */
export const NOTICE_TAG = 'squiggle-match';

/** Asked at most once a page: a player who waved the prompt away meant it. */
let asked = false;

function api(): typeof Notification | null {
  return typeof Notification === 'function' ? Notification : null;
}

/** Whether a prompt would be worth showing: the API is here and nobody has answered. */
export function canAskForNotices(): boolean {
  return !asked && api()?.permission === 'default';
}

/**
 * Asks for permission, if that is still an open question.
 *
 * Call it from inside a user gesture and nowhere else. Browsers either refuse
 * a prompt that arrives out of the blue or bury it, and a prompt on page load
 * is the pattern every browser now penalises.
 */
export function askForNotices(): void {
  const notification = api();
  if (!notification || !canAskForNotices()) return;
  asked = true;
  try {
    // A promise in every current browser, and a callback in old Safari; the
    // answer is read back off `permission` either way, so it is not waited on.
    void Promise.resolve(notification.requestPermission()).catch(() => undefined);
  } catch {
    /* A browser that throws for want of a gesture has answered. */
  }
}

/**
 * Raises a notification, if this page is allowed to. Clicking it brings the
 * game's window forward and takes the notification away.
 */
export function showNotice(copy: NoticeCopy): void {
  const notification = api();
  if (notification?.permission !== 'granted') return;
  try {
    const shown = new notification(copy.title, { body: copy.body, tag: NOTICE_TAG });
    shown.onclick = () => {
      window.focus();
      shown.close();
    };
  } catch {
    /* Chrome on Android grants the permission and then refuses the
       constructor: it only shows notifications from a service worker, and
       this game has none. */
  }
}

/** For the tests: forget that the prompt has been shown. */
export function resetAsked(): void {
  asked = false;
}
