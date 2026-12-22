import { spawnSync } from "node:child_process";
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = join(import.meta.dirname, "..");
const compiler = join(repoRoot, "node_modules/typescript/bin/tsc");

const packages = globSync("{apps,packages}/*/package.json", { cwd: repoRoot }).map((file) => {
  const manifest: {
    name: string;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  } = JSON.parse(readFileSync(join(repoRoot, file), "utf8"));
  return {
    name: manifest.name,
    dir: join(repoRoot, dirname(file)),
    declared: Object.keys({ ...manifest.dependencies, ...manifest.devDependencies }),
  };
});

// Type checks a file inside the package that imports every other workspace package, and returns
// the ones the compiler could not find.
function findRefusedImports(dir: string, imports: string[]): string[] {
  // Files in node_modules resolve imports like the package's own source, and neither Git nor a
  // type check running at the same time picks them up.
  mkdirSync(join(dir, "node_modules"), { recursive: true });
  const probeDir = mkdtempSync(join(dir, "node_modules/.imports-"));
  try {
    writeFileSync(
      join(probeDir, "tsconfig.json"),
      JSON.stringify({ extends: "../../tsconfig.json", files: ["probe.ts"], include: [] }),
    );
    writeFileSync(
      join(probeDir, "probe.ts"),
      imports.map((name) => `export type * from "${name}";\n`).join(""),
    );
    const { stdout } = spawnSync(process.execPath, [compiler, "--project", probeDir], {
      encoding: "utf8",
    });
    return imports.filter((name) => stdout.includes(`Cannot find module '${name}'`));
  } finally {
    rmSync(probeDir, { recursive: true });
  }
}

describe("type check of an import from another workspace package", () => {
  it.each(packages)("in $name fails exactly when it is undeclared", ({ name, dir, declared }) => {
    const others = packages.map((other) => other.name).filter((other) => other !== name);

    expect(findRefusedImports(dir, others)).toEqual(
      others.filter((other) => !declared.includes(other)),
    );
  });
});
