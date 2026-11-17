import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "netflix-clone.demo-profile.v1",
      JSON.stringify({ email: "viewer@example.invalid" }),
    ),
  );
  await page.route("**/*", (route) => {
    const req = route.request();
    if (
      req.resourceType() === "image" &&
      !req.url().startsWith("http://127.0.0.1:")
    )
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270"><rect width="480" height="270" fill="#303442"/></svg>',
      });
    if (req.url().startsWith("https://cdn.jsdelivr.net/"))
      return route.fulfill({ contentType: "text/css", body: "" });
    return route.continue();
  });
});
async function mockYoutube(page) {
  await page.route("https://www.youtube.com/embed/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Test player</title><button>Play video</button>",
    }),
  );
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `window.YT={Player:class{constructor(frame,config){window.__youtube={events:config.events,stopped:0,destroyed:0};queueMicrotask(()=>config.events.onReady());}stopVideo(){window.__youtube.stopped++;}destroy(){window.__youtube.destroyed++;}}};window.onYouTubeIframeAPIReady();`,
    }),
  );
}
async function connect(page) {
  await page.getByText("Connect live listings", { exact: true }).click();
  await page
    .getByLabel("TMDB API Read Access Token", { exact: true })
    .fill("mock-token-not-a-credential");
  await page.getByRole("button", { name: "Connect", exact: true }).click();
}
const movie = (id, title, year = 2020) => ({
  id,
  title,
  original_title: title,
  release_date: `${year}-01-01`,
  adult: false,
  video: false,
});
function availability(id, type = "free", name = "Amazon MX Player") {
  return {
    results: {
      IN: {
        link: `https://www.themoviedb.org/movie/${id}/watch?locale=IN`,
        [type]: [
          {
            provider_name: name,
            provider_id: name === "JioHotstar" ? 2336 : 1898,
          },
        ],
      },
    },
  };
}
async function mockTmdb(page, { fail = () => false, queries = [] } = {}) {
  await page.route("https://api.themoviedb.org/3/**", async (route) => {
    const url = new URL(route.request().url());
    queries.push(url);
    expect(route.request().headers().authorization).toBe(
      "Bearer mock-token-not-a-credential",
    );
    if (url.pathname.endsWith("/watch/providers/movie"))
      return route.fulfill({
        json: {
          results: [
            { provider_name: "JioHotstar", provider_id: 2336 },
            { provider_name: "Amazon MX Player", provider_id: 1898 },
          ],
        },
      });
    if (url.pathname.includes("/watch/providers")) {
      const id = Number(url.pathname.split("/")[3]);
      if (id === 5 && fail())
        return route.fulfill({ status: 503, body: "unavailable" });
      const body =
        id === 2
          ? availability(id, "flatrate", "Netflix")
          : id === 3
            ? availability(id, "rent", "YouTube")
            : id === 4
              ? { results: { US: availability(id).results.IN } }
              : availability(
                  id,
                  id === 1 ? "ads" : "free",
                  id === 1 ? "JioHotstar" : "Amazon MX Player",
                );
      return route.fulfill({ json: body });
    }
    const results =
      url.searchParams.get("page") === "2"
        ? [movie(6, "Free Adventure"), movie(1, "Sintel", 2010)]
        : [
            movie(1, "Sintel", 2010),
            movie(2, "Paid Subscription"),
            movie(3, "Rental"),
            movie(4, "US Exclusive"),
            movie(5, "Remote Movie"),
          ];
    return route.fulfill({
      json: {
        results,
        total_pages: 2,
        page: Number(url.searchParams.get("page")),
      },
    });
  });
}

