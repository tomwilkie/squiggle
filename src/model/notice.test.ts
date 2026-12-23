import { describe, expect, it } from 'vitest';
import { lastMoment, matchNotice, type MatchMoment } from './notice';

const CONNECTING: MatchMoment = {
  heard: false,
  open: false,
  paused: false,
  offered: false,
  agreed: false,
};
const WAITING: MatchMoment = {
  heard: true,
  open: false,
  paused: false,
  offered: false,
  agreed: false,
};
const PLAYING: MatchMoment = {
  heard: true,
  open: true,
  paused: false,
  offered: false,
  agreed: false,
};
const PAUSED: MatchMoment = {
  heard: true,
  open: true,
  paused: true,
  offered: false,
  agreed: false,
};

describe('the notice a match sends (PLAY-29)', () => {
  it('announces the second player arriving to a hidden page', () => {
    expect(matchNotice(WAITING, PLAYING, true)).toBe('start');
  });

  it('announces a pause lifting to a hidden page', () => {
    expect(matchNotice(PAUSED, PLAYING, true)).toBe('resume');
  });

  it('says nothing to a page that is being looked at: the countdown is there', () => {
    expect(matchNotice(WAITING, PLAYING, false)).toBeNull();
    expect(matchNotice(PAUSED, PLAYING, false)).toBeNull();
  });

  it('says nothing about the first reading of a match', () => {
    expect(matchNotice(null, PLAYING, true)).toBeNull();
    expect(matchNotice(null, PAUSED, true)).toBeNull();
  });

  it('says nothing when a reload finds the room full already', () => {
    // Nobody was waiting: the screen had not heard the roster until now.
    expect(matchNotice(CONNECTING, PLAYING, true)).toBeNull();
  });

  it('says nothing when a pause starts, or when play simply carries on', () => {
    expect(matchNotice(PLAYING, PAUSED, true)).toBeNull();
    expect(matchNotice(PLAYING, PLAYING, true)).toBeNull();
    expect(matchNotice(WAITING, WAITING, true)).toBeNull();
    expect(matchNotice(PAUSED, PAUSED, true)).toBeNull();
  });

  it('says nothing about a room that reconnects mid-pause and is still paused', () => {
    // A welcome after a dropped socket hands back the pause as it stands.
    expect(matchNotice(PAUSED, { ...PAUSED }, true)).toBeNull();
  });

  it('waits out a room that fills straight into a pause, and announces the resume', () => {
    // There is no count to come back for while the pause panel is up.
    expect(matchNotice(WAITING, PAUSED, true)).toBeNull();
    expect(matchNotice(PAUSED, PLAYING, true)).toBe('resume');
  });

  it('announces a rematch the other player has offered to a hidden page (PLAY-33)', () => {
    const asked = { ...PLAYING, offered: true };
    expect(matchNotice(PLAYING, asked, true)).toBe('rematch');
    expect(matchNotice(PLAYING, asked, false)).toBeNull();
    // Once an offer: standing there unanswered is not news.
    expect(matchNotice(asked, asked, true)).toBeNull();
    // Nor is one a page finds when it loads.
    expect(matchNotice(CONNECTING, asked, true)).toBeNull();
  });

  /** Every notice a run of readings raises on a hidden page, as the hook reads them. */
  const noticesFor = (readings: readonly MatchMoment[]) => {
    let last: MatchMoment | null = null;
    return readings.flatMap((now) => {
      const notice = matchNotice(last, now, true);
      last = lastMoment(last, now);
      return notice ? [notice] : [];
    });
  };
  const AGREED: MatchMoment = { ...PLAYING, agreed: true };

  it('announces a rematch starting once, whoever reaches it first (PLAY-34)', () => {
    expect(noticesFor([PLAYING, AGREED, CONNECTING, PLAYING, PLAYING])).toEqual(['start']);
    expect(noticesFor([PLAYING, AGREED, CONNECTING, WAITING, PLAYING])).toEqual(['start']);
  });

  it('does not take a different room for a rematch', () => {
    expect(noticesFor([PLAYING, CONNECTING, PLAYING])).toEqual([]);
    expect(noticesFor([PAUSED, CONNECTING, PLAYING])).toEqual([]);
  });
});
