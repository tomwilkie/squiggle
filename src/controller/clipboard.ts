/** What a shared link says about itself, beside the link (UX-17). */
export interface SharePayload {
  readonly title: string;
  readonly text: string;
  readonly url: string;
}

/**
 * What became of a share:
 *
 * - `shared` — the platform took it, and said so;
 * - `dismissed` — the sheet was opened and closed again, which is an answer
 *   rather than a failure, so the caller does nothing at all;
 * - `unavailable` — there is no share sheet here, or it refused the payload,
 *   so the caller falls back to the clipboard.
 */
export type ShareOutcome = 'shared' | 'dismissed' | 'unavailable';

/* The Web Share API is not in every browser this runs in — Safari and Chrome
   on a phone have it, Chrome on Linux does not — so it is reached through an
   optional view of the navigator rather than the DOM types' promise that it is
   always there. */
type Sharer = Partial<Pick<Navigator, 'share' | 'canShare'>>;

/**
 * Whether this browser can put a link into the platform's own share sheet
 * (UX-17). It is one fact, asked once and handed to the view, so that a button
 * saying **Share** and a button saying **Copy link** cannot disagree about
 * what pressing it does.
 */
export function canShareLinks(): boolean {
  const nav: Sharer = navigator;
  return typeof nav.share === 'function';
}

/**
 * Hands a link to the platform's share sheet (UX-17) — iOS and Android alike,
 * which is what makes sending a board by iMessage or WhatsApp one gesture
 * instead of a copy and a paste.
 *
 * It must be called straight out of a user gesture, so nothing is awaited
 * before `share` itself.
 */
export async function shareLink(payload: SharePayload): Promise<ShareOutcome> {
  const nav: Sharer = navigator;
  if (typeof nav.share !== 'function') return 'unavailable';
  // Where the browser offers the check, believe it: a payload it would refuse
  // is one to copy instead.
  if (typeof nav.canShare === 'function' && !nav.canShare(payload)) return 'unavailable';
  try {
    await nav.share(payload);
    return 'shared';
  } catch (error) {
    /* Closing the sheet rejects with AbortError. Nobody has failed at
       anything, so this must not become a toast or a fall through to the
       clipboard. Anything else — a permissions policy barring it inside a
       cross-origin frame, as an Artifact is — is a real refusal. */
    return isDismissal(error) ? 'dismissed' : 'unavailable';
  }
}

function isDismissal(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

/**
 * Copying a link, with a way out when the clipboard is barred — which it is
 * inside a sandboxed frame. The caller falls back to showing the link.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return legacyCopy(text);
  }
}

function legacyCopy(text: string): boolean {
  try {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.append(field);
    field.select();
    field.setSelectionRange(0, text.length);

    // clipboard API is what just failed; this is the fallback for older and
    // more restricted browsers.
    /* The modern clipboard API is what just failed, so the deprecated call is
       the whole point of this fallback. */
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    const copied = document.execCommand('copy');
    field.remove();
    return copied;
  } catch {
    return false;
  }
}

/**
 * The address to share. Inside an Artifact the page runs in a frame of its
 * own, so prefer the address the reader actually has in their bar.
 */
export function shareUrl(code: string): string {
  let base = window.location.href.split('#')[0];
  const referrer = document.referrer;
  if (referrer.startsWith('https://claude.ai/')) base = referrer.split('#')[0];
  return `${base}#${code}`;
}
