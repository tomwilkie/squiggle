import { describe, expect, it } from 'vitest';
import { matchNotice, type MatchMoment } from './notice';

const CONNECTING: MatchMoment = { heard: false, open: false, paused: false, offered: false };
const WAITING: MatchMoment = { heard: true, open: false, paused: false, offered: false };
const PLAYING: MatchMoment = { heard: true, open: true, paused: false, offered: false };
const PAUSED: MatchMoment = { heard: true, open: true, paused: true, offered: false };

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

  it('says nothing when a reload or a rematch finds the room full already', () => {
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
});
