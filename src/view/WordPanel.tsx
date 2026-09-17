import { bonusSlots, help, slotGroups, type GameState, type Slot } from '../model/game';
import type { Definition } from '../model/definitions';
import type { DefinitionController } from '../controller/useDefinition';
import styles from './WordPanel.module.css';

interface Props {
  readonly state: GameState;
  /** Who took each word in a match; empty in an ordinary game. */
  readonly owners: ReadonlyMap<string, string>;
  /** Null when this is not a match, which is what turns the marks off. */
  readonly me: string | null;
  readonly definition: DefinitionController;
  readonly onShowWord: (word: string) => void;
}

export function WordPanel({ state, owners, me, definition, onShowWord }: Props) {
  const open = help(state);

  /* How far the board has got, and what it has scored, is the status panel's
     to say now (UX-19): this bar said it a second time, in a match without
     saying which of the two players it meant. */
  return (
    <aside className={styles.panel}>
      <div>
        <h2 className={styles.listHead}>Words to find</h2>
        {open.next && state.status === 'playing' && (
          <p className={styles.ladder} id="ladder">
            <b>{open.next.more} more</b> and {open.next.tier.note}.
          </p>
        )}
      </div>

      {definition.entry && <DefinitionCard definition={definition} />}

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

/** How a slot is dressed: a word still to find wears the bare slot. */
const SLOT_CLASSES: Record<Slot['kind'], string> = {
  found: styles.found,
  given: styles.given,
  exposed: styles.exposed,
  pending: '',
};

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
  const className = `${styles.slot} ${SLOT_CLASSES[slot.kind]} ${slot.hinted ? styles.hinted : ''}`;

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

/**
 * The gloss, or why there is not one: null is a word WordNet does not have,
 * undefined is the lazy import of the glosses still on its way.
 */
function glossOf(found: Definition | null | undefined): string {
  if (found) return found.text;
  if (found === null) return 'No definition to hand for that one.';
  return 'Looking it up…';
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
          {glossOf(found)}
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
