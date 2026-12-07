// 弹窗仅作提示，运行状态以页面面板「开始 / 停止」为准。
// 这里强制把 enabled 纠正为 false，避免旧缓存把插件写成默认开启。
chrome.storage.sync.set({ enabled: false }).catch(() => {});
