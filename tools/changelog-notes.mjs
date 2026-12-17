// Prints the CHANGELOG.md section for the current version (from
// package.json), or the [Unreleased] section if there is none yet.
// Used by the release workflow for the GitHub Release notes.
import { readFileSync } from "node:fs";

const version = JSON.parse(readFileSync("package.json", "utf8")).version;
const text = readFileSync("CHANGELOG.md", "utf8");

function section(name) {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l.startsWith(`## [${name}]`));
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && /^## \[/.test(l));
  return lines.slice(start + 1, end < 0 ? undefined : end).filter((l) => !/^\[.+\]: /.test(l)).join("\n").trim();
}

const notes = section(version) ?? section("Unreleased") ?? "";
process.stdout.write(`${notes}\n\nCharacters, animations and furniture are credited in [CREDITS.md](https://github.com/NathanDSanta/District/blob/main/CREDITS.md).\n`);
