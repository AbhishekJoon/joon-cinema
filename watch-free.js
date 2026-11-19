import { defaultRegions, countryLabel, languageLabel } from "./regions.js";
import { requireProfile, signOut } from "./session.js";
import { movies, unavailableMovies } from "./movie-sources.js";
import {
  matchesMovie,
  mergeMovies,
  normalize,
  providerName,
  safeUrl,
  freeOptions,
  catalogStats,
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
search.value = (new URLSearchParams(location.search).get("movie") || "").slice(
  0,
  200,
);
const provider = $("provider");
const player = $("player");
const viewingCountry = $("viewing-country");
const originalLanguage = $("original-language");
const productionCountry = $("production-country");
const sortBy = $("sort-by");
let savedFilms = [];
let supportedRegions = defaultRegions;
let visibleCount = 24;
const getCatalog = () => mergeMovies(movies, savedFilms, live);
const activeFilters = () => ({
  region: viewingCountry.value,
  originalLanguage: originalLanguage.value,
  productionCountry: productionCountry.value,
});
const play = createPlayer(player, $("player-status"), $("playback"));
$("featured-play").addEventListener("click", (event) => {
  const film = getCatalog().find(
    (movie) => movie.title === "Sintel" && String(movie.year) === "2010",
  );
  const option =
    film &&
    freeOptions(film.options, viewingCountry.value).find(
      (option) => option.youtubeId && option.embed === true,
    );
  if (option) play(film, option, event.currentTarget);
});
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
    movie.originalLanguage
      ? languageLabel(movie.originalLanguage)
      : movie.language,
    movie.productionCountries?.map(countryLabel).join(" / "),
    movie.runtime ||
      (movie.runtimeMinutes ? movie.runtimeMinutes + " min" : null),
    movie.rating
      ? "TMDB " + movie.rating.toFixed(1) + " (" + movie.ratingVotes + " votes)"
      : null,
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
    ? freeOptions(movie.options, viewingCountry.value).filter(
        (option) => providerName(option.provider) === provider.value,
      )
    : freeOptions(movie.options, viewingCountry.value);
  for (const option of options) {
    const row = document.createElement("div");
    row.className = "viewing-option";
    if (option.youtubeId && option.embed === true)
      row.classList.add("has-play");
    const label = document.createElement("p");
    label.textContent = `${option.provider} · ${option.type === "ads" ? "Free with ads" : "Free"}${option.publisher ? " · " + option.publisher : ""}`;
    const editionLabel = [
      option.audioLanguage
        ? languageLabel(option.audioLanguage) +
          (option.dubbed ? " dub" : " audio")
        : null,
      option.edition,
    ]
      .filter(Boolean)
      .join(" / ");
    if (editionLabel) label.textContent += " \u00b7 " + editionLabel;
    row.append(label);
    if (option.youtubeId && option.embed === true) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "action";
      button.textContent = "Play";
      button.setAttribute(
        "aria-label",
        "Play " +
          movie.title +
          " on YouTube" +
          (option.dubbed && editionLabel ? " - " + editionLabel : ""),
      );
      button.addEventListener("click", () => play(movie, option, button));
      row.append(button);
    }
    const labelText = option.youtubeId
      ? "Official YouTube upload ↗"
      : option.linkKind === "provider"
        ? `Open on ${option.provider} ↗`
        : `Where to Watch: ${option.provider} ↗`;
    const link = externalLink(
      (option.youtubeId ? "YouTube" : labelText) + " (new tab)",
      option.url,
      "secondary",
    );
    if (option.youtubeId)
      link.setAttribute("aria-label", "Official YouTube upload (new tab)");
    row.append(link);
    if (option.youtubeId && option.embed === false) {
      const note = document.createElement("p");
      note.className = "availability-note";
      note.textContent =
        "Uploader has disabled embedding. Watch on the official channel.";
      row.append(note);
    }
    const checked = document.createElement("small");
    checked.textContent = `${option.linkKind === "listing" ? "Viewing-options page · " : ""}${countryLabel(option.region)} offer checked ${option.checkedAt}. Availability may change.${option.uploadedAt ? " YouTube upload: " + option.uploadedAt.slice(0, 10) + "." : ""}`;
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
    `${movie.title} ${movie.year} full movie ${countryLabel(viewingCountry.value)} official`,
  );
  actions.append(
    externalLink("Google discovery only ↗", google.href, "discovery"),
  );
  return element;
}
function fillSelect(select, values, label, defaultLabel) {
  const selected = select.value;
  select.replaceChildren(
    ...(defaultLabel ? [new Option(defaultLabel, "")] : []),
    ...values.map((value) => new Option(label(value), value)),
  );
  select.value = selected;
}
function renderCatalog() {
  if (player.open) {
    deferredRender = true;
    return;
  }
  const merged = getCatalog();
  const names = [
    ...new Set(
      [
        "YouTube",
        "JioHotstar",
        "Amazon MX Player",
        ...merged.flatMap((movie) =>
          movie.options.map((option) => option.provider),
        ),
        provider.value,
      ].filter(Boolean),
    ),
  ].sort();
  fillSelect(provider, names, (value) => value, "All providers");
  fillSelect(
    originalLanguage,
    [
      ...new Set([
        "en",
        "hi",
        "te",
        "ko",
        "ja",
        "fr",
        "de",
        "es",
        "it",
        "ru",
        "zxx",
        ...merged.map((movie) => movie.originalLanguage).filter(Boolean),
      ]),
    ].sort((a, b) => languageLabel(a).localeCompare(languageLabel(b))),
    languageLabel,
    "All original languages",
  );
  fillSelect(
    productionCountry,
    [
      ...new Set([
        "IN",
        "US",
        "KR",
        "JP",
        "FR",
        "DE",
        "GB",
        "IT",
        "ES",
        "NL",
        "SU",
        ...merged.flatMap((movie) => movie.productionCountries || []),
      ]),
    ].sort((a, b) => countryLabel(a).localeCompare(countryLabel(b))),
    countryLabel,
    "All production countries",
  );
  for (const chip of document.querySelectorAll("[data-provider]"))
    chip.setAttribute(
      "aria-pressed",
      String(chip.dataset.provider === provider.value),
    );
  const matches = merged.filter((movie) =>
    matchesMovie(movie, search.value, provider.value, activeFilters()),
  );
  const newest = (film) =>
    Math.max(
      0,
      ...freeOptions(film.options, viewingCountry.value).map(
        (option) => Date.parse(option.uploadedAt) || 0,
      ),
    );
  if (sortBy.value === "recent")
    matches.sort(
      (a, b) => newest(b) - newest(a) || (b.rating || 0) - (a.rating || 0),
    );
  else if (sortBy.value === "rating")
    matches.sort(
      (a, b) => (b.rating || 0) - (a.rating || 0) || newest(b) - newest(a),
    );
  else if (sortBy.value === "title")
    matches.sort((a, b) => a.title.localeCompare(b.title));
  $("movie-list").replaceChildren(...matches.slice(0, visibleCount).map(card));
  $("results-status").textContent =
    matches.length +
    " confirmed free " +
    (matches.length === 1 ? "title" : "titles") +
    " \u00b7 " +
    Math.min(visibleCount, matches.length) +
    " shown";
  $("catalog-more").hidden = matches.length <= visibleCount;
  $("catalog-more").textContent =
    "Show more saved movies (" +
    Math.max(0, matches.length - visibleCount) +
    " remaining)";
  $("empty").hidden = matches.length > 0;
  $("empty").textContent =
    "No confirmed free option matches these filters in " +
    countryLabel(viewingCountry.value) +
    ". Try another title, language, production country or provider.";
  const stats = catalogStats(merged);
  $("catalog-summary").textContent =
    stats.uniqueFilms +
    " unique films in the saved/loaded catalog \u00b7 " +
    stats.availableInIndia +
    " free in India \u00b7 " +
    stats.embeddableInIndia +
    " with in-app YouTube playback in India.";
  document.querySelector(".region").textContent =
    "Viewing in " + countryLabel(viewingCountry.value);
  const featured = merged.find(
    (movie) => movie.title === "Sintel" && String(movie.year) === "2010",
  );
  const available =
    featured &&
    freeOptions(featured.options, viewingCountry.value).some(
      (option) => option.youtubeId && option.embed === true,
    );
  $("featured-play").hidden = !available;
  document.querySelector(".featured-credit").textContent = available
    ? "Complete short film \u00b7 Official Blender upload \u00b7 Free to watch"
    : "No confirmed in-app offer for this featured film in " +
      countryLabel(viewingCountry.value) +
      ". Browse confirmed options below.";
  const unavailable = unavailableMovies.filter(
    (movie) =>
      viewingCountry.value === "IN" &&
      search.value.trim() &&
      normalize(movie.title + " " + movie.year).includes(
        normalize(search.value),
      ),
  );
  $("withdrawn").textContent = unavailable
    .map((movie) => movie.title + " (" + movie.year + "): " + movie.reason)
    .join(" ");
  $("withdrawn").hidden = !unavailable.length;
  $("google").hidden = !search.value.trim();
  if (search.value.trim()) {
    const url = new URL("https://www.google.com/search");
    url.searchParams.set(
      "q",
      search.value.trim() +
        " full movie free " +
        countryLabel(viewingCountry.value) +
        " official",
    );
    $("google").href = url.href;
  }
}
async function loadSavedCatalog() {
  try {
    const response = await fetch("data/catalog.json");
    if (!response.ok) throw new Error("snapshot unavailable");
    const data = await response.json();
    if (data.schemaVersion !== 1 || !Array.isArray(data.films))
      throw new Error("invalid snapshot");
    savedFilms = data.films.filter(
      (film) => film.title && Array.isArray(film.options),
    );
    const current = viewingCountry.value;
    supportedRegions = [
      ...new Set([
        ...defaultRegions,
        ...(data.viewingCountries || []).filter((code) =>
          /^[A-Z]{2}$/.test(code),
        ),
      ]),
    ];
    fillSelect(viewingCountry, supportedRegions, countryLabel);
    viewingCountry.value = current || "IN";
    $("snapshot-status").textContent =
      "The complete saved catalog is loaded. Search covers every saved film, including those beyond the displayed page.";
    renderCatalog();
  } catch {
    $("snapshot-status").textContent =
      "The saved catalog is temporarily unavailable. Starter films still work; retry the catalog load.";
    $("retry-catalog").hidden = false;
  }
  try {
    const response = await fetch("data/import-report.json");
    if (response.ok) {
      const report = await response.json();
      $("import-status").textContent =
        "Latest import: " +
        report.uniqueFilms +
        " unique films; " +
        report.importedUniqueFilms +
        " from API imports; target " +
        report.target +
        ". " +
        (report.missingCredentials?.length
          ? "Missing local importer credentials: " +
            report.missingCredentials.join(", ") +
            ". See README to run the import again."
          : "Status: " + report.status + ".");
    }
  } catch {
    $("import-status").textContent =
      "Run npm.cmd run catalog:import locally to refresh the catalog and its count report.";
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
  visibleCount = 24;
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
      "Live listings are not connected. The full saved catalog is searchable without API setup. Connect a TMDB token for additional live listings.";
    return;
  }
  const controller = new AbortController();
  request = controller;
  const selected = provider.value;
  const query = search.value;
  busy = true;
  $("movie-list").setAttribute("aria-busy", "true");
  $("live-status").textContent =
    "Checking full-film free and ad-supported offers in " +
    countryLabel(viewingCountry.value) +
    "...";
  try {
    const result = await client.page({
      query,
      provider: selected,
      page,
      signal: controller.signal,
      region: viewingCountry.value,
      originalLanguage: originalLanguage.value,
      productionCountry: productionCountry.value,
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
      matchesMovie(movie, query, selected, activeFilters()),
    ).length;
    $("live-status").textContent =
      `${count} confirmed live ${count === 1 ? "title" : "titles"} loaded. ${result.unconfirmed ? `${result.unconfirmed} checked titles had no confirmed free offer in ${countryLabel(viewingCountry.value)}. ` : ""}${failedPages.size ? `Availability checks on ${failedPages.size} page(s) are temporarily unavailable. Retry unavailable checks. ` : ""}${liveHasMore ? "Load more to check the next page." : "All returned pages checked."}`;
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
    $("live-status").textContent =
      "Waiting to search live listings in " +
      countryLabel(viewingCountry.value) +
      "...";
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
fillSelect(viewingCountry, defaultRegions, countryLabel);
viewingCountry.value = "IN";
for (const select of [viewingCountry, originalLanguage, productionCountry])
  select.addEventListener("change", () => {
    resetLive();
    renderLive();
  });
sortBy.addEventListener("change", () => {
  visibleCount = 24;
  renderCatalog();
});
$("catalog-more").addEventListener("click", () => {
  visibleCount += 24;
  renderCatalog();
});
$("retry-catalog").addEventListener("click", () => {
  $("retry-catalog").hidden = true;
  loadSavedCatalog();
});
renderCatalog();
renderLive();
loadSavedCatalog();
