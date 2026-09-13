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
