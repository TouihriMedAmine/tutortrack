# TutorTrack — git history cleanup

**Status: prepared and verified locally. Applying it needs your approval,
because it rewrites published history.**

---

## 1. What is in the history

One credential was exposed: the **moderator password**. It was written
literally in `mobile-releases/TEST_REPORT.md`, inside a PowerShell snippet
that logged in to the API.

| Commit | Date | Subject |
|---|---|---|
| `b70c206` | 2026-12-01 | Configure and build the private Android release, document the iOS path |
| `c9349cd` | 2026-12-01 | Create the Expo account, link the project, and ship a push-ready APK |
| `bd41e15` | 2026-12-01 | Fix two iOS build blockers EAS flagged, and reship the APK |
| `adc8ee3` | 2026-12-01 | Build an unsigned iOS .ipa on GitHub Actions for the free sideload route |

The value is **not reproduced here**. At the tip of `master` the line has
already been replaced by a read from the environment:

```powershell
$body = @{ email = 'ameene.touihri@gmail.com'; password = (Read-Host -AsSecureString) } |
```

The history is the only remaining copy.

### Everything else was scanned and is clean

Every commit in the repository (12 at the time of writing) was searched for:

| Pattern | Result |
|---|---|
| Private keys (`BEGIN … PRIVATE KEY`) | none |
| Expo push tokens (`ExponentPushToken[...]`) | one — the **dummy** `ExponentPushToken[smoke]` in the server's smoke test, not a real token |
| AWS access keys (`AKIA…`) | none |
| Google API keys (`AIza…`) | none |
| Slack / GitHub tokens | none |
| Firebase service-account JSON | none |
| `.env` files | never committed |
| `mobile/credentials/*` (keystore, passwords) | never committed |
| `.keystore`, `.jks`, `.p12`, `.p8`, `.pem`, `.mobileprovision` | never committed |
| `.apk`, `.aab`, `.ipa` | never committed |

So the cleanup has exactly **one** job: rewrite that one line in four
commits.

---

## 2. What was prepared

The rewrite was run with `git-filter-repo` (2.47.0, installed into a temporary
directory — nothing was installed system-wide) and **verified**:

* the cleaned history contains **no** blob matching the exposed pattern;
* the file list is **identical** (116 files before and after);
* the tip of the cleaned history has **byte-identical content** to the current
  `master` — only the four historical commits differ;
* the commit count (12), the messages, the authors and the dates are
  preserved.

The cleaned history is already sitting on the local branch:

```
history-cleanup   52eec9f   Harden the app: keystore token, no auto-backup, deterministic Windows build
```

`master` is **unchanged** and still matches `origin/master` exactly, so the
normal push workflow is untouched until you decide.

> `history-cleanup` was prepared when `master` was at `e550078`. `master` has
> since moved on to `2ed9bcc` (the documentation commit), so the branch is one
> commit behind — §3 Option A replays that commit onto the cleaned history
> first, and the whole procedure has been run and verified locally.

### How it was rewritten

The replacement is a **regular expression**, so the secret itself was never
written into a file, a command line or a log:

```
regex:password = '[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}'==>password = (read MODERATOR_PASSWORD from the server environment)
```

---

## 3. Applying it — needs your approval

### The consequence, stated plainly

Every commit SHA changes. On GitHub that means:

* **the repository history is rewritten** — the old commits disappear from the
  branch list;
* anyone with a clone must **re-clone or fetch and reset**; a normal `git pull`
  will report divergent history;
* open issues and pull requests that reference the old SHAs point at commits
  GitHub may no longer serve;
* **the old commits remain reachable on GitHub by their SHA for a while**, and
  for a long time through the API, because GitHub keeps unreachable objects.
  Anyone who already knows the old SHA — or who cloned the repository before
  the cleanup — still has the password.

That last point is why the **rotation is the real fix**. The cleanup removes
the copy; the rotation invalidates it. Do the rotation first.

### Option A — apply the prepared history (recommended)

> **The prepared branch is one commit behind `master`.** `history-cleanup` was
> created when `master` was at `e550078`; `master` has since moved to
> `2ed9bcc` (the documentation commit). Pushing `history-cleanup` straight to
> `master` would **drop that commit**.

So the replay has to happen first. It has been run and verified on this
machine — the branch `cleanup-verify` holds the result — but because every new
commit to `master` invalidates it, the procedure below is written to be
**re-runnable and self-verifying** rather than tied to a SHA. Run all three
steps; do not skip step 2.

