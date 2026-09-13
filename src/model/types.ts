/** Domain types. The model layer is plain TypeScript: no React, no DOM. */

export type DifficultyId = 'easy' | 'medium' | 'hard' | 'expert';

export interface Difficulty {
  readonly id: DifficultyId;
  readonly label: string;
  /** Side of the square grid. */
  readonly size: number;
  /** How many squares are blanked out. */
  readonly holes: number;
  /** SCOWL commonness level at or below which a word is listed, not a bonus. */
  readonly tier: number;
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
  /** False where a square is blanked out. */
  readonly live: readonly boolean[];
  /** Letters, null on blanked-out squares. */
  readonly grid: readonly (string | null)[];
  /** Eight-way neighbours of every square. */
  readonly neighbours: readonly (readonly Cell[])[];
  /** The long word the grid was built around. */
  readonly anchor: string;
  /** Words to find, shortest first then alphabetical. */
  readonly required: readonly string[];
  /** Real words that can be traced but are too obscure to be required. */
  readonly bonus: ReadonlySet<string>;
  /** One route per word, used to trace it out. */
  readonly paths: ReadonlyMap<string, readonly Cell[]>;
  /** Every square a word can start on — a word may have several routes. */
  readonly starts: ReadonlyMap<string, readonly Cell[]>;
  /** Every square any route of a word runs through. */
  readonly uses: ReadonlyMap<string, readonly Cell[]>;
}
