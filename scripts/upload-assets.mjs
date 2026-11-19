import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const readJson = async (path) =>
  JSON.parse((await readFile(join(root, path), "utf8")).replace(/^\uFEFF/, ""));
const config = await readJson("cloudflare-deploy.json");
const artifact = await readJson(".cloudflare/manifest.json");
const session = await readJson(".cloudflare/upload-session.json");
if (!session.jwt || !Array.isArray(session.buckets))
  throw new Error("A Cloudflare upload session is required.");
let jwt = session.buckets.length ? null : session.jwt;
for (let index = 0; index < session.buckets.length; index++) {
  const form = new FormData();
  for (const hash of session.buckets[index]) {
    const file = artifact.files[hash];
    if (
      !file ||
      !/^[a-f0-9]{32}$/.test(hash) ||
      !Object.values(artifact.manifest).some((entry) => entry.hash === hash)
    )
      throw new Error("Upload contains an unknown asset hash.");
    const bytes = await readFile(join(root, ".cloudflare/site", file.path));
    form.append(
      hash,
      new Blob([bytes.toString("base64")], { type: file.contentType }),
      hash,
    );
  }
  let result;
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${config.accountId}/workers/assets/upload?base64=true`,
      {
        method: "POST",
        headers: { Authorization: "Bearer " + session.jwt },
        body: form,
        signal: AbortSignal.timeout(120000),
      },
    );
    if ((response.status === 429 || response.status >= 500) && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
      continue;
    }
    result = await response.json();
    if (!response.ok || !result.success)
      throw new Error(
        `Cloudflare asset upload failed (HTTP ${response.status}): ${result.errors?.map((error) => error.message).join("; ") || "Unknown error"}`,
      );
    break;
  }
  if (result.result?.jwt) jwt = result.result.jwt;
  console.log(`Uploaded asset batch ${index + 1}/${session.buckets.length}.`);
}
if (!jwt)
  throw new Error("Cloudflare did not return an asset completion token.");
await writeFile(
  join(root, ".cloudflare/upload-complete.json"),
  JSON.stringify({ jwt }) + "\n",
);
console.log(
  "Asset upload complete; the release can now be attached to the Worker.",
);
