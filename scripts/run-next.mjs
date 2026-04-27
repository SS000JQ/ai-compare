import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const cwd = process.cwd();

function isUsableNextPackage(packageDir) {
  return (
    existsSync(path.join(packageDir, "dist", "bin", "next")) &&
    existsSync(path.join(packageDir, "dist", "pages", "_app.js")) &&
    existsSync(path.join(packageDir, "dist", "compiled", "jest-worker", "processChild.js"))
  );
}

function findNextPackage() {
  const direct = path.join(cwd, "node_modules", "next");
  if (isUsableNextPackage(direct)) {
    return direct;
  }

  const pnpmDir = path.join(cwd, "node_modules", ".pnpm");
  const entries = readdirSync(pnpmDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith("next@"))
    .sort((left, right) => {
      const leftScore = left.name.includes("react-dom") ? 0 : 1;
      const rightScore = right.name.includes("react-dom") ? 0 : 1;
      return leftScore - rightScore || left.name.localeCompare(right.name);
    });
  for (const entry of entries) {
    const candidate = path.join(pnpmDir, entry.name, "node_modules", "next");
    if (isUsableNextPackage(candidate)) {
      return candidate;
    }
  }

  throw new Error("Unable to locate a usable Next.js package in node_modules.");
}

const nextPackage = findNextPackage();
const nextNodeModules = path.join(nextPackage, "node_modules");
const pnpmPackageNodeModules = path.dirname(nextPackage);
const pnpmRootNodeModules = path.join(cwd, "node_modules", ".pnpm", "node_modules");
const env = {
  ...process.env,
  NODE_PATH: [
    nextNodeModules,
    pnpmPackageNodeModules,
    pnpmRootNodeModules,
    process.env.NODE_PATH ?? "",
  ]
    .filter(Boolean)
    .join(path.delimiter),
};

const result = spawnSync(process.execPath, [path.join(nextPackage, "dist", "bin", "next"), ...process.argv.slice(2)], {
  cwd,
  env,
  stdio: "inherit",
});

if (result.error) {
  throw result.error;
}

if (result.signal) {
  process.kill(process.pid, result.signal);
}

process.exit(result.status ?? 1);
