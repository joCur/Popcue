import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const localesDir = join(import.meta.dirname, "../apps/mobile/src/locales");

function flattenKeys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return [prefix];
  }
  return Object.entries(value).flatMap(([key, child]) =>
    flattenKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}

const files = (await readdir(localesDir)).filter((file) => file.endsWith(".json"));
const keysByFile = new Map<string, Set<string>>();
for (const file of files) {
  const content: unknown = JSON.parse(await readFile(join(localesDir, file), "utf8"));
  keysByFile.set(file, new Set(flattenKeys(content)));
}

const allKeys = new Set([...keysByFile.values()].flatMap((keys) => [...keys]));
let missingCount = 0;
for (const [file, keys] of keysByFile) {
  for (const key of allKeys) {
    if (!keys.has(key)) {
      console.error(`${file} is missing key "${key}"`);
      missingCount++;
    }
  }
}

if (missingCount > 0) {
  process.exitCode = 1;
} else {
  console.log(`${allKeys.size} keys present in all ${files.length} languages.`);
}
