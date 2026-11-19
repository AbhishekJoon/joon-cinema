# Joon Cinema - searchable free-film catalog

Joon Cinema is an original film discovery site with an editorial homepage, real picks from the free-film catalog, email demo entry and a same-tab YouTube player. The app is static HTML, CSS and JavaScript with a small Node development server, no runtime dependencies and no production build step. The home, sign-in and catalog share the Joon Cinema wordmark and favicon.

The homepage uses `home.css`; shared branding is in `theme.css`, email entry in `account.css`, and the movie catalog in `watch-free.css`. The copied landing stylesheet and Bootstrap dependency have been removed. Homepage film picks preserve their title through email entry and open the matching catalog results.

## Run on Windows

Use Node.js 22+ (24 recommended), then run in PowerShell:

```powershell
cd D:\Self\Projects\Netflix-Clone
npm.cmd ci
npm.cmd run dev
```

Open **http://127.0.0.1:8000/**, choose **Sign In**, enter an email and press **Continue**. Keep the terminal open; Ctrl+C stops the server. To use another port:

```powershell
$env:PORT='8001'
npm.cmd run dev
```

`HOST` optionally changes the default `127.0.0.1` bind address. Do not open files with `file://`; the site uses JavaScript modules and a JSON catalog. Direct visits to `watch-free.html` go through sign-in if no demo profile exists. Current deployment and homepage work is on the `cloudflare-movies` review branch.

The email flow is a **portfolio demo**, not verified email authentication. It sends no email, asks for no password, and stores a profile only in this tab's session storage. Sign out clears the profile and optional TMDB browser token. A real account system would need a backend or authentication service.

## Actual catalog and coverage

The checked-in snapshot currently contains **9 unique films, 9 with recorded free/ad-supported India options, and 6 with embedding enabled for in-app YouTube playback**. That includes complete Blender short films and one newly checked European feature, **The Cranes Are Flying**. **0 films were imported through authenticated APIs** because neither `YOUTUBE_API_KEY` nor `TMDB_READ_ACCESS_TOKEN` was configured. The 1,000-film dataset used in tests is synthetic and is never shipped as real viewing inventory.

The importer targets roughly 1,000 unique films; this is a target, not a promise that 1,000 free films exist in a selected region at the configured rating threshold. Korean, Japanese, English, Hindi, French, German, Spanish, Italian, Russian and unrestricted-language discovery buckets support international coverage. Korean/Japanese/Hollywood imports still require a real keyed run. Language does not establish production country: an English-language film is not automatically American.

Availability depends on the approved publishers and TMDB/JustWatch coverage, changes over time, and may vary with region, device, sign-in, ads and provider policy. An embedding-enabled flag cannot guarantee playback on every device. The app never downloads or re-hosts provider videos, bypasses access controls, or treats Google search results as confirmed free sources.

## Search, filters and playback

- One search box searches **every saved film**, plus loaded live results, including movies beyond the first displayed page. Search by title, original title, alias or title/year, for example `Hera Pheri 1976`.
- Saved cards render in groups of 24; **Show more saved movies** reveals more cards without another API request. Optional live **Load more** fetches one additional API page on demand. There is no search limit to the first 24 cards.
- **Viewing country** determines confirmed availability and defaults to India. **Original language** and **Country of production** describe the film independently. Other supported viewing countries can be selected; changing country never assumes India offers work elsewhere. A country with no imported options shows an explicit empty state.
- Sort by TMDB film rating, recent YouTube upload date, or title. Recent upload dates are separate from film release years. These are **TMDB ratings, not IMDb ratings**. Unknown ratings are left unknown.
- TMDB ID, then canonical title/year and reviewed aliases, combine offers into one card. Remakes remain separate. Verified audio languages and dubbed editions remain separate viewing options; dubbing is not inferred from a poster or translated title.
- Only full films with `free` or `ads` offers appear. Complete short films are retained. Clips, trailers, partial uploads, trials, rentals, purchases and subscription-only offers do not qualify.
- **Play** opens an approved YouTube embed inside the same-tab dialog. Closing or Escape stops and destroys the player, removes the iframe, restores scroll and keyboard focus, and retains search, filters and the displayed card count. Standard YouTube controls provide seeking, volume and fullscreen.
- An official upload link remains available for region, network, sign-in or embed failures. Known disabled embeds have no Play button. Opening external provider links is clearly labeled **new tab**.
- Verified title-specific provider URLs take precedence. Otherwise the supplied TMDB/JustWatch **Where to Watch** page opens. No provider URLs or playback links are guessed. Google discovery links are explicitly labeled and never become offers.
- Failed snapshot loads retain starter films and expose a retry. Live source failures retain other results, with separate retry actions for failed pages/checks. Expired API offers are hidden.

