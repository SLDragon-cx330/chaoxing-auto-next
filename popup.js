const DEFAULTS = {
  enabled: true,
  autoNext: true,
  skipFinished: true,
  speed: 2,
};

async function load() {
  const data = await chrome.storage.sync.get(DEFAULTS);
  document.getElementById("enabled").checked = data.enabled;
  document.getElementById("autoNext").checked = data.autoNext;
  document.getElementById("skipFinished").checked = data.skipFinished;
  document.getElementById("speed").value = String(data.speed);
}

async function save() {
  const settings = {
    enabled: document.getElementById("enabled").checked,
    autoNext: document.getElementById("autoNext").checked,
    skipFinished: document.getElementById("skipFinished").checked,
    speed: Number(document.getElementById("speed").value),
  };
  await chrome.storage.sync.set(settings);

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    try {
      await chrome.tabs.sendMessage(tab.id, { type: "CX_APPLY_SETTINGS", settings });
    } catch (_) {
      // 当前页可能还没有 content script
    }
  }

  const status = document.getElementById("status");
  status.textContent = "已保存";
  setTimeout(() => {
    status.textContent = "打开网课页面后生效";
  }, 1200);
}

document.getElementById("save").addEventListener("click", save);
load();