test("homepage navigation, starter search, year and provider filters", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("link", { name: "Browse movies", exact: true }).click();
  await expect(page).toHaveURL(/watch-free.html/);
  await expect(page.getByRole("searchbox")).toHaveCount(1);
  await expect(page.locator(".movie")).toHaveCount(9);
  await expect(page.locator("#live-status")).toContainText("not connected");
  await page.getByRole("searchbox").fill("Hera Pheri 1976");
  await expect(page.locator(".movie")).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: "Hera Pheri", exact: true }),
  ).toBeVisible();
  await page.getByRole("searchbox").fill("");
  await page
    .getByRole("combobox", { name: "Provider", exact: true })
    .selectOption("JioHotstar");
  await expect(page.locator(".movie")).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: "Open on JioHotstar", exact: false }),
  ).toHaveAttribute(
    "href",
    "https://www.hotstar.com/in/movies/sarfira/1271331643",
  );
  await page
    .getByRole("combobox", { name: "Provider", exact: true })
    .selectOption("");
  await page.getByRole("searchbox").fill("Koi... Mil Gaya");
  await expect(page.locator(".movie")).toHaveCount(0);
  await expect(page.locator("#withdrawn")).toContainText(
    "No confirmed free option",
  );
  await expect(page.locator("#google")).toContainText("discovery only");
  expect(errors).toEqual([]);
});

test("dialog stops playback and restores search, filter, scroll and keyboard focus", async ({
  page,
}) => {
  await mockYoutube(page);
  await page.goto("/watch-free.html");
  const featuredPlay = page.getByRole("button", {
    name: "Play featured Sintel",
    exact: true,
  });
  await featuredPlay.click();
  await expect(page.locator("#player-status")).toContainText("Ready");
  await page.getByRole("button", { name: "Close player", exact: true }).click();
  await expect(featuredPlay).toBeFocused();
  await page.getByRole("searchbox").fill("Sintel");
  await page
    .getByRole("combobox", { name: "Provider", exact: true })
    .selectOption("YouTube");
  const play = page.getByRole("button", {
    name: "Play Sintel on YouTube",
    exact: true,
  });
  await play.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  await play.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Close player" }),
  ).toBeFocused();
  await expect(page.locator("#playback iframe")).toHaveCount(1);
  await expect(page.locator("#player-status")).toContainText("Ready");
  await page.getByRole("button", { name: "Close player" }).press("Shift+Tab");
  await expect(page.locator("#player-source")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.locator("#playback iframe")).toHaveCount(0);
  await expect(play).toBeFocused();
  expect(await page.evaluate(() => window.__youtube.stopped)).toBe(1);
  expect(await page.evaluate(() => window.__youtube.destroyed)).toBe(1);
  expect(
    Math.abs((await page.evaluate(() => scrollY)) - y),
  ).toBeLessThanOrEqual(2);
  await expect(page.getByRole("searchbox")).toHaveValue("Sintel");
  await expect(
    page.getByRole("combobox", { name: "Provider", exact: true }),
  ).toHaveValue("YouTube");
  await play.click();
  await page.getByRole("button", { name: "Close player" }).click();
  await expect(play).toBeFocused();
});

