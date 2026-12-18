---
name: save-context
description: Save a compacted summary of this session to .claude/context/session-context.md (rewrites "Current state", adds a log entry). Usage - /save-context [optional note]
disable-model-invocation: true
---

Save this session's context to `.claude/context/session-context.md`. Optional note from the user: `$ARGUMENTS`

## Steps

1. **Read** `.claude/context/session-context.md`. If it is missing, create it from this template first:

   ```
   # Session Context

   ## Current state
   <!-- Rewritten on every save: what the project is, what's done, what's in progress, next steps, key decisions. Max ~40 lines. -->

   ## Session log
   <!-- Newest entry first. One entry per save. -->
   ```

   The user may have edited the file by hand. Keep their wording and formatting where it still holds.

2. **Gather facts**: run `date '+%Y-%m-%d %H:%M'` for the timestamp, and `git log --oneline -15` plus `git status --short` for commit hashes and uncommitted work. Use the conversation for decisions and open issues. Also read `CLAUDE.md` so you know what not to repeat.

3. **Rewrite `## Current state`** (replace everything between that heading and `## Session log`). Merge the old state with this session's changes: drop what is finished or obsolete, keep what is still relevant, add what is new. Max ~40 lines.
   - Do NOT repeat anything already in `CLAUDE.md` (project description, stack, conventions, commands).
   - Track only what changes: progress, open issues, next steps, recent decisions.
   - Suggested sub-headings: `### Progress`, `### In progress`, `### Open issues`, `### Next steps`, `### Recent decisions`. Mention uncommitted work and the latest pushed commit.

4. **Add a new entry at the TOP of `## Session log`** (directly under the comment line), in exactly this form:

   ```
   ### YYYY-MM-DD HH:MM: <short title>
   - **Done:** <one line, referencing commit hashes, e.g. "Short links via is.gd (c8ed593)"; say "uncommitted" if not committed>
   - **Decisions:** <what was decided and why>
   - **Open issues / bugs:** <anything unfinished or broken, or "none">
   - **Next:** <concrete next steps>
   ```

   - "Done" is ONE line. Put the detail in Decisions, Open issues and Next.
   - Keep the whole entry under ~15 lines. It is a compacted summary, not a transcript.
   - If the user gave a note, include it in the entry (for example as an extra `- **Note:**` line).

5. **Never delete or rewrite older log entries.** The only allowed change to them is step 6.

6. **Archive when over 10 entries.** After adding the new entry, if the log has more than 10 entries, move the OLDEST ones (all beyond the newest 10) to `.claude/context/archive.md`, verbatim.
   - If `archive.md` does not exist, create it with the heading `# Session Context Archive` and a one-line comment `<!-- Older session log entries, newest first. -->`.
   - Insert the moved entries directly under that heading, so the archive is newest first too. Keep their relative order. Remove them from `session-context.md`.

7. **Keep it clean.** Plain readable markdown only. Never write secrets, tokens, `.env` values or the user's email address into these files; the folder is gitignored, but keep them clean anyway.

8. **Reply with exactly 2 lines**: what was saved (entry title, and that Current state was rewritten), and whether any entries were archived. Nothing else.

Do not change any file other than the two under `.claude/context/`.
