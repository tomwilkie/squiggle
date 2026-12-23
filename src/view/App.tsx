import { useMemo, useState } from 'react';
import { canShareLinks, copyText, shareLink, shareUrl } from '../controller/clipboard';
import { useCountdown } from '../controller/useCountdown';
import { useElapsed, formatClock, useWallSeconds } from '../controller/useElapsed';
import { useEntry } from '../controller/useEntry';
import { useFlash } from '../controller/useFlash';
import { useDefinition } from '../controller/useDefinition';
import { useDevMenu } from '../controller/useDevMenu';
import { useGame } from '../controller/useGame';
import { useHash } from '../controller/useHash';
import { useMatch } from '../controller/useMatch';
import { askForNotices } from '../controller/notices';
import { useMatchNotices } from '../controller/useMatchNotices';
import { useOpponentTrace } from '../controller/useOpponentTrace';
import { useRematch, useRoom } from '../controller/useRoom';
import { useTheme } from '../controller/useTheme';
import { useToast } from '../controller/useToast';
import { canReveal, help, revealSpent, tileInfo } from '../model/game';
import { applyEvents, emptyMatch } from '../model/match';
import { progress } from '../model/progress';
import { formatFragment, formatGridCode, parseGridCode, type GridRef } from '../model/code';
import { verdictOf } from '../model/verdict';
import { Status } from './Status';
import { Board } from './Board';
import { Countdown } from './Countdown';
import { Actions, Footer, GitHubCorner, Header, PausePanel, Readout } from './Chrome';
import { DevMenu } from './DevMenu';
import { HelpDialog } from './HelpDialog';
import { RematchPrompt } from './RematchPrompt';
import { Waiting } from './Waiting';
import { IDLE_NOTE, MATCH_NOTICES, OUTCOME_NOTES, SHARE_MESSAGES } from './messages';
import { WordPanel } from './WordPanel';
import styles from './App.module.css';

/** What the toast says where the clipboard, rather than a sheet, took the link. */
const COPIED = { board: 'Link copied', invite: 'Invite link copied' } as const;

