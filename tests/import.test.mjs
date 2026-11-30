import { test } from "node:test";
import assert from "node:assert/strict";
import {
  runImport,
  durationSeconds,
  assessUpload,
  paginate,
  candidateTitle,
} from "../scripts/import-lib.mjs";
import { mergeMovies, freeOptions, matchesMovie } from "../catalog-core.js";
const config = {
  target: 1000,
  viewingCountries: ["IN", "US"],
  originalLanguageBuckets: ["en", "ko", "ja", "fr"],
  maxDiscoveryPages: 100,
  maxPlaylistPages: 20,
  minimumRating: 6.5,
  minimumVotes: 100,
  youtubeSources: [],
};
const json = (data) => new Response(JSON.stringify(data), { status: 200 });
const offer = (id, country = "IN", type = "free") => ({
  link: `https://www.themoviedb.org/movie/${id}/watch?locale=${country}`,
  [type]: [{ provider_name: "Test Free", provider_id: 42 }],
});
test("supported TMDB pagination imports 1000 unique films, metadata and regional options", async () => {
  let next = 1;
  const pages = [];
  const fetcher = async (input) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/regions"))
      return json({ results: [{ iso_3166_1: "IN" }, { iso_3166_1: "US" }] });
    if (url.pathname.endsWith("/discover/movie")) {
      pages.push(Number(url.searchParams.get("page")));
      assert.equal(
        url.searchParams.get("with_watch_monetization_types"),
        "free|ads",
      );
      return json({
        results: Array.from({ length: 20 }, () => ({ id: next++ })),
        total_pages: 500,
      });
    }
    const id = Number(url.pathname.split("/").at(-1));
    return json({
      id,
      title: "Film " + id,
      original_title: "Original " + id,
      release_date: "2020-01-01",
      runtime: 120,
      original_language: id % 2 ? "ja" : "ko",
      production_countries: [{ iso_3166_1: id % 2 ? "JP" : "KR" }],
      vote_average: 8,
      vote_count: 500,
      "watch/providers": {
        results: { IN: offer(id, "IN", "ads"), US: offer(id, "US") },
      },
    });
  };
  const result = await runImport({
    config,
    credentials: { tmdb: "test-placeholder" },
    fetcher,
    wait: async () => {},
    delayMs: 0,
  });
  assert.equal(result.report.uniqueFilms, 1000);
  assert.equal(result.report.availableInIndia, 1000);
  assert.equal(result.report.importedUniqueFilms, 1000);
  assert.equal(result.report.pages.tmdb, 50);
  assert.ok(pages.some((page) => page > 1));
  assert.equal(result.snapshot.films[998].productionCountries[0], "JP");
  assert.equal(result.snapshot.films[998].originalLanguage, "ja");
  assert.ok(
    matchesMovie(result.snapshot.films[998], "Film 999", "", {
      region: "US",
      originalLanguage: "ja",
      productionCountry: "JP",
    }),
  );
  assert.equal(
    freeOptions(result.snapshot.films[998].options, "IN")[0].type,
    "ads",
  );
});
test("official YouTube playlist pagination retains verified original/dubbed editions on one film", async () => {
  const requests = [];
  const videos = ["ORIGINAL_01", "DUBBED___02", "TRAILER__03"].map(
    (id, index) => ({
      id,
      snippet: {
        channelId: "official-channel",
        title:
          "Global Movie (2020) Full Movie" + (index === 2 ? " Trailer" : ""),
        publishedAt: `2026-11-${15 - index}T00:00:00Z`,
        defaultAudioLanguage: index === 1 ? "en" : "ja",
        liveBroadcastContent: "none",
      },
      status: {
        privacyStatus: "public",
        uploadStatus: "processed",
        embeddable: index === 0,
      },
      contentDetails: {
        duration: index === 2 ? "PT2M" : "PT2H",
        regionRestriction: index === 1 ? { blocked: ["US"] } : {},
      },
    }),
  );
  const fetcher = async (input) => {
    const url = new URL(input);
    requests.push(url);
    if (url.pathname.endsWith("/regions"))
      return json({ results: [{ iso_3166_1: "IN" }, { iso_3166_1: "US" }] });
    if (url.pathname.endsWith("/channels"))
      return json({
        items: [
          { id: "official-channel", snippet: { title: "Official Studio" } },
        ],
      });
    if (url.pathname.endsWith("/playlists"))
      return json({
        items: [
          {
            id: "playlist-" + (url.searchParams.get("pageToken") || "first"),
            snippet: { channelId: "official-channel", title: "Full Movies" },
          },
        ],
        ...(!url.searchParams.has("pageToken") ? { nextPageToken: "p2" } : {}),
      });
    if (url.pathname.endsWith("/playlistItems"))
      return json({
        items: [
          {
            contentDetails: {
              videoId: url.searchParams.has("pageToken")
                ? "DUBBED___02"
                : "ORIGINAL_01",
            },
          },
          { contentDetails: { videoId: "TRAILER__03" } },
        ],
        ...(!url.searchParams.has("pageToken") ? { nextPageToken: "i2" } : {}),
      });
    if (url.pathname.endsWith("/videos")) return json({ items: videos });
    if (url.pathname.endsWith("/search/movie"))
      return json({
        results: [{ id: 7, title: "Global Movie", release_date: "2020-01-01" }],
      });
    if (url.pathname.endsWith("/discover/movie"))
      return json({ results: [], total_pages: 1 });
    return json({
      id: 7,
      title: "Global Movie",
      original_title: "Global Movie",
      release_date: "2020-01-01",
      runtime: 120,
      original_language: "ja",
      production_countries: [{ iso_3166_1: "JP" }],
      vote_average: 8,
      vote_count: 400,
    });
  };
  const result = await runImport({
    config: {
      ...config,
      target: 10,
      originalLanguageBuckets: [null],
      youtubeSources: [
        {
          id: "official",
          handle: "@official",
          channelId: "official-channel",
          fullFilmDeclaration: true,
          evidenceUrl: "https://studio.example/official-channel",
          playlistTitlePattern: "Full Movies",
        },
      ],
    },
    credentials: { tmdb: "test-placeholder", youtube: "test-placeholder" },
    fetcher,
    wait: async () => {},
    delayMs: 0,
  });
  assert.equal(result.report.uniqueFilms, 1);
  assert.equal(result.report.acceptedUploads, 2);
  assert.equal(result.report.reviewCount, 1);
  assert.equal(result.report.embeddableInIndia, 1);
  const film = result.snapshot.films[0];
  assert.equal(film.options.length, 3);
  assert.equal(freeOptions(film.options, "US").length, 1);
  assert.equal(
    freeOptions(film.options, "IN").find(
      (option) => option.audioLanguage === "en",
    ).dubbed,
    true,
  );
  assert.ok(requests.some((url) => url.searchParams.get("pageToken") === "p2"));
  assert.ok(requests.some((url) => url.searchParams.get("pageToken") === "i2"));
  assert.ok(!JSON.stringify(result.report).includes("test-placeholder"));
});
test("missing credentials report exact blockers and preserve starters without network calls", async () => {
  const curated = [
    {
      id: "one",
      title: "One",
      year: 2020,
      options: [
        {
          provider: "YouTube",
          youtubeId: "ORIGINAL_01",
          embed: true,
          region: "IN",
          type: "free",
          fullFilm: true,
          url: "https://www.youtube.com/watch?v=ORIGINAL_01",
        },
      ],
    },
  ];
  const result = await runImport({
    config,
    curated,
    fetcher: () => {
      throw new Error("Network should not be called");
    },
  });
  assert.equal(result.report.uniqueFilms, 1);
  assert.equal(result.report.importedUniqueFilms, 0);
  assert.deepEqual(result.report.missingCredentials, [
    "TMDB_READ_ACCESS_TOKEN",
    "YOUTUBE_API_KEY",
  ]);
  assert.equal(result.report.status, "partial");
});
test("refresh removes revoked paid-only offers instead of retaining last-run free assertions", async () => {
  const previous = [
    {
      id: "tmdb-7",
      tmdbId: 7,
      title: "Old Free Film",
      year: 2020,
      options: [
        {
          provider: "Old",
          source: "tmdb",
          type: "free",
          region: "IN",
          fullFilm: true,
          url: "https://www.themoviedb.org/movie/7/watch",
          checkedAt: "2026-11-01",
        },
      ],
    },
  ];
  const fetcher = async (input) => {
    const path = new URL(input).pathname;
    if (path.endsWith("/regions"))
      return json({ results: [{ iso_3166_1: "IN" }] });
    if (path.endsWith("/discover/movie"))
      return json({ results: [{ id: 7 }], total_pages: 1 });
    return json({
      id: 7,
      title: "Old Free Film",
      release_date: "2020-01-01",
      runtime: 90,
      "watch/providers": { results: { IN: offer(7, "IN", "flatrate") } },
    });
  };
  const result = await runImport({
    config: {
      ...config,
      viewingCountries: ["IN"],
      originalLanguageBuckets: [null],
    },
    previous,
    credentials: { tmdb: "test-placeholder" },
    fetcher,
    wait: async () => {},
    delayMs: 0,
  });
  assert.equal(result.report.uniqueFilms, 0);
});
test("pagination stops repeated tokens and incomplete uploads are rejected", async () => {
  await assert.rejects(
    () => paginate(async () => ({ items: [], nextPageToken: "same" })),
    /Repeated/,
  );
  assert.equal(durationSeconds("PT1H30M5S"), 5405);
  const video = {
    snippet: {
      channelId: "official",
      title: "Full Movie",
      liveBroadcastContent: "none",
    },
    status: { privacyStatus: "public", uploadStatus: "processed" },
    contentDetails: { duration: "PT20M" },
  };
  assert.match(
    assessUpload(
      video,
      { channelId: "official", fullFilmDeclaration: true },
      { id: 1, runtime: 120 },
    ),
    /runtime/,
  );
  assert.equal(
    candidateTitle({ snippet: { title: "12 Angry Men (1957) Full Movie" } })
      .title,
    "12 Angry Men",
  );
});
test("metadata and viewing country stay separate and repeated provider dubs do not collapse", () => {
  const film = {
    id: "a",
    title: "A",
    year: 2020,
    originalLanguage: "ja",
    productionCountries: ["JP"],
    options: ["ORIGINAL_01", "DUBBED___02"].map((youtubeId, i) => ({
      provider: "YouTube",
      youtubeId,
      type: "free",
      fullFilm: true,
      region: "IN",
      audioLanguage: i ? "en" : "ja",
      dubbed: !!i,
      url: "https://www.youtube.com/watch?v=" + youtubeId,
    })),
  };
  assert.equal(mergeMovies([film, film])[0].options.length, 2);
  assert.ok(
    matchesMovie(film, "A", "", {
      region: "IN",
      productionCountry: "JP",
      originalLanguage: "ja",
    }),
  );
  assert.ok(!matchesMovie(film, "A", "", { region: "JP" }));
});

test("snapshot refresh uses current manual offers without duplicating obsolete audio metadata", async () => {
  const option = {
    source: "curated",
    provider: "YouTube",
    youtubeId: "ORIGINAL_01",
    type: "free",
    region: "IN",
    fullFilm: true,
    url: "https://www.youtube.com/watch?v=ORIGINAL_01",
  };
  const old = { id: "one", title: "One", year: 2020, options: [option] };
  const current = { ...old, options: [{ ...option, audioLanguage: "ja" }] };
  const result = await runImport({
    config,
    curated: [current],
    previous: [old],
  });
  assert.equal(result.snapshot.films.length, 1);
  assert.equal(result.snapshot.films[0].options.length, 1);
  assert.equal(result.snapshot.films[0].options[0].audioLanguage, "ja");
  const removed = await runImport({ config, previous: [old] });
  assert.equal(removed.snapshot.films.length, 0);
});
