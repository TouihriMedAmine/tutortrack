"""Scan every commit of a git branch for the exposed moderator password.

Usage:
    python scan_history.py            # scans the current repo, every branch
    python scan_history.py <repo> <branch>

The password value is never printed — only the commit id, the file and the
line number of a match. Run it before and after applying the history cleanup
to prove the value is gone.

Exit code 0 = clean, 1 = at least one match.
"""

import re
import subprocess
import sys

# The shape of the exposed value: four groups of four lowercase characters.
# It is a pattern, never the secret itself.
PATTERN = re.compile(r"[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}")

REPO = sys.argv[1] if len(sys.argv) > 1 else "."
BRANCHES = sys.argv[2:] or ["--all"]


def git(*args):
    return subprocess.run(
        ["git", "-C", REPO, *args], capture_output=True, text=True, check=True).stdout


def branches():
    if BRANCHES == ["--all"]:
        return [b.strip() for b in git("for-each-ref",
                                       "--format=%(refname:short)",
                                       "refs/heads/").split("\n") if b.strip()]
    return BRANCHES


total_hits = 0
for branch in branches():
    commits = git("rev-list", branch).split()
    hits = 0
    for commit in commits:
        names = git("ls-tree", "-r", "--name-only", commit).split("\n")
        for name in names:
            if not name:
                continue
            blob = subprocess.run(
                ["git", "-C", REPO, "show", f"{commit}:{name}"],
                capture_output=True)
            if blob.returncode != 0:
                continue
            text = blob.stdout.decode("utf-8", "ignore")
            for i, line in enumerate(text.split("\n"), 1):
                # Only a value in a password context counts — not a date, not
                # an unrelated dashed identifier.
                if "password" not in line.lower():
                    continue
                for _ in PATTERN.finditer(line):
                    hits += 1
                    print(f"  HIT {commit[:8]} {name}:{i}")
    total_hits += hits
    print(f"branch {branch}: {len(commits)} commits scanned, {hits} match(es)")

print()
print("CLEAN - no exposed password in any scanned commit" if total_hits == 0
      else f"NOT CLEAN - {total_hits} match(es) found")
sys.exit(1 if total_hits else 0)
