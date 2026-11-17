import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { movies } from "../movie-sources.js";
import { runImport } from "./import-lib.mjs";
const root = new URL("../", import.meta.url);
const readJson = async (path, fallback) => {
  try {
    return JSON.parse(
      (await readFile(new URL(path, root), "utf8")).replace(/^\uFEFF/, ""),
    );
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
};
const { values } = parseArgs({
  options: {
    target: { type: "string" },
    regions: { type: "string" },
    "max-pages": { type: "string" },
    "max-playlist-pages": { type: "string" },
  },
});
const config = await readJson("catalog-sources.json");
if (values.target) config.target = Number(values.target);
if (values.regions)
  config.viewingCountries = values.regions
    .split(",")
    .map((code) => code.trim().toUpperCase());
if (values["max-pages"]) config.maxDiscoveryPages = Number(values["max-pages"]);
if (values["max-playlist-pages"])
  config.maxPlaylistPages = Number(values["max-playlist-pages"]);
if (
  !Number.isInteger(config.target) ||
  config.target < 1 ||
  config.target > 10000 ||
  !config.viewingCountries?.every((code) => /^[A-Z]{2}$/.test(code))
)
  throw new Error(
    "Use a target from 1 to 10000 and comma-separated ISO viewing-country codes",
  );
for (const key of ["maxDiscoveryPages", "maxPlaylistPages"])
  if (!Number.isInteger(config[key]) || config[key] < 1 || config[key] > 500)
    throw new Error("Page limits must be from 1 to 500");
const previous = await readJson("data/catalog.json", { films: [] });
const result = await runImport({
  curated: movies,
  previous: previous.films,
  config,
  overrides: await readJson("catalog-overrides.json", {}),
  credentials: {
    tmdb: process.env.TMDB_READ_ACCESS_TOKEN,
    youtube: process.env.YOUTUBE_API_KEY,
  },
  logger: console.log,
});
await mkdir(new URL("data/", root), { recursive: true });
await mkdir(new URL(".verification/", root), { recursive: true });
for (const [path, data] of [
  ["data/catalog.json", result.snapshot],
  ["data/import-report.json", result.report],
  [".verification/catalog-review.json", result.review],
]) {
  const target = new URL(path, root);
  const temp = new URL(path + ".tmp", root);
  await writeFile(temp, JSON.stringify(data, null, 2) + "\n");
  await rename(temp, target);
}
console.log(JSON.stringify(result.report, null, 2));
console.log("Saved " + fileURLToPath(new URL("data/catalog.json", root)));
if (result.report.status !== "complete") process.exitCode = 2;
