/**
 * Builds docs/acceptance-tests.md: for each acceptance criterion (AC) of the MVP stories in
 * docs/user-stories.md, the automated tests that check it.
 *
 * A test file says which criteria it checks with one line for each story, written before its first
 * `describe`: `// @covers US-E1-01 AC1 AC3 AC4`. The list is explicit because a number alone
 * (`AC3` in a test title) does not say which story it belongs to.
 *
 *   npm run docs:acceptance    writes docs/acceptance-tests.md
 *   npm run lint:docs          also runs this with --check: it fails when the file is out of date,
 *                              or when an MVP criterion has no test and is not in MANUAL,
 *                              or when a `@covers` line names a story or criterion that does not exist.
 */

import fs from "fs";
import path from "path";

const ROOT = process.cwd();
const STORIES = path.join(ROOT, "docs/user-stories.md");
const OUTPUT = path.join(ROOT, "docs/acceptance-tests.md");

/** MVP criteria checked by a person on the dev server, with the reason there is no automated test. */
const MANUAL: Record<string, string> = {
  "US-B1-01:AC3":
    "The import is a script run by hand; it needs OpenStreetMap to be down.",
  "US-B2-01:AC4": "Run the seed twice on a database by hand.",
  "US-B5-01:AC1": "The map is Leaflet; it needs a real browser.",
  "US-E4-01:AC26":
    "Dragging the divider needs a real pointer and real layout; the keyboard and the sizes are tested (AC25).",
  "US-E6-02:AC5":
    "The trip page works the average out again on every render; checked on dev.",
  "US-P3-01:AC1":
    "The attribution control of the Leaflet map; it needs a real browser.",
  "US-P3-01:AC3": "Needs a phone-width screen.",
  "US-P1-01:AC1": "Needs real browsers.",
  "US-P1-01:AC2": "Needs a real phone.",
  "US-P1-01:AC3": "Needs real browsers.",
  "US-P2-01:AC1": "Checked on the Vercel projects.",
  "US-P2-01:AC2": "Checked on the Vercel projects.",
  "US-P2-01:AC3": "Checked on the Vercel projects.",
};

/** MVP stories that are not built yet: their criteria show as not built and do not fail the check. */
const NOT_BUILT = [
  "US-D2-01",
  "US-D2-02",
  // Opening hours are issue #75: no generator test checks them yet.
  "US-E8-01:AC6",
];

interface Criterion {
  number: number;
  text: string;
}
interface Story {
  id: string;
  title: string;
  criteria: Criterion[];
}

function parseMvpStories(markdown: string): Story[] {
  const mvp = markdown.slice(
    markdown.indexOf("\n# MVP stories"),
    markdown.indexOf("\n# Stretch stories")
  );
  const stories: Story[] = [];
  const parts = mvp.split(/\n### (US-[A-Z0-9]+-\d+) ([^\n]*)\n/);
  for (let i = 1; i < parts.length; i += 3) {
    const block = parts[i + 2].match(
      /\*\*Acceptance criteria\*\*\n\n([\s\S]*?)\n\n\*\*/
    );
    const criteria = [...(block?.[1] ?? "").matchAll(/^(\d+)\. (.+)$/gm)].map(
      (m) => ({
        number: Number(m[1]),
        text: m[2].replace(/\*\*/g, "").replace(/\|/g, "\\|"),
      })
    );
    stories.push({ id: parts[i], title: parts[i + 1], criteria });
  }
  return stories;
}

function testFiles(dir: string): string[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return testFiles(full);
      return /\.test\.tsx?$/.test(entry.name) ? [full] : [];
    });
}

/** story id -> criterion number -> test files */
function collectCoverage(): Map<string, Map<number, string[]>> {
  const coverage = new Map<string, Map<number, string[]>>();
  const files = [
    ...testFiles(path.join(ROOT, "src")),
    ...testFiles(path.join(ROOT, "tests")),
  ];
  for (const file of files) {
    const content = fs.readFileSync(file, "utf-8");
    const rel = path.relative(ROOT, file).split(path.sep).join("/");
    for (const m of content.matchAll(
      /@covers\s+(US-[A-Z0-9]+-\d+)([^\n*]*)/g
    )) {
      const byCriterion = coverage.get(m[1]) ?? new Map<number, string[]>();
      for (const ac of m[2].matchAll(/\bAC(\d+)\b/g)) {
        const n = Number(ac[1]);
        byCriterion.set(n, [...(byCriterion.get(n) ?? []), rel]);
      }
      coverage.set(m[1], byCriterion);
    }
  }
  return coverage;
}

