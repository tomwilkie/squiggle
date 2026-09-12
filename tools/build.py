#!/usr/bin/env python3
"""Assemble index.html: the page template plus the embedded word data.

    python3 tools/build.py                 # writes index.html
    python3 tools/build.py --fragment out.html   # body-only copy (for hosting)

The word data in tools/words.json is produced by tools/build_wordlists.py from
a SCOWL release; see README.md.
"""
import argparse
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

HEAD = """<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
</head>
"""
TAIL = "</body>\n</html>\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fragment", metavar="PATH",
                    help="also write a copy without the <html>/<head>/<body> wrapper")
    ap.add_argument("-o", "--output", default=os.path.join(ROOT, "index.html"))
    args = ap.parse_args()

    template = open(os.path.join(HERE, "template.html"), encoding="utf-8").read()
    words = open(os.path.join(HERE, "words.json"), encoding="utf-8").read().strip()
    json.loads(words)  # fail loudly on malformed data
    assert "</script" not in words and "<!--" not in words, "word data must be inert in HTML"

    page = template.replace("__WORD_DATA__", words)
    assert "__WORD_DATA__" not in page

    with open(args.output, "w", encoding="utf-8") as fh:
        fh.write(HEAD)
        # The template opens with <title>/<meta>/<style>; browsers hoist those
        # into <head> on their own, so a single body is all that is needed.
        fh.write("<body>\n")
        fh.write(page)
        fh.write(TAIL)
    print("wrote %s (%d bytes)" % (args.output, os.path.getsize(args.output)))

    if args.fragment:
        with open(args.fragment, "w", encoding="utf-8") as fh:
            fh.write(page)
        print("wrote %s (%d bytes)" % (args.fragment, os.path.getsize(args.fragment)))


if __name__ == "__main__":
    main()