test("embed failure has official fallback; disabled embedding never claims Play", async ({
  page,
}) => {
  await mockYoutube(page);
  await page.goto("/watch-free.html");
  await page.getByRole("searchbox").fill("Sintel");
  await page
    .getByRole("button", { name: "Play Sintel on YouTube", exact: true })
    .click();
  await expect(page.locator("#player-status")).toContainText("Ready");
  await page.evaluate(() => window.__youtube.events.onError({ data: 153 }));
  await expect(page.locator("#player-status")).toContainText("code 153");
  await expect(page.locator("#player-source")).toHaveAttribute(
    "href",
    "https://www.youtube.com/watch?v=eRsGyueVLvQ",
  );
  await page.getByRole("button", { name: "Close player" }).click();
  await page.getByRole("searchbox").fill("Khoonkhar");
  await expect(
    page.locator(".movie").getByRole("button", { name: /^Play / }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Official YouTube upload", exact: false }),
  ).toHaveAttribute("href", "https://www.youtube.com/watch?v=1lFk1LSsI_c");
});

test("live free and ad offers merge; paid-only is excluded; pagination is on demand", async ({
  page,
}) => {
  const queries = [];
  await mockTmdb(page, { queries });
  await page.goto("/watch-free.html");
  await connect(page);
  await expect(page.locator("#live-status")).toContainText(
    "2 confirmed live titles",
  );
  await expect(
    page.getByRole("heading", { name: "Sintel", exact: true }),
  ).toHaveCount(1);
  const sintel = page.locator(".movie").filter({
    has: page.getByRole("heading", { name: "Sintel", exact: true }),
  });
  await expect(sintel.locator(".viewing-option")).toHaveCount(2);
  await expect(
    page.getByRole("heading", {
      name: /Paid Subscription|Rental|US Exclusive/,
    }),
  ).toHaveCount(0);
  expect(
    queries.filter((url) => url.searchParams.get("page") === "2"),
  ).toHaveLength(0);
  expect(
    queries
      .find((url) => url.pathname.includes("/discover/"))
      .searchParams.get("with_watch_monetization_types"),
  ).toBe("free|ads");
  await page.getByRole("button", { name: "Load more", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Free Adventure", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Load more", exact: true }),
  ).toBeHidden();
  await page
    .getByRole("combobox", { name: "Provider", exact: true })
    .selectOption("JioHotstar");
  await expect(page.locator("#live-status")).toContainText(
    "1 confirmed live title",
  );
  await expect(page.locator(".movie")).toHaveCount(2);
  await expect(sintel.locator(".viewing-option")).toHaveCount(1);
  expect(
    queries.some(
      (url) => url.searchParams.get("with_watch_providers") === "2336",
    ),
  ).toBe(true);
  await page.getByRole("searchbox").fill("Remote 2020");
  await expect(page.locator(".movie")).toHaveCount(0);
  await page
    .getByRole("combobox", { name: "Provider", exact: true })
    .selectOption("Amazon MX Player");
  await expect(
    page.getByRole("heading", { name: "Remote Movie", exact: true }),
  ).toBeVisible();
  expect(
    queries.some(
      (url) =>
        url.pathname.endsWith("/search/movie") &&
        url.searchParams.get("query") === "Remote" &&
        url.searchParams.get("year") === "2020",
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Disconnect", exact: true }).click();
  await expect(page.locator("#live-status")).toContainText("not connected");
  await expect(page.locator(".movie")).toHaveCount(0);
});

test("one unavailable source preserves other films and retry recovers it", async ({
  page,
}) => {
  let fail = true;
  await mockTmdb(page, { fail: () => fail });
  await page.goto("/watch-free.html");
  await connect(page);
  await expect(page.locator("#live-status")).toContainText(
    "temporarily unavailable",
  );
  await expect(
    page.getByRole("heading", { name: "Sintel", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Remote Movie", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Load more", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Free Adventure", exact: true }),
  ).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "Retry unavailable checks" }).click();
  await expect(
    page.getByRole("heading", { name: "Remote Movie", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Retry unavailable checks" }),
  ).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "Free Adventure", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Load more", exact: true }),
  ).toBeHidden();
});

test("invalid token is actionable and blocked session storage is safe", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "sessionStorage", {
      get() {
        return {
          getItem(key) {
            if (key === "netflix-clone.demo-profile.v1")
              return JSON.stringify({ email: "viewer@example.invalid" });
            throw new DOMException("blocked", "SecurityError");
          },
          setItem() {
            throw new DOMException("blocked", "SecurityError");
          },
          removeItem() {},
        };
      },
    }),
  );
  await page.route("https://api.themoviedb.org/3/**", (route) =>
    route.fulfill({ status: 401, body: "invalid" }),
  );
  await page.goto("/watch-free.html");
  await expect(page.locator(".movie")).toHaveCount(9);
  await connect(page);
  await expect(page.locator("#live-status")).toContainText(
    "rejected the token",
  );
  await expect(page.locator("#storage-note")).toContainText("stays in memory");
  await expect(page.locator(".movie")).toHaveCount(9);
});

