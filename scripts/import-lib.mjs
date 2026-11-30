import {
  mergeMovies,
  fromTmdb,
  freeOptions,
  catalogStats,
  normalize,
  safeUrl,
} from "../catalog-core.js";
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export function durationSeconds(value = "") {
  const match = value.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/);
  return match
    ? Number(match[1] || 0) * 3600 +
        Number(match[2] || 0) * 60 +
        Number(match[3] || 0)
    : 0;
}
export function youtubeRegions(video, regions) {
  const restriction = video.contentDetails?.regionRestriction || {};
  return regions.filter(
    (code) =>
      !restriction.blocked?.includes(code) &&
      (!restriction.allowed || restriction.allowed.includes(code)),
  );
}
export function assessUpload(video, source, detail, override = {}) {
  const title = video.snippet?.title || "";
  if (video.snippet?.channelId !== source.channelId)
    return "Uploader is not the approved official channel";
  if (
    video.status?.privacyStatus !== "public" ||
    video.status?.uploadStatus !== "processed" ||
    video.snippet?.liveBroadcastContent !== "none"
  )
    return "Not a processed public full-film upload";
  if (
    /\b(trailer|teaser|clip|scene|making of|behind the scenes|interview|part\s*\d+|episode\s*\d+|rental|rent|subscription|trial)\b/i.test(
      title,
    )
  )
    return "Trailer, clip, partial upload or paid offer";
  const seconds = durationSeconds(video.contentDetails?.duration);
  if (!detail?.id || !detail.runtime || detail.video || detail.adult)
    return "Film identity and complete runtime need review";
  if (!source.fullFilmDeclaration && !override.fullFilmReviewed)
    return "No verified full-film declaration";
  // Reject short/incomplete editions; allow minute rounding and small differences in credited editions.
  if (
    seconds < detail.runtime * 60 - 30 ||
    seconds > detail.runtime * 60 + Math.max(300, detail.runtime * 6)
  )
    return "Upload runtime does not match the complete film; review the edition";
  if (seconds < 240 && !override.fullFilmReviewed)
    return "Short upload needs explicit full-film review";
  return null;
}
export function createApi({
  fetcher = fetch,
  wait = sleep,
  delayMs = 125,
} = {}) {
  return async function request(service, path, params = {}, credential) {
    const url = new URL(
      (service === "youtube"
        ? "https://www.googleapis.com/youtube/v3"
        : "https://api.themoviedb.org/3") + path,
    );
    url.search = new URLSearchParams(params).toString();
    if (service === "youtube") url.searchParams.set("key", credential);
    for (let attempt = 0; attempt < 3; attempt++) {
      let response;
      try {
        await wait(delayMs);
        response = await fetcher(url, {
          headers:
            service === "tmdb" ? { Authorization: "Bearer " + credential } : {},
          signal: AbortSignal.timeout(20000),
        });
      } catch {
        if (attempt < 2) {
          await wait(500 * 2 ** attempt);
          continue;
        }
        throw new Error(service + " network request failed or timed out");
      }
      if (response.status === 429 || response.status >= 500) {
        if (attempt < 2) {
          await wait(1000 * 2 ** attempt);
          continue;
        }
        throw new Error(
          service + " rate limit or service failure; rerun the import",
        );
      }
      if (response.status === 401 || response.status === 403)
        throw new Error(
          service +
            " credential rejected, quota exhausted, or API access disabled",
        );
      if (!response.ok)
        throw new Error(
          service + " source is unavailable (HTTP " + response.status + ")",
        );
      try {
        return await response.json();
      } catch {
        throw new Error(service + " returned invalid JSON");
      }
    }
  };
}
export async function paginate(load, { limit = 100 } = {}) {
  const items = [];
  let token;
  const seen = new Set();
  let pages = 0;
  do {
    const data = await load(token);
    pages++;
    items.push(...(data.items || []));
    token = data.nextPageToken;
    if (token && seen.has(token)) throw new Error("Repeated pagination token");
    if (token) seen.add(token);
  } while (token && pages < limit);
  return { items, pages, truncated: !!token };
}
export function candidateTitle(video) {
  const raw = video.snippet?.title || "";
  const year = raw.match(/\b(19\d{2}|20\d{2})\b/)?.[1];
  const bilingual = raw.match(/\/\s*([^()]+)\s*\(/)?.[1];
  const title = (bilingual || raw.split("|")[0])
    .replace(/\[(?:4k|hd|eng[^\]]*)\]/gi, "")
    .replace(
      /\b(?:full\s+(?:movie|film)|complete\s+(?:movie|film)|official|hindi dubbed|english dubbed)\b/gi,
      "",
    )
    .replace(/\(\s*(?:19|20)\d{2}\s*\).*/, "")
    .replace(/\b(?:19|20)\d{2}\b.*/, "")
    .replace(/[-:]+$/, "")
    .trim();
  return { title, year };
}
export async function runImport({
  curated = [],
  previous = [],
  config,
  overrides = {},
  credentials = {},
  fetcher = fetch,
  wait = sleep,
  logger = () => {},
  now = new Date(),
  delayMs = 125,
}) {
  const api = createApi({ fetcher, wait, delayMs });
  const date = now.toISOString().slice(0, 10);
  const expiry = new Date(now.getTime() + 30 * 86400000).toISOString();
  const report = {
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    target: config.target,
    viewingCountries: config.viewingCountries,
    priority:
      "Recent official YouTube uploads; higher TMDB ratings (not IMDb ratings)",
    minimumRating: config.minimumRating ?? 6.5,
    minimumVotes: config.minimumVotes ?? 100,
    missingCredentials: [],
    failures: [],
    pages: { tmdb: 0, youtubePlaylists: 0, youtubeItems: 0 },
    candidatesChecked: 0,
    acceptedUploads: 0,
    reviewCount: 0,
    limitReached: false,
  };
  // Curated sources are authoritative; an old snapshot must not resurrect edited/removed manual offers.
  previous = previous.map((film) => ({
    ...film,
    options: film.options.filter((option) => option.source !== "curated"),
  }));
  const priorFilms = mergeMovies(curated, previous);
  let films = mergeMovies(
    curated,
    credentials.tmdb || credentials.youtube ? [] : previous,
  );
  const checkedTmdbIds = new Set();
  const checkedYoutubeIds = new Set();
  const start = catalogStats(priorFilms).uniqueFilms;
  const review = [];
  const tmdbToken = credentials.tmdb;
  const youtubeKey = credentials.youtube;
  const fail = (source, error) =>
    report.failures.push({ source, message: error.message });
  const detailsCache = new Map();
  const details = async (id) => {
    if (!detailsCache.has(id))
      detailsCache.set(
        id,
        await api(
          "tmdb",
          `/movie/${id}`,
          { append_to_response: "watch/providers" },
          tmdbToken,
        ),
      );
    return detailsCache.get(id);
  };
  let regions = config.viewingCountries;
  let tmdbReady = !!tmdbToken;
  if (!tmdbToken) report.missingCredentials.push("TMDB_READ_ACCESS_TOKEN");
  else {
    try {
      const supported = await api(
        "tmdb",
        "/watch/providers/regions",
        {},
        tmdbToken,
      );
      const codes = new Set(
        (supported.results || []).map((item) => item.iso_3166_1),
      );
      regions = config.viewingCountries.filter((code) => codes.has(code));
      for (const code of config.viewingCountries)
        if (!codes.has(code))
          report.failures.push({
            source: "tmdb",
            message: "Unsupported viewing country: " + code,
          });
      report.supportedViewingCountries = [...codes].sort();
    } catch (error) {
      tmdbReady = false;
      fail("tmdb region check", error);
    }
  }
  if (!youtubeKey) report.missingCredentials.push("YOUTUBE_API_KEY");
  else {
    for (const sourceConfig of config.youtubeSources || []) {
      try {
        if (
          !safeUrl(sourceConfig.evidenceUrl) ||
          !sourceConfig.fullFilmDeclaration
        )
          throw new Error(
            "Official-source evidence and full-film declaration required",
          );
        const channelData = await api(
          "youtube",
          "/channels",
          {
            part: "id,snippet",
            forHandle: sourceConfig.handle.replace(/^@/, ""),
          },
          youtubeKey,
        );
        const channel = channelData.items?.[0];
        if (
          !channel ||
          (sourceConfig.channelId && channel.id !== sourceConfig.channelId)
        )
          throw new Error("Official channel identity did not match");
        const source = {
          ...sourceConfig,
          channelId: channel.id,
          publisher: channel.snippet.title,
        };
        const found = await paginate(
          (pageToken) =>
            api(
              "youtube",
              "/playlists",
              {
                part: "snippet",
                channelId: channel.id,
                maxResults: 50,
                ...(pageToken ? { pageToken } : {}),
              },
              youtubeKey,
            ),
          { limit: config.maxPlaylistPages },
        );
        report.pages.youtubePlaylists += found.pages;
        if (found.truncated) report.limitReached = true;
        const approved = found.items.filter(
          (playlist) =>
            playlist.snippet?.channelId === channel.id &&
            (source.playlistIds?.length
              ? source.playlistIds.includes(playlist.id)
              : new RegExp(
                  source.playlistTitlePattern || "full.*movie",
                  "i",
                ).test(playlist.snippet?.title || "")),
        );
        if (!approved.length)
          throw new Error(
            "No approved official full-film playlists found; add verified playlist IDs to catalog-sources.json",
          );
        const ids = new Set();
        for (const playlist of approved) {
          if (report.pages.youtubeItems >= config.maxPlaylistPages) {
            report.limitReached = true;
            break;
          }
          const result = await paginate(
            (pageToken) =>
              api(
                "youtube",
                "/playlistItems",
                {
                  part: "contentDetails",
                  playlistId: playlist.id,
                  maxResults: 50,
                  ...(pageToken ? { pageToken } : {}),
                },
                youtubeKey,
              ),
            { limit: config.maxPlaylistPages - report.pages.youtubeItems },
          );
          report.pages.youtubeItems += result.pages;
          if (result.truncated) report.limitReached = true;
          for (const item of result.items)
            if (item.contentDetails?.videoId)
              ids.add(item.contentDetails.videoId);
        }
        const videos = [];
        const allIds = [...ids];
        for (let offset = 0; offset < allIds.length; offset += 50) {
          const batch = await api(
            "youtube",
            "/videos",
            {
              part: "snippet,contentDetails,status",
              id: allIds.slice(offset, offset + 50).join(","),
            },
            youtubeKey,
          );
          const returned = new Set(
            (batch.items || []).map((video) => video.id),
          );
          for (const id of allIds.slice(offset, offset + 50))
            if (!returned.has(id)) checkedYoutubeIds.add(id);
          videos.push(...(batch.items || []));
        }
        videos.sort(
          (a, b) =>
            Date.parse(b.snippet.publishedAt) -
            Date.parse(a.snippet.publishedAt),
        );
        const sourceStart = report.acceptedUploads;
        const sourceAllowance = Math.max(
          1,
          Math.ceil(
            (config.target - curated.length) /
              Math.max(1, config.youtubeSources.length),
          ),
        );
        for (const video of videos) {
          if (report.acceptedUploads - sourceStart >= sourceAllowance) break;
          if (films.length >= config.target) break;
          report.candidatesChecked++;
          checkedYoutubeIds.add(video.id);
          const override = overrides[video.id] || {};
          let detail;
          try {
            if (!tmdbReady)
              throw new Error(
                "TMDB_READ_ACCESS_TOKEN is needed to resolve film identity, original language, production country and complete runtime",
              );
            if (override.tmdbId) detail = await details(override.tmdbId);
            else {
              const candidate = candidateTitle(video);
              if (!candidate.title)
                throw new Error("Canonical title/year need manual review");
              const matches = await api(
                "tmdb",
                "/search/movie",
                {
                  query: candidate.title,
                  include_adult: false,
                  ...(candidate.year ? { year: candidate.year } : {}),
                },
                tmdbToken,
              );
              const exact = (matches.results || []).filter(
                (movie) =>
                  [movie.title, movie.original_title].some(
                    (title) => normalize(title) === normalize(candidate.title),
                  ) &&
                  (!candidate.year ||
                    movie.release_date?.startsWith(candidate.year)),
              );
              if (exact.length !== 1)
                throw new Error(
                  "Ambiguous title/year; add a reviewed tmdbId mapping",
                );
              detail = await details(exact[0].id);
            }
            const reason = assessUpload(video, source, detail, override);
            if (reason) throw new Error(reason);
            if (
              !override.fullFilmReviewed &&
              ((detail.vote_average || 0) < report.minimumRating ||
                (detail.vote_count || 0) < report.minimumVotes)
            )
              throw new Error("Below configured TMDB rating/vote threshold");
            const allowed = youtubeRegions(video, regions);
            if (!allowed.length)
              throw new Error(
                "Not available in the configured viewing countries",
              );
            const audio =
              video.snippet.defaultAudioLanguage?.split("-")[0] ||
              (override.audioVerified ? override.audioLanguage : null);
            const options = allowed.map((region) => ({
              provider: "YouTube",
              type: "free",
              region,
              fullFilm: true,
              youtubeId: video.id,
              embed: video.status.embeddable === true,
              publisher: source.publisher,
              url: "https://www.youtube.com/watch?v=" + video.id,
              evidenceUrl: source.evidenceUrl,
              source: "youtube-api",
              channelId: source.channelId,
              sourceId: source.id,
              checkedAt: date,
              validUntil: expiry,
              uploadedAt: video.snippet.publishedAt,
              audioLanguage: audio,
              dubbed:
                audio && detail.original_language
                  ? audio !== detail.original_language
                  : null,
              edition: override.edition || "",
            }));
            films = films.map((old) => ({
              ...old,
              options: old.options.filter(
                (option) =>
                  option.source !== "youtube-api" ||
                  option.youtubeId !== video.id,
              ),
            }));
            films = mergeMovies(films, [
              {
                id: "tmdb-" + detail.id,
                tmdbId: detail.id,
                title: detail.title,
                year: detail.release_date?.slice(0, 4),
                originalTitle: detail.original_title,
                aliases: [detail.original_title].filter(Boolean),
                originalLanguage: detail.original_language,
                productionCountries:
                  detail.production_countries?.map(
                    (country) => country.iso_3166_1,
                  ) || [],
                runtimeMinutes: detail.runtime,
                rating: detail.vote_average,
                ratingVotes: detail.vote_count,
                image: "https://i.ytimg.com/vi/" + video.id + "/hqdefault.jpg",
                options,
              },
            ]);
            report.acceptedUploads++;
            // Attach every verified provider offer for this film, even when discovery later stops at the target.
            const regionalOffers = regions
              .map((region) =>
                fromTmdb(detail, detail["watch/providers"] || {}, region),
              )
              .filter(Boolean);
            films = mergeMovies(
              films,
              regionalOffers.map((film) => ({
                ...film,
                options: film.options.map((option) => ({
                  ...option,
                  checkedAt: date,
                  validUntil: expiry,
                })),
              })),
            );
          } catch (error) {
            review.push({
              source: source.id,
              videoId: video.id,
              title: video.snippet?.title,
              uploadedAt: video.snippet?.publishedAt,
              reason: error.message,
            });
          }
        }
        logger(
          `YouTube ${source.id}: ${videos.length} official playlist uploads examined; ${report.acceptedUploads} uploads accepted across sources`,
        );
      } catch (error) {
        fail("youtube " + sourceConfig.id, error);
      }
    }
  }
  if (tmdbReady) {
    try {
      const buckets = config.originalLanguageBuckets || [null];
      const queues = regions.flatMap((region) =>
        buckets.map((language) => ({ region, language, page: 1, done: false })),
      );
      while (
        queues.some((queue) => !queue.done) &&
        report.pages.tmdb < config.maxDiscoveryPages &&
        films.length < config.target
      ) {
        for (const queue of queues) {
          if (queue.done) continue;
          if (
            report.pages.tmdb >= config.maxDiscoveryPages ||
            films.length >= config.target
          )
            break;
          const params = {
            watch_region: queue.region,
            with_watch_monetization_types: "free|ads",
            include_adult: false,
            include_video: false,
            sort_by: "vote_average.desc",
            "vote_count.gte": report.minimumVotes,
            "vote_average.gte": report.minimumRating,
            page: queue.page,
          };
          if (queue.language) params.with_original_language = queue.language;
          const data = await api("tmdb", "/discover/movie", params, tmdbToken);
          report.pages.tmdb++;
          for (const movie of data.results || []) {
            if (films.length >= config.target) break;
            report.candidatesChecked++;
            try {
              const film = await details(movie.id);
              checkedTmdbIds.add(movie.id);
              const offers = [];
              for (const region of regions) {
                const option = fromTmdb(
                  film,
                  film["watch/providers"] || {},
                  region,
                );
                if (option) offers.push(option);
              }
              // Replace old imported offers for a refreshed identity; revoked offers do not survive a refresh.
              films = films.map((old) =>
                old.tmdbId === movie.id
                  ? {
                      ...old,
                      options: old.options.filter(
                        (option) =>
                          option.source !== "tmdb" ||
                          !regions.includes(option.region),
                      ),
                    }
                  : old,
              );
              if (offers.length)
                films = mergeMovies(
                  films,
                  offers.map((item) => ({
                    ...item,
                    rating: film.vote_average,
                    ratingVotes: film.vote_count,
                    options: item.options.map((option) => ({
                      ...option,
                      checkedAt: date,
                      validUntil: expiry,
                    })),
                  })),
                );
            } catch (error) {
              fail("tmdb movie " + movie.id, error);
            }
          }
          queue.done =
            queue.page >= Math.min(data.total_pages || 1, 500) ||
            !(data.results || []).length;
          queue.page++;
          logger(
            `TMDB: ${report.pages.tmdb} pages checked; ${films.length} unique confirmed films`,
          );
        }
      }
      report.limitReached ||=
        queues.some((queue) => !queue.done) &&
        report.pages.tmdb >= config.maxDiscoveryPages;
    } catch (error) {
      fail("tmdb", error);
    }
  }
  if (
    report.missingCredentials.length ||
    report.failures.length ||
    report.limitReached
  ) {
    const retained = previous.map((film) => ({
      ...film,
      options: film.options.filter(
        (option) =>
          !(option.source === "tmdb" && checkedTmdbIds.has(film.tmdbId)) &&
          !(
            option.source === "youtube-api" &&
            checkedYoutubeIds.has(option.youtubeId)
          ),
      ),
    }));
    films = mergeMovies(films, retained);
  }
  films = mergeMovies(films);
  report.importedUniqueFilms = films.filter((film) =>
    film.options.some((option) =>
      ["tmdb", "youtube-api"].includes(option.source),
    ),
  ).length;
  report.reviewCount = review.length;
  Object.assign(report, catalogStats(films));
  report.newUniqueFilms = Math.max(0, report.uniqueFilms - start);
  report.status =
    report.uniqueFilms >= config.target &&
    !report.missingCredentials.length &&
    !report.failures.length
      ? "complete"
      : "partial";
  report.languagesPresent = [
    ...new Set(films.map((film) => film.originalLanguage).filter(Boolean)),
  ].sort();
  report.unfilledLanguageBuckets = (
    config.originalLanguageBuckets || []
  ).filter((code) => code && !report.languagesPresent.includes(code));
  return {
    snapshot: {
      schemaVersion: 1,
      generatedAt: report.generatedAt,
      viewingCountries: report.supportedViewingCountries || regions,
      films,
    },
    report,
    review,
  };
}
