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
export function freeOptions(options = []) {
  return options.filter(
    (option) =>
      ["free", "ads"].includes(option.type) &&
      option.region === "IN" &&
      option.fullFilm === true &&
      safeUrl(option.url),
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
  const names = (item) => [item.title, ...(item.aliases || [])].map(normalize);
  return (
    !!a.year &&
    String(a.year) === String(b.year) &&
    names(a).some((name) => names(b).includes(name))
  );
}
export function mergeMovies(...collections) {
  const merged = [];
  for (const film of collections.flat()) {
    const options = freeOptions(film.options);
    if (!options.length) continue;
    let existing = merged.find((item) => sameMovie(item, film));
    if (!existing) {
      existing = { ...film, options: [] };
      merged.push(existing);
    }
    if (!existing.tmdbId && film.tmdbId) existing.tmdbId = film.tmdbId;
    if (!existing.image && film.image) {
      existing.image = film.image;
      existing.poster = film.poster;
    }
    for (const option of options) {
      const canonical = { ...option, provider: providerName(option.provider) };
      const index = existing.options.findIndex(
        (item) => providerName(item.provider) === canonical.provider,
      );
      // Prefer a curated official deep link or embed over an aggregator link.
      if (index < 0) existing.options.push(canonical);
      else if (
        existing.options[index].linkKind === "listing" &&
        canonical.linkKind !== "listing"
      )
        existing.options[index] = canonical;
    }
  }
  return merged;
}
export function matchesMovie(movie, query, provider = "") {
  const { title, year } = parseSearch(query);
  return (
    (!year || String(movie.year) === year) &&
    (!title ||
      normalize(
        [
          movie.title,
          ...(movie.aliases || []),
          movie.language,
          ...movie.options.map((option) => option.publisher),
        ].join(" "),
      ).includes(normalize(title))) &&
    (!provider ||
      movie.options.some(
        (option) => providerName(option.provider) === providerName(provider),
      ))
  );
}
export function fromTmdb(movie, data) {
  const india = data.results?.IN;
  const url = safeUrl(india?.link, ["www.themoviedb.org", "themoviedb.org"]);
  if (!url || movie.adult || movie.video) return null;
  const options = ["free", "ads"].flatMap((type) =>
    (india?.[type] || []).map((source) => ({
      provider: providerName(source.provider_name),
      providerId: source.provider_id,
      type,
      region: "IN",
      fullFilm: true,
      url,
      linkKind: "listing",
      evidenceUrl: url,
      checkedAt: new Date().toISOString().slice(0, 10),
    })),
  );
  if (!options.length) return null;
  return {
    id: `tmdb-${movie.id}`,
    tmdbId: movie.id,
    title: movie.title,
    aliases: movie.original_title ? [movie.original_title] : [],
    year: movie.release_date?.slice(0, 4),
    poster: true,
    image: /^\/[\w.-]+$/.test(movie.poster_path || "")
      ? "https://image.tmdb.org/t/p/w342" + movie.poster_path
      : null,
    options,
  };
}
