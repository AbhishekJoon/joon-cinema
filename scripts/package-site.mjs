import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  writeFile,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { publicFiles, types } from "./server.mjs";
const root = fileURLToPath(new URL("../", import.meta.url));
const target = join(root, ".cloudflare");
const paths = [...publicFiles];
for (const directory of ["images", "logo", "assets"]) {
  let entries;
  try {
    entries = await readdir(join(root, directory), { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") continue;
    throw error;
  }
  for (const entry of entries)
    if (entry.isFile() && types[extname(entry.name).toLowerCase()])
      paths.push(directory + "/" + entry.name);
}
const manifest = {};
const files = {};
let totalBytes = 0;
for (const path of paths.sort()) {
  const bytes = await readFile(join(root, path));
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 32);
  const output = join(target, "site", path);
  await mkdir(dirname(output), { recursive: true });
  await copyFile(join(root, path), output);
  manifest["/" + path] = { hash, size: bytes.length };
  files[hash] = { path, contentType: types[extname(path).toLowerCase()] };
  totalBytes += bytes.length;
}
await mkdir(target, { recursive: true });
await writeFile(
  join(target, "manifest.json"),
  JSON.stringify(
    {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      manifest,
      files,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  `Packaged ${paths.length} public files (${totalBytes} bytes). Credentials, source manifests, tests and dependencies are excluded.`,
);
