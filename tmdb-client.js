import { fromTmdb, parseSearch, providerName } from "./catalog-core.js";
export class TmdbClient {
  constructor(token, fetcher = fetch) {
    this.token = token;
    this.fetcher = fetcher;
    this.cache = new Map();
  }
  async request(path, params = {}, signal) {
    const url = new URL("https://api.themoviedb.org/3" + path);
    url.search = new URLSearchParams(params).toString();
    const cached = this.cache.get(url.href);
    if (cached && Date.now() - cached.at < 300000) return cached.data;
    const response = await this.fetcher.call(globalThis, url, {
      headers: { Authorization: "Bearer " + this.token },
      signal: AbortSignal.any([
        signal || new AbortController().signal,
        AbortSignal.timeout(12000),
      ]),
    });
    if (response.status === 401 || response.status === 403)
      throw new Error(
        "TMDB rejected the token. Check your API Read Access Token and reconnect.",
      );
    if (response.status === 429)
      throw new Error("TMDB rate limit reached. Wait a moment, then retry.");
    if (!response.ok)
      throw new Error(
        "TMDB is temporarily unavailable. Retry when your connection returns.",
      );
    const data = await response.json();
    if (this.cache.size >= 256)
      this.cache.delete(this.cache.keys().next().value);
    this.cache.set(url.href, { at: Date.now(), data });
    return data;
  }
  async page({
    query = "",
    provider = "",
    page = 1,
    signal,
    region = "IN",
    originalLanguage = "",
    productionCountry = "",
  }) {
    const search = parseSearch(query);
    const params = { page, include_adult: false, language: "en-IN" };
    let path = "/search/movie";
    if (search.title) {
      params.query = search.title;
      params.region = region;
      if (search.year) params.year = search.year;
    } else {
      path = "/discover/movie";
      Object.assign(params, {
        watch_region: region,
        with_watch_monetization_types: "free|ads",
        include_video: false,
        sort_by: "popularity.desc",
      });
      if (search.year) params.primary_release_year = search.year;
      if (originalLanguage) params.with_original_language = originalLanguage;
      if (provider) {
        const registry = await this.request(
          "/watch/providers/movie",
          { watch_region: region },
          signal,
        );
        const ids = registry.results
          .filter(
            (item) =>
              providerName(item.provider_name) === providerName(provider),
          )
          .map((item) => item.provider_id);
        if (ids.length) params.with_watch_providers = ids.join("|");
      }
    }
    const data = await this.request(path, params, signal);
    if (!Array.isArray(data.results))
      throw new Error("TMDB returned an unexpected response. Please retry.");
    const movies = [];
    let unavailable = 0;
    let unconfirmed = 0;
    for (let index = 0; index < data.results.length; index += 4) {
      if (signal?.aborted) throw signal.reason;
      const batch = await Promise.allSettled(
        data.results.slice(index, index + 4).map(async (film) => {
          if (film.adult || film.video) return null;
          const detail =
            productionCountry || (originalLanguage && !film.original_language)
              ? await this.request(`/movie/${film.id}`, {}, signal)
              : {};
          return fromTmdb(
            { ...film, ...detail },
            await this.request(`/movie/${film.id}/watch/providers`, {}, signal),
            region,
          );
        }),
      );
      for (const result of batch) {
        if (result.status === "fulfilled") {
          if (result.value) movies.push(result.value);
          else unconfirmed++;
        } else if (/token|rate limit/.test(result.reason.message))
          throw result.reason;
        else unavailable++;
      }
    }
    return {
      movies,
      unavailable,
      unconfirmed,
      hasMore: page < Math.min(data.total_pages || 1, 500),
    };
  }
}
