(() => {
  if (window.__cxAutoHookInstalled) return;
  window.__cxAutoHookInstalled = true;

  const state = {
    enabled: false,
    speed: 2,
    autoPlay: true,
  };

  const proto = HTMLMediaElement.prototype;
  const desc =
    Object.getOwnPropertyDescriptor(proto, "playbackRate") ||
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(proto), "playbackRate");

  if (!desc || !desc.get || !desc.set) return;

  Object.defineProperty(proto, "playbackRate", {
    configurable: true,
    enumerable: true,
    get() {
      return desc.get.call(this);
    },
    set(v) {
      const next = state.enabled ? Number(state.speed) || 1 : v;
      try {
        desc.set.call(this, next);
      } catch (_) {}
    },
  });

  function forceMedia(media) {
    if (!state.enabled || !media) return;
    const rate = Number(state.speed) || 1;
    try {
      desc.set.call(media, rate);
    } catch (_) {}
    try {
      if (Math.abs(media.playbackRate - rate) > 0.01) {
        media.playbackRate = rate;
      }
    } catch (_) {}
  }

  function clickPlayButtons() {
    const selectors = [
      ".vjs-big-play-button",
      "button.vjs-big-play-button",
      ".vjs-play-control.vjs-paused",
      ".vjs-poster",
      ".playButton",
      ".xgplayer-start",
      "#video .vjs-big-play-button",
    ];
    let clicked = false;
    for (const sel of selectors) {
      document.querySelectorAll(sel).forEach((el) => {
        const style = window.getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") return;
        try {
          el.click();
          clicked = true;
        } catch (_) {}
      });
    }
    return clicked;
  }

  function forceVideojsPlay() {
    try {
      if (typeof window.videojs === "undefined") return false;
      const players =
        (window.videojs.getPlayers && window.videojs.getPlayers()) || {};
      let ok = false;
      Object.values(players).forEach((p) => {
        if (!p) return;
        try {
          const rate = Number(state.speed) || 1;
          p.techCall_ && p.techCall_("setPlaybackRate", rate);
        } catch (_) {}
        try {
          if (typeof p.paused === "function" && p.paused()) {
            p.play && p.play();
            ok = true;
          }
        } catch (_) {}
        try {
          const el =
            (p.el_ && p.el_.querySelector && p.el_.querySelector("video")) ||
            document.getElementById("video_html5_api");
          forceMedia(el);
        } catch (_) {}
      });
      return ok;
    } catch (_) {
      return false;
    }
  }

  function tryAutoPlay() {
    if (!state.enabled || !state.autoPlay) return;
    clickPlayButtons();
    forceVideojsPlay();
    document.querySelectorAll("video").forEach((video) => {
      try {
        if (!video.paused && !video.ended) return;
        // 静音更容易过自动播放限制，挂机刷课够用
        if (!video.dataset.cxMutedOnce) {
          video.muted = true;
          video.dataset.cxMutedOnce = "1";
        }
        const p = video.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
        forceMedia(video);
      } catch (_) {}
    });
  }

  function forceAll() {
    if (!state.enabled) return;
    document.querySelectorAll("video, audio").forEach(forceMedia);
    const main = document.getElementById("video_html5_api");
    if (main) forceMedia(main);
    forceVideojsPlay();
  }

  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || data.source !== "cx-auto-next-hook") return;
    if (typeof data.enabled === "boolean") state.enabled = data.enabled;
    if (typeof data.autoPlay === "boolean") state.autoPlay = data.autoPlay;
    if (data.speed != null) state.speed = Number(data.speed) || 1;
    if (data.action === "pause") {
      state.enabled = false;
      state.autoPlay = false;
      document.querySelectorAll("video").forEach((v) => {
        try {
          v.pause();
        } catch (_) {}
      });
      return;
    }
    if (data.action === "play") {
      tryAutoPlay();
    }
    forceAll();
  });

  setInterval(() => {
    forceAll();
    tryAutoPlay();
  }, 200);

  forceAll();
  tryAutoPlay();
})();
