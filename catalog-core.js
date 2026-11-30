export const normalize = (value) =>
  String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export function providerName(value) {
  const name = normalize(value);
  if (["mx player", "amazon mx player"].includes(name))
    return "Amazon MX Player";
  if (["hotstar", "jiocinema", "jiohotstar"].includes(name))
    return "JioHotstar";
  return value;
}
export function safeUrl(value, allowedHosts) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      (!allowedHosts || allowedHosts.includes(url.hostname))
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export function freeOptions(options = [], region = "IN", now = Date.now()) {
  return options.filter(
    (option) =>
      ["free", "ads"].includes(option.type) &&
      /^[A-Z]{2}$/.test(option.region || "") &&
      (!region || option.region === region) &&
      option.fullFilm === true &&
      safeUrl(option.url) &&
      (!option.validUntil || Date.parse(option.validUntil) > now),
  );
}
export function parseSearch(value) {
  const match = value.trim().match(/^(.*?)\s+\(?(19\d{2}|20\d{2})\)?$/);
  return match
    ? { title: match[1].trim(), year: match[2] }
    : { title: value.trim(), year: "" };
}
function sameMovie(a, b) {
  if (a.tmdbId && b.tmdbId) return a.tmdbId === b.tmdbId;
  return (
    !!a.year &&
    String(a.year) === String(b.year) &&
    [a.title, a.originalTitle, ...(a.aliases || [])]
      .filter(Boolean)
      .map(normalize)
      .some((name) =>
        [b.title, b.originalTitle, ...(b.aliases || [])]
          .filter(Boolean)
          .map(normalize)
          .includes(name),
      )
  );
}
export function optionKey(option) {
  // A provider can offer several verified audio editions or uploads, and several viewing countries.
  return [
    providerName(option.provider),
    option.region,
    option.youtubeId || "",
    option.audioLanguage || "",
    option.edition || "",
  ].join("|");
}
export function mergeMovies(...collections) {
  const merged = [];
  const byId = new Map();
  const byName = new Map();
  for (const film of collections.flat()) {
    const options = freeOptions(film.options, null);
    if (!options.length) continue;
    let existing = film.tmdbId ? byId.get(film.tmdbId) : null;
    if (!existing)
      for (const title of [
        film.title,
        film.originalTitle,
        ...(film.aliases || []),
      ].filter(Boolean)) {
        existing = (
          byName.get(String(film.year) + "|" + normalize(title)) || []
        ).find((item) => sameMovie(item, film));
        if (existing) break;
      }
    if (!existing) {
      existing = { ...film, options: [] };
      merged.push(existing);
    }
    for (const key of [
      "tmdbId",
      "originalLanguage",
      "originalTitle",
      "productionCountries",
      "runtimeMinutes",
      "rating",
      "ratingVotes",
    ])
      if (!existing[key] && film[key]) existing[key] = film[key];
    if (existing.tmdbId) byId.set(existing.tmdbId, existing);
    for (const title of [
      existing.title,
      existing.originalTitle,
      ...(existing.aliases || []),
      ...(film.aliases || []),
    ].filter(Boolean)) {
      const key = String(existing.year) + "|" + normalize(title);
      const entries = byName.get(key) || [];
      if (!entries.includes(existing)) entries.push(existing);
      byName.set(key, entries);
    }
    existing.aliases = [
      ...new Set([...(existing.aliases || []), ...(film.aliases || [])]),
    ];
    if (!existing.image && film.image) {
      existing.image = film.image;
      existing.poster = film.poster;
    }
    for (const option of options) {
      const canonical = { ...option, provider: providerName(option.provider) };
      const index = existing.options.findIndex(
        (item) => optionKey(item) === optionKey(canonical),
      );
      if (index < 0) existing.options.push(canonical);
      else if (
        existing.options[index].linkKind === "listing" &&
        canonical.linkKind !== "listing"
      )
        existing.options[index] = canonical;
      else if (
        Date.parse(canonical.checkedAt) >
        Date.parse(existing.options[index].checkedAt)
      )
        existing.options[index] = { ...existing.options[index], ...canonical };
    }
  }
  return merged;
}
export function matchesMovie(movie, query, provider = "", filters = {}) {
  const { title, year } = parseSearch(query);
  const region = filters.region || "IN";
  return (
    (!year || String(movie.year) === year) &&
    (!title ||
      normalize(
        [
          movie.title,
          movie.originalTitle,
          ...(movie.aliases || []),
          movie.language,
          ...movie.options.map((option) => option.publisher),
        ].join(" "),
      ).includes(normalize(title))) &&
    freeOptions(movie.options, region).some(
      (option) =>
        !provider || providerName(option.provider) === providerName(provider),
    ) &&
    (!filters.originalLanguage ||
      movie.originalLanguage === filters.originalLanguage) &&
    (!filters.productionCountry ||
      (movie.productionCountries || []).includes(filters.productionCountry))
  );
}
export function catalogStats(films) {
  const unique = mergeMovies(films);
  return {
    uniqueFilms: unique.length,
    availableInIndia: unique.filter(
      (movie) => freeOptions(movie.options, "IN").length,
    ).length,
    embeddableInIndia: unique.filter((movie) =>
      freeOptions(movie.options, "IN").some(
        (option) => option.youtubeId && option.embed === true,
      ),
    ).length,
  };
}
export function fromTmdb(movie, data, region = "IN") {
  const availability = data.results?.[region];
  const url = safeUrl(availability?.link, [
    "www.themoviedb.org",
    "themoviedb.org",
  ]);
  if (!url || movie.adult || movie.video) return null;
  const options = ["free", "ads"].flatMap((type) =>
    (availability?.[type] || []).map((source) => ({
      provider: providerName(source.provider_name),
      providerId: source.provider_id,
      type,
      region,
      fullFilm: true,
      url,
      linkKind: "listing",
      evidenceUrl: url,
      source: "tmdb",
      checkedAt: new Date().toISOString().slice(0, 10),
      validUntil: new Date(Date.now() + 30 * 86400000).toISOString(),
    })),
  );
  if (!options.length) return null;
  return {
    id: `tmdb-${movie.id}`,
    tmdbId: movie.id,
    title: movie.title,
    originalTitle: movie.original_title,
    aliases: movie.original_title ? [movie.original_title] : [],
    year: movie.release_date?.slice(0, 4),
    originalLanguage: movie.original_language || null,
    productionCountries: Array.isArray(movie.production_countries)
      ? movie.production_countries.map((country) => country.iso_3166_1)
      : null,
    runtimeMinutes: movie.runtime || null,
    poster: true,
    image: /^\/[\w.-]+$/.test(movie.poster_path || "")
      ? "https://image.tmdb.org/t/p/w342" + movie.poster_path
      : null,
    options,
  };
}
