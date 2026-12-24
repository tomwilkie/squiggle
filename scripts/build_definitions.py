#!/usr/bin/env python3
"""Build the definitions the game ships with, from WordNet.

Source: WordNet 3.0, Princeton University -- see COPYRIGHT-WORDNET.txt.

Every word the game knows is looked up in WordNet: as it stands, through
WordNet's own exception lists, by stripping a suffix, and by undoing British
spelling, which is what WordNet does not have. The most common sense wins, the
examples are dropped, and long definitions are cut at a word boundary.

Emitted as gloss ids running parallel to the word lists in words.ts, so the
glosses themselves are stored once however many words share them.

    apt-get download wordnet-base && dpkg-deb -x wordnet-base_*.deb wn
    python3 scripts/build_definitions.py wn/usr/share/wordnet [words.ts [definitions.ts]]
"""

import argparse
import json
import os
import re
import sys

POS = [("noun", "n"), ("verb", "v"), ("adj", "a"), ("adv", "r")]
GLOSS_LIMIT = 90

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORDS_TS = os.path.join(ROOT, "src", "data", "words.ts")
OUT_TS = os.path.join(ROOT, "src", "data", "definitions.ts")

# British spellings, rewritten far enough to find an American lemma.
SPELLING = [
    (r"our(s?)$", r"or\1"),
    (r"ise$", "ize"),
    (r"ised$", "ized"),
    (r"ises$", "izes"),
    (r"ising$", "izing"),
    (r"isation$", "ization"),
    (r"isations$", "izations"),
    (r"yse$", "yze"),
    (r"ysed$", "yzed"),
    (r"yses$", "yzes"),
    (r"ysing$", "yzing"),
    (r"([bct])re$", r"\1er"),
    (r"([bct])res$", r"\1ers"),
    (r"ogue$", "og"),
    (r"ogues$", "ogs"),
    (r"aemia$", "emia"),
    (r"oe", "e"),
    (r"ae", "e"),
    (r"lled$", "led"),
    (r"lling$", "ling"),
    (r"ller$", "ler"),
    (r"llor$", "lor"),
    (r"gramme$", "gram"),
    (r"grammes$", "grams"),
]

# WordNet's own morphology, plus the doubled consonant it leaves to exceptions.
SUFFIXES = [
    ("s", ""),
    ("ses", "s"),
    ("xes", "x"),
    ("zes", "z"),
    ("ches", "ch"),
    ("shes", "sh"),
    ("ies", "y"),
    ("es", "e"),
    ("es", ""),
    ("ed", "e"),
    ("ed", ""),
    ("ing", "e"),
    ("ing", ""),
    ("er", ""),
    ("er", "e"),
    ("est", ""),
    ("est", "e"),
    ("men", "man"),
    ("ly", ""),
]
DOUBLED = re.compile(r"^(.*?)([bdfglmnprt])\2(ed|ing|er|est)$")


def read_data(wordnet, name):
    """Synset offset -> definition, with the usage examples dropped."""
    glosses = {}
    with open(os.path.join(wordnet, "data." + name), encoding="iso-8859-1") as fh:
        for line in fh:
            if line.startswith("  "):
                continue
            head, _, gloss = line.partition("|")
            glosses[head.split(" ", 1)[0]] = gloss.strip().split('; "')[0].strip()
    return glosses


def read_index(wordnet, name):
    """Lemma -> its most common synset."""
    senses = {}
    with open(os.path.join(wordnet, "index." + name), encoding="iso-8859-1") as fh:
        for line in fh:
            if not line.startswith("  "):
                parts = line.split()
                # The third field counts the synsets, and their offsets end the
                # line, most common first.
                senses.setdefault(parts[0], parts[-int(parts[2])])
    return senses


def read_exceptions(wordnet):
    exceptions = {}
    for name, _ in POS:
        with open(os.path.join(wordnet, name + ".exc"), encoding="iso-8859-1") as fh:
            for line in fh:
                parts = line.split()
                exceptions.setdefault(parts[0], parts[1])
    return exceptions


