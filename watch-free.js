import { requireProfile, signOut } from "./session.js";
import { movies, unavailableMovies } from "./movie-sources.js";
import {
  matchesMovie,
  mergeMovies,
  normalize,
  providerName,
  safeUrl,
} from "./catalog-core.js";
import { TmdbClient } from "./tmdb-client.js";
import { createPlayer } from "./youtube-player.js";
const profile = requireProfile();
window.addEventListener("pageshow", () => requireProfile());
const $ = (id) => document.getElementById(id);
if (profile) {
  $("profile-email").textContent = profile.email;
  $("profile-avatar").textContent = profile.email.slice(0, 2).toUpperCase();
}
$("sign-out").addEventListener("click", signOut);
const search = $("search");
const provider = $("provider");
const player = $("player");
const play = createPlayer(player, $("player-status"), $("playback"));
const featured = movies.find((movie) => movie.title === "Sintel");
$("featured-play").addEventListener("click", (event) =>
  play(
    featured,
    featured.options.find(
      (option) => option.youtubeId && option.embed !== false,
    ),
    event.currentTarget,
  ),
);
const sessionKey = "watch-free.tmdb-token";
let token = "";
let storageAvailable = true;
try {
  token = sessionStorage.getItem(sessionKey) || "";
} catch {
  storageAvailable = false;
}
let client = token ? new TmdbClient(token) : null;
let live = [];
let livePage = 0;
let liveHasMore = false;
const failedPages = new Set();
let retryPage = null;
let partialPage = null;
let request;
let searchTimer;
let deferredRender = false;
let busy = false;

function externalLink(label, href, className) {
  const link = document.createElement("a");
  link.textContent = label;
  link.href = href;
  link.className = className;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}
