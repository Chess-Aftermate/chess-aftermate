"""Writes the first moves of strong players' games, one game per line, from Lichess's CC0 game files.

Usage: python scripts/extract-games.py games.txt file.parquet...
The files come from https://huggingface.co/datasets/Lichess/standard-chess-games. Needs pyarrow.
Only ratings, time controls and moves are read: no names.
"""
import re
import sys

import pyarrow.compute as pc
import pyarrow.parquet as pq

MIN_RATING = 1800
"""Estimated length of the game for each player, in seconds. Leaves out only the very fastest."""
MIN_SECONDS = 30
PLIES = 40
COLUMNS = ["WhiteElo", "BlackElo", "TimeControl", "movetext"]
COMMENT = re.compile(r"\{[^}]*\}")
NOT_A_MOVE = re.compile(r"^(\d+\.+|1-0|0-1|1/2-1/2|\*|\$\d+)$")


def seconds(control):
    match = re.match(r"(\d+)\+(\d+)$", control or "")
    return int(match[1]) + 40 * int(match[2]) if match else 0


with open(sys.argv[1], "w", newline="\n") as output:
    for path in sys.argv[2:]:
        for batch in pq.ParquetFile(path).iter_batches(batch_size=50_000, columns=COLUMNS):
            lower = pc.min_element_wise(batch["WhiteElo"], batch["BlackElo"])
            games = batch.filter(pc.greater_equal(lower, MIN_RATING))
            for control, text in zip(games["TimeControl"].to_pylist(), games["movetext"].to_pylist()):
                moves = [word.rstrip("?!") for word in COMMENT.sub(" ", text).split() if not NOT_A_MOVE.match(word)]
                if seconds(control) >= MIN_SECONDS and len(moves) >= 10:
                    output.write(" ".join(moves[:PLIES]) + "\n")
