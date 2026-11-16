# Netflix Clone

The homepage links to **Watch Free**, a searchable catalog of movies available free in India.

Run the static site from the repository root:

```sh
python -m http.server 8000
```

Open `http://localhost:8000/`. The starter catalog works without API setup. Official YouTube uploads open in a same-tab player dialog and have a YouTube fallback when the uploader or region blocks embedding. Other services open their listing or viewing-options page.

To expand the catalog, open **Connect live listings** and enter your own [TMDB API Read Access Token](https://developer.themoviedb.org/docs/getting-started). The browser stores it only for the tab session and sends it only to TMDB. Live listings use the India region and the free or ad-supported provider filters. The title search does not treat paid subscriptions, rentals, or purchases as free. The site uses TMDB and JustWatch for provider availability and uses the viewing-options link supplied by TMDB.

Add official uploads or verified free listings in `movie-sources.js`. Recheck availability and embedding from India before adding an entry. Publisher and regional restrictions can change.

Deploy the repository root on any static host. No build step is required.
