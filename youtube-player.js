let apiPromise;
function loadApi() {
  if (globalThis.YT?.Player) return Promise.resolve(globalThis.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      apiPromise = null;
      script.remove();
      reject(new Error("YouTube did not respond."));
    }, 12000);
    const previous = globalThis.onYouTubeIframeAPIReady;
    globalThis.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      previous?.();
      resolve(globalThis.YT);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      clearTimeout(timer);
      apiPromise = null;
      script.remove();
      reject(new Error("YouTube is unavailable."));
    };
    document.head.append(script);
  });
  return apiPromise;
}
export function createPlayer(dialog, status, playback) {
  let instance;
  let generation = 0;
  let opener;
  let scroll;
  let timer;
  function close() {
    generation++;
    clearTimeout(timer);
    try {
      instance?.stopVideo();
      instance?.destroy();
    } catch {
      /* Removing the frame also stops playback. */
    }
    instance = null;
    playback.replaceChildren();
    document.documentElement.classList.remove("player-open");
    if (scroll)
      window.scrollTo({ left: scroll.x, top: scroll.y, behavior: "instant" });
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }
  dialog.addEventListener("close", close);
  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const first = dialog.querySelector('[aria-label="Close player"]');
    const last = dialog.querySelector("#player-source");
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    dialog.close();
  });
  return async function play(movie, option, trigger) {
    const current = ++generation;
    opener = trigger;
    scroll = { x: scrollX, y: scrollY };
    document.querySelector("#player-title").textContent = movie.title;
    const link = document.querySelector("#player-source");
    link.href = option.url;
    link.textContent = "Open official upload on YouTube ↗ (new tab)";
    status.textContent = "Loading official YouTube player…";
    const frame = document.createElement("iframe");
    const url = new URL("https://www.youtube.com/embed/" + option.youtubeId);
    url.search = new URLSearchParams({
      autoplay: "1",
      playsinline: "1",
      enablejsapi: "1",
      origin: location.origin,
    }).toString();
    frame.src = url.href;
    frame.title = movie.title + " — official full film";
    frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    playback.replaceChildren(frame);
    document.documentElement.classList.add("player-open");
    dialog.showModal();
    document.querySelector('[aria-label="Close player"]').focus();
    timer = setTimeout(() => {
      if (current === generation)
        status.textContent =
          "Playback has not started. Press Play in the player, or open the official upload if embedding is unavailable in your region.";
    }, 15000);
    try {
      const YT = await loadApi();
      if (current !== generation || !dialog.open) return;
      instance = new YT.Player(frame, {
        events: {
          onReady: () => {
            if (current !== generation) return;
            status.textContent =
              "Ready. Press Play in the player if it does not start automatically.";
          },
          onStateChange: (event) => {
            if (current !== generation) return;
            if (event.data === 1) {
              clearTimeout(timer);
              status.textContent = "Playing official full film on YouTube.";
            }
          },
          onAutoplayBlocked: () => {
            if (current === generation)
              status.textContent =
                "Your browser paused autoplay. Press Play in the YouTube controls.";
          },
          onError: (event) => {
            if (current !== generation) return;
            clearTimeout(timer);
            status.textContent = `YouTube cannot play this embed (code ${event.data}). It may be region restricted or embedding may be disabled. Open the official upload below.`;
          },
        },
      });
    } catch {
      if (current === generation) {
        clearTimeout(timer);
        status.textContent =
          "YouTube is temporarily unavailable or blocked on this connection. Try the official upload below.";
      }
    }
  };
}
