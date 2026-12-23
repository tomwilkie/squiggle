import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { DIFFICULTIES } from '../model/difficulties';
import type { Difficulty, DifficultyId } from '../model/types';
import { useMenu } from '../controller/useMenu';
import type { ThemeController } from '../controller/useTheme';
import { GIVE_UP_NOTES } from './messages';
import styles from './Chrome.module.css';

const REPO_URL = 'https://github.com/tomwilkie/squiggle';

/**
 * The diagonal ribbon in the page's top right, after Tim Holman's
 * github-corners (MIT). The arm waves on hover; `prefers-reduced-motion` stops
 * it along with everything else, in global.css.
 */
export function GitHubCorner() {
  return (
    <a
      className={styles.corner}
      id="github-corner"
      href={REPO_URL}
      target="_blank"
      rel="noopener"
      title="Squiggle GB on GitHub"
      aria-label="Squiggle GB on GitHub"
    >
      <svg viewBox="0 0 250 250" aria-hidden="true" focusable="false">
        <path d="M0,0 L115,115 L130,115 L142,142 L250,250 L250,0 Z" />
        <path
          className={styles.octoArm}
          fill="currentColor"
          d="M128.3,109.0 C113.8,99.7 119.0,89.6 119.0,89.6 C122.0,82.7 120.5,78.6 120.5,78.6 C119.2,72.0 123.4,76.3 123.4,76.3 C127.3,80.9 125.5,87.3 125.5,87.3 C122.9,97.6 130.6,101.9 134.4,103.2"
        />
        <path
          fill="currentColor"
          d="M115.0,115.0 C114.9,115.1 118.7,116.5 119.8,115.4 L133.7,101.6 C136.9,99.2 139.9,98.4 142.2,98.6 C133.8,88.0 127.5,74.4 143.8,58.0 C148.5,53.4 154.0,51.2 159.7,51.0 C160.3,49.4 163.2,43.6 171.4,40.1 C171.4,40.1 176.1,42.5 178.8,56.2 C183.1,58.6 187.2,61.8 190.9,65.4 C194.5,69.0 197.7,73.2 200.1,77.6 C213.8,80.2 216.3,84.9 216.3,84.9 C212.7,93.1 206.9,96.0 205.4,96.6 C205.1,102.4 203.0,107.8 198.3,112.5 C181.9,128.9 168.3,122.5 157.7,114.1 C157.9,116.9 156.7,120.9 152.7,124.9 L141.0,136.5 C139.8,137.7 141.6,141.9 141.8,141.8 Z"
        />
      </svg>
    </a>
  );
}

/**
 * The Union Flag, which is what the GB badge is drawn on (UX-25). The geometry
 * is the flag's own on a 60 × 30 field: the white saltire at 6 across with the
 * red one counterchanged at 4 inside it, then St George's cross, 10 of white
 * under 6 of red. The clip into quadrants is what counterchanges the saltire —
 * the red is offset to one side of the white in each quarter, turning by a
 * quarter as you go round, which is the detail a flag drawn freehand always
 * loses. After the Wikimedia rendering, which is public domain.
 *
 * The three colours are pastel rather than the flag's own: tints of the page's
 * own navy and red — `--accent` #1f4f8b and `--bad` #ad4130 — over a pale off
 * `--panel`, so the badge reads as part of the palette rather than a block of
 * primaries stuck onto it. They are fixed rather than tokens, because the badge
 * is one thing in both themes; `.badge` in Chrome.module.css names the same
 * three for the letters and the fallback, and a browser spec pins the two
 * together.
 */
function UnionFlag() {
  return (
    <svg
      className={styles.flag}
      viewBox="0 0 60 30"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <clipPath id="union-flag-quarters">
        <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
      </clipPath>
      <path d="M0,0 v30 h60 v-30 z" fill="#7e9bbd" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#eff3f2" strokeWidth="6" />
      <path
        d="M0,0 L60,30 M60,0 L0,30"
        clipPath="url(#union-flag-quarters)"
        stroke="#c98e88"
        strokeWidth="4"
      />
      <path d="M30,0 v30 M0,15 h60" stroke="#eff3f2" strokeWidth="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#c98e88" strokeWidth="6" />
    </svg>
  );
}