```powershell
# 1. replay every commit that landed after e550078 onto the cleaned history
git switch -C cleanup-apply history-cleanup
git rebase --onto history-cleanup e550078 cleanup-apply

# 2. VERIFY - both of these must pass
git diff master cleanup-apply --stat                       # must be EMPTY
python .\mobile-releases\scan_history.py . cleanup-apply   # must be 0 matches

# 3. approve the force-push
git push --force-with-lease origin cleanup-apply:master

# then bring the local branches in line
git switch master
git reset --hard origin/master
git branch -D cleanup-apply
git branch -D history-cleanup
```

Step 2 is the one that matters. `git diff master cleanup-apply` proves that
nothing was lost; the scan proves that the password is gone. If the diff is
**not** empty, **stop** — something else landed on `master` that the rebase
did not pick up, and it has to be replayed by hand.

`--force-with-lease` refuses to overwrite the remote if someone else pushed in
the meantime — safer than a bare `--force`.

> The branch `cleanup-verify` on this machine is exactly what step 1 produces.
> If `master` has not moved since, you can push it directly:
> `git push --force-with-lease origin cleanup-verify:master`.

So the push itself is one command:

```powershell
git push --force-with-lease origin cleanup-verify:master

# then bring the local branches in line
git switch master
git reset --hard origin/master
git branch -D cleanup-verify
git branch -D history-cleanup
```

`--force-with-lease` refuses to overwrite the remote if someone else pushed in
the meantime — safer than a bare `--force`.

**If more commits land on `master` before you do this**, redo the replay so
nothing is lost:

```powershell
git switch -c cleanup-apply history-cleanup
git rebase --onto history-cleanup e550078 cleanup-apply

# check that the result is still clean and complete
git diff master cleanup-apply --stat          # must be EMPTY: same content
python .\mobile-releases\scan_history.py . cleanup-apply   # must be 0 matches

git push --force-with-lease origin cleanup-apply:master
```

If `git diff master cleanup-apply` is **not** empty, **stop** — something else
landed on `master` and has to be replayed too (repeat the rebase with the new
tip instead of `e550078`).

### Option B — redo the rewrite from scratch (if the branch was lost)

```powershell
git clone --no-hardlinks https://github.com/TouihriMedAmine/tutortrack.git tutortrack-clean
cd tutortrack-clean

# the expression file contains no secret, only a pattern
@"
regex:password = '[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}'==>password = (read MODERATOR_PASSWORD from the server environment)
"@ | Out-File -Encoding ascii replace.txt

python -m pip install --target .gfr git-filter-repo
$env:PYTHONPATH = "$PWD\.gfr"
python -m git_filter_repo --force --replace-text replace.txt --refs master

# check that nothing is left
git grep -I -n -E "password[^,;]{0,30}[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}" $(git rev-list --all)

git push --force-with-lease origin master
```

### Option C — leave the history alone

Acceptable **if and only if** the password has been rotated. The account is
then protected; the only remaining issue is that a stale password sits in the
public history, which is untidy but not exploitable.

Given that this repository is public and the password was readable for
roughly three days, option A is the tidier end state.

---

## 4. Verification after applying

```powershell
# 1. nothing matches any more, in any commit, on any branch
python .\mobile-releases\scan_history.py
#    -> CLEAN - no exposed password in any scanned commit

# the same thing with plain git, if you prefer
git grep -I -n -E "password[^,;]{0,30}[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}" $(git rev-list --all)

# 2. the history still looks the same
git log --oneline
git ls-tree -r --name-only master | Measure-Object -Line

# 3. the working tree is unchanged
git status
```

`scan_history.py` prints only the commit id, the file and the line number of a
match — never the value itself.

---

## 5. Why the password was in a document at all

It was a convenience: a "how do I test the live API" snippet in the test
report. The correct pattern for a repository — public or not — is to read the
value from the environment or from a prompt, which is what the file does now:

```powershell
$body = @{ email = 'ameene.touihri@gmail.com'; password = (Read-Host -AsSecureString) } |
  ConvertTo-Json -Compress
```

The rotation script in `deploy/verify-password-rotation.ps1` follows the same
rule: it reads the old value out of the git history **at runtime**, compares
it against the server, and never writes it anywhere.
