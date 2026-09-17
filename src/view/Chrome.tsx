import { useRef } from 'react';
import type { PointerEvent } from 'react';
import { DIFFICULTIES } from '../model/difficulties';
import type { Difficulty, DifficultyId } from '../model/types';
import { useMenu } from '../controller/useMenu';
import type { ThemeController } from '../controller/useTheme';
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

interface HeaderProps {
  readonly onWordmarkTap: (event: PointerEvent) => void;
}

/**
 * The wordmark, the tagline, and the way into the developer menu on a device
 * with no keyboard: five quick taps on the title (ARCH-3). The handler hangs
 * off the heading itself rather than off anything around it, so it survives
 * the header being laid out differently, and it leaves no mark on the
 * markup — no role, no tab stop, nothing to notice.
 */
export function Header({ onWordmarkTap }: HeaderProps) {
  return (
    <header className={styles.header}>
      <h1 className={styles.title} onPointerDown={onWordmarkTap}>
        Squiggle<span className={styles.badge}>GB</span>
      </h1>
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

interface ControlsProps {
  readonly difficulty: Difficulty;
  readonly theme: ThemeController;
  readonly onNewGame: (id: DifficultyId) => void;
  readonly onHelp: () => void;
}

export function Controls({ difficulty, theme, onNewGame, onHelp }: ControlsProps) {
  return (
    <>
      <div className={styles.controls}>
        <NewGameMenu difficulty={difficulty} onNewGame={onNewGame} />
        <button type="button" className="btn" id="help-button" onClick={onHelp}>
          How to play
        </button>
        <ThemeToggle theme={theme} />
      </div>
      {/* The menu is shut almost all the time, so the level you are on is
          named here rather than only inside it (UX-18). */}
      <p className={styles.blurb}>
        <b id="difficulty-label">{difficulty.label}</b> · {difficulty.blurb}
      </p>
    </>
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

interface StatBarProps {
  readonly code: string;
  readonly inMatch: boolean;
  /** Whether this browser has a share sheet, so the menu can say so (UX-17). */
  readonly sharing: boolean;
  readonly onSendLink: () => void;
  readonly onStartMatch: () => void;
  readonly onLeaveMatch: () => void;
}

/**
 * The board's code, and nothing else.
 *
 * The found, bonus and time tiles that stood beside it were three of the four
 * places the screen was counting the same board, so they went into the status
 * panel with the rest (UX-19). The code stays where it has always been: it is
 * the way into sharing a board and into a match, and it is looked for here.
 */
export function StatBar({
  code,
  inMatch,
  sharing,
  onSendLink,
  onStartMatch,
  onLeaveMatch,
}: StatBarProps) {
  const label = `${code.slice(0, 1).toUpperCase()}-${code.split('-')[1]}`;
  return (
    <div className={styles.stats}>
      <ShareMenu
        label={label}
        inMatch={inMatch}
        sharing={sharing}
        onSendLink={onSendLink}
        onStartMatch={onStartMatch}
        onLeaveMatch={onLeaveMatch}
      />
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
 * The board's code, and what you can do with it.
 *
 * It used to copy a link and nothing else, which left starting a match
 * buried in the help dialog — the wrong place for the main way into the
 * thing. Both live here now, because this is where someone looks when they
 * want to play the board with somebody.
 */
function ShareMenu({
  label,
  inMatch,
  sharing,
  onSendLink,
  onStartMatch,
  onLeaveMatch,
}: {
  readonly label: string;
  readonly inMatch: boolean;
  readonly sharing: boolean;
  readonly onSendLink: () => void;
  readonly onStartMatch: () => void;
  readonly onLeaveMatch: () => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useMenu(wrap, trigger);
  const choose = menu.choose;

  return (
    <div className={styles.menuWrap} ref={wrap}>
      <button
        type="button"
        id="share-button"
        ref={trigger}
        className={`${styles.stat} ${styles.shareStat}`}
        aria-haspopup="menu"
        aria-expanded={menu.open}
        title="Share this grid, or play it against someone"
        onClick={menu.toggle}
      >
        <b id="stat-code">{label}</b>
        <small>{inMatch ? 'match' : 'share'}</small>
      </button>

      {menu.open && (
        <div className={styles.menu} role="menu" id="share-menu">
          <button type="button" role="menuitem" id="share-link" onClick={choose(onSendLink)}>
            <b>{SEND_LABELS[sharing ? 'share' : 'copy'][inMatch ? 'invite' : 'board']}</b>
            <small>
              {inMatch ? 'this board and this match' : 'this board, to play on your own'}
            </small>
          </button>
          {inMatch ? (
            <button type="button" role="menuitem" id="leave-match" onClick={choose(onLeaveMatch)}>
              <b>Leave the match</b>
              <small>back to playing on your own</small>
            </button>
          ) : (
            <button type="button" role="menuitem" id="start-match" onClick={choose(onStartMatch)}>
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
  readonly canHint: boolean;
  readonly canReveal: boolean;
  /** True when this grid's one reveal has been used, so the button can say so
      rather than read as broken (PLAY-23). */
  readonly revealSpent: boolean;
  readonly over: boolean;
  /** In a match there is a Pause; on your own there is nothing to pause (PLAY-19). */
  readonly canPause: boolean;
  readonly onTurn: (direction: 1 | -1) => void;
  readonly onHint: () => void;
  readonly onReveal: () => void;
  readonly onGiveUp: () => void;
  readonly onPause: () => void;
}

export function Actions({
  canHint,
  canReveal,
  revealSpent,
  over,
  canPause,
  onTurn,
  onHint,
  onReveal,
  onGiveUp,
  onPause,
}: ActionsProps) {
  return (
    <div className={styles.actions}>
      {/* One button, not a pair: turning back is rare enough to be worth a
          modifier rather than a second target to aim at (UX-14). */}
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
      <button type="button" id="hint-button" className="btn" disabled={!canHint} onClick={onHint}>
        Hint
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
      <button type="button" id="giveup-button" className="btn" disabled={over} onClick={onGiveUp}>
        Give up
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
