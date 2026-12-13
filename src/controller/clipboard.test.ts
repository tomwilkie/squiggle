import { afterEach, describe, expect, it, vi } from 'vitest';
import { canShareLinks, shareLink, type SharePayload } from './clipboard';

const PAYLOAD: SharePayload = {
  title: 'Squiggle GB',
  text: 'A grid to play',
  url: 'https://example.test/#medium-c28w2',
};

/** A navigator with whatever share support the case under test wants. */
function withNavigator(nav: object): void {
  vi.stubGlobal('navigator', nav);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the share sheet', () => {
  it('reports itself absent where the browser has no Web Share API', async () => {
    withNavigator({});
    expect(canShareLinks()).toBe(false);
    expect(await shareLink(PAYLOAD)).toBe('unavailable');
  });

  it('hands the payload over, and says it was shared', async () => {
    const share = vi.fn<Navigator['share']>().mockResolvedValue(undefined);
    withNavigator({ share });

    expect(canShareLinks()).toBe(true);
    expect(await shareLink(PAYLOAD)).toBe('shared');
    expect(share).toHaveBeenCalledWith(PAYLOAD);
  });

  it('treats a dismissed sheet as an answer rather than a failure', async () => {
    const abort = new Error('Share canceled');
    abort.name = 'AbortError';
    withNavigator({ share: vi.fn<Navigator['share']>().mockRejectedValue(abort) });

    expect(await shareLink(PAYLOAD)).toBe('dismissed');
  });

  it('falls back to the clipboard when the share is refused for a real reason', async () => {
    const barred = new Error('Permission denied');
    barred.name = 'NotAllowedError';
    withNavigator({ share: vi.fn<Navigator['share']>().mockRejectedValue(barred) });

    expect(await shareLink(PAYLOAD)).toBe('unavailable');
  });

  it('believes canShare when the browser offers it, and does not share', async () => {
    const share = vi.fn<Navigator['share']>().mockResolvedValue(undefined);
    const canShare = vi.fn<Navigator['canShare']>().mockReturnValue(false);
    withNavigator({ share, canShare });

    expect(await shareLink(PAYLOAD)).toBe('unavailable');
    expect(canShare).toHaveBeenCalledWith(PAYLOAD);
    expect(share).not.toHaveBeenCalled();
  });

  it('shares when canShare accepts the payload', async () => {
    const share = vi.fn<Navigator['share']>().mockResolvedValue(undefined);
    withNavigator({ share, canShare: vi.fn<Navigator['canShare']>().mockReturnValue(true) });

    expect(await shareLink(PAYLOAD)).toBe('shared');
    expect(share).toHaveBeenCalledWith(PAYLOAD);
  });
});
