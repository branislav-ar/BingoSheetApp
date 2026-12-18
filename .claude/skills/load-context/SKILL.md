---
name: load-context
description: Load saved project context from .claude/context/session-context.md and give a short briefing. Usage - /load-context [all]
disable-model-invocation: true
---

Brief me on where the project stands, from `.claude/context/session-context.md`. Argument: `$ARGUMENTS`

## Steps

1. **Read** `.claude/context/session-context.md`.
   - Take the whole `## Current state` section.
   - Take the 3 newest entries of `## Session log` (the top three `###` entries).
   - If the argument is `all`, take every entry in the log instead. Do not read `archive.md` unless asked.

2. **If the file is missing or has no content** (only the template, or empty): say so in one line and suggest running `/save-context`. Stop there.

3. **Reply with a short briefing** (aim for about 10 lines, no copy-paste of the file):
   - **Where it stands**: progress and what is in progress, including any uncommitted work.
   - **Open issues**: from the state and from the entries read.
   - **Suggested next step**: the most useful concrete next action, taken from "Next".

4. **Stop.** Do not change any file, run builds, or start any work until the user gives the next instruction. Reading the context file is the only action.