test("mobile search and modal fit 390px and 320px screens", async ({
  page,
}) => {
  await mockYoutube(page);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/watch-free.html");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.getByRole("searchbox").fill("Sintel");
    await page
      .getByRole("button", { name: "Play Sintel on YouTube", exact: true })
      .click();
    await expect(page.locator("#player-status")).toContainText("Ready");
    const rect = await page.locator("#playback iframe").boundingBox();
    expect(rect.width).toBeLessThanOrEqual(width);
    expect(rect.height).toBeGreaterThanOrEqual(200);
    await page.screenshot({ path: `test-results/player-${width}.png` });
    await page.getByRole("button", { name: "Close player" }).click();
  }
});

test("stale search replies do not replace a newer query", async ({ page }) => {
  let release;
  await page.route("https://api.themoviedb.org/3/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.includes("/watch/providers"))
      return route.fulfill({ json: availability(42) });
    const query = url.searchParams.get("query");
    if (query === "Old") {
      await new Promise((resolve) => {
        release = async () => {
          await route
            .fulfill({
              json: { results: [movie(41, "Old Movie")], total_pages: 1 },
            })
            .catch(() => {});
          resolve();
        };
      });
      return;
    }
    return route.fulfill({
      json: {
        results: query === "New" ? [movie(42, "New Movie")] : [],
        total_pages: 1,
      },
    });
  });
  await page.goto("/watch-free.html");
  await connect(page);
  await page.getByRole("searchbox").fill("Old");
  await expect.poll(() => !!release).toBe(true);
  await page.getByRole("searchbox").fill("New");
  await expect(
    page.getByRole("heading", { name: "New Movie", exact: true }),
  ).toBeVisible();
  await release();
  await expect(
    page.getByRole("heading", { name: "Old Movie", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole("searchbox")).toHaveValue("New");
});

test("live results arriving during playback preserve close focus and search", async ({
  page,
}) => {
  await mockYoutube(page);
  let release;
  await page.route("https://api.themoviedb.org/3/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.includes("/watch/providers")) {
      await new Promise((resolve) => {
        release = async () => {
          await route.fulfill({ json: availability(1, "ads", "JioHotstar") });
          resolve();
        };
      });
      return;
    }
    return route.fulfill({
      json: { results: [movie(1, "Sintel", 2010)], total_pages: 1 },
    });
  });
  await page.goto("/watch-free.html");
  await page.getByRole("searchbox").fill("Sintel");
  await connect(page);
  await expect.poll(() => !!release).toBe(true);
  const button = page.getByRole("button", {
    name: "Play Sintel on YouTube",
    exact: true,
  });
  await button.click();
  await expect(page.locator("#player-status")).toContainText("Ready");
  await release();
  await expect(page.locator("#live-status")).toContainText(
    "1 confirmed live title",
  );
  await page.getByRole("button", { name: "Close player" }).click();
  await expect(button).toBeFocused();
  await expect(page.getByRole("searchbox")).toHaveValue("Sintel");
  await expect(page.locator(".movie")).toHaveCount(1);
  await expect(page.locator(".movie .viewing-option")).toHaveCount(2);
});
test("1000-film saved catalog searches beyond cards and separates viewing, production and audio", async ({
  page,
}) => {
  const films = Array.from({ length: 1000 }, (_, index) => ({
    id: `fixture-${index}`,
    tmdbId: 900000 + index,
    title: `Global Film ${String(index).padStart(4, "0")}`,
    year: 2000,
    originalLanguage: index === 999 ? "ja" : "en",
    productionCountries: index === 999 ? ["JP"] : ["US"],
    rating: 8,
    ratingVotes: 1000,
    options:
      index === 999
        ? [
            {
              provider: "YouTube",
              type: "free",
              region: "US",
              fullFilm: true,
              youtubeId: "ORIGINAL_01",
              embed: true,
              audioLanguage: "ja",
              dubbed: false,
              publisher: "Fixture studio",
              checkedAt: "2026-11-17",
              url: "https://www.youtube.com/watch?v=ORIGINAL_01",
            },
            {
              provider: "YouTube",
              type: "free",
              region: "US",
              fullFilm: true,
              youtubeId: "DUBBED___02",
              embed: true,
              audioLanguage: "en",
              dubbed: true,
              publisher: "Fixture studio",
              checkedAt: "2026-11-17",
              url: "https://www.youtube.com/watch?v=DUBBED___02",
            },
          ]
        : [
            {
              provider: "Amazon MX Player",
              type: "ads",
              region: "IN",
              fullFilm: true,
              checkedAt: "2026-11-17",
              url: `https://www.themoviedb.org/movie/${900000 + index}/watch?locale=IN`,
              linkKind: "listing",
            },
          ],
  }));
  await page.route("**/data/catalog.json", (route) =>
    route.fulfill({
      json: { schemaVersion: 1, viewingCountries: ["IN", "US"], films },
    }),
  );
  await mockYoutube(page);
  await page.goto("/watch-free.html");
  await expect(page.locator("#snapshot-status")).toContainText(
    "complete saved catalog is loaded",
  );
  await expect(page.locator(".movie")).toHaveCount(24);
  await page.getByRole("button", { name: /^Show more saved movies/ }).click();
  await expect(page.locator(".movie")).toHaveCount(48);
  await page.getByRole("searchbox").fill("Global Film 0998");
  await expect(page.locator(".movie")).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: "Global Film 0998", exact: true }),
  ).toBeVisible();
  await page.getByRole("searchbox").fill("Global Film 0999");
  await expect(page.locator(".movie")).toHaveCount(0);
  await page.getByLabel("Viewing country", { exact: true }).selectOption("US");
  await expect(page.locator(".movie")).toHaveCount(1);
  await page
    .getByLabel("Original language", { exact: true })
    .selectOption("ja");
  await page
    .getByLabel("Country of production", { exact: true })
    .selectOption("IN");
  await expect(page.locator(".movie")).toHaveCount(0);
  await page
    .getByLabel("Country of production", { exact: true })
    .selectOption("JP");
  await page.getByLabel("Provider", { exact: true }).selectOption("YouTube");
  await expect(page.locator(".movie")).toHaveCount(1);
  await expect(page.locator(".viewing-option")).toHaveCount(2);
  await expect(
    page.locator(".viewing-option").filter({ hasText: "English dub" }),
  ).toHaveCount(1);
  await page.getByLabel("Sort movies", { exact: true }).selectOption("recent");
  const play = page.getByRole("button", {
    name: "Play Global Film 0999 on YouTube - English dub",
    exact: true,
  });
  await play.click();
  await expect(page.locator("#player-status")).toContainText("Ready");
  await page.getByRole("button", { name: "Close player" }).press("Escape");
  await expect(play).toBeFocused();
  await expect(page.getByRole("searchbox")).toHaveValue("Global Film 0999");
  await expect(page.getByLabel("Viewing country", { exact: true })).toHaveValue(
    "US",
  );
  await expect(
    page.getByLabel("Original language", { exact: true }),
  ).toHaveValue("ja");
  await expect(
    page.getByLabel("Country of production", { exact: true }),
  ).toHaveValue("JP");
  await expect(page.getByLabel("Sort movies", { exact: true })).toHaveValue(
    "recent",
  );
  await expect(page.locator("#playback iframe")).toHaveCount(0);
});

test("saved catalog failures retain starters and retry restores the snapshot", async ({
  page,
}) => {
  let unavailable = true;
  await page.route("**/data/catalog.json", (route) =>
    unavailable
      ? route.fulfill({ status: 503 })
      : route.fulfill({
          json: { schemaVersion: 1, viewingCountries: ["IN"], films: [] },
        }),
  );
  await page.goto("/watch-free.html");
  await expect(page.locator(".movie")).toHaveCount(9);
  await expect(page.locator("#snapshot-status")).toContainText(
    "temporarily unavailable",
  );
  unavailable = false;
  await page.getByRole("button", { name: "Retry saved catalog" }).click();
  await expect(page.locator("#snapshot-status")).toContainText(
    "complete saved catalog is loaded",
  );
  await expect(page.locator(".movie")).toHaveCount(9);
});
