# 超星自动下一集（Chrome 扩展）

为爱发电的开源小工具：超星 / 泛雅网课视频播完后自动跳转下一节，支持 1–10 倍速与页面常驻日志面板。

> **声明**：请遵守学校与平台规定。本项目仅供学习交流，使用风险自负；作者不对账号封禁、成绩无效等后果负责。

## 功能

- 视频结束后自动点击目录下一节（可优先未完成任务点）
- 1x–10x 倍速（对抗页面强制打回 1x）
- 切集后自动点击大播放按钮，减少卡住
- 页面左下角常驻面板：左侧控制、右侧实时日志

## 安装

1. 下载或 `git clone` 本仓库
2. Chrome 打开 `chrome://extensions/`
3. 打开右上角 **开发者模式**
4. 点击 **加载已解压的扩展程序**
5. 选择本仓库文件夹
6. 打开网课学习页，左下角会出现控制面板

更新后请在扩展页点 **重新加载**，并对网课页按 `Ctrl+F5` 强刷。

## 适配说明

主要适配超星学习页目录结构：

- `.posCatalog_active` / `span.posCatalog_name` / `.jobUnfinishCount`
- 视频常在嵌套 iframe：`iframe#iframe` → `ananas/modules/video` → `#video_html5_api`

## 目录

```
manifest.json   # MV3 扩展清单
content.js      # 内容脚本 / 面板 / 自动下一集
page-hook.js    # 页面上下文倍速与自动播放钩子
panel.css       # 常驻面板样式
popup.html      # 扩展弹窗提示
icons/          # 图标
```

## License

MIT
