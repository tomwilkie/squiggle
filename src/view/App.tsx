import { useMemo, useState } from 'react';
import { copyText, shareUrl } from '../controller/clipboard';
import { useElapsed, formatClock } from '../controller/useElapsed';
import { useEntry } from '../controller/useEntry';
import { useFlash } from '../controller/useFlash';
import { useDefinition } from '../controller/useDefinition';
import { useGame } from '../controller/useGame';
import { useTheme } from '../controller/useTheme';
import { useToast } from '../controller/useToast';
import { canHint, foundCount, help, revealableWords, tileInfo } from '../model/game';
import type { GridRef } from '../model/code';
import { Board } from './Board';
import { Actions, Controls, Footer, GitHubCorner, Header, Readout, StatBar } from './Chrome';
import { HelpDialog } from './HelpDialog';
import { IDLE_NOTE, OUTCOME_MESSAGES } from './messages';
import { WordPanel } from './WordPanel';
import styles from './App.module.css';

export function App() {
  const toast = useToast();
  const game = useGame(toast.show);
  const theme = useTheme();
  const definition = useDefinition();
  const [helpOpen, setHelpOpen] = useState(false);

  const state = game.state;
  const puzzle = state?.puzzle ?? null;
  const elapsed = useElapsed(state);
  const flash = useFlash(state?.feedback ?? null);

  const entry = useEntry({
    puzzle,
    enabled: !helpOpen && state?.status === 'playing',
    onSubmit: game.submit,
    onTurn: game.turn,
  });

  const tiles = useMemo(
    () => (state ? tileInfo(state) : { starts: [], uses: [], spent: [] }),
    [state],
  );
  const open = state ? help(state) : { starts: false, uses: false, opens: false, next: null };
  const found = state ? foundCount(state) : 0;

  const readout = describeReadout();
  const link = shareUrl(game.code);

  function describeReadout(): { word: string; note: string; tone: string | null } {
    if (entry.showing) {
      return { word: entry.word, note: `Showing ${entry.showing.toUpperCase()}`, tone: 'showing' };
    }
    if (entry.word) {
      return { word: entry.word, note: `${String(entry.word.length)} letters`, tone: null };
    }
    const feedback = state?.feedback;
    if (feedback) {
      const message = OUTCOME_MESSAGES[feedback.outcome];
      return { word: feedback.word, note: message.note, tone: message.tone };
    }
    return { word: '', note: IDLE_NOTE, tone: null };
  }

  async function copyLink(): Promise<void> {
    if (await copyText(link)) {
      toast.show('Link copied');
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
      <Header />
      <Controls
        difficulty={game.difficulty}
        theme={theme}
        onChoose={game.chooseDifficulty}
        onNewGrid={() => {
          game.newGrid();
        }}
        onHelp={() => {
          setHelpOpen(true);
        }}
      />

      <div className={styles.game}>
        <div className={styles.play}>
          <StatBar
            found={found}
            total={puzzle?.required.length ?? 0}
            bonus={state?.bonusFound.size ?? 0}
            clock={formatClock(elapsed)}
            code={game.code}
            onShare={() => void copyLink()}
          />

          {puzzle && state ? (
            <>
              <Board
                puzzle={puzzle}
                turns={state.turns}
                tiles={tiles}
                showCounts={{ starts: open.starts, uses: open.uses }}
                traced={entry.cells}
                flash={flash}
                building={game.building}
                toast={toast.message}
                registerTile={entry.registerTile}
                onPointerDown={entry.onPointerDown}
              />
              <Readout word={readout.word} note={readout.note} tone={readout.tone} />
              <Actions
                canHint={canHint(state)}
                canReveal={revealableWords(state).length > 0}
                over={state.status !== 'playing'}
                onTurn={game.turn}
                onHint={game.hint}
                onReveal={onReveal}
                onGiveUp={game.giveUp}
              />
            </>
          ) : (
            <p style={{ textAlign: 'center', color: 'var(--muted)' }}>Building a grid…</p>
          )}
        </div>

        {state && (
          <WordPanel
            state={state}
            found={found}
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
        onCopy={() => void copyLink()}
        onPlayCode={playCode}
      />
    </div>
  );
}
