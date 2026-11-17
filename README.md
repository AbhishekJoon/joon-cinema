# Netflix Clone — Watch Free in India

The original Netflix landing page is retained. Its **Sign In** and email **Get-started** controls lead to the email sign-in screen, then the movie catalog. There is no separate Watch Free button on the landing page. The catalog shares the Netflix wordmark, black/red theme, featured-film hero, browse navigation, and profile menu, while retaining the searchable films and native player dialog. The stack remains static HTML/CSS/JavaScript, with no framework, backend, or build step.

## Run on Windows

Install Node.js 22+ (24 recommended). From this checkout in PowerShell:

```powershell
cd D:\Self\Projects\Netflix-Clone
npm.cmd ci
npm.cmd run dev
```

Open **http://127.0.0.1:8000/** and choose **Sign In**. Enter an email and press **Continue** to browse. Direct visits to **http://127.0.0.1:8000/watch-free.html** return to sign-in when no demo session is present. Keep the terminal open; Ctrl+C stops the server. If port 8000 is occupied, use `$env:PORT='8001'; npm.cmd run dev`. `HOST` optionally changes the default `127.0.0.1` bind address.

This checkout belongs in `D:\Self\Projects\Netflix-Clone`. If you clone this repository elsewhere, `cd` to that folder instead. You can also serve this static folder with `python -m http.server 8000` if Python is installed. Do not use `file://` because the catalog uses JavaScript modules.

## Email sign-in demo

The email form validates the address and saves a demo profile in this browser tab's sessionStorage. It does not send email, verify ownership, create a backend account, or sign in to Netflix. This is a portfolio navigation flow, not secure authentication or server-side access control. No password is requested. The sign-in page labels the demo clearly.

The homepage email forms carry a draft email to the sign-in page using session storage, never a query string. A saved demo profile survives refresh in that tab. The profile menu displays the email and offers **Sign out**, which clears the profile, email draft, and optional TMDB token before returning to the homepage. Blocked session storage displays an actionable error instead of pretending the viewer has signed in. Real verified email/OTP login would require an authentication service or backend.

## Search and viewing

- **One search box and one result grid** combine curated starters and optional live TMDB listings. Search a title, or a title followed by a year, such as `Hera Pheri 1976` or `Sintel (2010)`.
- The provider filter applies to both sources. Exact title/year matches (or TMDB IDs) merge into one movie with multiple viewing options. Remakes from different years stay separate. MX Player/Amazon MX Player and legacy Hotstar names are normalized.
- Only full-film **free** or **free with ads** offers for India enter results. Complete short films are included. Trials, rentals, purchases, subscription-only offers, clips, incomplete uploads, and trailers are excluded. Discovery never treats YouTube's paid store as a free upload.
- **Play** opens a supported official YouTube upload in the same-tab dialog. Escape or Close stops/destroys playback and removes its iframe, preserves search and filters, restores scroll, and returns keyboard focus to Play. Tab and Shift+Tab remain within the dialog.
- The official upload link remains visible when a video is blocked, requires sign-in, or cannot be embedded. If embedding is already known to be disabled, only the official upload link is offered.
- **Open on JioHotstar ↗ (new tab)** uses a checked, title-specific official URL. **Where to Watch: Amazon MX Player ↗ (new tab)** opens the checked viewing-options page when a direct official title URL has not been verified. Live results use the **TMDB-supplied Where to Watch URL**; TMDB does not provide playback URLs or full provider deep links. No guessed provider URLs are generated.
- **Google discovery only** is an optional web search, never a confirmed free offer or Play source.
- **Load more** checks one additional API result page at a time. Search waits 350 ms after typing; stale requests are cancelled. Each candidate's actual India `free`/`ads` offers are checked with up to four concurrent requests. Successful responses are cached for five minutes (up to 256 responses); authentication/network failures are not cached. A failed candidate does not discard the other results; **Retry unavailable checks** retries it. A whole-page failure offers **Retry live listings** and keeps existing results.
- Counts refer to loaded, confirmed options, not every film in India. A search with no confirmed option says so. Withdrawn starter titles can explain why an earlier listing disappeared.

