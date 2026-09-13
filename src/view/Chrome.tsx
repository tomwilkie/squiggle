import { DIFFICULTIES } from '../model/difficulties';
import type { Difficulty, DifficultyId } from '../model/types';
import type { ThemeController } from '../controller/useTheme';
import styles from './Chrome.module.css';

export function Header() {
  return (
    <header className={styles.header}>
      <h1 className={styles.title}>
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
  readonly onChoose: (id: DifficultyId) => void;
  readonly onNewGrid: () => void;
  readonly onHelp: () => void;
}

export function Controls({ difficulty, theme, onChoose, onNewGrid, onHelp }: ControlsProps) {
  return (
    <>
      <div className={styles.controls}>
        <div className={styles.segmented} role="group" aria-label="Difficulty">
          {DIFFICULTIES.map((option) => (
            <button
              key={option.id}
              type="button"
              data-diff={option.id}
              aria-pressed={option.id === difficulty.id}
              onClick={(event) => {
                event.currentTarget.blur();
                onChoose(option.id);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn" id="new-grid" onClick={onNewGrid}>
          New grid
        </button>
        <button type="button" className="btn" id="help-button" onClick={onHelp}>
          How to play
        </button>
        <ThemeToggle theme={theme} />
      </div>
      <p className={styles.blurb}>{difficulty.blurb}</p>
    </>
  );
}

interface StatBarProps {
  readonly found: number;
  readonly total: number;
  readonly bonus: number;
  readonly clock: string;
  readonly code: string;
  readonly onShare: () => void;
}

export function StatBar({ found, total, bonus, clock, code, onShare }: StatBarProps) {
  const label = `${code.slice(0, 1).toUpperCase()}-${code.split('-')[1]}`;
  return (
    <div className={styles.stats}>
      <div className={styles.stat}>
        <b id="stat-found">
          {found}/{total}
        </b>
        <small>found</small>
      </div>
      <div className={`${styles.stat} ${styles.bonusStat}`}>
        <b id="stat-bonus">{bonus}</b>
        <small>bonus</small>
      </div>
      <div className={styles.stat}>
        <b id="stat-time">{clock}</b>
        <small>time</small>
      </div>
      <button
        type="button"
        id="share-button"
        className={`${styles.stat} ${styles.shareStat}`}
        title="Copy a link to this grid"
        onClick={(event) => {
          event.currentTarget.blur();
          onShare();
        }}
      >
        <b id="stat-code">{label}</b>
        <small>copy link</small>
      </button>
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
  readonly over: boolean;
  readonly onTurn: (direction: 1 | -1) => void;
  readonly onHint: () => void;
  readonly onReveal: () => void;
  readonly onGiveUp: () => void;
}

export function Actions({
  canHint,
  canReveal,
  over,
  onTurn,
  onHint,
  onReveal,
  onGiveUp,
}: ActionsProps) {
  return (
    <div className={styles.actions}>
      <div className={styles.turnGroup}>
        <button
          type="button"
          id="turn-left"
          className={`btn ${styles.icon}`}
          title="Turn the board anticlockwise ( [ )"
          aria-label="Turn the board anticlockwise"
          onClick={() => {
            onTurn(-1);
          }}
        >
          ↺
        </button>
        <button
          type="button"
          id="turn-right"
          className={`btn ${styles.icon}`}
          title="Turn the board clockwise ( ] )"
          aria-label="Turn the board clockwise"
          onClick={() => {
            onTurn(1);
          }}
        >
          ↻
        </button>
      </div>
      <button type="button" id="hint-button" className="btn" disabled={!canHint} onClick={onHint}>
        Hint
      </button>
      <button
        type="button"
        id="reveal-button"
        className="btn"
        disabled={!canReveal}
        title="Trace out one word you have not found, six letters or fewer"
        onClick={onReveal}
      >
        Reveal a word
      </button>
      <button type="button" id="giveup-button" className="btn" disabled={over} onClick={onGiveUp}>
        Give up
      </button>
    </div>
  );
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
      A Squaredle-style word hunt. Word lists derived from{' '}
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
