// The version lives in package.json and Cargo.toml; a release needs both to
// agree, or the app and its installer would disagree about what they are.
import { readFileSync } from "node:fs";

const npm = JSON.parse(readFileSync("package.json", "utf8")).version;
const cargo = /\[workspace\.package\][^[]*?version\s*=\s*"([^"]+)"/s.exec(readFileSync("Cargo.toml", "utf8"))?.[1];
if (npm !== cargo) {
  console.error(`package.json says ${npm} but Cargo.toml says ${cargo}.`);
  process.exit(1);
}
console.log(`Version ${npm}`);
