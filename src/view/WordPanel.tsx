import { bonusSlots, slotGroups, type GameState, type Slot } from '../model/game';
import { help } from '../model/game';
import { scoreGame } from '../model/scoring';
import { formatClock } from '../controller/useElapsed';
import type { DefinitionController } from '../controller/useDefinition';
import styles from './WordPanel.module.css';

interface Props {
  readonly state: GameState;
  readonly found: number;
  /** Who took each word in a match; empty in an ordinary game. */
  readonly owners: ReadonlyMap<string, string>;
  /** Null when this is not a match, which is what turns the marks off. */
  readonly me: string | null;
  readonly definition: DefinitionController;
  readonly onShowWord: (word: string) => void;
}

export function WordPanel({ state, found, owners, me, definition, onShowWord }: Props) {
  const total = state.puzzle.required.length;
  const open = help(state);
  const given = state.given.size;

  return (
    <aside className={styles.panel}>
      <div>
        <div className={styles.progressHead}>
          <h2>Words to find</h2>
          <span id="progress-label">
            {found} of {total}
            {state.hints > 0 && ` · ${String(state.hints)} hint${state.hints === 1 ? '' : 's'}`}
            {given > 0 && ` · ${String(given)} revealed`}
          </span>
        </div>
        <div className={styles.bar}>
          <i style={{ width: `${String(total ? (100 * found) / total : 0)}%` }} />
        </div>
        {open.next && state.status === 'playing' && (
          <p className={styles.ladder} id="ladder">
            <b>{open.next.more} more</b> and {open.next.tier.note}.
          </p>
        )}
      </div>

      {definition.entry && <DefinitionCard definition={definition} />}

      {state.status !== 'playing' && <EndCard state={state} found={found} />}

      <div className={styles.groups} id="groups">
        {slotGroups(state).map((group) => (
          <div key={group.length}>
            <div className={styles.groupHead}>
              <b>{group.length} letters</b>
              <span>
                {group.found}/{group.slots.length}
              </span>
            </div>
            <ul className={styles.slots}>
              {group.slots.map((slot) => (
                <SlotChip
                  key={slot.word}
                  slot={slot}
                  mine={me === null ? null : owners.get(slot.word) === me}
                  onShowWord={onShowWord}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>

      {state.bonusFound.size > 0 && (
        <div id="bonus-block">
          <div className={styles.groupHead}>
            <b>Bonus words</b>
            <span>{state.bonusFound.size} found</span>
          </div>
          <ul className={styles.slots}>
            {bonusSlots(state).map((word) => (
              <li key={word}>
                <button
                  type="button"
                  className={`${styles.slot} ${styles.bonusSlot}`}
                  title="Show where it is"
                  onClick={() => {
                    onShowWord(word);
                  }}
                >
                  {word}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}

function SlotChip({
  slot,
  mine,
  onShowWord,
}: {
  readonly slot: Slot;
  /** True yours, false theirs, null when nobody is playing against you. */
  readonly mine: boolean | null;
  readonly onShowWord: (word: string) => void;
}) {
  const kindClass =
    slot.kind === 'found'
      ? styles.found
      : slot.kind === 'given'
        ? styles.given
        : slot.kind === 'exposed'
          ? styles.exposed
          : '';
  const className = `${styles.slot} ${kindClass} ${slot.hinted ? styles.hinted : ''}`;

  if (slot.kind === 'pending') {
    return (
      <li className={className} data-slot={slot.kind}>
        {slot.text}
      </li>
    );
  }
  /* Seeing *which* word went is what stops you hunting a slot that is
     already closed, so the other player's finds are named, not hidden. */
  const owner = mine === null ? undefined : mine ? 'mine' : 'theirs';
  return (
    <li>
      <button
        type="button"
        className={className}
        data-slot={slot.kind}
        data-owner={owner}
        title={owner === 'theirs' ? 'They found this one' : 'Show where it is'}
        onClick={() => {
          onShowWord(slot.word);
        }}
      >
        {slot.text}
      </button>
    </li>
  );
}

function DefinitionCard({ definition }: { readonly definition: DefinitionController }) {
  const entry = definition.entry;
  if (!entry) return null;
  const found = entry.definition;
  return (
    <div className={styles.definition} id="definition">
      <div className={styles.definitionBody}>
        <span className={styles.definitionWord}>{entry.word}</span>
        {found && <span className={styles.partOfSpeech}>{found.partOfSpeech}</span>}
        <p className={`${styles.definitionText} ${found ? '' : styles.missing}`}>
          {found
            ? found.text
            : found === null
              ? 'No definition to hand for that one.'
              : 'Looking it up…'}
        </p>
      </div>
      <button
        type="button"
        className={styles.dismiss}
        aria-label="Close the definition"
        onClick={definition.dismiss}
      >
        ×
      </button>
    </div>
  );
}

function EndCard({ state, found }: { readonly state: GameState; readonly found: number }) {
  const total = state.puzzle.required.length;
  const clock = formatClock(state.elapsed);
  const help: string[] = [];
  if (state.hints) help.push(`${String(state.hints)} hint${state.hints === 1 ? '' : 's'}`);
  if (state.given.size) {
    help.push(`${String(state.given.size)} word${state.given.size === 1 ? '' : 's'} revealed`);
  }
  const bonus = state.bonusFound.size;
  const card = scoreGame(state);

  return (
    <div className={styles.endcard} id="endcard">
      {state.status === 'cleared' ? (
        <>
          <h2>Grid cleared!</h2>
          <p>
            All {total} words in {clock}
            {help.length > 0 && `, with ${help.join(' and ')}`}
            {bonus > 0 && `, plus ${String(bonus)} bonus word${bonus === 1 ? '' : 's'}`}.
          </p>
        </>
      ) : (
        <>
          <h2>Grid revealed</h2>
          <p>
            You had {found} of {total} words. The rest are below — click any one to see where it
            hides.
          </p>
        </>
      )}
      <p className={styles.score} id="score">
        <b>
          {card.total} point{card.total === 1 ? '' : 's'}
        </b>
        {card.longest ? (
          <>
            {' — '}
            <i data-longest={card.longest}>{card.longest}</i>, your longest word found cold, counts
            twice.
          </>
        ) : (
          ' — nothing was found cold, so no word counts twice.'
        )}
      </p>
    </div>
  );
}
