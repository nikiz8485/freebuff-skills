# freebuff-skills

A Freebuff add-on for skills in `.agents/skills` (project) and `~/.agents/skills` (home):
list them, check them, and flatten nested folders so Freebuff can find them.
Zero dependencies, Node.js ≥ 18.

## Why / researched problems

Status: December 2026.

| Problem | Source |
| --- | --- |
| Nested skill folders (`skills/group/my-skill/SKILL.md`) are not discovered. Freebuff only reads top-level skill folders. | [Issue #1784](https://github.com/CodebuffAI/freebuff/issues/1784) |
| Desktop may not list skills from the project `.agents/` folder, while the CLI does. | [Issue #1618](https://github.com/CodebuffAI/freebuff/issues/1618) |

## Commands

```bash
# List skills and mark nested ones
node src/cli.mjs list

# Report nested skills, missing frontmatter or description (exit 1 if problems)
node src/cli.mjs check

# Preview what flatten would do
node src/cli.mjs flatten --project --dry-run

# Move nested skills to the top level (default: both project and home)
node src/cli.mjs flatten

# Only home or only project, and copy instead of move
node src/cli.mjs flatten --home --copy
```

Name collisions get a `-2`, `-3`, … suffix instead of overwriting. When moving, empty parent
folders inside the skills root are removed.

## Skill format

Freebuff reads `<scope>/.agents/skills/<name>/SKILL.md`. The file should start with YAML
frontmatter:

```md
---
name: my-skill
description: What this skill does and when to use it
---

Instructions for the agent.
```

`check` warns when frontmatter or the description is missing. A folder only counts as a skill
when it contains a `SKILL.md`.

## Safety

- `list` and `check` only read.
- `flatten --dry-run` only prints. Without `--dry-run`, nested skill folders are moved (or
  copied with `--copy`); nothing is deleted or overwritten.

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

## License

MIT – see [LICENSE](LICENSE).
