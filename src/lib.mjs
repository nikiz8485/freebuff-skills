// Skill discovery and flattening.
// Freebuff loads skills from <root>/.agents/skills/<name>/SKILL.md.
// Nested skills (skills/a/b/SKILL.md) are not discovered (issue #1784).

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function skillRoots(cwd = process.cwd()) {
  return [
    { scope: "project", dir: path.join(cwd, ".agents", "skills") },
    { scope: "home", dir: path.join(os.homedir(), ".agents", "skills") },
  ];
}

function readFrontmatter(md) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(md);
  if (!match) return null;
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const m = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
    if (m) meta[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
  return meta;
}

// Walk a skills root and return every directory that holds a SKILL.md.
export function findSkills(root) {
  const found = [];
  if (!fs.existsSync(root)) return found;
  const visit = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const full = path.join(dir, entry.name);
      const skillFile = path.join(full, "SKILL.md");
      if (fs.existsSync(skillFile)) {
        const rel = path.relative(root, full);
        const depth = rel.split(path.sep).length;
        let meta = null;
        try {
          meta = readFrontmatter(fs.readFileSync(skillFile, "utf8"));
        } catch {
          meta = null;
        }
        found.push({
          dir: full,
          rel,
          name: meta?.name || entry.name,
          description: meta?.description || "",
          hasFrontmatter: Boolean(meta),
          nested: depth > 1,
        });
      } else {
        visit(full);
      }
    }
  };
  visit(root);
  return found;
}

// Move or copy nested skills to the top level so Freebuff finds them.
// Returns a list of { from, to, status } entries.
export function flattenSkills(root, { copy = false, dryRun = false } = {}) {
  const results = [];
  const nested = findSkills(root).filter((s) => s.nested);
  nested.sort((a, b) => a.rel.localeCompare(b.rel));

  for (const skill of nested) {
    const base = path.basename(skill.dir);
    let target = path.join(root, base);
    let note = "";
    let counter = 2;
    while (fs.existsSync(target)) {
      target = path.join(root, `${base}-${counter++}`);
      note = ` (name collision, used ${path.basename(target)})`;
    }
    if (dryRun) {
      results.push({ from: skill.dir, to: target, status: "would move" + note });
      continue;
    }
    fs.mkdirSync(root, { recursive: true });
    if (copy) {
      fs.cpSync(skill.dir, target, { recursive: true });
      results.push({ from: skill.dir, to: target, status: "copied" + note });
      continue;
    }
    fs.renameSync(skill.dir, target);
    results.push({ from: skill.dir, to: target, status: "moved" + note });
    // Remove now-empty parent folders inside the skills root.
    let parent = path.dirname(skill.dir);
    while (parent !== root && parent.startsWith(root + path.sep)) {
      try {
        if (fs.readdirSync(parent).length === 0) {
          fs.rmdirSync(parent);
        } else {
          break;
        }
      } catch {
        break;
      }
      parent = path.dirname(parent);
    }
  }
  return results;
}
