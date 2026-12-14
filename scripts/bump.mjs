// Setzt eine neue Version in static/manifest.json und package.json.
// Aufruf: npm run bump -- 0.2.1
import { readFileSync, writeFileSync } from "node:fs";

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) {
  console.error("Aufruf: npm run bump -- <major.minor.patch>, z. B. npm run bump -- 0.2.1");
  process.exit(1);
}
for (const file of ["static/manifest.json", "package.json"]) {
  const json = JSON.parse(readFileSync(file, "utf8"));
  json.version = version;
  writeFileSync(file, JSON.stringify(json, null, 2) + "\n");
}
console.log(`Version ${version} gesetzt. Weiter mit:
  git commit -am "Version ${version}" && git tag v${version} && git push && git push --tags`);
