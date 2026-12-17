// Skill discovery, validation and flattening.
// Mirrors the Freebuff loader rules:
//   <root>/<skill-name>/SKILL.md in .claude/skills and .agents/skills
//   (project and home). Folder name and frontmatter name must match and pass
//   /^[a-z0-9]+(-[a-z0-9]+)*$/ with at most 64 characters.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const SKILL_NAME_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const SKILL_NAME_MAX_LENGTH = 64;

export function isValidSkillName(name) {
  return Boolean(name) && name.length <= SKILL_NAME_MAX_LENGTH && SKILL_NAME_REGEX.test(name);
}

export function slugifySkillName(value) {
  const slug = String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SKILL_NAME_MAX_LENGTH)
    .replace(/-+$/g, "");
  return slug || "skill";
}

// Precedence order used by Freebuff: later roots override earlier roots.
export function skillRoots(cwd = process.cwd(), homeDir = os.homedir()) {
  return [
    { scope: "home", client: "claude", dir: path.join(homeDir, ".claude", "skills") },
    { scope: "home", client: "agents", dir: path.join(homeDir, ".agents", "skills") },
    { scope: "project", client: "claude", dir: path.join(cwd, ".claude", "skills") },
    { scope: "project", client: "agents", dir: path.join(cwd, ".agents", "skills") },
  ];
}