def game_words(path):
    """The word lists from words.ts, in the order they appear there."""
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    tiers = [
        (int(m.group(1)), m.group(2).split())
        for m in re.finditer(r"^  (\d+): '([a-z ]+)',$", text, re.M)
    ]
    bonus = re.search(r"BONUS_ONLY = '([a-z ]+)';", text)
    return tiers, bonus.group(1).split()


def shorten(gloss):
    gloss = gloss.strip().rstrip(".")
    if len(gloss) <= GLOSS_LIMIT:
        return gloss
    return gloss[:GLOSS_LIMIT].rsplit(" ", 1)[0] + "…"


def main(argv=None):
    parser = argparse.ArgumentParser(description="Build src/data/definitions.ts from WordNet.")
    parser.add_argument("wordnet", help="a WordNet dict directory, such as /usr/share/wordnet")
    parser.add_argument("words_ts", nargs="?", default=WORDS_TS, help="the words.ts to define")
    parser.add_argument("out_ts", nargs="?", default=OUT_TS, help="where to write definitions.ts")
    args = parser.parse_args(argv)
    wordnet = args.wordnet

    lemmas = {}
    for name, letter in POS:
        data = read_data(wordnet, name)
        for lemma, offset in read_index(wordnet, name).items():
            if lemma not in lemmas:
                lemmas[lemma] = letter + "|" + shorten(data[offset])
    exceptions = read_exceptions(wordnet)

    def spellings(word):
        yield word
        for pattern, replacement in SPELLING:
            swapped = re.sub(pattern, replacement, word)
            if swapped != word:
                yield swapped

    def candidates(word):
        yield word
        if word in exceptions:
            yield exceptions[word]
        for suffix, base in SUFFIXES:
            if word.endswith(suffix) and len(word) - len(suffix) >= 2:
                yield word[: len(word) - len(suffix)] + base
        doubled = DOUBLED.match(word)
        if doubled:
            yield doubled.group(1) + doubled.group(2)

    def look_up(word):
        for spelling in spellings(word):
            for candidate in candidates(spelling):
                if candidate in lemmas:
                    return lemmas[candidate]
        return None

    glosses = {}  # gloss -> id, in first-seen order

    def gloss_id(gloss):
        if gloss not in glosses:
            glosses[gloss] = len(glosses)
        return glosses[gloss]

    def ids_for(words):
        found = 0
        out = []
        for word in words:
            gloss = look_up(word)
            out.append(format(gloss_id(gloss), "x") if gloss else "-")
            found += gloss is not None
        return " ".join(out), found

    tiers, bonus = game_words(args.words_ts)
    total = sum(len(words) for _, words in tiers) + len(bonus)
    covered = 0

    lines = [
        "/* Generated by scripts/build_definitions.py from WordNet. Do not edit.",
        " *",
        " * One gloss id per word, in the same order as the lists in words.ts, so",
        ' * a definition shared by a dozen words is stored once. "-" means WordNet',
        ' * had nothing. Each gloss is "<part of speech>|<definition>".',
        " */",
        "",
        "export const GLOSS_IDS_BY_TIER: Readonly<Record<number, string>> = {",
    ]
    for tier, words in tiers:
        ids, found = ids_for(words)
        covered += found
        lines.append("  %d: %s," % (tier, json.dumps(ids)))
    lines.append("};")
    lines.append("")
    bonus_ids, found = ids_for(bonus)
    covered += found
    lines.append("export const BONUS_GLOSS_IDS = %s;" % json.dumps(bonus_ids))
    lines.append("")
    lines.append("/** Glosses, newline-separated; a gloss id is its position here. */")
    # Glosses carry apostrophes and quotes of their own, so let JSON escape them.
    lines.append(
        "export const GLOSSES =\n  %s;" % json.dumps("\n".join(glosses), ensure_ascii=False)
    )
    lines.append("")

    with open(args.out_ts, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines))
    print(
        "wrote %s: %d of %d words defined, %d distinct glosses"
        % (args.out_ts, covered, total, len(glosses)),
        file=sys.stderr,
    )


if __name__ == "__main__":
    main()
