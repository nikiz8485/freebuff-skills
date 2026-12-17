#!/usr/bin/env node
// freebuff-skills: list, check and flatten Freebuff skills.
// Commands: list, check, flatten, help

import fs from "node:fs";
import path from "node:path";
import { skillRoots, findSkills, flattenSkills } from "./lib.mjs";

function cmdList() {
  for (const { scope, dir } of skillRoots()) {
    const skills = findSkills(dir);
    console.log(`${scope}: ${dir} (${skills.length} skill(s))`);
    for (const s of skills) {
      console.log(`  ${s.nested ? "[nested] " : ""}${s.name}${s.description ? " - " + s.description : ""}`);
    }
  }
}

function cmdCheck() {
  let problems = 0;
  let found = 0;
  for (const { scope, dir } of skillRoots()) {
    const skills = findSkills(dir);
    found += skills.length;
    if (skills.length === 0) continue;
    const nested = skills.filter((s) => s.nested);
    if (nested.length > 0) {
      problems += nested.length;
      for (const s of nested) {
        console.log(
          `PROBLEM  ${path.join(dir, s.rel)}: nested skill. Freebuff discovers only top-level skill folders (issue #1784). Run: freebuff-skills flatten${scope === "home" ? " --home" : " --project"}`
        );
      }
    }
    for (const s of skills) {
      if (!s.hasFrontmatter) {
        problems++;
        console.log(`${s.dir}/SKILL.md: no YAML frontmatter (--- name: ... description: ... ---). Freebuff may not load the skill.`);
      } else if (!s.description) {
        problems++;
        console.log(`${s.dir}/SKILL.md: missing description in frontmatter.`);
      }
    }
    if (scope === "project") {
      console.log(`INFO     ${dir}: project skills work in the CLI, but Desktop may not list them (issue #1618).`);
    }
  }
  if (found === 0) {
    console.log("No skills found in .agents/skills or ~/.agents/skills.");
    return;
  }
  if (problems > 0) process.exitCode = 1;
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
  else if (changed === 0) console.log("Nothing to flatten.");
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