## Repeatable API import

Credentials are needed **only to import or connect live listings**, not to run the saved catalog. Never paste API keys into a commit, README, source manifest, PR or chat.

1. Enable **YouTube Data API v3** in your Google Cloud project and create a locally usable API key restricted to that API. See [YouTube API setup](https://developers.google.com/youtube/v3/getting-started).
2. Request TMDB API access in account **Settings > API**, and use its **API Read Access Token**. See [TMDB getting started](https://developer.themoviedb.org/docs/getting-started).
3. Copy the example, then edit `.env.local` **on your computer**:

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

```dotenv
YOUTUBE_API_KEY=your_local_youtube_data_api_key
TMDB_READ_ACCESS_TOKEN=your_local_tmdb_read_access_token
```

`.env.local` and other `.env` files are ignored by Git (only the empty `.env.example` is tracked). Keys are read by the Node importer and are never written to the catalog, report or static site. Existing shell environment values take precedence over the env file. The public server allowlist does not serve credentials, manifests, tests or Git data.

Run the import and inspect its **actual** counts:

```powershell
npm.cmd run catalog:import -- --target 1000 --regions IN
npm.cmd run catalog:report
```

To verify several viewing countries on the same films:

```powershell
npm.cmd run catalog:import -- --target 1000 --regions IN,US,GB,JP,KR,FR,DE
```

Country codes are checked against TMDB's supported provider regions. Each country's offers are stored separately. More countries require more source checks and can reach the total target before India alone reaches that count. The report always distinguishes total unique films from India availability and India in-app playback.

The command atomically updates:

- `data/catalog.json`: public, versioned film metadata and confirmed regional viewing options, used by full-catalog search.
- `data/import-report.json`: actual unique/India/embed/API-import counts, accepted uploads, page counts, missing credentials, failures, unfilled language buckets and limit status.
- `.verification/catalog-review.json`: ignored local review queue for ambiguous titles, runtime mismatches, low ratings, unavailable regions and other rejected uploads.

An incomplete run exits **2** and records `status: partial`; this is expected with missing credentials, insufficient confirmed inventory, source limits or failures. Previously saved, unexpired offers are retained when a source is unavailable, but successfully refreshed/revoked offers are removed. A missing key is never counted as a successful import. To examine the report in PowerShell:

```powershell
Get-Content data/import-report.json
Get-Content .verification/catalog-review.json
```

### Import sources and priorities

`catalog-sources.json` is the repeatable source manifest. It includes approved Shemaroo Movies, Korean Film Archive and Mosfilm channels, official publisher evidence, playlist selection rules, viewing countries and international language buckets. [KOFA's site](https://eng.koreafilm.or.kr/main) links its Korean Classic Film channel; [Mosfilm's official channel announcement](https://mosfilm.ru/about/news/mosfilm-novyy-sayt-k-100-letiyu-kinostudii/) identifies its subtitle channel. Other publishers can be added after verifying ownership/permission. A channel name alone is not authorization.

The importer uses supported APIs, not scraped search results:

- YouTube `channels.list` resolves the approved handle and checks pinned channel identity when supplied. `playlists.list` and [`playlistItems.list`](https://developers.google.com/youtube/v3/docs/playlistItems/list) follow page tokens; owned approved playlists supply candidates. Set `playlistIds` on a source to use a reviewed subset of that channel's playlists.
- [`videos.list`](https://developers.google.com/youtube/v3/docs/videos/list) checks publisher, public/processed status, duration, regional restrictions, upload date, embedding status and verified audio metadata. The newest official uploads are considered first. Trailer/clip/part/episode/paid markers are rejected. Runtime must agree with the complete TMDB film; ambiguous or shortened editions go to review, not automatically into the catalog. Automated runtime/metadata checks are conservative screening, not a substitute for auditing publisher declarations and end credits.
- TMDB resolves film identity by exact title/year or a reviewed override. Default minimum **6.5/10 with 100 votes** prioritizes better-rated films; these thresholds can be changed in the manifest. Recent YouTube upload date does not imply a newly released film.
- [`discover/movie`](https://developer.themoviedb.org/reference/discover-movie) paginates free/ad-supported discoveries by viewing country and language bucket. Movie details supply original language and actual `production_countries`. Each film's region-specific `free`/`ads` provider data is checked; `flatrate`, `rent` and `buy` are discarded. All confirmed configured-region provider offers for an accepted film are merged.
- TMDB's JustWatch-powered data supplies a **Where to Watch page**, not direct streaming video or a guaranteed provider deep link. YouTube appearing as a paid TMDB store does not produce an in-app Play source.

Default bounds are 200 TMDB discovery pages and 100 YouTube playlist-item pages, with throttling, timeout and bounded transient retries. Per-source upload allowances keep one YouTube archive from taking every slot. Limits, quotas and authorization failures are reported. Rerun after resolving credentials/quota/source access; increase limits only as needed:

```powershell
npm.cmd run catalog:import -- --target 1000 --regions IN --max-pages 500 --max-playlist-pages 300
```

API-derived offers expire after **30 days** and are hidden when stale. Rerun the importer at least every 30 days, preferably more often for availability changes, and redeploy the refreshed snapshot. This static site has no scheduled background refresh. Review the YouTube/TMDB API terms and retention requirements for your deployment. Curated manual offers also need periodic rechecks.

### Add another film or source

For a small manually reviewed addition, use `movie-sources.js`: title, year, original language, production countries and one or more documented offers. Keep original film language separate from each offer's audio language. Example shape:

```js
{
  id: "verified-film-2020", title: "Verified Film", year: 2020,
  originalLanguage: "ja", productionCountries: ["JP"],
  options: [{
    provider: "YouTube", type: "free", region: "IN", fullFilm: true,
    publisher: "Verified official studio", youtubeId: "VIDEO_ID_11",
    embed: true, audioLanguage: "hi", dubbed: true,
    url: "https://www.youtube.com/watch?v=VIDEO_ID_11",
    evidenceUrl: "https://official-studio.example/authorized-upload",
    permission: "Documented official publisher-hosted upload",
    checkedAt: "YYYY-MM-DD"
  }]
}
```

This is a schema example, not a real viewing source. Verify a complete upload including end credits. For external providers omit `youtubeId`, use `linkKind: "provider"` for a verified official title URL or `linkKind: "listing"` for a verified title-specific Where to Watch URL. Use a verified `tmdbId` and aliases to merge alternate titles. Do not assign a provider homepage as a title link. Run the importer again to regenerate the snapshot/report, even if keys are not yet configured.

For bulk additions, add approved official channel/playlist evidence to `catalog-sources.json`. `catalog-overrides.json` maps an ambiguous YouTube video ID to a **manually verified** TMDB ID; for example `{ "VIDEO_ID_11": { "tmdbId": 123, "fullFilmReviewed": true, "audioVerified": true, "audioLanguage": "hi", "edition": "Hindi dub" } }`. Do not use overrides to waive missing footage or create permission. Ratings may be waived only for a deliberately reviewed complete-film exception.

Starter source review: original eight entries were checked on **16 November 2026**; [The Cranes Are Flying (1957), official Mosfilm full upload](https://www.youtube.com/watch?v=2rINnJat-5k), on **17 November 2026**. The earlier Koi... Mil Gaya card remains withdrawn because no free India offer is confirmed. Jaya Janaki Nayaka: Khoonkhar's official upload has embedding disabled and links out. Big Buck Bunny is the complete official Blender upload, with end credits retained: **(c) 2008 Blender Foundation / peach.blender.org**, [CC BY 3.0 / project license reference](https://peach.blender.org/about/). Provider films remain with their respective rights holders; embedding an official upload does not grant redistribution rights.

## Optional browser live listings

On the movie page, expand **Connect live listings** and enter your own TMDB Read Access Token. The password field is cleared immediately. The token is kept only in this tab's session storage (or memory if storage is blocked) and sent only to TMDB in the Authorization header. Disconnect or sign out clears it. A static browser cannot conceal a shared application credential: use a secured backend if you later need a shared public API integration. The importer avoids requiring visitors to supply credentials for saved films.

Live search uses `search/movie` with optional year, then verifies actual region-specific free/ads options. Discovery uses provider IDs and the selected viewing country/language. Production-country filters use actual movie details rather than assuming original language or viewing region is production country. Search waits 350ms, cancels stale requests and caches successful responses for five minutes. Failed checks are not cached as success. Coverage is limited to returned provider data; no-result and temporary-failure messages are separate.

TMDB's logo, required non-endorsement notice and **JustWatch** attribution remain in the footer.

## Validation

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run test:e2e
npm.cmd run test:live
```

No production build command exists for this static stack. Lint checks formatting, JavaScript syntax and curated provenance. Unit tests exercise a paginated 1,000-film mocked import, publisher/region/runtime filtering, dubs, deduplication, free/ads inclusion, paid-only exclusion, revoked offers, missing keys and bounded pagination. Browser tests cover full-catalog search beyond the displayed page, international filters, saved/live pagination, snapshot retry, sign-in/navigation, keyboard focus, player stop/close behavior and responsive layouts from 320 to 1440px.

Chrome must be installed (`npx playwright install chrome` if needed). Tests start their own server on **8011**, separate from the dev server on **8000**. Synthetic datasets, screenshots and traces remain in ignored test/verification output. `test:live` separately attempts actual official Sintel playback and the title-specific Sarfira JioHotstar page. A successful external page does not verify provider account entitlement or full playback. On 17 November 2026, real Chrome playback succeeded for official Sintel and The Cranes Are Flying uploads: the media clock advanced, and the new Mosfilm feature reported a complete 5,781.7-second video. Closing removed the iframe. The external Sarfira link rendered the correct JioHotstar title page. Authenticated API imports need a live check with local keys; physical India devices and all provider entitlements are not tested.

## Cloudflare deployment

The current site is deployed at **https://movies.abhishekjoon.com/** using Cloudflare Workers Static Assets. The Cloudflare project name is **streaming-and-social-media** (display name: Streaming and Social Media). The custom domain is attached to the existing abhishekjoon.com zone. The site retains its current email demo; Supabase authentication and account-synced Continue Watching are deferred.

No framework or production runtime dependencies are required. The site remains static HTML/CSS/JavaScript. Cloudflare serves the assets directly; the small worker.mjs fallback maps the root URL to index.html and serves missing paths through the asset binding. Origin referrers are retained for YouTube embeds. Worker logs/traces are enabled with sampling and query-string redaction.

Deployment settings live in cloudflare-deploy.json. To prepare the same public-file package locally:

```powershell
npm.cmd run deploy:package
```

This writes an ignored .cloudflare/site/ directory and a hash manifest. The package uses the development server's explicit public-file allowlist, including the custom brand asset. Add any new local public artwork to `publicFiles` in `scripts/server.mjs`. Unused assets from the original clone are excluded. Credentials, Git files, source/import manifests, README, tests, review output and node_modules are excluded. Temporary upload session/completion tokens also stay in the ignored .cloudflare folder.

For future terminal deployments, configure CLOUDFLARE_API_TOKEN privately in .env.local or your shell with access to this Worker and its DNS zone, then run:

```powershell
npm.cmd run deploy:cloudflare
```

The command packages the site, uploads changed assets, deploys the Worker and attaches the custom domain. It refuses to take a hostname already attached to another Worker. Initial deployment used the connected Cloudflare account; no account API token was copied into this repository. Never put a Cloudflare token in browser code or Git. Catalog API keys are still needed only for a bulk catalog import, not to browse the deployed snapshot.

After a catalog import, redeploy to publish the refreshed public JSON. YouTube embeds require HTTP(S) and an origin referrer; stripping every referrer can cause YouTube error 153. The custom homepage has no Bootstrap CDN dependency. A restrictive Content Security Policy must permit the existing YouTube frames/scripts/images and optional TMDB API requests.
