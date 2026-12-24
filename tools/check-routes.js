// Checks that every server route file is listed in the one API file.
// Run from the project's top folder:   node tools/check-routes.js
// If it prints "NOT REGISTERED", add those routes to app/api/[...path]/route.tsx (see PARTNER-GUIDE.md).
const fs = require("fs");
const path = require("path");

const apiDir = path.join(process.cwd(), "app", "api");
const registryFile = path.join(apiDir, "[...path]", "route.tsx");
if (!fs.existsSync(registryFile)) {
  console.log("Run this from the top folder of the project (the one that has package.json).");
  process.exit(2);
}

const routes = [];
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) {
      if (name !== "[...path]") walk(full);
    } else if (name === "route.ts") {
      routes.push(path.relative(apiDir, dir).split(path.sep).join("/"));
    }
  }
})(apiDir);

const text = fs.readFileSync(registryFile, "utf8");
const registered = new Set([...text.matchAll(/^\s*"([^"]+)":\s*\(\)\s*=>/gm)].map((m) => m[1]));

const missing = routes.filter((r) => !registered.has(r)).sort();
const stale = [...registered].filter((r) => !routes.includes(r)).sort();

console.log(`${routes.length} route files, ${registered.size} registered.`);
if (missing.length) {
  console.log("\nNOT REGISTERED (these will return 'Not found' on the live site). Add these lines:");
  missing.forEach((r) => console.log(`  "${r}": () => import("../${r}/route"),`));
}
if (stale.length) {
  console.log("\nREGISTERED BUT THE FILE IS GONE (remove these lines):");
  stale.forEach((r) => console.log(`  ${r}`));
}
if (!missing.length && !stale.length) console.log("All good.");
process.exit(missing.length || stale.length ? 1 : 0);
