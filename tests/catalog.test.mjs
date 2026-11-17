import { test } from "node:test";
import assert from "node:assert/strict";
import {
  matchesMovie,
  mergeMovies,
  fromTmdb,
  parseSearch,
  safeUrl,
  freeOptions,
} from "../catalog-core.js";
import { movies } from "../movie-sources.js";
const offer = (provider = "Test", type = "free", extra = {}) => ({
  provider,
  type,
  region: "IN",
  fullFilm: true,
  url: "https://www.themoviedb.org/movie/1/watch?locale=IN",
  ...extra,
});
test("paid, trial, partial, and non-India sources cannot enter free results", () => {
  const options = ["rent", "buy", "flatrate", "trial"].map((type) =>
    offer("Test", type),
  );
  options.push(
    offer("Test", "free", { fullFilm: false }),
    offer("Test", "free", { region: "US" }),
    offer("Test", "free", { url: "javascript:alert(1)" }),
  );
  assert.equal(freeOptions(options, "IN").length, 0);
  assert.equal(
    mergeMovies([{ title: "US only", year: 2020, options }])[0].options[0]
      .region,
    "US",
  );
  assert.equal(
    safeUrl("https://attacker.example", ["www.themoviedb.org"]),
    null,
  );
  assert.equal(safeUrl("https://name:pass@www.themoviedb.org"), null);
});
test("title and year merge viewing options without merging remakes", () => {
  const curated = {
    title: "Hera Pheri",
    year: 1976,
    options: [offer("YouTube", "free", { youtubeId: "TBSjGjhFvnI" })],
  };
  const live = {
    title: "Hera Pheri!",
    year: "1976",
    tmdbId: 22,
    options: [offer("MX Player", "ads")],
  };
  const remake = { ...live, year: 2000, tmdbId: 33 };
  const result = mergeMovies([curated], [live, remake]);
  assert.equal(result.length, 2);
  assert.equal(result[0].options.length, 2);
  assert.equal(result[0].options[1].provider, "Amazon MX Player");
  assert.ok(matchesMovie(result[0], "Hera Pheri (1976)", "MX Player"));
  assert.ok(!matchesMovie(result[0], "Hera Pheri 2000"));
  assert.deepEqual(parseSearch("Sintel 2010"), {
    title: "Sintel",
    year: "2010",
  });
});
test("TMDB results require IN free or ads and keep the supplied viewing-options URL", () => {
  const movie = { id: 1, title: "Movie", release_date: "2020-01-01" };
  const data = {
    results: {
      IN: {
        link: "https://www.themoviedb.org/movie/1/watch?locale=IN",
        free: [{ provider_name: "YouTube", provider_id: 192 }],
        ads: [{ provider_name: "Hotstar", provider_id: 2336 }],
        rent: [{ provider_name: "Paid store" }],
      },
    },
  };
  assert.deepEqual(
    fromTmdb(movie, data).options.map((option) => option.provider),
    ["YouTube", "JioHotstar"],
  );
  assert.equal(fromTmdb(movie, { results: { US: data.results.IN } }), null);
  assert.equal(
    fromTmdb(movie, {
      results: { IN: { ...data.results.IN, free: [], ads: [] } },
    }),
    null,
  );
  assert.equal(fromTmdb({ ...movie, video: true }, data), null);
  assert.equal(
    fromTmdb(movie, {
      results: { IN: { ...data.results.IN, link: "https://attacker.example" } },
    }),
    null,
  );
});
test("all curated entries are full-film free offers and withdrawn title is excluded", () => {
  assert.equal(mergeMovies(movies).length, movies.length);
  assert.ok(!movies.some((movie) => movie.title === "Koi... Mil Gaya"));
  const film = movies.find((movie) => movie.title.startsWith("Jaya"));
  assert.equal(film.options[0].embed, false);
});
