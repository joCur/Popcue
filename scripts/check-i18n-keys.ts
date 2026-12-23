import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const localesDirs = ["apps/mobile/src/locales", "apps/api/src/locales"];

function flattenKeys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return [prefix];
  }
  return Object.entries(value).flatMap(([key, child]) =>
    flattenKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}

let missingCount = 0;
for (const dir of localesDirs) {
  const path = join(import.meta.dirname, "..", dir);
  const files = (await readdir(path)).filter((file) => file.endsWith(".json"));
  const keysByFile = new Map<string, Set<string>>();
  for (const file of files) {
    const content: unknown = JSON.parse(await readFile(join(path, file), "utf8"));
    keysByFile.set(file, new Set(flattenKeys(content)));
  }

  const allKeys = new Set([...keysByFile.values()].flatMap((keys) => [...keys]));
  let missingInDir = 0;
  for (const [file, keys] of keysByFile) {
    for (const key of allKeys) {
      if (!keys.has(key)) {
        console.error(`${dir}/${file} is missing key "${key}"`);
        missingInDir++;
      }
    }
  }
  if (missingInDir === 0) {
    console.log(`${dir}: ${allKeys.size} keys present in all ${files.length} languages.`);
  }
  missingCount += missingInDir;
}

if (missingCount > 0) {
  process.exitCode = 1;
}
