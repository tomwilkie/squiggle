/**
 * Only the weights the styles ask for. Newsreader dresses the wordmark and
 * nothing else (UX-20), so one weight covers it; Archivo carries body text at
 * 400, the controls and headings at 600, and the emphatic bits at 700.
 */
const FONTS =
  'https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;700&family=Newsreader:opsz,wght@6..72,600&display=swap';

/**
 * Attach the web fonts after the page is on screen. Linking them in the head
 * would make a third-party request block first paint; the token stacks name
 * real system fallbacks, so the only cost is a swap when they land.
 */
export function loadWebFonts(): void {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = FONTS;
  link.crossOrigin = 'anonymous';
  document.head.append(link);
}
