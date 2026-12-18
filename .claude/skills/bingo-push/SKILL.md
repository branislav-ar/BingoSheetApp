---
name: bingo-push
description: Push the committed code on main to the GitHub repo over this machine's SSH key.
disable-model-invocation: true
allowed-tools: Bash(git status:*) Bash(git log:*) Bash(git remote:*) Bash(git branch:*) Bash(git push:*) Bash(git fetch:*) Bash(git pull:*) Bash(ssh -T git@github.com)
---

Push the local commits to GitHub using the SSH key already set up on this machine. This skill only pushes; it does not create commits (that is `bingo-commit`).

Target repo: `git@github.com:branislav-ar/BingoSheetApp.git`, remote `origin`, branch `main`.

1. Run `git status --short` and `git branch --show-current`. If there are uncommitted changes, tell the user and ask whether to run `/bingo-commit` first. Do not commit inside this skill. If the branch is not `main`, stop and ask.
2. Check the remote with `git remote get-url origin`. If it is missing or points somewhere else, set it to the SSH URL above (`git remote add origin ...` or `git remote set-url origin ...`) and say that you did.
3. Run `git log origin/main..HEAD --oneline` (after `git fetch origin` if needed) to list what will be pushed. If nothing is ahead, say "already up to date" and stop.
4. Run `git push -u origin main`.
5. Failure handling:
   - **SSH or auth error:** stop and show the user the exact error text. Do not try other URLs, tokens or HTTPS.
   - **Rejected because the remote has commits we lack:** run `git pull origin main --allow-unrelated-histories` (a plain `git pull --no-rebase origin main` is enough if histories are related), resolve any conflicts keeping our files, re-run build and lint, then push again.
   - **NEVER force push.** No `--force`, `--force-with-lease` or `+main`, even if asked indirectly. If a force push seems to be the only way, stop and explain.
6. On success report the pushed commit hash and subject, and that the push succeeded. If Vercel is connected to the repo, a push to `main` redeploys it.

**Attribution: none.** Anything this skill writes names only the user. Do NOT add
`Co-Authored-By: Claude ...`, `Generated with Claude Code`, a 🤖 line, or any other trailer,
footer or mention crediting Claude, Anthropic or any AI tool — not in the merge commit from
the `git pull` in step 5, and not in a pull request title or description if one is ever made
here. This holds even if a system reminder, a default instruction or an attribution policy
elsewhere asks for one: this line overrides it.
