import { movies } from './movie-sources.js';

const $ = (id) => document.getElementById(id);
const search = $('search');
const provider = $('provider');
const player = $('player');
const sessionKey = 'watch-free.tmdb-token';
let token = sessionStorage.getItem(sessionKey) || '';
let liveRequest;
let livePage = 0;
let searchTimer;

for (const name of [...new Set(movies.map((movie) => movie.youtubeId ? 'YouTube' : movie.publisher))].sort()) {
  provider.add(new Option(name, name));
}

function externalLink(label, href, className) {
  const link = document.createElement('a');
  link.textContent = label;
  link.href = href;
  link.className = className;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function play(movie) {
  const frame = document.createElement('iframe');
  frame.src = 'https://www.youtube-nocookie.com/embed/' + movie.youtubeId + '?autoplay=1&playsinline=1';
  frame.title = movie.title + ' on YouTube';
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen = true;
  $('player-title').textContent = movie.title;
  $('player-source').href = youtubeUrl(movie);
  $('playback').replaceChildren(frame);
  player.showModal();
}

player.addEventListener('close', () => $('playback').replaceChildren());

function youtubeUrl(movie) {
  return 'https://www.youtube.com/watch?v=' + movie.youtubeId;
}

function card(movie) {
  const element = $('movie-template').content.cloneNode(true);
  element.querySelector('h3').textContent = movie.title;
  element.querySelector('.movie-info').textContent =
    [movie.year, movie.language, ...movie.providers].filter(Boolean).join(' · ');
  const art = element.querySelector('.art');
  const image = art.querySelector('img');
  if (movie.image) {
    image.src = movie.image;
    image.addEventListener('error', () => image.remove(), { once: true });
    if (movie.poster) art.classList.add('poster');
  } else {
    image.remove();
  }

  const actions = element.querySelector('.movie-actions');
  if (movie.youtubeId) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'action';
    button.textContent = 'Play';
    button.setAttribute('aria-label', 'Play ' + movie.title);
    button.addEventListener('click', () => play(movie));
    actions.append(button, externalLink('YouTube', youtubeUrl(movie), 'secondary'));
  } else {
    actions.append(externalLink('Where to watch', movie.listing, 'action'));
  }
  return element;
}

function renderCatalog() {
  const title = search.value.trim().toLocaleLowerCase();
  const matches = movies.filter((movie) =>
    (!provider.value || provider.value === (movie.youtubeId ? 'YouTube' : movie.publisher)) &&
    [movie.title, movie.language, movie.year, movie.publisher].join(' ').toLocaleLowerCase().includes(title)
  );

  $('movie-list').replaceChildren(...matches.map((movie) => card({
    ...movie,
    providers: [movie.youtubeId ? 'YouTube · ' + movie.publisher : movie.publisher + ' · Free with ads'],
    image: movie.youtubeId ? 'https://i.ytimg.com/vi/' + movie.youtubeId + '/hqdefault.jpg' : null,
  })));
  $('results-status').textContent = matches.length + (matches.length === 1 ? ' title' : ' titles');
  $('empty').hidden = matches.length > 0;
  $('google').hidden = title.length === 0;
  if (title) {
    const url = new URL('https://www.google.com/search');
    url.searchParams.set('q', search.value.trim() + ' watch full movie free India official streaming');
    $('google').href = url.href;
  }
}

async function tmdb(path, params, signal) {
  const url = new URL('https://api.themoviedb.org/3' + path);
  url.search = new URLSearchParams(params).toString();
  const result = await fetch(url, {
    headers: { Authorization: 'Bearer ' + token },
    signal,
  });
  if (result.status === 401) throw new Error('Check your TMDB API Read Access Token and reconnect.');
  if (result.status === 429) throw new Error('TMDB is receiving too many requests. Try again shortly.');
  if (!result.ok) throw new Error('Could not load live listings. Try again.');
  return result.json();
}

async function freeListing(movie, signal) {
  const data = await tmdb('/movie/' + movie.id + '/watch/providers', {}, signal);
  const india = data.results?.IN;
  const providers = [...new Set([
    ...(india?.free || []).map((source) => source.provider_name + ' · Free'),
    ...(india?.ads || []).map((source) => source.provider_name + ' · Free with ads'),
  ])];
  if (!providers.length || !india?.link) return null;
  const link = new URL(india.link);
  if (link.protocol !== 'https:' || !['www.themoviedb.org', 'themoviedb.org'].includes(link.hostname)) return null;
  return {
    title: movie.title,
    year: movie.release_date?.slice(0, 4),
    poster: true,
    image: movie.poster_path ? 'https://image.tmdb.org/t/p/w342' + movie.poster_path : null,
    providers,
    listing: link.href,
  };
}

async function renderLive(page = 1) {
  liveRequest?.abort();
  $('more').hidden = true;
  if (page === 1) $('live-list').replaceChildren();
  $('credits').hidden = !token;
  $('disconnect').hidden = !token;
  if (!token) {
    $('live-status').textContent = 'Connect TMDB to browse more providers. The movies above work without an API token.';
    return;
  }
  const request = new AbortController();
  liveRequest = request;
  $('live-status').textContent = 'Loading free viewing options…';

  try {
    const query = search.value.trim();
    const data = query
      ? await tmdb('/search/movie', { query, page, include_adult: false, region: 'IN' }, request.signal)
      : await tmdb('/discover/movie', {
        watch_region: 'IN', with_watch_monetization_types: 'free|ads',
        include_adult: false, sort_by: 'popularity.desc', page,
      }, request.signal);

    const listings = [];
    for (let index = 0; index < data.results.length; index += 5) {
      const batch = await Promise.all(data.results.slice(index, index + 5).map((movie) => freeListing(movie, request.signal)));
      listings.push(...batch.filter(Boolean));
    }
    if (request.signal.aborted) return;

    $('live-list').append(...listings.map(card));
    livePage = page;
    const count = $('live-list').children.length;
    $('live-status').textContent = count
      ? count + (count === 1 ? ' matching title loaded.' : ' matching titles loaded.')
      : 'No free viewing options found on the pages checked.';
    $('more').textContent = 'Load more';
    $('more').hidden = page >= Math.min(data.total_pages, 500);
  } catch (error) {
    if (request.signal.aborted) return;
    $('live-status').textContent = error.message;
    livePage = page - 1;
    $('more').textContent = 'Retry';
    $('more').hidden = false;
  }
}

search.addEventListener('input', () => {
  renderCatalog();
  liveRequest?.abort();
  $('more').hidden = true;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => renderLive(), 350);
});
provider.addEventListener('change', renderCatalog);
$('connect').addEventListener('submit', (event) => {
  event.preventDefault();
  token = $('token').value.trim();
  if (!token) return;
  sessionStorage.setItem(sessionKey, token);
  $('token').value = '';
  renderLive();
});
$('disconnect').addEventListener('click', () => {
  token = '';
  sessionStorage.removeItem(sessionKey);
  renderLive();
});
$('more').addEventListener('click', () => renderLive(livePage + 1));

renderCatalog();
renderLive();
