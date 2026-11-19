import { readFile, writeFile } from "node:fs/promises";
import {
  readDeploymentConfig,
  releaseMetadata,
} from "./cloudflare-release.mjs";
if (!process.env.CLOUDFLARE_API_TOKEN)
  throw new Error(
    "Set CLOUDFLARE_API_TOKEN locally or deploy through the connected Cloudflare tool. Never commit the token.",
  );
const config = await readDeploymentConfig();
async function api(path, body, method = "POST") {
  const form = body instanceof FormData;
  const response = await fetch("https://api.cloudflare.com/client/v4" + path, {
    method,
    headers: {
      Authorization: "Bearer " + process.env.CLOUDFLARE_API_TOKEN,
      ...(form ? {} : { "Content-Type": "application/json" }),
    },
    ...(body ? { body: form ? body : JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(60000),
  });
  const data = await response.json();
  if (!response.ok || !data.success)
    throw new Error(
      `Cloudflare request failed (HTTP ${response.status}): ${data.errors?.map((error) => error.message).join("; ") || "Unknown error"}`,
    );
  return data.result;
}
const domains = await api(
  `/accounts/${config.accountId}/workers/domains?hostname=${encodeURIComponent(config.domain)}`,
  null,
  "GET",
);
if (domains.some((domain) => domain.service !== config.projectName))
  throw new Error(
    "This hostname belongs to another Worker. Review its owner before changing routing.",
  );
await import("./package-site.mjs");
const artifact = JSON.parse(
  await readFile(
    new URL("../.cloudflare/manifest.json", import.meta.url),
    "utf8",
  ),
);
const session = await api(
  `/accounts/${config.accountId}/workers/scripts/${config.projectName}/assets-upload-session`,
  { manifest: artifact.manifest },
);
await writeFile(
  new URL("../.cloudflare/upload-session.json", import.meta.url),
  JSON.stringify(session),
);
await import("./upload-assets.mjs");
const completion = JSON.parse(
  await readFile(
    new URL("../.cloudflare/upload-complete.json", import.meta.url),
    "utf8",
  ),
);
const form = new FormData();
form.append(
  "metadata",
  new Blob([JSON.stringify(releaseMetadata(config, completion.jwt))], {
    type: "application/json",
  }),
);
form.append(
  "worker.mjs",
  new Blob([await readFile(new URL("../worker.mjs", import.meta.url))], {
    type: "application/javascript+module",
  }),
  "worker.mjs",
);
await api(
  `/accounts/${config.accountId}/workers/scripts/${config.projectName}`,
  form,
  "PUT",
);
await api(
  `/accounts/${config.accountId}/workers/domains`,
  {
    hostname: config.domain,
    service: config.projectName,
    environment: "production",
    zone_id: config.zoneId,
    enabled: true,
  },
  "PUT",
);
console.log(`Deployed https://${config.domain}/`);
