"""Run the steps of a finished build again, one by one, and list what they open without saying so.

    AREA=petite-patrie python -m neighbourhood.opened            every step
    AREA=petite-patrie python -m neighbourhood.opened roofs zone  only these

Steps run beside each other and are left out while nothing that they name has changed, so a file that `build_area`
does not know of makes a wrong map now and then. Each step gets the files that the build kept for it. Its own files
must come out as they were, which also shows a step that does not repeat itself. Linux only: it needs `strace`.
"""

import argparse
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from neighbourhood import build_area
from neighbourhood.area import ROOT, WORK

CALL = re.compile(r'openat\(\S+ "([^"]+)", ([A-Z_|]+)(?:.*= (-?\d+))?')
# Code counts by `version`, and packages by what setup installs.
CODE = (".py", ".pyc", ".mjs", ".ts", ".tsx", "package.json")
ELSEWHERE = ("node_modules", ".venv", ".git", "log")


def opened(trace, root):
    """The files below `root` that a program read, and those that it wrote. Scripts of the viewer run in `street`."""
    reads, writes = set(), set()
    for line in trace.splitlines():
        call = CALL.search(line)
        if not call or "O_DIRECTORY" in line:
            continue
        path = Path(os.path.normpath(root / call[1]))
        if not path.exists() and (root / "street" / call[1]).exists():
            path = root / "street" / call[1]
        # A call that another thread interrupts has its answer on a later line.
        if path.is_dir() or (int(call[3]) < 0 if call[3] else not path.is_file()):
            continue
        if not path.is_relative_to(root) or path.name.endswith(CODE) or set(path.relative_to(root).parts) & set(ELSEWHERE):
            continue
        (writes if re.search("O_WRONLY|O_RDWR|O_CREAT", call[2]) else reads).add(path)
    return reads, writes


def strangers(paths, declared):
    """Those that are not declared, nor in a folder that is."""
    known = {*declared, *(d.resolve() for d in declared)}
    return sorted(p for p in paths if not any(q.is_relative_to(d) for d in known for q in (p, p.resolve())))


def again(build, step):
    build.placed.clear()
    build.begin(step)
    with tempfile.NamedTemporaryFile("r", errors="replace") as trace:
        inside = f"from neighbourhood.build_area import steps; next(s for s in steps() if s.name == {step.name!r}).act()"
        line = ["strace", "-f", "--seccomp-bpf", "-qq", "-e", "trace=openat", "-o", trace.name, sys.executable, "-c", inside]
        subprocess.run(line, cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
        reads, writes = opened(trace.read(), ROOT)
    other = [p.name for p, known in zip(step.writes, build.done[step.name]["files"]) if build_area.digest(p) != known]
    # The list of areas counts by what a step takes from it, and what code imports counts as code.
    code = [ROOT / "street/app/villeray/areas.json", *build_area.code_files("street/homes.mjs")]
    own = [*step.reads, *step.writes, *build_area.named(step), *writes, *code]
    met = {q for p in reads | writes for q in (p, p.resolve())}
    return other, strangers(reads, own), [p for p in step.reads if not any(q.is_relative_to(d) for q in met for d in (p, p.resolve()))]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("names", nargs="*", help="steps, else all of them")
    asked = parser.parse_args().names
    plan = build_area.steps()
    build, wrong = build_area.Build(WORK / "steps", plan), 0
    for step in plan:
        if asked and step.name not in asked:
            continue
        other, unknown, idle = again(build, step)
        told = [(other, "comes out differently"), (unknown, "is read and not declared"), (idle, "is declared and not read")]
        lines = [f"    {str(p).replace(str(ROOT) + '/', '')} {what}" for paths, what in told for p in paths]
        wrong += bool(other or unknown)
        print("\n".join([f"{step.name}: {'as declared' if not lines else ''}".rstrip(), *lines]), flush=True)
    raise SystemExit(bool(wrong))
