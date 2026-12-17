# freebuff-skills

A Freebuff add-on for skills in `.agents/skills` and `.claude/skills` (project and home):
list them, check them, explain why Freebuff skips a skill, and flatten nested folders so
Freebuff can find them. Zero dependencies, Node.js ≥ 18.

## Why / researched problems

Status: December 2026.

| Problem | Source |
| --- | --- |
| Freebuff skips skills silently: bad folder name, frontmatter name mismatch, bad or missing frontmatter, wrong location, or nested folders. Nothing tells the user why. | [Issue #1618](https://github.com/CodebuffAI/freebuff/issues/1618) |
| Nested skill folders (`skills/group/my-skill/SKILL.md`) are not discovered. Freebuff only reads top-level skill folders. | [Issue #1784](https://github.com/CodebuffAI/freebuff/issues/1784) |

## What Freebuff actually loads

The loader in `sdk/src/skills/load-skills.ts` reads, in this precedence order (later wins):

1. `~/.claude/skills/`
2. `~/.agents/skills/`
3. `<project>/.claude/skills/`
4. `<project>/.agents/skills/`

A skill loads only when all of these are true:

- It is in a top-level folder: `<skills>/<skill-name>/SKILL.md`.
- The folder name matches `^[a-z0-9]+(-[a-z0-9]+)*$` and is at most 64 characters.
  Uppercase, `_`, `.`, spaces and trailing or double hyphens fail.
- `SKILL.md` starts with a plain `---` line (no language tag), then YAML frontmatter, then
  a closing `---`.
- Frontmatter has a non-empty `name` and `description`.
- `name` is valid by the same rule and matches the folder name exactly.

The CLI loads skills once at startup. A skill added or fixed during a session appears in
the `/` menu only after you restart Freebuff.

## Commands

```bash
# List skills in all four folders and mark nested or skipped skills
node src/cli.mjs list

# Explain every reason a skill is skipped (exit 1 if problems exist)
node src/cli.mjs check

# Preview what flatten would do
node src/cli.mjs flatten --project --dry-run

# Move nested skills to the top level (default: project and home)
node src/cli.mjs flatten

# Only home or only project, and copy instead of move
node src/cli.mjs flatten --home --copy
```

`check` reports:

- invalid folder names (with a valid slug suggestion),
- frontmatter name not matching the folder name,
- missing frontmatter, name or description,
- `SKILL.md` directly inside `.agents/`, `.claude/` or a `skills/` folder,
- nested skill folders (with the `flatten` command to run),
- skill names in two folders (info: the higher-precedence copy wins).

Example output:

```text
PROBLEM  /work/app/.agents/skills/My_Skill: folder name 'My_Skill' is invalid: use lowercase letters, digits and single hyphens (for example 'my-skill'). Hint: rename the folder to a valid name like 'my-skill' and set the same value in frontmatter name.
```

`flatten` targets the skill's valid frontmatter `name` (or a cleaned folder name) as the
new folder name. Name collisions get a `-2`, `-3`, … suffix and a note to update the
frontmatter name. When moving, empty parent folders inside the skills root are removed.

## Skill format

```md
---
name: my-skill
description: What this skill does and when to use it
---

Instructions for the agent.
```

Quoted values and `|` / `>` block scalars are accepted. A folder only counts as a skill
when it contains a `SKILL.md`.

## Safety

- `list` and `check` only read.
- `flatten --dry-run` only prints. Without `--dry-run`, nested skill folders are moved (or
  copied with `--copy`); nothing is deleted or overwritten.

## Test

```bash
npm test
```

Tested on Linux with Node 22 against temporary skill folders. Not tested against the
Freebuff Desktop app.

## Related projects

| Repository | Topic |
| --- | --- |
| [freebuff-ai-bridge](https://github.com/nikiz8485/freebuff-ai-bridge) | MCP bridge from Freebuff to other AIs |
| [freebuff-doctor](https://github.com/nikiz8485/freebuff-doctor) | Check and repair Freebuff MCP configs |
| **freebuff-skills** (this one) | List, check and flatten Freebuff skills |
| [freebuff-auto-mode](https://github.com/nikiz8485/freebuff-auto-mode) | Rule engine plus AI reviewer for risky actions |
| [freebuff-clean](https://github.com/nikiz8485/freebuff-clean) | Keeps terminal queries out of the shell prompt |
| [freebuff-acp](https://github.com/nikiz8485/freebuff-acp) | Agent Client Protocol (ACP) server for Freebuff |
| [freebuff-herdr](https://github.com/nikiz8485/freebuff-herdr) | Herdr state and session reporting for Freebuff |
| [freebuff-sandbox](https://github.com/nikiz8485/freebuff-sandbox) | Isolated project copy for risky Freebuff experiments |

## License

MIT – see [LICENSE](LICENSE).
