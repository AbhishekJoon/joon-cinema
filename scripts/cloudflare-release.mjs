import { readFile } from "node:fs/promises";
export const readDeploymentConfig = async () =>
  JSON.parse(
    (
      await readFile(
        new URL("../cloudflare-deploy.json", import.meta.url),
        "utf8",
      )
    ).replace(/^\uFEFF/, ""),
  );
export function releaseMetadata(config, jwt) {
  return {
    main_module: "worker.mjs",
    compatibility_date: config.compatibilityDate,
    bindings: [{ name: "ASSETS", type: "assets" }],
    assets: {
      jwt,
      config: {
        html_handling: "none",
        not_found_handling: "none",
        _headers:
          "/*\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Content-Type-Options: nosniff\n  Cache-Control: public, max-age=0, must-revalidate\n",
      },
    },
    observability: {
      enabled: true,
      head_sampling_rate: 0.1,
      redact_query_string: true,
      logs: { enabled: true, invocation_logs: true },
      traces: { enabled: true, head_sampling_rate: 0.1 },
    },
  };
}
