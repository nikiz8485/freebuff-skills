import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  flattenSkills,
  isValidSkillName,
  scanRoot,
  validateSkill,
} from "../src/lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const cli = path.join(here, "..", "src", "cli.mjs");

function tempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeSkill(root, folder, content) {
  const dir = path.join(root, folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "SKILL.md"), content);
  return dir;
}

const skillFile = (name, description = "Does a useful thing") =>
  `---\nname: ${name}\ndescription: ${description}\n---\n\n# Instructions\n`;

test("valid skill has no problem", () => {
  const root = tempDir("skills-ok-");
  writeSkill(root, "my-skill", skillFile("my-skill"));
  const { skills, problems } = scanRoot(root);
  assert.equal(problems.length, 0);
  assert.equal(skills[0].issue, null);
  assert.equal(skills[0].description, "Does a useful thing");
  fs.rmSync(root, { recursive: true, force: true });
});

test("invalid folder names and name mismatches are reported", () => {
  assert.equal(isValidSkillName("my-skill"), true);
  assert.equal(isValidSkillName("My_Skill"), false);
  assert.equal(isValidSkillName("a".repeat(65)), false);

  const root = tempDir("skills-bad-");
  const bad = writeSkill(root, "My_Skill", skillFile("My_Skill"));
  let scan = scanRoot(root);
  assert.equal(scan.skills[0].issue.includes("folder name 'My_Skill' is invalid"), true);
  assert.match(scan.skills[0].hint, /my-skill/);

  fs.rmSync(bad, { recursive: true, force: true });
  const mismatch = writeSkill(root, "my-skill", skillFile("other-name"));
  scan = scanRoot(root);
  assert.match(scan.skills[0].issue, /does not match folder name 'my-skill'/);
  assert.match(scan.skills[0].hint, /name: my-skill|other-name/);
  fs.rmSync(root, { recursive: true, force: true });
});

test("frontmatter problems are reported", () => {
  const root = tempDir("skills-fm-");
  const dir = writeSkill(root, "my-skill", "# no frontmatter\n");
  let scan = scanRoot(root);
  assert.match(scan.skills[0].issue, /no YAML frontmatter/);

  fs.writeFileSync(
    path.join(dir, "SKILL.md"),
    "---\nname: my-skill\ndescription:\n---\n"
  );
  scan = scanRoot(root);
  assert.match(scan.skills[0].issue, /no description/);

  fs.writeFileSync(
    path.join(dir, "SKILL.md"),
    "---\nname: other\ndescription: x\n---\n"
  );
  assert.match(validateSkill("my-skill", path.join(dir, "SKILL.md")), /does not match/);

  // Quoted values and block scalars are accepted.
  fs.writeFileSync(
    path.join(dir, "SKILL.md"),
    `---\nname: "my-skill"\ndescription: >\n  A folded description\n  on two lines\n---\n`
  );
  assert.equal(validateSkill("my-skill", path.join(dir, "SKILL.md")), null);
  fs.rmSync(root, { recursive: true, force: true });
});

test("wrong-place SKILL.md files are reported", () => {
  const agents = tempDir("agents-wrong-");
  const skillsRoot = path.join(agents, "skills");
  fs.mkdirSync(skillsRoot, { recursive: true });
  fs.writeFileSync(path.join(skillsRoot, "SKILL.md"), skillFile("x"));
  fs.writeFileSync(path.join(agents, "SKILL.md"), skillFile("x"));
  const { problems } = scanRoot(skillsRoot);
  const wrong = problems.filter((p) => p.type === "wrong-place");
  assert.equal(wrong.length, 2);
  fs.rmSync(agents, { recursive: true, force: true });
});

test("nested skills are reported and flatten uses the frontmatter name", () => {
  const root = tempDir("skills-nested-");
  writeSkill(root, path.join("group", "My_Skill"), skillFile("clean-name"));
  let scan = scanRoot(root);
  assert.equal(scan.skills[0].nested, true);
  assert.equal(scan.problems[0].type, "nested");

  const preview = flattenSkills(root, { dryRun: true });
  assert.equal(preview.length, 1);
  assert.equal(path.basename(preview[0].to), "clean-name");

  const moved = flattenSkills(root);
  assert.equal(moved[0].status, "moved");
  assert.equal(fs.existsSync(path.join(root, "clean-name", "SKILL.md")), true);
  scan = scanRoot(root);
  assert.equal(scan.problems.length, 0);
  assert.equal(scan.skills[0].issue, null);
  fs.rmSync(root, { recursive: true, force: true });
});

test("CLI check exits 1 on a skipped skill and 0 after the fix", () => {
  const root = tempDir("skills-cli-");
  const project = path.join(root, "project");
  const home = path.join(root, "home");
  const skills = path.join(project, ".agents", "skills");
  fs.mkdirSync(skills, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  writeSkill(skills, "good", skillFile("good"));
  writeSkill(skills, "Bad_Name", skillFile("Bad_Name"));

  const env = { ...process.env, HOME: home, USERPROFILE: home };
  let result = spawnSync(process.execPath, [cli, "check"], {
    cwd: project,
    env,
    encoding: "utf8",
  });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /Bad_Name/);
  assert.match(result.stdout, /folder name 'Bad_Name' is invalid/);
  assert.match(result.stdout, /1 of 2 skill folder\(s\) will load/);

  fs.rmSync(path.join(skills, "Bad_Name"), { recursive: true, force: true });
  writeSkill(skills, "bad-name", skillFile("bad-name"));
  result = spawnSync(process.execPath, [cli, "check"], {
    cwd: project,
    env,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /No problems found\. 2 skill\(s\) will load\./);
  fs.rmSync(root, { recursive: true, force: true });
});