function link(file: string): string {
  return `[${file.replace(/^src\//, "")}](../${file})`;
}

function build(stories: Story[], coverage: Map<string, Map<number, string[]>>) {
  const missing: string[] = [];
  let total = 0;
  let automated = 0;
  let manual = 0;
  let notBuilt = 0;
  const sections: string[] = [];

  for (const story of stories) {
    const rows = story.criteria.map((c) => {
      total++;
      const key = `${story.id}:AC${c.number}`;
      const files = coverage.get(story.id)?.get(c.number) ?? [];
      let tests: string;
      if (files.length > 0) {
        automated++;
        tests = files.map(link).join(", ");
      } else if (NOT_BUILT.includes(story.id) || NOT_BUILT.includes(key)) {
        notBuilt++;
        tests = "Not built yet";
      } else if (MANUAL[key]) {
        manual++;
        tests = `Manual: ${MANUAL[key]}`;
      } else {
        missing.push(key);
        tests = "**No test**";
      }
      return `| AC${c.number} | ${c.text} | ${tests} |`;
    });
    sections.push(
      [
        `## ${story.id} ${story.title}`,
        "",
        "| AC | Criterion | Tests |",
        "| --- | --- | --- |",
        ...rows,
      ].join("\n")
    );
  }

  const header = [
    "# Acceptance criteria and their tests",
    "",
    "Generated by `npm run docs:acceptance` from [user-stories.md](user-stories.md) and the `@covers`",
    "lines of the test files. Do not edit it by hand. `npm run lint:docs` (it runs in CI) fails when it",
    "is out of date, or when an MVP criterion has no test and is not marked as manual in",
    "`scripts/acceptance-table.ts`.",
    "",
    `**${automated} of ${total}** MVP criteria have an automated test, ${manual} are checked by hand and ${notBuilt} are not built yet.`,
    "",
  ].join("\n");

  return { markdown: `${header}\n${sections.join("\n\n")}\n`, missing };
}

const stories = parseMvpStories(
  fs.readFileSync(STORIES, "utf-8").replace(/\r\n/g, "\n")
);
const coverage = collectCoverage();
const { markdown, missing } = build(stories, coverage);

/** `@covers` entries that name a story or criterion not in the MVP stories (a typo, or a stretch story). */
const unknown = [...coverage].flatMap(([id, byCriterion]) => {
  const known = stories.find((s) => s.id === id)?.criteria.map((c) => c.number);
  return [...byCriterion.keys()]
    .filter((n) => !known?.includes(n))
    .map((n) => `${id}:AC${n}`);
});

if (process.argv.includes("--check")) {
  let ok = true;
  if (missing.length > 0) {
    console.error(`Criteria with no test: ${missing.join(", ")}`);
    ok = false;
  }
  if (unknown.length > 0) {
    console.error(
      `@covers names a criterion that does not exist: ${unknown.join(", ")}`
    );
    ok = false;
  }
  const current = fs.existsSync(OUTPUT)
    ? fs.readFileSync(OUTPUT, "utf-8").replace(/\r\n/g, "\n")
    : "";
  if (current !== markdown) {
    console.error(
      "docs/acceptance-tests.md is out of date: run `npm run docs:acceptance`."
    );
    ok = false;
  }
  if (!ok) process.exit(1);
  console.log(
    "Acceptance criteria: every MVP criterion has a test or is manual."
  );
} else {
  fs.writeFileSync(OUTPUT, markdown);
  console.log(
    `Wrote docs/acceptance-tests.md. Criteria with no test: ${missing.length}`
  );
  for (const key of missing) console.log(`  ${key}`);
}