export function App() {
  const toast = useToast();

  /* The room rides on the fragment, so the link that shares a board is the
     link that joins the match on it. No room means no socket at all. */
  const hash = useHash();
  const rooms = useRoom();
  const room = rooms.room;
  const hashRef = parseGridCode(hash);
  const hashCode = hashRef ? formatGridCode(hashRef) : '';
  const match = useMatch(hashCode, room);
  /* A rematch moves both screens onto one new board, and the relay is what
     settles which: this is where hearing so becomes going there (PLAY-27). */
  useRematch(hashCode, room, match.rematch);
  /* A player on another tab hears about the start and the end of a pause from
     the system rather than from a countdown they cannot see (PLAY-29). */
  useMatchNotices(match, MATCH_NOTICES);
  const game = useGame(toast.show, match);
  const theme = useTheme();
  const definition = useDefinition();
  const [helpOpen, setHelpOpen] = useState(false);
  /* Hidden behind a chord or five taps on the wordmark, and in the page only
     while it is open (ARCH-3). Neither way in does anything while the help
     dialog has the screen. */
  const dev = useDevMenu(!helpOpen);
  /* Whether this browser has a share sheet is a fact about the runtime, asked
     once and told to the view so the buttons say what pressing them does
     (UX-17). It goes false if the sheet turns out to be barred after all — a
     permissions policy inside a cross-origin frame — because a button offering
     to share and a clipboard doing the work is the disagreement this is here
     to stop. */
  const [sharing, setSharing] = useState(canShareLinks);

  const state = game.state;
  const puzzle = state?.puzzle ?? null;
  const elapsed = useElapsed(state);
  const flash = useFlash(state?.feedback ?? null);
  /* Their finds play themselves out on your board, the way your own swipe
     looks — never your own words back at you, and never the backlog a
     reconnect is handed (UX-15). */
  const rival = useOpponentTrace({
    puzzle,
    events: match.events,
    me: match.me,
    history: match.history,
  });

  /* Hidden, not covered: while a match is waiting for its second player the
     board is not rendered at all, so there are no letters in the DOM to read
     out of devtools, and nothing to type at either (PLAY-20). */
  const waiting = match.waiting;

  /* Paused is the game's own state, not the socket's: the relay says so and
     the game applies it, which is what stops the clock (PLAY-19). */
  const paused = state?.pausedSince ?? null;
  const pausedByMe = match.pause?.by === match.me;
  /* A pause is its pauser's for a while and then anybody's, so this one reading
     has to keep up with the wall clock while it waits. */
  const pausedFor = useWallSeconds(paused !== null) * 1000 - (match.pause?.since ?? 0);
  const lapsed = match.pause !== null && pausedFor >= match.pause.graceMs;

  /* A match counts itself in, and the board is no more in the page for those
     five seconds than it is during a pause (PLAY-22). */
  const countdown = useCountdown(state);

  const entry = useEntry({
    puzzle,
    enabled:
      !helpOpen && !waiting && countdown === 0 && state?.status === 'playing' && paused === null,
    onSubmit: game.submit,
    onTurn: game.turn,
  });

  const tiles = useMemo(
    () => (state ? tileInfo(state) : { starts: [], uses: [], spent: [] }),
    [state],
  );
  const open = state ? help(state) : { starts: false, uses: false, opens: false, next: null };

  const readout = describeReadout();
  const link = shareUrl(formatFragment(game.code, room));
  /* Cleared, given up on, or conceded (PLAY-26): a finished board is what a
     rematch is for, and the only time the menu offers one (UX-24). */
  const over = state !== null && state.status !== 'playing';

  const matchState = useMemo(
    () => (puzzle && match.active ? applyEvents(emptyMatch, puzzle, match.events) : emptyMatch),
    [puzzle, match.active, match.events],
  );
  /* One reading of the board for the whole status panel, worked out in the
     model: the bar, its segments and the tiles all come off this (UX-19). */
  const reading = useMemo(
    () =>
      state
        ? progress(
            state,
            match.active ? { state: matchState, players: match.players, me: match.me } : null,
          )
        : null,
    [state, match.active, matchState, match.players, match.me],
  );

  /* A match starts on a grid neither player has seen: carrying on with the
     board player one has been staring at for ten minutes is a head start
     nobody agreed to (PLAY-20). The new code comes back from the same "new grid"
     path the New game menu takes, and the room is hung on that.

     Starting a match sends the invite too, because sending it is the next
     thing anybody wants. The fragment comes back from `start` rather than
     being read out of state: it has only just been written, and the link is
     wanted now.

     It is also the moment to ask whether the match may notify them: the press
     is a gesture, and the wait it starts is when they are likeliest to wander
     off to another tab (PLAY-29). */
  function startMatch(): void {
    askForNotices();
    void share('invite', shareUrl(rooms.start(game.newGrid())));
  }

  function leaveMatch(): void {
    rooms.leave(game.code);
  }

  /* A rematch is this game again: the same difficulty, a new board (PLAY-27). In
     a match the room is kept and the relay is asked: the first of the two to
     press offers, the other accepts, and both are carried onto the board it
     settles on (PLAY-32). On your own there is no room to keep and nobody to
     agree with, so it is the fresh grid the New game menu deals, down the
     same path (UX-24). */
  function rematch(): void {
    if (match.active) {
      match.askForRematch(game.rematchCode());
      return;
    }
    game.newGrid();
  }

  function describeReadout(): { word: string; note: string; tone: string | null } {
    if (entry.showing) {
      return { word: entry.word, note: `Showing ${entry.showing.toUpperCase()}`, tone: 'showing' };
    }
    if (entry.word) {
      return { word: entry.word, note: `${String(entry.word.length)} letters`, tone: null };
    }
    const feedback = state?.feedback;
    if (feedback) {
      return {
        word: feedback.word,
        note: OUTCOME_NOTES[feedback.outcome],
        tone: verdictOf(feedback.outcome),
      };
    }
    return { word: '', note: IDLE_NOTE, tone: null };
  }

  /* Every way of sending a link comes through here (UX-17): the share sheet
     where the platform has one, the clipboard where it does not, and the
     selectable field in the help dialog where the clipboard is barred too. */
  async function share(kind: keyof typeof SHARE_MESSAGES, url = link): Promise<void> {
    if (sharing) {
      const outcome = await shareLink({ ...SHARE_MESSAGES[kind], url });
      // Shared, or the sheet was dismissed: either way the player has
      // answered, and a toast about copying would be a lie.
      if (outcome !== 'unavailable') return;
      setSharing(false);
    }
    await copyTo(url, COPIED[kind]);
  }

  async function copyTo(target: string, note: string): Promise<void> {
    if (await copyText(target)) {
      toast.show(note);
      return;
    }
    // Clipboard barred, as it is inside a sandboxed frame: show the link.
    setHelpOpen(true);
    toast.show('Copy the link below');
    window.setTimeout(() => {
      const field = document.querySelector<HTMLInputElement>('#share-url');
      field?.select();
    }, 50);
  }

  function playCode(ref: GridRef): void {
    setHelpOpen(false);
    game.playRef(ref);
  }

  function onReveal(): void {
    const word = game.reveal();
    if (word) entry.showWord(word);
  }

  return (
    <div className={styles.wrap}>
      <GitHubCorner />
      {/* Everything you operate that is not about this grid sits on the
          wordmark's own row (UX-21), sharing included. */}
      <Header
        onWordmarkTap={dev.tap}
        difficulty={game.difficulty}
        theme={theme}
        inMatch={match.active}
        sharing={sharing}
        over={over}
        onNewGame={(id) => {
          game.newGrid(id);
        }}
        onHelp={() => {
          setHelpOpen(true);
        }}
        /* In a match the same control carries the invite rather than the board. */
        onSendLink={() => void share(match.active ? 'invite' : 'board')}
        onStartMatch={startMatch}
        onLeaveMatch={leaveMatch}
        onRematch={rematch}
      />

      {/* Outside the board's own column, so an offer can stay on the screen
          however far down the word list its reader is (UX-27). */}
      {match.active && !waiting && over && (
        <RematchPrompt offer={match.offer} live={match.status === 'live'} onRematch={rematch} />
      )}

      <div className={styles.game}>
        <div className={styles.play} id="play-area" data-paused={paused === null ? 'no' : 'yes'}>
          {state && reading && (
            <Status
              progress={reading}
              clock={formatClock(elapsed)}
              outcome={state.status}
              revealed={state.given.size}
              halfPoints={open.opens}
              matchStatus={match.active ? match.status : null}
            />
          )}

          {waiting ? (
            <Waiting
              status={match.status}
              url={link}
              sharing={sharing}
              onSend={() => void share('invite')}
              onLeave={leaveMatch}
            />
          ) : puzzle && state ? (
            paused !== null ? (
              /* The board is not covered, it is not rendered: no letters in
                 the page for whoever paused to read while the other player is
                 away from the screen (PLAY-19). */
              <PausePanel mine={pausedByMe} lapsed={lapsed} onResume={match.askToResume} />
            ) : countdown > 0 ? (
              /* Same rule, same reason: the board is not dimmed for the count,
                 it is not there (PLAY-22). */
              <Countdown seconds={countdown} />
            ) : (
              <>
                <Board
                  puzzle={puzzle}
                  turns={game.turns}
                  tiles={tiles}
                  showCounts={{ starts: open.starts, uses: open.uses }}
                  traced={entry.cells}
                  rival={rival}
                  flash={flash}
                  building={game.building}
                  toast={toast.message}
                  registerTile={entry.registerTile}
                  onPointerDown={entry.onPointerDown}
                />
                <Readout word={readout.word} note={readout.note} tone={readout.tone} />
                <Actions
                  canReveal={canReveal(state)}
                  revealSpent={revealSpent(state)}
                  over={state.status !== 'playing'}
                  canPause={match.active}
                  concedes={match.active}
                  onTurn={game.turn}
                  onReveal={onReveal}
                  onGiveUp={game.giveUp}
                  onPause={match.askToPause}
                />
              </>
            )
          ) : (
            <p className={styles.building}>Building a grid…</p>
          )}
        </div>

        {/* The word list goes with the board (PLAY-19, PLAY-20, PLAY-22): its slots carry
            lengths and opening letters, so a player who paused — or who is
            waiting for an opponent who has not arrived, or counting one in —
            could sit and plan from them. Stopping play stops all of it. */}
        {state && !waiting && paused === null && countdown === 0 && (
          <WordPanel
            state={state}
            owners={matchState.owners}
            me={match.active ? match.me : null}
            definition={definition}
            onShowWord={(word) => {
              /* Clicking a word does both: traces it on the board, and says
                 what it means. */
              definition.show(word);
              entry.showWord(word);
            }}
          />
        )}
      </div>

      <Footer />
      <HelpDialog
        open={helpOpen}
        code={game.code}
        shareUrl={link}
        onClose={() => {
          setHelpOpen(false);
        }}
        /* The dialog's own button sits beside the field it copies from, and
           is the last resort when the sheet and the menu have both failed to
           get the link anywhere: it says Copy, so it copies. */
        onCopy={() => void copyTo(link, 'Link copied')}
        onPlayCode={playCode}
        inMatch={match.active}
      />
      {dev.open && (
        <DevMenu
          canUndo={game.canUndo}
          inMatch={match.active}
          onUndo={game.undo}
          onClose={dev.close}
        />
      )}
    </div>
  );
}
