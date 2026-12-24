/** Domain types. The model layer is plain TypeScript: no React, no DOM. */

export type DifficultyId = 'easy' | 'medium' | 'hard' | 'expert';

export interface Difficulty {
  readonly id: DifficultyId;
  readonly label: string;
  /** Side of the square grid. */
  readonly size: number;
  /** How many squares are blanked out, on a board from a code older than
      PLAY-36. A new board has none. */
  readonly holes: number;
  /** What a full board is held to. Easy has none, because it never had blanks:
      its old and new codes deal the same boards. */
  readonly full?: {
    /** How often one letter may appear, unless the long word needs it more. */
    readonly maxRepeats: number;
    /** How many British words too rare to list the board may spell. */
    readonly maxRare: number;
  };
  /** SCOWL commonness level the long word each grid is built around comes
      from — it keeps that word familiar. */
  readonly anchorTier: number;
  /** Length of that word, which sets how long the longest word on the board
      will be. The grid is laid out around it, so this is the lever for "bigger
      boards should have longer words in them". */
  readonly anchorMin: number;
  readonly anchorMax: number;
  /** Acceptable size of the word list; grids outside it are thrown away. */
  readonly minWords: number;
  readonly maxWords: number;
  readonly blurb: string;
}

/** Index into the flat `size * size` grid. */
export type Cell = number;

/** Quarter turns applied to the board, clockwise. */
export type Turns = 0 | 1 | 2 | 3;

export interface Puzzle {
  readonly difficultyId: DifficultyId;
  readonly seed: number;
  readonly size: number;
  /** False where a square is blanked out, which is only on an older code. */
  readonly live: readonly boolean[];
  /** Letters, null on blanked-out squares. */
  readonly grid: readonly (string | null)[];
  /** Eight-way neighbours of every square. */
  readonly neighbours: readonly (readonly Cell[])[];
  /** The long word the grid was built around. */
  readonly anchor: string;
  /** The words to find: British, and common enough to be worth asking for.
      Shortest first, then alphabetical. */
  readonly required: readonly string[];
  /** The same words, for looking one up. */
  readonly listed: ReadonlySet<string>;
  /** British, on the grid, but too rare to be asked for. Accepted, not scored. */
  readonly unlisted: ReadonlySet<string>;
  /** Traceable, but outside a British dictionary: American spellings, names,
      slang, abbreviations. Worth finding, never needed to finish. */
  readonly bonus: ReadonlySet<string>;
  /** One route per word, used to trace it out. A word the grid spells more
      than one way keeps the first route the solve found and drops the rest,
      and the two maps that follow are views of this one (PLAY-25). */
  readonly paths: ReadonlyMap<string, readonly Cell[]>;
  /** The square that route starts on, as a one-square list. */
  readonly starts: ReadonlyMap<string, readonly Cell[]>;
  /** The squares that route runs through, which are the squares the board
      counts the word on and keeps unfaded for it. */
  readonly uses: ReadonlyMap<string, readonly Cell[]>;
}
