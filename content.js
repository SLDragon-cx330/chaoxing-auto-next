(() => {
  const DEFAULTS = {
    enabled: false, // 默认停止，需手动点「开始」
    autoNext: true,
    skipFinished: true,
    speed: 2,
  };

  const BUS = "cx-auto-next";
  const HOOK = "cx-auto-next-hook";

  let settings = { ...DEFAULTS };
  let boundVideos = new WeakSet();
  let switching = false;
  let lastSwitchAt = 0;
  let panelMounted = false;
  let logLines = [];
  let playBoostUntil = 0;
  let lastPlayLogAt = 0;

  function speedOptionsHtml(selected) {
    const values = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10];
    return values
      .map((v) => {
        const sel = Number(selected) === v ? " selected" : "";
        return `<option value="${v}"${sel}>${v}x</option>`;
      })
      .join("");
  }

  const isTop = window === window.top;
  const frameTag = isTop
    ? "top"
    : `iframe:${location.hostname}${location.pathname.slice(0, 40)}`;

  function nowText() {
    const d = new Date();
    return [d.getHours(), d.getMinutes(), d.getSeconds()]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
  }

  function pushLog(message, level = "info") {
    const line = { t: nowText(), message: String(message), level, frame: frameTag };
    if (isTop) {
      appendLogLine(line);
    } else {
      try {
        window.top.postMessage(
          { source: BUS, type: "LOG", line },
          "*"
        );
      } catch (_) {
        console.log("[超星自动下一集]", message);
      }
    }
    console.log(`[超星自动下一集][${frameTag}]`, message);
  }

  function appendLogLine(line) {
    logLines.push(line);
    if (logLines.length > 120) logLines = logLines.slice(-120);
    const box = document.querySelector("#cx-log-box");
    if (!box) return;
    const div = document.createElement("div");
    div.className = "cx-log-line";
    if (line.level === "warn") div.classList.add("cx-log-warn");
    if (line.level === "err") div.classList.add("cx-log-err");
    if (line.level === "ok") div.classList.add("cx-log-ok");
    div.innerHTML = `<span class="cx-log-time">[${line.t}]</span>${escapeHtml(
      `[${line.frame}] ${line.message}`
    )}`;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function injectPageHook() {
    try {
      if (document.documentElement.dataset.cxHook === "1") return;
      document.documentElement.dataset.cxHook = "1";
      const script = document.createElement("script");
      script.src = chrome.runtime.getURL("page-hook.js");
      script.async = false;
      script.onload = () => {
        script.remove();
        notifyHook();
        pushLog("已注入页面倍速钩子", "ok");
      };
      script.onerror = () => pushLog("页面倍速钩子注入失败", "err");
      (document.head || document.documentElement).appendChild(script);
    } catch (err) {
      pushLog(`注入钩子异常: ${err.message}`, "err");
    }
  }

  function notifyHook(extra = {}) {
    window.postMessage(
      {
        source: HOOK,
        enabled: !!settings.enabled,
        autoPlay: true,
        speed: Number(settings.speed) || 1,
        ...extra,
      },
      "*"
    );
  }

  function requestPlayEverywhere(reason = "") {
    if (!settings.enabled) return;
    playBoostUntil = Date.now() + 20000;
    notifyHook({ action: "play" });
    window.postMessage({ source: BUS, type: "PLAY", reason }, "*");
    tryClickPlayButtons();
    getLocalVideos().forEach((v) => tryAutoPlay(v, true));
    if (reason) pushLog(`请求自动播放: ${reason}`);
  }

  function pauseAllVideos() {
    const pauseInDoc = (doc) => {
      if (!doc) return;
      doc.querySelectorAll("video").forEach((v) => {
        try {
          v.pause();
        } catch (_) {}
      });
      doc.querySelectorAll("iframe").forEach((frame) => {
        try {
          pauseInDoc(frame.contentDocument);
        } catch (_) {}
      });
    };
    pauseInDoc(document);
    notifyHook({ action: "pause", enabled: false, autoPlay: false });
  }

  function readPanelIntoSettings() {
    if (!isTop || !panelMounted) return;
    const autoNext = document.querySelector("#cx-autoNext");
    const skipFinished = document.querySelector("#cx-skipFinished");
    const speed = document.querySelector("#cx-speed");
    if (autoNext) settings.autoNext = !!autoNext.checked;
    if (skipFinished) settings.skipFinished = !!skipFinished.checked;
    if (speed) {
      settings.speed = Math.min(10, Math.max(1, Number(speed.value) || 1));
    }
  }

  async function applySpeedNow(reason = "speed-change") {
    readPanelIntoSettings();
    const rate = Number(settings.speed) || 1;
    await chrome.storage.sync.set({
      speed: rate,
      autoNext: !!settings.autoNext,
      skipFinished: !!settings.skipFinished,
    });
    window.postMessage({ source: BUS, type: "APPLY", settings: { ...settings } }, "*");
    notifyHook({
      enabled: !!settings.enabled,
      autoPlay: !!settings.enabled,
      speed: rate,
    });
    broadcastToSameOriginFrames();
    if (settings.enabled) applySpeedToVideos(reason);
    syncPanelControls();
    pushLog(`倍速已设为 ${rate}x`, "ok");
  }

  async function startAutomation() {
    readPanelIntoSettings();
    settings.enabled = true;
    await chrome.storage.sync.set({
      enabled: true,
      speed: Number(settings.speed) || 1,
      autoNext: !!settings.autoNext,
      skipFinished: !!settings.skipFinished,
    });
    window.postMessage({ source: BUS, type: "APPLY", settings: { ...settings } }, "*");
    notifyHook({
      enabled: true,
      autoPlay: true,
      speed: Number(settings.speed) || 1,
      action: "play",
    });
    broadcastToSameOriginFrames();
    applySpeedToVideos("start");
    requestPlayEverywhere("user-start");
    syncPanelControls();
    pushLog(
      `▶ 已开始：倍速 ${settings.speed}x · 自动下一集 / 自动播放已启用`,
      "ok"
    );
  }

  async function stopAutomation() {
    settings.enabled = false;
    playBoostUntil = 0;
    switching = false;
    await chrome.storage.sync.set({ enabled: false });
    window.postMessage({ source: BUS, type: "APPLY", settings: { ...settings } }, "*");
    notifyHook({ enabled: false, autoPlay: false, action: "pause" });
    broadcastToSameOriginFrames();
    pauseAllVideos();
    syncPanelControls();
    pushLog("⏹ 已停止：自动化已关闭，视频已暂停", "warn");
  }

  async function loadSettings() {
    try {
      settings = await chrome.storage.sync.get(DEFAULTS);
    } catch (_) {
      settings = { ...DEFAULTS };
    }

    // 顶层每次进入页面都默认停止；只有用户点「开始」才开启
    // （避免旧版把 enabled:true 写进 storage 后一直自动跑）
    if (isTop) {
      settings.enabled = false;
      try {
        await chrome.storage.sync.set({ enabled: false });
      } catch (_) {}
      playBoostUntil = 0;
      switching = false;
    }

    notifyHook({
      enabled: !!settings.enabled,
      autoPlay: !!settings.enabled,
    });
    if (settings.enabled) {
      applySpeedToVideos("settings-loaded");
    }
    syncPanelControls();
  }

  function getCatalogItems() {
    const items = [];
    document.querySelectorAll(".posCatalog_select").forEach((el) => {
      const name = el.querySelector("span.posCatalog_name");
      if (!name) return;
      const unfinished = el.querySelector("input.jobUnfinishCount");
      const unfinishedCount = unfinished ? Number(unfinished.value || "0") : 0;
      items.push({
        el,
        name,
        isActive: el.classList.contains("posCatalog_active"),
        unfinishedCount,
        title: name.getAttribute("title") || name.textContent.trim(),
      });
    });
    return items;
  }

  function findNextLesson() {
    const items = getCatalogItems();
    if (!items.length) return null;
    const activeIndex = items.findIndex((x) => x.isActive);
    const start = activeIndex >= 0 ? activeIndex + 1 : 0;

    for (let i = start; i < items.length; i++) {
      const item = items[i];
      if (settings.skipFinished && item.unfinishedCount <= 0) continue;
      return item;
    }
    if (settings.skipFinished && activeIndex >= 0 && activeIndex + 1 < items.length) {
      return items[activeIndex + 1];
    }
    return null;
  }

  function clickNextLesson(reason = "auto") {
    if (!settings.enabled) {
      pushLog("插件已关闭，无法跳转", "warn");
      return false;
    }
    if (reason === "auto" && !settings.autoNext) {
      pushLog("自动下一集已关闭，跳过", "warn");
      return false;
    }

    if (!isTop) {
      pushLog("视频结束，通知顶层跳转下一节");
      window.top.postMessage({ source: BUS, type: "ENDED" }, "*");
      return true;
    }

    const now = Date.now();
    if (switching || now - lastSwitchAt < 4000) {
      pushLog("跳转冷却中，忽略重复触发", "warn");
      return false;
    }

    const items = getCatalogItems();
    pushLog(`目录项 ${items.length} 个，当前索引探测中`);
    const next = findNextLesson();
    if (!next) {
      pushLog("没有找到可跳转的下一节", "warn");
      setMeta("没有下一节了");
      return false;
    }

    switching = true;
    lastSwitchAt = now;
    pushLog(`点击下一节: ${next.title}`, "ok");
    setMeta(`下一节：${next.title}`);
    try {
      next.name.click();
    } catch (err) {
      pushLog(`点击失败: ${err.message}`, "err");
      switching = false;
      return false;
    }

    // 切集后超星常停在大播放按钮，持续自动点播放
    setTimeout(() => requestPlayEverywhere("after-next-1s"), 1000);
    setTimeout(() => requestPlayEverywhere("after-next-3s"), 3000);
    setTimeout(() => requestPlayEverywhere("after-next-6s"), 6000);
    setTimeout(() => {
      switching = false;
    }, 5000);
    return true;
  }

  function dismissCommonDialogs() {
    const texts = ["继续学习", "确定", "我知道了", "关闭", "继续"];
    const buttons = document.querySelectorAll(
      "button, a, .popBtn, .bluebtn, .jb_btn, .maskDiv button"
    );
    for (const btn of buttons) {
      const t = (btn.textContent || "").trim();
      if (!texts.some((x) => t.includes(x))) continue;
      const style = window.getComputedStyle(btn);
      if (style.display === "none" || style.visibility === "hidden") continue;
      btn.click();
      pushLog(`关闭弹窗: ${t}`);
      return true;
    }
    return false;
  }

  function collectVideosDeep(rootDoc, depth = 0, out = []) {
    if (!rootDoc || depth > 6) return out;
    try {
      rootDoc.querySelectorAll("video").forEach((v) => out.push(v));
      rootDoc.querySelectorAll("iframe").forEach((frame) => {
        try {
          const doc = frame.contentDocument;
          if (doc) collectVideosDeep(doc, depth + 1, out);
        } catch (_) {
          // cross-origin
        }
      });
    } catch (_) {}
    return out;
  }

  function getLocalVideos() {
    const list = Array.from(document.querySelectorAll("video"));
    const main = document.getElementById("video_html5_api");
    if (main && !list.includes(main)) list.push(main);
    return list;
  }

  function applySpeedToVideos(reason = "") {
    if (!settings.enabled) return;
    const rate = Number(settings.speed) || 1;
    notifyHook();

    const local = getLocalVideos();
    let changed = 0;
    for (const video of local) {
      try {
        video.playbackRate = rate;
        if (Math.abs(video.playbackRate - rate) <= 0.05) changed += 1;
      } catch (_) {}
    }

    if (isTop) {
      const deep = collectVideosDeep(document);
      for (const video of deep) {
        try {
          video.playbackRate = rate;
        } catch (_) {}
      }
      if (reason) {
        pushLog(
          `应用倍速 ${rate}x (${reason}) · 本帧video=${local.length} · 同源可见=${deep.length} · 成功≈${changed}`
        );
      }
      if (local.length === 0 && deep.length === 0) {
        pushLog(
          "顶层仍未找到 video。若倍速无效，通常是跨域播放器 iframe，依赖 all_frames 注入。",
          "warn"
        );
      }
    } else if (local.length) {
      pushLog(`iframe 内找到 video×${local.length}，已设 ${rate}x`, "ok");
    }
  }

  function tryClickPlayButtons() {
    if (!settings.enabled) return false;
    const selectors = [
      ".vjs-big-play-button",
      "button.vjs-big-play-button",
      ".vjs-play-control.vjs-paused",
      ".vjs-poster",
      ".playButton",
      "#video .vjs-big-play-button",
    ];
    let clicked = 0;
    for (const sel of selectors) {
      document.querySelectorAll(sel).forEach((el) => {
        const style = window.getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") return;
        try {
          el.click();
          clicked += 1;
        } catch (_) {}
      });
    }

    // 同源深入 iframe 再点一次中间大播放按钮
    if (isTop) {
      try {
        const main = document.getElementById("iframe");
        const cards = main && main.contentDocument;
        const player =
          cards &&
          cards.querySelector(
            "iframe.ans-insertvideo-online, iframe.ans-attach-online, .ans-attach-ct iframe"
          );
        const pdoc = player && player.contentDocument;
        if (pdoc) {
          const btn =
            pdoc.querySelector(".vjs-big-play-button") ||
            pdoc.querySelector("button.vjs-big-play-button");
          if (btn) {
            btn.click();
            clicked += 1;
          }
          const video = pdoc.querySelector("#video_html5_api, video");
          if (video) tryAutoPlay(video, true);
        }
      } catch (_) {}
    }

    if (clicked && Date.now() - lastPlayLogAt > 2000) {
      lastPlayLogAt = Date.now();
      pushLog(`已点击播放按钮 ×${clicked}`, "ok");
    }
    return clicked > 0;
  }

  function tryAutoPlay(video, force = false) {
    if (!settings.enabled || !video) return;
    if (!force && !video.paused && !video.ended) return;
    try {
      if (!video.dataset.cxMutedOnce) {
        video.muted = true;
        video.dataset.cxMutedOnce = "1";
      }
      const p = video.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          tryClickPlayButtons();
        });
      }
    } catch (_) {
      tryClickPlayButtons();
    }
  }

  function bindVideo(video) {
    if (boundVideos.has(video)) return;
    boundVideos.add(video);

    const mark = `${Math.round(video.duration || 0)}s`;
    pushLog(`绑定视频 duration≈${mark}`, "ok");

    video.addEventListener("ended", () => {
      pushLog("视频播放结束(ended)", "ok");
      dismissCommonDialogs();
      setTimeout(() => clickNextLesson("auto"), 600);
    });

    video.addEventListener("pause", () => {
      // 有些课结束会 pause 但不派发 ended
      if (
        settings.enabled &&
        settings.autoNext &&
        video.duration &&
        video.currentTime / video.duration > 0.98
      ) {
        pushLog("接近结尾 pause，尝试下一节", "warn");
        setTimeout(() => clickNextLesson("auto"), 800);
      }
    });

    video.addEventListener("loadedmetadata", () => {
      if (!settings.enabled) return;
      applySpeedToVideos("loadedmetadata");
      requestPlayEverywhere("loadedmetadata");
    });

    video.addEventListener("canplay", () => {
      if (!settings.enabled) return;
      tryAutoPlay(video, true);
      tryClickPlayButtons();
    });

    video.addEventListener("play", () => {
      if (settings.enabled) applySpeedToVideos("play");
    });
    if (settings.enabled) {
      applySpeedToVideos("bind");
      requestPlayEverywhere("bind-video");
    }
  }

  function scanVideos() {
    const list = getLocalVideos();
    list.forEach(bindVideo);
    if (isTop) {
      collectVideosDeep(document).forEach(bindVideo);
      reportIframeMap();
    }
  }

  let lastIframeReport = "";
  function reportIframeMap() {
    if (!isTop) return;
    const frames = Array.from(document.querySelectorAll("iframe")).map((f, i) => {
      let same = false;
      let videos = 0;
      try {
        if (f.contentDocument) {
          same = true;
          videos = f.contentDocument.querySelectorAll("video").length;
        }
      } catch (_) {}
      return `#${i} ${f.id || "-"} ${same ? `同源 video=${videos}` : "跨域"} ${(f.src || "").slice(0, 60)}`;
    });
    const text = frames.join(" | ") || "无 iframe";
    if (text !== lastIframeReport) {
      lastIframeReport = text;
      pushLog(`iframe 扫描: ${text}`);
    }
  }

  function setMeta(text) {
    const el = document.querySelector("#cx-meta");
    if (el) el.textContent = text;
  }

  function syncPanelControls() {
    if (!isTop || !panelMounted) return;
    const autoNext = document.querySelector("#cx-autoNext");
    const skipFinished = document.querySelector("#cx-skipFinished");
    const speed = document.querySelector("#cx-speed");
    const status = document.querySelector("#cx-run-status");
    const startBtn = document.querySelector("#cx-start-btn");
    const stopBtn = document.querySelector("#cx-stop-btn");
    const panel = document.querySelector("#cx-auto-panel");
    if (autoNext) autoNext.checked = !!settings.autoNext;
    if (skipFinished) skipFinished.checked = !!settings.skipFinished;
    if (speed) {
      const v = String(settings.speed);
      if (![...speed.options].some((o) => o.value === v)) {
        const opt = document.createElement("option");
        opt.value = v;
        opt.textContent = `${v}x`;
        speed.appendChild(opt);
      }
      speed.value = v;
    }
    if (status) {
      status.textContent = settings.enabled ? "运行中" : "已停止";
      status.classList.toggle("cx-running", !!settings.enabled);
      status.classList.toggle("cx-stopped", !settings.enabled);
    }
    if (startBtn) startBtn.disabled = !!settings.enabled;
    if (stopBtn) stopBtn.disabled = !settings.enabled;
    if (panel) panel.classList.toggle("cx-is-running", !!settings.enabled);
    setMeta(
      `${settings.enabled ? "▶ 运行中" : "⏹ 已停止"} · 倍速 ${settings.speed}x · ${frameTag}`
    );
  }

  async function saveFromPanel() {
    const wasEnabled = !!settings.enabled;
    settings = {
      enabled: wasEnabled, // 运行状态只由开始/停止控制
      autoNext: document.querySelector("#cx-autoNext").checked,
      skipFinished: document.querySelector("#cx-skipFinished").checked,
      speed: Math.min(
        10,
        Math.max(1, Number(document.querySelector("#cx-speed").value) || 1)
      ),
    };
    await chrome.storage.sync.set(settings);
    window.postMessage({ source: BUS, type: "APPLY", settings: { ...settings } }, "*");
    notifyHook();
    if (settings.enabled) applySpeedToVideos("panel-save");
    broadcastToSameOriginFrames();
    pushLog(
      `已保存设置: autoNext=${settings.autoNext}, speed=${settings.speed}x（运行状态不变）`,
      "ok"
    );
    syncPanelControls();
  }

  function broadcastToSameOriginFrames(rootWin = window, depth = 0) {
    if (depth > 8) return;
    let doc;
    try {
      doc = rootWin.document;
    } catch (_) {
      return;
    }
    doc.querySelectorAll("iframe").forEach((frame) => {
      try {
        const w = frame.contentWindow;
        if (!w) return;
        w.postMessage(
          { source: BUS, type: "APPLY", settings: { ...settings } },
          "*"
        );
        w.postMessage(
          {
            source: HOOK,
            enabled: !!settings.enabled,
            autoPlay: !!settings.enabled,
            speed: Number(settings.speed) || 1,
          },
          "*"
        );
        broadcastToSameOriginFrames(w, depth + 1);
      } catch (_) {}
    });
  }

  function makeSwitch(id, checked) {
    return `<label class="cx-switch"><input type="checkbox" id="${id}" ${
      checked ? "checked" : ""
    }/><span class="cx-slider"></span></label>`;
  }

  function ensurePanel() {
    if (!isTop) return;
    if (document.getElementById("cx-auto-root")) {
      panelMounted = true;
      return;
    }

    const root = document.createElement("div");
    root.id = "cx-auto-root";
    root.innerHTML = `
      <div id="cx-auto-panel">
        <div class="cx-header" id="cx-drag-handle">
          <div class="cx-header-title">超星自动下一集 · 实时面板</div>
          <div class="cx-header-actions">
            <button type="button" id="cx-collapse-btn">收起</button>
            <button type="button" id="cx-hide-btn">隐藏</button>
          </div>
        </div>
        <div class="cx-body">
          <div class="cx-left">
            <div class="cx-section-title">控制</div>
            <div class="cx-run-row">
              <span id="cx-run-status" class="cx-run-status cx-stopped">已停止</span>
            </div>
            <div class="cx-run-actions">
              <button type="button" class="cx-btn cx-btn-start" id="cx-start-btn">开始</button>
              <button type="button" class="cx-btn cx-btn-stop" id="cx-stop-btn" disabled>停止</button>
            </div>
            <div class="cx-hint">点「开始」才自动化；改倍速会立即生效，无需先保存</div>
            <div class="cx-row"><span>自动下一集</span>${makeSwitch("cx-autoNext", true)}</div>
            <div class="cx-row"><span>只跳未完成</span>${makeSwitch("cx-skipFinished", true)}</div>
            <div class="cx-row" style="display:block;">
              <div style="margin-bottom:6px;">播放倍速（1–10）</div>
              <select id="cx-speed">
                ${speedOptionsHtml(2)}
              </select>
            </div>
            <button type="button" class="cx-btn cx-btn-primary" id="cx-save-btn">保存设置</button>
            <button type="button" class="cx-btn" id="cx-play-btn">立即播放</button>
            <button type="button" class="cx-btn" id="cx-next-btn">手动下一节</button>
            <button type="button" class="cx-btn" id="cx-scan-btn">重新扫描视频</button>
            <div class="cx-meta" id="cx-meta">初始化中…</div>
          </div>
          <div class="cx-right">
            <div class="cx-section-title">实时日志</div>
            <div class="cx-log" id="cx-log-box"></div>
          </div>
        </div>
      </div>
      <button type="button" id="cx-auto-fab">显示超星助手</button>
    `;
    document.documentElement.appendChild(root);
    panelMounted = true;

    document.querySelector("#cx-start-btn").addEventListener("click", () => startAutomation());
    document.querySelector("#cx-stop-btn").addEventListener("click", () => stopAutomation());
    document.querySelector("#cx-save-btn").addEventListener("click", () => saveFromPanel());
    document.querySelector("#cx-speed").addEventListener("change", () => {
      applySpeedNow("select-change");
    });
    document.querySelector("#cx-autoNext").addEventListener("change", () => {
      readPanelIntoSettings();
      chrome.storage.sync.set({ autoNext: !!settings.autoNext });
    });
    document.querySelector("#cx-skipFinished").addEventListener("change", () => {
      readPanelIntoSettings();
      chrome.storage.sync.set({ skipFinished: !!settings.skipFinished });
    });
    document.querySelector("#cx-play-btn").addEventListener("click", () => {
      if (!settings.enabled) {
        pushLog("请先点「开始」再播放", "warn");
        return;
      }
      requestPlayEverywhere("manual-play-btn");
    });
    document.querySelector("#cx-next-btn").addEventListener("click", () => {
      if (!settings.enabled) {
        pushLog("请先点「开始」再跳转", "warn");
        return;
      }
      clickNextLesson("manual");
    });
    document.querySelector("#cx-scan-btn").addEventListener("click", () => {
      scanVideos();
      if (settings.enabled) {
        applySpeedToVideos("manual-scan");
        requestPlayEverywhere("manual-scan");
      }
      pushLog("手动重新扫描完成");
    });
    document.querySelector("#cx-collapse-btn").addEventListener("click", () => {
      document.querySelector("#cx-auto-panel").classList.toggle("cx-collapsed");
    });
    document.querySelector("#cx-hide-btn").addEventListener("click", () => {
      root.classList.add("cx-fab-only");
    });
    document.querySelector("#cx-auto-fab").addEventListener("click", () => {
      root.classList.remove("cx-fab-only");
    });

    enableDrag(root, document.querySelector("#cx-drag-handle"));
    pushLog("页面面板已显示", "ok");
    pushLog(`当前地址: ${location.href}`);
  }

  function enableDrag(root, handle) {
    let ox = 0;
    let oy = 0;
    let dragging = false;
    handle.addEventListener("mousedown", (e) => {
      dragging = true;
      const rect = root.getBoundingClientRect();
      ox = e.clientX - rect.left;
      oy = e.clientY - rect.top;
      e.preventDefault();
    });
    window.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      root.style.left = `${Math.max(0, e.clientX - ox)}px`;
      root.style.top = `${Math.max(0, e.clientY - oy)}px`;
      root.style.bottom = "auto";
      root.style.right = "auto";
    });
    window.addEventListener("mouseup", () => {
      dragging = false;
    });
  }

  function onWindowMessage(event) {
    const data = event.data;
    if (!data || data.source !== BUS) return;

    if (data.type === "LOG" && isTop && data.line) {
      appendLogLine(data.line);
      return;
    }

    if (data.type === "ENDED" && isTop) {
      dismissCommonDialogs();
      clickNextLesson("auto");
      return;
    }

    if (data.type === "PLAY") {
      if (!settings.enabled) return;
      tryClickPlayButtons();
      getLocalVideos().forEach((v) => tryAutoPlay(v, true));
      notifyHook({ action: "play" });
      return;
    }

    if (data.type === "APPLY" && data.settings) {
      settings = { ...settings, ...data.settings };
      notifyHook();
      applySpeedToVideos("broadcast");
      syncPanelControls();
    }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "CX_APPLY_SETTINGS" && msg.settings) {
      settings = { ...settings, ...msg.settings };
      notifyHook();
      applySpeedToVideos("popup");
      syncPanelControls();
      if (isTop) {
        pushLog("已从扩展弹窗同步设置", "ok");
        broadcastToSameOriginFrames();
      }
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    for (const [key, { newValue }] of Object.entries(changes)) {
      settings[key] = newValue;
    }
    notifyHook();
    applySpeedToVideos("storage");
    syncPanelControls();
  });

  window.addEventListener("message", onWindowMessage);

  const observer = new MutationObserver(() => {
    scanVideos();
    if (isTop) ensurePanel();
  });

  function start() {
    injectPageHook();
    loadSettings().then(() => {
      if (isTop) {
        ensurePanel();
        syncPanelControls();
      }
      scanVideos();
      observer.observe(document.documentElement, { childList: true, subtree: true });
      setInterval(() => {
        if (!settings.enabled) return;
        scanVideos();
        applySpeedToVideos();
        dismissCommonDialogs();
        notifyHook();
        if (Date.now() < playBoostUntil) {
          tryClickPlayButtons();
          getLocalVideos().forEach((v) => tryAutoPlay(v, true));
          notifyHook({ action: "play" });
        } else {
          // 平时也兜底：停在大播放按钮时自动点
          const paused = getLocalVideos().some((v) => v.paused && !v.ended);
          const bigPlay = document.querySelector(
            ".vjs-big-play-button, button.vjs-big-play-button"
          );
          if (paused || bigPlay) {
            tryClickPlayButtons();
            getLocalVideos().forEach((v) => tryAutoPlay(v, true));
          }
        }
      }, 1500);
      pushLog(isTop ? "顶层脚本已加载（默认停止，请点开始）" : "iframe 脚本已加载", "ok");
      if (isTop) syncPanelControls();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
