---
name: bingo-commit
description: Commit the current code changes in this repo to local git. Does not push.
disable-model-invocation: true
argument-hint: "[optional commit message]"
allowed-tools: Bash(git status:*) Bash(git diff:*) Bash(git add:*) Bash(git commit:*) Bash(git log:*) Bash(npm run build) Bash(npm run lint)
---

Commit the working-tree changes of this project to the local git repo. **Do not push** (that is the `bingo-push` skill).

1. Run `git status --short`. If there is nothing to commit, say so and stop.
2. Run `npm run build` and `npm run lint` (CLAUDE.md requires both before a step is finished). If either fails, fix the errors first, or stop and show the exact error if the fix is not obvious.
3. Check what would be staged. Never commit `.env*`, credentials, keys, `node_modules`, `dist` or `.vercel`. If something like that shows up, leave it out and tell the user. `.claude/context/` (the personal session notes written by `/save-context`) is gitignored and must never be committed; if it shows up as staged or tracked, unstage it with `git rm --cached` and tell the user. `.claude/skills/` and `CLAUDE.md` are project config and ARE committed like any other change.
4. Stage with `git add -A`, then review `git diff --cached --stat`.
5. Commit on the current branch (should be `main`).
   - If the user gave a message (`$ARGUMENTS`), use it as the subject line.
   - Otherwise write one: an imperative subject under 70 characters, then a short body of bullets saying what changed and why.
   - End the message with this line:
     `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
6. Report the short commit hash, the subject line, and how many files changed. Remind the user that nothing is pushed yet and that `/bingo-push` does that.

Never use `--amend`, `--no-verify` or any history rewrite unless the user explicitly asks.
