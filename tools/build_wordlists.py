#!/usr/bin/env python3
"""Build the British-English word data embedded in index.html.

Source: SCOWL (Spell Checker Oriented Word Lists) by Kevin Atkinson,
http://wordlist.sourceforge.net/ -- see COPYRIGHT-SCOWL.txt.

Usage: python3 tools/build_wordlists.py /path/to/scowl-YYYY.MM.DD/final > words.json
"""
import json, re, sys, os

# SCOWL "size" levels, smallest (most common) first.
LEVELS = [10, 20, 35, 40, 50, 55, 60, 70]

# Tier boundaries used by the game: a word's tier is the smallest of these
# levels whose SCOWL lists contain it.
TIERS = [20, 35, 50, 70]

# Categories that make up British English.  Deliberately excludes
# american-*, canadian-*, british_z-* (the -ize spellings), plus every
# proper-name, upper-case, abbreviation, contraction and special list.
ANSWER_CATS = ["english-words", "british-words"]
# Only the *British* variant lists: SCOWL's plain "variant_N-words" lists carry
# American spellings (color, favorite), which have no business here.
GUESS_CATS = ANSWER_CATS + ["british_variant_1-words", "british_variant_2-words"]

# Squaredle-style play: words are four letters or longer, and a word can be no
# longer than the number of cells in the biggest grid.
LENGTHS = list(range(4, 17))
WORD_RE = re.compile(r"^[a-z]+$")


def read_list(final_dir, cat, level):
    path = os.path.join(final_dir, "%s.%d" % (cat, level))
    if not os.path.exists(path):
        return []
    with open(path, encoding="iso-8859-1") as fh:
        return [w.strip() for w in fh if w.strip()]


def collect(final_dir, cats):
    """word -> tier (the first TIER at which the word appears)."""
    tier_of = {}
    for level in LEVELS:
        tier = next(t for t in TIERS if t >= level)
        for cat in cats:
            for word in read_list(final_dir, cat, level):
                if len(word) not in LENGTHS or not WORD_RE.match(word):
                    continue
                if word not in tier_of:
                    tier_of[word] = tier
    return tier_of


def main():
    final_dir = sys.argv[1]
    answers = collect(final_dir, ANSWER_CATS)
    guesses = collect(final_dir, GUESS_CATS)

    # One flat list per tier, sorted, whatever the length: the game filters by
    # what will fit on the grid, not by a fixed word length.
    out = {"tiers": TIERS, "words": {}}
    by_tier = {str(t): [] for t in TIERS}
    for word, tier in answers.items():
        by_tier[str(tier)].append(word)
    # Words only the variant lists know about are never required, only bonuses.
    bonus_only = sorted(w for w in guesses if w not in answers)
    out["words"] = {t: " ".join(sorted(v)) for t, v in by_tier.items()}
    out["bonus"] = " ".join(bonus_only)

    json.dump(out, sys.stdout, separators=(",", ":"))


if __name__ == "__main__":
    main()