interface HeaderProps {
  readonly difficulty: Difficulty;
  readonly theme: ThemeController;
  readonly inMatch: boolean;
  /** Whether this browser has a share sheet, so the menu can say so (UX-17). */
  readonly sharing: boolean;
  /** Whether the game is finished, which is when a rematch is offered (UX-24). */
  readonly over: boolean;
  readonly onNewGame: (id: DifficultyId) => void;
  readonly onHelp: () => void;
  readonly onSendLink: () => void;
  readonly onStartMatch: () => void;
  readonly onLeaveMatch: () => void;
  readonly onRematch: () => void;
  /**
   * Five taps on the wordmark open the developer menu, for a device with no
   * keyboard to press the chord on (ARCH-4).
   */
  readonly onWordmarkTap: (event: PointerEvent) => void;
}

/**
 * The wordmark and everything you operate that is not about this grid (UX-21).
 *
 * New game, share, how to play and the theme were spread over a row under the
 * wordmark, a line of prose describing the level, and a tile above the board
 * carrying the code — three bands of chrome between the title and the letters.
 * They are one row now. Sharing came up from the board with them: the code on
 * its face was the board's name rather than anything to press, and the button
 * says what pressing it does instead.
 */
export function Header({
  difficulty,
  theme,
  inMatch,
  sharing,
  over,
  onNewGame,
  onHelp,
  onSendLink,
  onStartMatch,
  onLeaveMatch,
  onRematch,
  onWordmarkTap,
}: HeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        {/* The handler hangs off the heading itself rather than off the row
            around it, so the taps that count are the ones that land on the
            wordmark and the controls beside it are left alone (ARCH-4). It
            leaves no mark on the markup: no role, no tab stop, nothing to
            notice. */}
        <h1 className={styles.title} id="squiggle" onPointerDown={onWordmarkTap}>
          Squiggle
          <span className={styles.badge} id="gb-badge">
            <UnionFlag />
            <span className={styles.badgeLetters}>GB</span>
          </span>
        </h1>
        <div className={styles.controls}>
          <NewGameMenu difficulty={difficulty} onNewGame={onNewGame} />
          <ShareMenu
            inMatch={inMatch}
            sharing={sharing}
            over={over}
            onSendLink={onSendLink}
            onStartMatch={onStartMatch}
            onLeaveMatch={onLeaveMatch}
            onRematch={onRematch}
          />
          <button type="button" className="btn" id="help-button" onClick={onHelp}>
            How to play
          </button>
          <ThemeToggle theme={theme} />
        </div>
      </div>
      <p className={styles.tagline}>
        Trace your way through the grid. British spelling throughout.
      </p>
    </header>
  );
}

const THEME_LABELS = {
  system: { icon: '◐', says: 'Theme: follows your device' },
  light: { icon: '☀', says: 'Theme: light' },
  dark: { icon: '☾', says: 'Theme: dark' },
} as const;

export function ThemeToggle({ theme }: { readonly theme: ThemeController }) {
  const { icon, says } = THEME_LABELS[theme.preference];
  return (
    <button
      type="button"
      id="theme-toggle"
      className={`btn ${styles.icon}`}
      title={`${says} — click to change`}
      aria-label={says}
      data-theme-preference={theme.preference}
      onClick={(event) => {
        event.currentTarget.blur();
        theme.cycle();
      }}
    >
      {icon}
    </button>
  );
}

/**
 * One control for starting a grid, and for choosing what kind (UX-18).
 *
 * Difficulty used to be a segmented control of its own beside a _New grid_
 * button, which made four buttons of the one decision and left the pair of
 * them asking the same question twice. Every level is an item here, the one
 * being played is ticked, and choosing any of them — the ticked one
 * included — deals a fresh grid at that level.
 *
 * The tick is the whole of it: the line of prose that named the level under
 * the controls went with the rest of the chrome (UX-21).
 */
