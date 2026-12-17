#!/usr/bin/env node
// freebuff-skills: list, check and flatten Freebuff skills.
// Commands: list, check, flatten, help

import fs from "node:fs";
import path from "node:path";
import { skillRoots, scanRoot, flattenSkills } from "./lib.mjs";

function scopeFlag(scope) {
  return scope === "home" ? " --home" : " --project";
}

function cmdList() {
  for (const { scope, client, dir } of skillRoots()) {
    const { skills } = scanRoot(dir);
    console.log(`${scope} (${client}): ${dir} (${skills.length} skill(s))`);
    for (const s of skills) {
      const tags = [];
      if (s.nested) tags.push("nested");
      if (s.issue) tags.push(`skipped: ${s.issue}`);
      const tag = tags.length ? `[${tags.join("; ")}] ` : "";
      console.log(`  ${tag}${s.name}${s.description ? " - " + s.description : ""}`);
    }
  }
}

function cmdCheck() {
  let problems = 0;
  let found = 0;
  let willLoad = 0;
  const loadedByName = new Map();

  for (const { scope, client, dir } of skillRoots()) {
    if (!fs.existsSync(dir)) continue;
    const { skills, problems: rootProblems } = scanRoot(dir);
    found += skills.length;

    for (const p of rootProblems) {
      if (p.type === "nested") {
        problems++;
        console.log(
          `PROBLEM  ${path.join(dir, p.skill.rel)}: ${p.message}. Run: freebuff-skills flatten${scopeFlag(scope)}`
        );
      } else if (p.type === "wrong-place") {
        problems++;
        console.log(`PROBLEM  ${p.file}: ${p.message}`);
      } else {
        problems++;
        const hint = p.hint ? ` Hint: ${p.hint}.` : "";
        console.log(`PROBLEM  ${p.skill.dir}: ${p.message}.${hint}`);
      }
    }

    for (const s of skills) {
      if (s.nested || s.issue) continue;
      willLoad++;
      const previous = loadedByName.get(s.name);
      if (previous) {
        console.log(
          `INFO     '${s.name}' in ${dir} overrides the copy in ${previous.dir} (${scope} ${client} wins).`
        );
      }
      loadedByName.set(s.name, { dir, scope, client });
    }
  }

  if (found === 0) {
    console.log("No skills found in .claude/skills or .agents/skills (project or home).");
    return;
  }
  if (problems > 0) {
    console.log(`\n${problems} problem(s) found. ${willLoad} of ${found} skill folder(s) will load.`);
    console.log("The CLI loads skills at startup: restart Freebuff after you fix them.");
    process.exitCode = 1;
    return;
  }
  console.log(`No problems found. ${willLoad} skill(s) will load.`);
  console.log("The CLI loads skills at startup: restart Freebuff after adding or changing a skill.");
}

function cmdFlatten(args) {
  const onlyHome = args.includes("--home");
  const onlyProject = args.includes("--project");
  const dryRun = args.includes("--dry-run");
  const copy = args.includes("--copy");
  const selected = skillRoots().filter(
    (r) =>
      (!onlyHome && !onlyProject) ||
      (onlyHome && r.scope === "home") ||
      (onlyProject && r.scope === "project")
  );
  let changed = 0;
  for (const { dir } of selected) {
    if (!fs.existsSync(dir)) continue;
    const results = flattenSkills(dir, { copy, dryRun });
    if (results.length === 0) {
      console.log(`${dir}: no nested skills`);
      continue;
    }
    for (const r of results) {
      changed++;
      console.log(`${r.status}: ${path.relative(dir, r.from)} -> ${path.relative(dir, r.to)}`);
    }
  }
  if (dryRun) console.log("Dry run: no files changed.");
  else {
    if (changed === 0) console.log("Nothing to flatten.");
    else console.log("Restart Freebuff, then run `freebuff-skills check` to confirm every skill loads.");
  }
}

const [cmd, ...rest] = process.argv.slice(2);
switch (cmd) {
  case "list":
    cmdList();
    break;
  case "check":
    cmdCheck();
    break;
  case "flatten":
    cmdFlatten(rest);
    break;
  default:
    console.log(
      [
        "freebuff-skills - list, check and flatten Freebuff skills",
        "",
        "Usage:",
        "  freebuff-skills list",
        "  freebuff-skills check",
        "  freebuff-skills flatten [--home] [--project] [--copy] [--dry-run]",
      ].join("\n")
    );
}