function card(movie) {
  const element = $("movie-template").content.cloneNode(true);
  element.querySelector("article").dataset.movieId = movie.id;
  element.querySelector("h3").textContent = movie.title;
  element.querySelector(".movie-info").textContent = [
    movie.year,
    movie.language,
    movie.runtime,
  ]
    .filter(Boolean)
    .join(" · ");
  const art = element.querySelector(".art");
  const image = art.querySelector("img");
  if (movie.image && safeUrl(movie.image)) {
    image.src = movie.image;
    image.addEventListener("error", () => image.remove(), { once: true });
    if (movie.poster) art.classList.add("poster");
  } else {
    image.remove();
    const caption = document.createElement("span");
    caption.textContent = movie.title;
    art.append(caption);
  }
  const actions = element.querySelector(".movie-actions");
  const options = provider.value
    ? movie.options.filter(
        (option) => providerName(option.provider) === provider.value,
      )
    : movie.options;
  for (const option of options) {
    const row = document.createElement("div");
    row.className = "viewing-option";
    const label = document.createElement("p");
    label.textContent = `${option.provider} · ${option.type === "ads" ? "Free with ads" : "Free"}${option.publisher ? " · " + option.publisher : ""}`;
    row.append(label);
    if (option.youtubeId && option.embed !== false) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "action";
      button.textContent = "Play";
      button.setAttribute("aria-label", "Play " + movie.title + " on YouTube");
      button.addEventListener("click", () => play(movie, option, button));
      row.append(button);
    }
    const labelText = option.youtubeId
      ? "Official YouTube upload ↗"
      : option.linkKind === "provider"
        ? `Open on ${option.provider} ↗`
        : `Where to Watch: ${option.provider} ↗`;
    const link = externalLink(
      labelText + " (new tab)",
      option.url,
      "secondary",
    );
    row.append(link);
    if (option.youtubeId && option.embed === false) {
      const note = document.createElement("p");
      note.className = "availability-note";
      note.textContent =
        "Uploader has disabled embedding. Watch on the official channel.";
      row.append(note);
    }
    const checked = document.createElement("small");
    checked.textContent = `${option.linkKind === "listing" ? "Viewing-options page · " : ""}India listing checked ${option.checkedAt}. Availability may change.`;
    const sourceDetails = document.createElement("details");
    sourceDetails.className = "source-details";
    const summary = document.createElement("summary");
    summary.textContent = "Source details";
    sourceDetails.append(summary, checked);
    row.append(sourceDetails);
    actions.append(row);
  }
  const google = new URL("https://www.google.com/search");
  google.searchParams.set(
    "q",
    `${movie.title} ${movie.year} full movie India official`,
  );
  actions.append(
    externalLink("Google discovery only ↗", google.href, "discovery"),
  );
  return element;
}
function renderCatalog() {
  if (player.open) {
    deferredRender = true;
    return;
  }
  const merged = mergeMovies(movies, live);
  const selected = provider.value;
  const names = [
    ...new Set(
      [
        "YouTube",
        "JioHotstar",
        "Amazon MX Player",
        ...merged.flatMap((movie) =>
          movie.options.map((option) => option.provider),
        ),
        selected,
      ].filter(Boolean),
    ),
  ].sort();
  provider.replaceChildren(
    new Option("All providers", ""),
    ...names.map((name) => new Option(name, name)),
  );
  provider.value = selected;
  for (const chip of document.querySelectorAll("[data-provider]"))
    chip.setAttribute(
      "aria-pressed",
      String(chip.dataset.provider === selected),
    );
  const matches = merged.filter((movie) =>
    matchesMovie(movie, search.value, provider.value),
  );
  $("movie-list").replaceChildren(...matches.map(card));
  $("results-status").textContent =
    matches.length +
    (matches.length === 1 ? " confirmed free title" : " confirmed free titles");
  $("empty").hidden = matches.length > 0;
  $("empty").textContent =
    "No confirmed free option in the catalog or pages checked. Try another title/provider, or load more live results.";
  const unavailable = unavailableMovies.filter(
    (movie) =>
      search.value.trim() &&
      normalize(`${movie.title} ${movie.year}`).includes(
        normalize(search.value),
      ),
  );
  $("withdrawn").textContent = unavailable
    .map((movie) => `${movie.title} (${movie.year}): ${movie.reason}`)
    .join(" ");
  $("withdrawn").hidden = !unavailable.length;
  $("google").hidden = !search.value.trim();
  if (search.value.trim()) {
    const url = new URL("https://www.google.com/search");
    url.searchParams.set(
      "q",
      search.value.trim() + " full movie free India official",
    );
    $("google").href = url.href;
  }
}
player.addEventListener("close", () => {
  if (deferredRender) {
    deferredRender = false;
    const id =
      document.activeElement?.closest("[data-movie-id]")?.dataset.movieId;
    renderCatalog();
    if (id)
      [...document.querySelectorAll("[data-movie-id]")]
        .find((item) => item.dataset.movieId === id)
        ?.querySelector("button")
        ?.focus({ preventScroll: true });
  }
});
function connectionUi() {
  $("disconnect").hidden = !token;
  $("storage-note").textContent = storageAvailable
    ? "Stored only in this tab’s session; sent only to TMDB."
    : "Session storage is blocked. The token stays in memory until refresh.";
}
function resetLive() {
  request?.abort();
  clearTimeout(searchTimer);
  live = [];
  livePage = 0;
  liveHasMore = false;
  failedPages.clear();
  retryPage = null;
  partialPage = null;
  busy = false;
  $("more").hidden = true;
  $("retry-live").hidden = true;
  $("movie-list").removeAttribute("aria-busy");
  renderCatalog();
}
async function renderLive(page = 1) {
  request?.abort();
  $("more").hidden = true;
  $("retry-live").hidden = true;
  connectionUi();
  if (!client) {
    $("live-status").textContent =
      "Live listings are not connected. Starter films work without API setup. Connect a TMDB token for additional India listings.";
    return;
  }
  const controller = new AbortController();
  request = controller;
  const selected = provider.value;
  const query = search.value;
  busy = true;
  $("movie-list").setAttribute("aria-busy", "true");
  $("live-status").textContent =
    "Checking full-film free and ad-supported offers in India…";
  try {
    const result = await client.page({
      query,
      provider: selected,
      page,
      signal: controller.signal,
    });
    if (controller.signal.aborted) return;
    live = mergeMovies(live, result.movies);
    if (page >= livePage) liveHasMore = result.hasMore;
    livePage = Math.max(livePage, page);
    if (retryPage === page) retryPage = null;
    if (result.unavailable) failedPages.add(page);
    else failedPages.delete(page);
    partialPage = failedPages.size ? Math.min(...failedPages) : null;
    renderCatalog();
    const count = live.filter((movie) =>
      matchesMovie(movie, query, selected),
    ).length;
    $("live-status").textContent =
      `${count} confirmed live ${count === 1 ? "title" : "titles"} loaded. ${result.unconfirmed ? `${result.unconfirmed} checked titles had no confirmed free India offer. ` : ""}${failedPages.size ? `Availability checks on ${failedPages.size} page(s) are temporarily unavailable. Retry unavailable checks. ` : ""}${liveHasMore ? "Load more to check the next page." : "All returned pages checked."}`;
    $("more").textContent = retryPage ? "Retry live listings" : "Load more";
    $("more").hidden = !retryPage && !liveHasMore;
    $("retry-live").hidden = !partialPage;
  } catch (error) {
    if (controller.signal.aborted) return;
    $("live-status").textContent =
      error.name === "TimeoutError"
        ? "TMDB timed out. Starter films and previously loaded results are still available. Retry this page."
        : /token|rate limit|TMDB/.test(error.message)
          ? error.message
          : "Live listings are temporarily unavailable. Check your network and retry. Starter films remain available.";
    retryPage = page;
    $("more").textContent = "Retry live listings";
    $("more").hidden = false;
  } finally {
    if (!controller.signal.aborted) {
      busy = false;
      $("movie-list").removeAttribute("aria-busy");
    }
  }
}
search.addEventListener("input", () => {
  resetLive();
  if (client) {
    $("live-status").textContent = "Waiting to search live India listings…";
    searchTimer = setTimeout(() => renderLive(), 350);
  } else renderLive();
});
provider.addEventListener("change", () => {
  resetLive();
  renderLive();
});
$("connect").addEventListener("submit", (event) => {
  event.preventDefault();
  token = $("token").value.trim();
  if (!token) return;
  try {
    sessionStorage.setItem(sessionKey, token);
  } catch {
    storageAvailable = false;
  }
  $("token").value = "";
  client = new TmdbClient(token);
  resetLive();
  renderLive();
});
$("disconnect").addEventListener("click", () => {
  token = "";
  client = null;
  try {
    sessionStorage.removeItem(sessionKey);
  } catch {
    /* Memory state is cleared too. */
  }
  resetLive();
  renderLive();
});
$("more").addEventListener("click", () => {
  if (!busy) renderLive(retryPage || livePage + 1);
});
$("retry-live").addEventListener("click", () => {
  if (!busy && partialPage) {
    client.cache.clear();
    renderLive(partialPage);
  }
});
for (const chip of document.querySelectorAll("[data-provider]")) {
  chip.addEventListener("click", () => {
    provider.value = chip.dataset.provider;
    provider.dispatchEvent(new Event("change"));
  });
}
renderCatalog();
renderLive();