function NewGameMenu({
  difficulty,
  onNewGame,
}: {
  readonly difficulty: Difficulty;
  readonly onNewGame: (id: DifficultyId) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useMenu(wrap, trigger);
  return (
    <div className={styles.menuWrap} ref={wrap}>
      <button
        type="button"
        id="new-grid"
        ref={trigger}
        className="btn"
        aria-haspopup="menu"
        aria-expanded={menu.open}
        title="Deal a new grid, at whichever level you pick"
        onClick={menu.toggle}
      >
        New game <span aria-hidden="true">▾</span>
      </button>

      {menu.open && (
        <div
          className={`${styles.menu} ${styles.leftMenu}`}
          role="menu"
          id="new-game-menu"
          aria-label="New game"
        >
          {DIFFICULTIES.map((option) => (
            <button
              key={option.id}
              type="button"
              role="menuitemradio"
              data-diff={option.id}
              aria-checked={option.id === difficulty.id}
              onClick={menu.choose(() => {
                onNewGame(option.id);
              })}
            >
              <b>{option.label}</b>
              <small>{option.blurb}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * What the menu item offers, which depends on what pressing it does (UX-17).
 * One table rather than two sets of labels, so a device with a share sheet
 * cannot be offered a copy it is not going to make.
 */
const SEND_LABELS = {
  share: { board: 'Share this board', invite: 'Share the invite' },
  copy: { board: 'Copy link', invite: 'Copy the invite link' },
} as const;

/**
 * Sending the board somewhere, playing it against somebody, and playing it
 * again after it is over (UX-24).
 *
 * It used to copy a link and nothing else, which left starting a match
 * buried in the help dialog — the wrong place for the main way into the
 * thing. Both live here now, because this is where someone looks when they
 * want to play the board with somebody. The trigger used to print the grid
 * code, which told a player the board's name where a label saying what
 * pressing it does was wanted (UX-21).
 */
function ShareMenu({
  inMatch,
  sharing,
  over,
  onSendLink,
  onStartMatch,
  onLeaveMatch,
  onRematch,
}: {
  readonly inMatch: boolean;
  readonly sharing: boolean;
  readonly over: boolean;
  readonly onSendLink: () => void;
  readonly onStartMatch: () => void;
  readonly onLeaveMatch: () => void;
  readonly onRematch: () => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useMenu(wrap, trigger);

  return (
    <div className={styles.menuWrap} ref={wrap}>
      <button
        type="button"
        id="share-button"
        ref={trigger}
        className="btn"
        aria-haspopup="menu"
        aria-expanded={menu.open}
        title="Share this grid, or play it against someone"
        onClick={menu.toggle}
      >
        Share <span aria-hidden="true">▾</span>
      </button>

      {menu.open && (
        <div className={styles.menu} role="menu" id="share-menu">
          {/* First while it is there, because after a board is finished it is
              what the menu is being opened for; and there at all only then,
              since there is no rematching a board still being played (UX-24). */}
          {over && (
            <button type="button" role="menuitem" id="rematch" onClick={menu.choose(onRematch)}>
              <b>Rematch</b>
              <small>
                {inMatch ? 'a new board, once you both agree' : 'a new board at this level'}
              </small>
            </button>
          )}
          <button type="button" role="menuitem" id="share-link" onClick={menu.choose(onSendLink)}>
            <b>{SEND_LABELS[sharing ? 'share' : 'copy'][inMatch ? 'invite' : 'board']}</b>
            <small>
              {inMatch ? 'this board and this match' : 'this board, to play on your own'}
            </small>
          </button>
          {inMatch ? (
            <button
              type="button"
              role="menuitem"
              id="leave-match"
              onClick={menu.choose(onLeaveMatch)}
            >
              <b>Leave the match</b>
              <small>back to playing on your own</small>
            </button>
          ) : (
            <button
              type="button"
              role="menuitem"
              id="start-match"
              onClick={menu.choose(onStartMatch)}
            >
              <b>Start a match</b>
              <small>two of you on one board</small>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface ReadoutProps {
  readonly word: string;
  readonly note: string;
  readonly tone: string | null;
}

export function Readout({ word, note, tone }: ReadoutProps) {
  const toneClass = tone ? (styles[tone] ?? '') : '';
  return (
    <div className={styles.readout}>
      <div id="readout-word" className={`${styles.word} ${toneClass}`}>
        {word.toUpperCase()}
      </div>
      <div id="readout-note" className={styles.note}>
        {note}
      </div>
    </div>
  );
}

interface ActionsProps {
  readonly canReveal: boolean;
  /** True when this grid's one reveal has been used, so the button can say so
      rather than read as broken (PLAY-23). */
  readonly revealSpent: boolean;
  readonly over: boolean;
  /** In a match there is a Pause; on your own there is nothing to pause (PLAY-19). */
  readonly canPause: boolean;
  /**
   * Whether giving up concedes a match, which is what it does with somebody
   * else on the board (PLAY-26). It costs the match, so the button says so and
   * asks twice.
   */
  readonly concedes: boolean;
  readonly onTurn: (direction: 1 | -1) => void;
  readonly onReveal: () => void;
  readonly onGiveUp: () => void;
  readonly onPause: () => void;
}

export function Actions({
  canReveal,
  revealSpent,
  over,
  canPause,
  concedes,
  onTurn,
  onReveal,
  onGiveUp,
  onPause,
}: ActionsProps) {
  /* Giving up on your own is a button; giving up in a match hands the win to
     the other player, so the first press arms it and the second takes it
     (PLAY-26). It is held here rather than in the App because a pause and a
     countdown take this component off the screen, which is where an armed
     button should not survive; the end of the board disarms it in the reading
     below, since a board that has finished has nothing left to concede. */
  const [arming, setArming] = useState(false);
  const armed = concedes && arming && !over;

  return (
    <div className={styles.actions}>
      {/* One button, not a pair: turning back is rare enough to be worth a
          modifier rather than a second target to aim at (UX-3). */}
      <button
        type="button"
        id="turn-button"
        className={`btn ${styles.icon}`}
        title="Turn the board clockwise ( ] ) — shift-click to turn it anticlockwise ( [ )"
        aria-label="Turn the board clockwise; shift-click to turn it anticlockwise"
        onClick={(event) => {
          onTurn(event.shiftKey ? -1 : 1);
        }}
      >
        ↻
      </button>
      <button
        type="button"
        id="reveal-button"
        className="btn"
        disabled={!canReveal}
        title={
          revealSpent
            ? 'You have had your one reveal on this grid'
            : 'Trace out one word you have not found, six letters or fewer — one to a grid'
        }
        onClick={onReveal}
      >
        Reveal a word
      </button>
      <button
        type="button"
        id="giveup-button"
        className="btn"
        disabled={over}
        data-arming={armed ? 'yes' : 'no'}
        title={
          concedes ? (armed ? GIVE_UP_NOTES.confirm : GIVE_UP_NOTES.match) : GIVE_UP_NOTES.solo
        }
        onClick={() => {
          if (concedes && !armed) {
            setArming(true);
            return;
          }
          onGiveUp();
        }}
      >
        {armed ? 'Concede the match?' : 'Give up'}
      </button>
      {canPause && (
        <button
          type="button"
          id="pause-button"
          className="btn"
          disabled={over}
          title="Hide the board for both of you and stop the clock"
          onClick={onPause}
        >
          Pause
        </button>
      )}
    </div>
  );
}

interface PausePanelProps {
  /** Whether it was this player who pressed it. */
  readonly mine: boolean;
  /** True once the pause has run its grace and either player may lift it. */
  readonly lapsed: boolean;
  readonly onResume: () => void;
}

/**
 * What stands where the board was while a match is paused (PLAY-19).
 *
 * The board is not covered over, it is *gone*: this is rendered in its place,
 * so there are no letters in the page for either player to read out of
 * devtools while the other one is away from the screen.
 */
export function PausePanel({ mine, lapsed, onResume }: PausePanelProps) {
  const canResume = mine || lapsed;
  return (
    <div
      className={styles.paused}
      id="pause-panel"
      data-paused-by={mine ? 'you' : 'them'}
      data-can-resume={canResume ? 'yes' : 'no'}
    >
      <b>Paused</b>
      <p id="pause-note">{pauseNote(mine, lapsed)}</p>
      <button
        type="button"
        id="resume-button"
        className="btn"
        disabled={!canResume}
        onClick={onResume}
      >
        Resume
      </button>
    </div>
  );
}

/** Whose pause it is, and whether this player is allowed to lift it yet. */
function pauseNote(mine: boolean, lapsed: boolean): string {
  if (mine) {
    return 'You paused the match. The board is hidden for both of you and the clock has stopped.';
  }
  if (lapsed) return 'They paused the match and have not come back, so you can start it again.';
  return 'They paused the match. Only they can start it again.';
}

export function Toast({ message }: { readonly message: string | null }) {
  if (!message) return null;
  return (
    <output id="toast" className={styles.toast}>
      {message}
    </output>
  );
}

export function Footer() {
  return (
    <footer className={styles.footer}>
      A{' '}
      <a href="https://squaredle.app" target="_blank" rel="noopener">
        Squaredle
      </a>
      -style word hunt. Word lists derived from{' '}
      <a href="http://wordlist.sourceforge.net/" target="_blank" rel="noopener">
        SCOWL
      </a>{' '}
      (British English), copyright 2000–2020 Kevin Atkinson, used under the SCOWL permissive
      licence. Definitions from{' '}
      <a href="https://wordnet.princeton.edu/" target="_blank" rel="noopener">
        WordNet
      </a>
      , copyright Princeton University.
    </footer>
  );
}
