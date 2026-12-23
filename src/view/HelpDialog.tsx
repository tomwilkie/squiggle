import { useEffect, useRef, useState } from 'react';
import { parseGridCode, type GridRef } from '../model/code';
import { DIFFICULTIES } from '../model/difficulties';
import { MAX_REVEAL_LENGTH, MIN_WORD_LENGTH } from '../model/game';
import styles from './HelpDialog.module.css';

interface Props {
  readonly open: boolean;
  readonly code: string;
  readonly shareUrl: string;
  readonly onClose: () => void;
  readonly onCopy: () => void;
  readonly onPlayCode: (ref: GridRef) => void;
  readonly inMatch: boolean;
}

export function HelpDialog({ open, code, shareUrl, onClose, onCopy, onPlayCode, inMatch }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [entered, setEntered] = useState('');

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog ref={dialog} className={styles.dialog} onClose={onClose} aria-label="How to play">
      <div className={styles.body}>
        <h2>How to play</h2>
        <p>
          Find every word hidden in the grid. Letters join in any direction — across, down or
          diagonally — and a word is a path through touching letters that never reuses a square.
        </p>

        <h3>Entering a word</h3>
        <ul>
          <li>
            Drag across the letters, or type the word and press Enter. Typing highlights the path as
            it goes, so you can see whether it exists.
          </li>
          <li>Words must be {MIN_WORD_LENGTH} letters or longer.</li>
          <li>
            Every letter in the grid appears in at least one word on the list, so nothing is dead
            weight. Once every word running through a letter has been found, that letter fades — you
            can still use it for bonus words, but the list is done with it.
          </li>
          <li>
            Stuck staring at it? Turn the board with ↻ (or <b className={styles.tag}>]</b>) —
            shift-click the button, or press <b className={styles.tag}>[</b>, to turn it back. The
            letters stay upright all the way round, but words you kept missing downwards start
            reading across.
          </li>
        </ul>

        <h3>The list and the bonuses</h3>
        <p>
          The panel shows a slot for every word you still need, grouped by length. The list is the
          British dictionary down to the point where words stop being ones anybody uses. Trace
          something rarer than that — <em>daws</em>, <em>knar</em> — and the game will say so rather
          than ask you to have found it.
        </p>
        <p>
          <b className={styles.tag}>Bonus words</b> are what a British dictionary leaves out but you
          might well spot anyway: American spellings, names and places, slang, abbreviations. They
          are counted separately and never needed to finish a grid, so <em>colour</em> is on the
          list and <em>color</em> is a bonus.
        </p>
        <p>Click any word you have found to see what it means, and where it was on the grid.</p>

        <h3>Help as you go</h3>
        <table className={styles.tiers}>
          <tbody>
            <tr>
              <th scope="row">A third in</th>
              <td>each letter shows how many words start on it</td>
            </tr>
            <tr>
              <th scope="row">Halfway</th>
              <td>each letter shows how many words run through it</td>
            </tr>
            <tr>
              <th scope="row">Two thirds</th>
              <td>the list shows how every remaining word opens, and finds are worth half</td>
            </tr>
          </tbody>
        </table>
        <p>
          Where the grid spells a word more than one way, the counts follow one of them, so they
          count the words you have left rather than the ways of finding them. Any route you trace
          still takes the word.
        </p>
        <p>
          Help costs points, and the openings are help: a word found after the list has started
          showing them is worth half. That is what stops a player sitting on the long words waiting
          for the list to open up.
        </p>
        <p>
          <b className={styles.tag}>Reveal a word</b> traces out a whole word you have missed, as
          long as it is {MAX_REVEAL_LENGTH} letters or fewer — the long ones are the puzzle, so you
          keep those. You get one reveal a grid, and the button spends itself. Words given to you
          are marked hollow in the list.
        </p>

        <h3>Playing against someone</h3>
        <p>
          Two of you, two devices, one board. Whoever finds a word first takes it — the other sees
          which word went, so neither of you keeps hunting a slot that has already closed. Their
          word plays itself out across your board as they find it, in grey rather than the amber of
          your own trace. Longer words are worth disproportionately more, so one long word can
          outweigh a handful of short ones. The round runs until the board is cleared, so the hard
          words at the end belong to whoever can find them.
        </p>
        {inMatch ? (
          <>
            <p>
              You are in a match. The <b>Share</b> menu sends the invite link to the other player:
              it carries the board and the game together.
            </p>
            <p>
              <b>Pause</b> stops the match for both of you: the board and the word list go off both
              screens and the clock stops, so neither of you can get ahead while the other is away.
              Only whoever pressed it can start it again — unless they leave it paused for two
              minutes, after which either of you can.
            </p>
            <p>
              When the board is finished, either of you can ask for a <b>Rematch</b>: a fresh grid
              at this level. The other player is asked to accept, and once they do you are both
              carried onto it, so neither of you has to send a link again.
            </p>
            <p>
              Turning the board turns it for both of you, whichever of you presses ↻, so you are
              always looking at it the same way up.
            </p>
          </>
        ) : (
          <p>
            Press <b>Share</b> and choose <b>Start a match</b>. That deals a <em>new</em> grid
            rather than the one you have been staring at, and keeps it hidden until the other player
            joins — the clock starts then too, so neither of you gets a head start. The invite link
            comes with it — into your device's share sheet where there is one, and onto the
            clipboard where there is not.
          </p>
        )}

        <h3>Sharing a grid</h3>
        <p>
          Every grid has a code — <code className={styles.code}>{code}</code> — and it is the end of
          the address in the bar at the top. Press <b className={styles.tag}>Share</b> to send a
          link that opens this exact grid, or take it from here:
        </p>
        <div className={styles.row}>
          <input id="share-url" className={styles.field} readOnly value={shareUrl} />
          <button type="button" className="btn" id="share-copy" onClick={onCopy}>
            Copy
          </button>
        </div>
        <p style={{ marginTop: 12 }}>Handed a code on its own? Paste it here:</p>
        <form
          className={styles.row}
          id="code-form"
          onSubmit={(event) => {
            event.preventDefault();
            const ref = parseGridCode(entered);
            if (ref) {
              setEntered('');
              onPlayCode(ref);
            }
          }}
        >
          <input
            id="code-input"
            className={styles.field}
            placeholder="medium-c28w2"
            aria-label="Grid code"
            autoComplete="off"
            spellCheck={false}
            value={entered}
            onChange={(event) => {
              setEntered(event.target.value);
            }}
          />
          <button type="submit" className="btn">
            Play it
          </button>
        </form>

        <h3>Difficulty</h3>
        <ul>
          {DIFFICULTIES.map((difficulty) => (
            <li key={difficulty.id}>
              <b className={styles.tag}>{difficulty.label}</b> — {difficulty.blurb}.
            </li>
          ))}
        </ul>

        <p style={{ marginTop: 14 }}>
          <button type="button" className="btn" id="help-close" onClick={onClose}>
            Got it
          </button>
        </p>
      </div>
    </dialog>
  );
}