## Optional live listings: TMDB + JustWatch

The eight curated starters work without a token. No shared token is bundled, checked into Git, or required to run the website.

1. Sign in to [TMDB](https://www.themoviedb.org/) and request API access under account **Settings → API**. Follow the applicable API terms. Copy the **API Read Access Token**, not an account password.
2. On Watch Free, expand **Connect live listings**, paste the token, and press **Connect**. It is sent as an `Authorization: Bearer` header only to `https://api.themoviedb.org`. The password input is immediately cleared.
3. The token is stored in this tab's `sessionStorage`, not in source code, URLs, or `localStorage`. If session storage is unavailable, it stays only in memory until refresh. **Disconnect** aborts requests and clears the saved token and live results. Do not paste someone else's token into a shared/public browser. This static client cannot conceal a token from the person operating that browser; a shared application credential would require a separately secured backend.

The browser uses supported TMDB endpoints:

- [`discover/movie`](https://developer.themoviedb.org/reference/discover-movie): `watch_region=IN`, `with_watch_monetization_types=free|ads`, optional provider IDs, and a requested page.
- `search/movie`: movie title, optional year, India region, and a requested page. Search results are candidates, **not** availability confirmations.
- [`movie/{id}/watch/providers`](https://developer.themoviedb.org/reference/movie-watch-providers): only `results.IN.free` and `results.IN.ads` are accepted. `flatrate`, `rent`, `buy`, and other countries do not qualify.
- `watch/providers/movie`: India provider IDs for selected provider discovery filters.

TMDB's provider data is powered by **JustWatch**. The approved TMDB logo, TMDB's required non-endorsement notice, and JustWatch attribution remain in the page footer. Missing credentials, rejected tokens, rate limits, network failures, empty free options, and partially unavailable sources have distinct messages.

There is no `.env` setup for this static client. `.env` files and verification output are ignored by Git. No configured TMDB token was available during development; live API behavior is tested with mocked responses.

## Curated sources and maintenance

`movie-sources.js` is the maintainable starter catalog. Each entry has title, year, language/runtime, optional artwork, and one or more documented viewing options. Do not add a URL just because its title says “full movie.” Confirm the uploader is the studio, authorized distributor, or filmmaker, the upload is the entire film, and the option is genuinely free in India. Do not download or re-host provider video.

Example official upload:

```js
{
  id: "your-film-2026",
  title: "Your Film",
  year: 2026,
  language: "Hindi",
  runtime: "2h",
  options: [{
    provider: "YouTube",
    type: "free", // or "ads"; never a free trial
    region: "IN",
    fullFilm: true,
    publisher: "Verified official distributor",
    youtubeId: "VIDEO_ID_11",
    embed: true, // false when the uploader disables embedding
    url: "https://www.youtube.com/watch?v=VIDEO_ID_11",
    evidenceUrl: "https://www.youtube.com/watch?v=VIDEO_ID_11",
    checkedAt: "YYYY-MM-DD"
  }]
}
```

For external providers, omit `youtubeId`, use `linkKind: "provider"` for a verified official title link, or `linkKind: "listing"` for a verified title-specific Where to Watch page. Include the source of the free/ads availability claim in `evidenceUrl`. Keep `checkedAt` honest. Use `tmdbId` when verified; otherwise title/year matching is used. Do not assign a bare provider homepage as a movie's viewing link.

Starter source review on **16 November 2026**:

| Film                                 | Source                                                                                      | Notes                                                                                                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phir Hera Pheri (2006)               | [Shemaroo Movies](https://www.youtube.com/watch?v=Us6pVG4NK8Q)                              | Official full feature; page metadata reports approximately 149 minutes.                                                                                               |
| Jaya Janaki Nayaka: Khoonkhar (2017) | [Pen Movies](https://www.youtube.com/watch?v=1lFk1LSsI_c)                                   | Official complete 124-minute upload; YouTube page reports embedding disabled, so link out.                                                                            |
| Hera Pheri (1976)                    | [Shemaroo Movies](https://www.youtube.com/watch?v=TBSjGjhFvnI)                              | Official full-feature upload; distinct from the 2000 film.                                                                                                            |
| Sprite Fright (2021)                 | [Blender Studio](https://www.youtube.com/watch?v=_cMxraX_5RE)                               | Complete short film.                                                                                                                                                  |
| Sintel (2010)                        | [Blender](https://www.youtube.com/watch?v=eRsGyueVLvQ)                                      | Complete 14:48 short film.                                                                                                                                            |
| Big Buck Bunny (2008)                | [Blender](https://www.youtube.com/watch?v=aqz-KE-bpKQ)                                      | Added official 4K edition, complete short film.                                                                                                                       |
| Shubh Mangal Zyada Saavdhan (2020)   | [India viewing options](https://www.justwatch.com/in/movie/shubh-mangal-zyada-saavdhan)     | Amazon MX Player free-with-ads listing; use its supplied Where to Watch page.                                                                                         |
| Sarfira (2024)                       | [India viewing options](https://www.justwatch.com/in/movie/untitled-soorarai-pottru-remake) | JioHotstar free-with-ads listing; [official title URL](https://www.hotstar.com/in/movies/sarfira/1271331643) resolves. Playback/login not implied by an HTTP success. |

The former Koi… Mil Gaya starter is excluded because its India listing now has **no confirmed free offer**. It appears only as an explanatory notice when searched, not as a free card. Provider metadata and official upload identity were checked; user-specific regional entitlement can still differ. Recheck all entries periodically. Coverage depends on curated sources and TMDB/JustWatch, and changes over time.

## Validation

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run test:e2e
```

Lint parses/formats the feature's HTML/CSS/JavaScript and checks starter provenance. Node tests exercise free-offer validation, title/year matching, provider merging, API filters, pagination, and authentication errors. Chrome tests mock API responses and YouTube control events to cover homepage navigation, search, provider filters, demand pagination, free/ads inclusion, paid-only exclusion, partial failures, retry, disabled embeds, storage restrictions, mobile layout, keyboard controls, focus/scroll restoration, and removal of the player iframe.

Chrome must be installed. If needed, use `npx playwright install chrome`. The browser suite starts and stops its own local server on **8011**; it is independent of your development server on **8000**. Reports/screenshots/traces are ignored in `test-results/`.

```powershell
npm.cmd run test:live
```

This separate network-dependent check attempts real official Sintel playback and opens the title-specific external JioHotstar page. It does not replace a physical India-device or logged-in provider check. `.verification/` stores the local evidence and is excluded from Git. On **17 November 2026**, real Chrome playback of the official **Sintel** upload succeeded inside the dialog: the YouTube player reported Playing and the media clock advanced. Closing removed the player iframe. The external **Sarfira** link opened its exact JioHotstar title URL and rendered **Sarfira - JioHotstar** with the movie name visible. JioHotstar account entitlement, ads, and film playback were not tested. No TMDB token was available, so authenticated production listings still need a live check. Physical India devices and other browsers were not tested.

## Deploy

Publish the repository root to a static host (GitHub Pages, for example); **no build command** is required. With GitHub Pages, select the branch you intentionally want to publish and root folder in repository Pages settings. Relative paths support `/Netflix-Clone/watch-free.html`. This review work does not publish or merge to `main`.

The included Node server is for local development; its public-file allowlist excludes tokens, dotfiles, Git data, tests and `node_modules`. Development dependencies are not needed by the deployed page. The homepage's existing Bootstrap CDN dependency is unchanged. Real YouTube embeds require HTTP(S) and an origin referrer; do not configure the host to strip all referrers, since YouTube may reject unidentified embeds (error 153).
