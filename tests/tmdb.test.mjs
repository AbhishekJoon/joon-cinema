import { test } from "node:test";
import assert from "node:assert/strict";
import { TmdbClient } from "../tmdb-client.js";
const json = (data) => new Response(JSON.stringify(data), { status: 200 });
test("discover uses India free|ads, filters every offer, and fetches only the requested page", async () => {
  const urls = [];
  const client = new TmdbClient(
    "test-only-placeholder",
    async (input, init) => {
      const url = new URL(input);
      urls.push(url);
      assert.equal(url.origin, "https://api.themoviedb.org");
      assert.ok(init.headers.Authorization.startsWith("Bearer "));
      if (url.pathname.endsWith("/discover/movie"))
        return json({
          total_pages: 3,
          results: [
            { id: 1, title: "Free", release_date: "2020-01-01" },
            { id: 2, title: "Paid" },
            { id: 3, title: "Failure" },
          ],
        });
      if (url.pathname.includes("/3/watch/"))
        return new Response("", { status: 503 });
      return json({
        results: {
          IN: {
            link: `https://www.themoviedb.org/movie/1/watch?locale=IN`,
            ...(url.pathname.includes("/1/watch/")
              ? { ads: [{ provider_name: "MX Player", provider_id: 1898 }] }
              : { flatrate: [{ provider_name: "Netflix" }] }),
          },
        },
      });
    },
  );
  const result = await client.page({});
  assert.equal(result.movies.length, 1);
  assert.equal(result.unavailable, 1);
  assert.equal(result.unconfirmed, 1);
  assert.equal(result.hasMore, true);
  assert.equal(urls[0].searchParams.get("watch_region"), "IN");
  assert.equal(
    urls[0].searchParams.get("with_watch_monetization_types"),
    "free|ads",
  );
  assert.ok(!urls.some((url) => Number(url.searchParams.get("page")) > 1));
});
test("search separates year; discover resolves selected provider IDs", async () => {
  const urls = [];
  const client = new TmdbClient("test-only-placeholder", async (input) => {
    const url = new URL(input);
    urls.push(url);
    return json(
      url.pathname.endsWith("/watch/providers/movie")
        ? {
            results: [{ provider_name: "Amazon MX Player", provider_id: 1898 }],
          }
        : { results: [], total_pages: 1 },
    );
  });
  await client.page({ query: "Sintel (2010)" });
  assert.equal(urls[0].searchParams.get("query"), "Sintel");
  assert.equal(urls[0].searchParams.get("year"), "2010");
  await client.page({ provider: "Amazon MX Player", page: 2 });
  assert.equal(urls.at(-1).searchParams.get("with_watch_providers"), "1898");
  assert.equal(urls.at(-1).searchParams.get("page"), "2");
});
test("authentication failures are actionable and never cached as success", async () => {
  let count = 0;
  const client = new TmdbClient("test-only-placeholder", async () => {
    count++;
    return new Response("", { status: 401 });
  });
  await assert.rejects(() => client.page({}), /token/);
  await assert.rejects(() => client.page({}), /token/);
  assert.equal(count, 2);
});
