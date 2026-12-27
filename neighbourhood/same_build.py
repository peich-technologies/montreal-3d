"""Say whether two built folders hold the same files, byte for byte.

    python -m neighbourhood.same_build FIRST SECOND [--without log steps]

Lists every file that differs or that only one folder has, and ends with an error if there is any.
"""

import argparse
import hashlib
import os
from pathlib import Path


def prints(folder, without=()):
    """The hash of every file below a folder, by its path in it."""
    found = {}
    for where, folders, names in os.walk(folder, followlinks=True):
        folders[:] = [f for f in folders if str((Path(where) / f).relative_to(folder)) not in without]
        for name in names:
            path = Path(where) / name
            inside = str(path.relative_to(folder))
            if inside not in without:
                with open(path, "rb") as f:
                    found[inside] = hashlib.file_digest(f, "sha256").hexdigest()
    return found


def differences(first, second, without=()):
    """How many files there are in all, and a line for each that is not the same."""
    a, b = prints(first, without), prints(second, without)
    lines = []
    for name in sorted({*a, *b}):
        if name not in b:
            lines.append(f"{name} is only in the first")
        elif name not in a:
            lines.append(f"{name} is only in the second")
        elif a[name] != b[name]:
            lines.append(f"{name} differs")
    return len({*a, *b}), lines


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("first", type=Path)
    parser.add_argument("second", type=Path)
    parser.add_argument("--without", nargs="*", default=[], help="files and folders to leave out, by their path inside")
    asked = parser.parse_args()
    count, lines = differences(asked.first, asked.second, asked.without)
    print("\n".join([*lines, f"{count - len(lines)} of {count} files are the same"]))
    raise SystemExit(bool(lines) or not count)
