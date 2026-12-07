# 超星自动下一集

<p align="center">
  <strong>为爱发电 · Chrome 扩展</strong><br/>
  超星 / 泛雅网课播完自动下一节 · 1–10 倍速 · 开始/停止 · 常驻实时日志面板
</p>

<p align="center">
  <img alt="license" src="https://img.shields.io/badge/license-MIT-blue.svg" />
  <img alt="manifest" src="https://img.shields.io/badge/Manifest-V3-brightgreen.svg" />
  <img alt="speed" src="https://img.shields.io/badge/倍速-1x--10x-orange.svg" />
  <img alt="control" src="https://img.shields.io/badge/控制-开始%20%2F%20停止-22c55e.svg" />
  <img alt="platform" src="https://img.shields.io/badge/平台-超星%20%2F%20泛雅-0ea5e9.svg" />
</p>

<p align="center">
  <img src="https://cz930.com/ruoyi-api/profile/upload/2026/12/04/cover_20261204231012A010.png" alt="超星自动下一集软件界面" width="95%" />
  <br/>
  <sub>软件界面：开始 / 停止 · 1–10 倍速 · 左控制 / 右实时日志</sub>
</p>

---

## 项目背景（真情实感）

很多人以为这只是一个「自动下一集」的小插件。  
对我来说，它更像一句很无力、又不得不说出口的话：

> **明明在上班，为什么还要自己掏钱、自己熬夜，才能把工作要求学完？**

家里人在园所上班，月薪并不高。领导晨会一通知：继续教育必须学，公需课、专业课一堆学时，视频又长又不能快进，还得考试、打印成绩单，卡着截止日期。

更离谱的是——**课要自己买，钱不报销。不买，就天天点名、天天骂。**

一个月到手大概两千八。再被逼着掏钱去买「必须完成」的课，不是交不起那点钱，是咽不下这口气：工作要求变成个人消费，不买就挨骂；买了还要熬几十个小时，盯着不能拖进度条的视频。

我知道这不是我们一家的事。太多普通人，也在用下班时间「还」这种任务：报销没有、选择没有、拒绝的勇气也被骂没了。

所以我想做点什么。做不了报销，改不了制度，但至少能让屏幕前的人少耗一点精力——**为爱发电，也是为自己和同类人出一口气。**

更完整的介绍见 [`PROJECT.md`](./PROJECT.md)。

---

## 适用场景

面向陕西继续教育等超星系网课学习页：登录进课、挂机连播、少点几次鼠标。

<table>
  <tr>
    <td width="50%" align="center">
      <img src="https://cz930.com/ruoyi-api/profile/upload/2026/12/04/cover_20261204230314A007.png" alt="学习平台登录页" />
      <br/>
      <sub>学习平台登录页</sub>
    </td>
    <td width="50%" align="center">
      <img src="https://cz930.com/ruoyi-api/profile/upload/2026/12/04/cover_20261204230401A008.png" alt="继续教育网首页" />
      <br/>
      <sub>继续教育网首页</sub>
    </td>
  </tr>
</table>

---

## 功能

| 能力 | 说明 |
| --- | --- |
| 开始 / 停止 | **每次进入页面默认停止**；点「开始」才自动化，点「停止」立刻暂停并关闭 |
| 自动下一集 | 视频 `ended` 后点击目录下一节，可优先未完成任务点 |
| 1x–10x 倍速 | 面板下拉选择；对抗页面周期性打回 1x |
| 自动播放 | 切集后自动点大播放按钮，减少卡住 |
| 常驻面板 | 左控制、右日志，可拖动 / 收起 / 隐藏 |
| iframe 适配 | 深入嵌套播放器，定位 `#video_html5_api` |

---

## 安装

1. 下载本仓库（Code → Download ZIP）或：

```bash
git clone https://github.com/SLDragon-cx330/chaoxing-auto-next.git
```

2. Chrome 打开 `chrome://extensions/`
3. 右上角打开 **开发者模式**
4. 点击 **加载已解压的扩展程序**
5. 选择本仓库文件夹
6. 打开网课学习页，左下角出现「超星自动下一集」面板

更新后：扩展页点 **重新加载**，网课页 `Ctrl+F5` 强刷。

---

## 使用提示

- 打开网课后先点面板 **开始**，需要中断时点 **停止**（会立刻暂停视频并关闭自动化）
- 先手动播一下，再挂机更稳（浏览器自动播放策略）
- 电脑电源设为「从不休眠」，浏览器保持打开
- 面板可点 **立即播放 / 手动下一节 / 重新扫描视频**
- 日志里若出现 `iframe 内找到 video`、`已点击播放按钮`，说明运行正常

---

## 声明

请遵守学校与平台规定。本项目仅供学习交流，**为爱发电、开源分享**；使用风险自负，作者不对账号封禁、成绩无效等后果负责。

---

## 目录结构

```
manifest.json   # MV3 扩展清单
content.js      # 内容脚本 / 面板 / 自动下一集
page-hook.js    # 页面上下文倍速与自动播放钩子
panel.css       # 常驻面板样式
popup.html      # 扩展弹窗提示
icons/          # 图标
```

## License

[MIT](./LICENSE) © SLDragon-cx330