/** Parse the small YAML frontmatter subset that SKILL.md files use. */
export function parseFrontmatter(md) {
  if (typeof md !== "string") return { ok: false, reason: "cannot read SKILL.md" };
  if (!/^\uFEFF?---[ \t]*\r?\n/.test(md)) {
    return { ok: false, reason: "no YAML frontmatter: the file must start with a plain --- line" };
  }
  const normalized = md.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  let close = -1;
  for (let i = 1; i < lines.length; i++) {
    if (/^---[ \t]*$/.test(lines[i])) {
      close = i;
      break;
    }
  }
  if (close === -1) return { ok: false, reason: "frontmatter is not closed with a --- line" };

  const meta = {};
  const fmLines = lines.slice(1, close);
  let i = 0;
  while (i < fmLines.length) {
    const line = fmLines[i];
    if (!line.trim() || /^\s*#/.test(line)) {
      i++;
      continue;
    }
    if (/^\s/.test(line)) {
      return { ok: false, reason: `unexpected indented line in frontmatter: ${line.trim().slice(0, 40)}` };
    }
    const match = /^([A-Za-z0-9_"'-]+)\s*:\s*(.*)$/.exec(line);
    if (!match) {
      return { ok: false, reason: `invalid frontmatter line: ${line.trim().slice(0, 40)}` };
    }
    const key = match[1].replace(/^["']|["']$/g, "");
    let value = match[2].trim();
    i++;
    if (value === "|" || value === ">" || value === "|-" || value === ">-") {
      const block = [];
      while (i < fmLines.length && (/^\s/.test(fmLines[i]) || !fmLines[i].trim())) {
        block.push(fmLines[i].replace(/^\s{1,2}/, ""));
        i++;
      }
      value = value.startsWith(">") ? block.join(" ").trim() : block.join("\n").trim();
    } else {
      // Collect plain multi-line scalars that continue on indented lines.
      while (i < fmLines.length && /^\s+\S/.test(fmLines[i])) {
        value += ` ${fmLines[i].trim()}`;
        i++;
      }
      if (/^".*"$/.test(value) || /^'.*'$/.test(value)) value = value.slice(1, -1);
    }
    meta[key] = value;
  }
  if (Object.keys(meta).length === 0) {
    return { ok: false, reason: "frontmatter is empty" };
  }
  return { ok: true, meta };
}

function readSkillFile(file) {
  try {
    return parseFrontmatter(fs.readFileSync(file, "utf8"));
  } catch {
    return { ok: false, reason: "cannot read SKILL.md" };
  }
}

/** Why Freebuff would skip a top-level skill folder, or null when it loads. */
export function validateSkill(folderName, skillFile) {
  if (!folderName) return "folder has no name";
  if (folderName.length > SKILL_NAME_MAX_LENGTH) {
    return `folder name is ${folderName.length} characters (maximum ${SKILL_NAME_MAX_LENGTH})`;
  }
  if (!SKILL_NAME_REGEX.test(folderName)) {
    return `folder name '${folderName}' is invalid: use lowercase letters, digits and single hyphens (for example '${slugifySkillName(folderName)}')`;
  }
  const parsed = readSkillFile(skillFile);
  if (!parsed.ok) return parsed.reason;
  const name = typeof parsed.meta.name === "string" ? parsed.meta.name.trim() : "";
  const description = typeof parsed.meta.description === "string" ? parsed.meta.description.trim() : "";
  if (!name) return "frontmatter has no name";
  if (!isValidSkillName(name)) {
    return `frontmatter name '${name}' is invalid: use lowercase letters, digits and single hyphens, maximum ${SKILL_NAME_MAX_LENGTH} characters`;
  }
  if (name !== folderName) {
    return `frontmatter name '${name}' does not match folder name '${folderName}'`;
  }
  if (!description) return "frontmatter has no description (Freebuff requires a non-empty description)";
  const flag = parsed.meta["disable-model-invocation"];
  if (flag !== undefined && !["true", "false"].includes(String(flag).toLowerCase())) {
    return "frontmatter 'disable-model-invocation' must be true or false";
  }
  return null;
}

// Scan a skills root. Returns every skill folder found at any depth, plus
// wrong-place files and validation problems.
export function scanRoot(root) {
  const skills = [];
  const problems = [];
  if (!fs.existsSync(root)) return { skills, problems };

  const rootSkill = path.join(root, "SKILL.md");
  if (fs.existsSync(rootSkill)) {
    problems.push({
      type: "wrong-place",
      file: rootSkill,
      message: "SKILL.md is directly inside the skills folder; move it to <skills>/<skill-name>/SKILL.md",
    });
  }
  const parentSkill = path.join(root, "..", "SKILL.md");
  if (fs.existsSync(parentSkill)) {
    problems.push({
      type: "wrong-place",
      file: parentSkill,
      message: "SKILL.md is directly inside .agents/ or .claude/; move it to <folder>/skills/<skill-name>/SKILL.md",
    });
  }

  const visit = (dir, depth) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const full = path.join(dir, entry.name);
      const skillFile = path.join(full, "SKILL.md");
      if (!fs.existsSync(skillFile)) {
        visit(full, depth + 1);
        continue;
      }
      const rel = path.relative(root, full);
      const parsed = readSkillFile(skillFile);
      const fmName = parsed.ok && typeof parsed.meta.name === "string" ? parsed.meta.name.trim() : "";
      const nested = depth > 0;
      const issue = nested ? null : validateSkill(entry.name, skillFile);
      const hint = issue ? hintFor(entry.name, skillFile, issue, fmName) : "";
      const skill = {
        dir: full,
        rel,
        folderName: entry.name,
        name: fmName || entry.name,
        frontmatterName: fmName,
        description: parsed.ok && typeof parsed.meta.description === "string" ? parsed.meta.description.trim() : "",
        hasFrontmatter: parsed.ok,
        nested,
        issue,
        hint,
      };
      skills.push(skill);
      if (nested) {
        problems.push({
          type: "nested",
          skill,
          message: `nested skill at ${rel} is not discovered; Freebuff reads only top-level folders`,
        });
      } else if (issue) {
        problems.push({ type: "invalid", skill, message: issue, hint });
      }
    }
  };
  visit(root, 0);
  return { skills, problems };
}

function hintFor(folderName, skillFile, issue, frontmatterName) {
  if (issue.startsWith("folder name") && isValidSkillName(frontmatterName)) {
    return `rename the folder to '${frontmatterName}' (the frontmatter name)`;
  }
  if (issue.startsWith("folder name")) {
    return `rename the folder to a valid name like '${slugifySkillName(folderName)}' and set the same value in frontmatter name`;
  }
  if (issue.startsWith("frontmatter name") && issue.includes("does not match")) {
    if (isValidSkillName(folderName)) {
      return `set 'name: ${folderName}' in SKILL.md, or rename the folder to '${frontmatterName}'`;
    }
    return `use a valid name like '${slugifySkillName(folderName)}' in both the folder and frontmatter`;
  }
  if (issue.startsWith("frontmatter name")) {
    return `set 'name: ${isValidSkillName(folderName) ? folderName : slugifySkillName(folderName)}' in ${skillFile}`;
  }
  if (issue.startsWith("frontmatter has no name")) {
    return `add 'name: ${isValidSkillName(folderName) ? folderName : slugifySkillName(folderName)}' and a description to the frontmatter`;
  }
  if (issue.startsWith("frontmatter has no description")) {
    return "add a non-empty 'description:' to the frontmatter";
  }
  if (issue.startsWith("no YAML frontmatter") || issue.startsWith("frontmatter is")) {
    return "start SKILL.md with '---', then name and description, then a closing '---'";
  }
  return "";
}

// Walk a skills root and return every directory that holds a SKILL.md.
export function findSkills(root) {
  return scanRoot(root).skills;
}

// Move or copy nested skills to the top level so Freebuff finds them.
// Returns a list of { from, to, status, note } entries.
export function flattenSkills(root, { copy = false, dryRun = false } = {}) {
  const results = [];
  const nested = findSkills(root).filter((s) => s.nested);
  nested.sort((a, b) => a.rel.localeCompare(b.rel));

  for (const skill of nested) {
    const base =
      isValidSkillName(skill.frontmatterName)
        ? skill.frontmatterName
        : isValidSkillName(skill.folderName)
          ? skill.folderName
          : slugifySkillName(skill.folderName);
    let target = path.join(root, base);
    let note = "";
    let counter = 2;
    while (fs.existsSync(target)) {
      target = path.join(root, `${base}-${counter++}`);
      note = ` (name collision, used ${path.basename(target)}; update frontmatter name to match)`;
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
