#!/usr/bin/env node
// Counts the comment lines each pull request merged into the current repo added and removed, then totals them by week.
//
//   node comments.mjs [--days 28] [--exclude <regex>]   --exclude skips matching paths, such as generated files
//
// A comment line is one that starts with a comment marker, or ends in a `//` comment after code. Strings that hold a
// marker count too, so read the totals as a trend.

import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(name);
  return at === -1 ? fallback : args[at + 1];
};
const days = Number(option("--days", "28"));
const exclude = option("--exclude") && new RegExp(option("--exclude"));

// A pull request adding fewer code lines than this makes too noisy a rate for the weekly median.
const MIN_CODE_LINES = 20;
const SLASH = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|c|cc|cpp|cxx|h|hh|hpp|hxx|m|mm|swift|go|rs|java|kt|kts|scala|css|scss|less)$/;
const HASH = /(\.(sh|bash|zsh|py|rb|ya?ml|toml|cmake|mk)|(^|\/)(Makefile|Dockerfile|CMakeLists\.txt))$/;

function run(cmd, cmdArgs) {
  return execFileSync(cmd, cmdArgs, { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });
}

function isComment(path, line) {
  const text = line.trim();
  if (SLASH.test(path)) return /^(\/\/|\/\*|\*)/.test(text) || /\S\s+\/\/\s/.test(text);
  if (HASH.test(path)) return text.startsWith("#") && !text.startsWith("#!");
  return false;
}

function count(diff) {
  const totals = { added: 0, removed: 0, code: 0 };
  let path = null;
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) {
      path = line.startsWith("+++ b/") ? line.slice(6) : null;
      if (path && exclude?.test(path)) path = null;
    } else if (line.startsWith("--- ") || !path) {
      continue;
    } else if (line.startsWith("+") && line.slice(1).trim()) {
      if (isComment(path, line.slice(1))) totals.added++;
      else if (SLASH.test(path) || HASH.test(path)) totals.code++;
    } else if (line.startsWith("-") && isComment(path, line.slice(1))) {
      totals.removed++;
    }
  }
  return totals;
}

function monday(iso) {
  const date = new Date(iso);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
const prs = JSON.parse(
  run("gh", [
    "pr", "list", "--state", "merged", "--search", `merged:>=${since}`, "--limit", "1000",
    "--json", "number,title,mergedAt,mergeCommit",
  ]),
).sort((a, b) => a.mergedAt.localeCompare(b.mergedAt));

try {
  run("git", ["fetch", "--quiet", "origin"]);
} catch {
  console.error("comments: git fetch failed; counting the merge commits already here");
}

const weeks = new Map();
console.log(["pr", "merged", "comments added", "comments removed", "code lines added", "title"].join("\t"));
for (const pr of prs) {
  const oid = pr.mergeCommit?.oid;
  let totals;
  try {
    totals = count(run("git", ["diff", "--no-color", "--no-ext-diff", "-U0", `${oid}^1`, oid]));
  } catch {
    console.error(`comments: #${pr.number} skipped, its merge commit ${oid} is not here`);
    continue;
  }
  console.log([pr.number, pr.mergedAt.slice(0, 10), totals.added, totals.removed, totals.code, pr.title].join("\t"));
  const week = weeks.get(monday(pr.mergedAt)) ?? { prs: 0, added: 0, removed: 0, code: 0, rates: [] };
  weeks.set(monday(pr.mergedAt), {
    prs: week.prs + 1,
    added: week.added + totals.added,
    removed: week.removed + totals.removed,
    code: week.code + totals.code,
    rates: totals.code >= MIN_CODE_LINES ? [...week.rates, (100 * totals.added) / totals.code] : week.rates,
  });
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

console.log(
  `\n${["week of", "prs", "comments added", "comments removed", "added per 100 code lines", "median pr rate"].join("\t")}`,
);
for (const [week, t] of weeks) {
  const rate = t.code ? ((100 * t.added) / t.code).toFixed(1) : "-";
  const typical = t.rates.length ? median(t.rates).toFixed(1) : "-";
  console.log([week, t.prs, t.added, t.removed, rate, typical].join("\t"));
}
