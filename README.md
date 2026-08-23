<p align="center">
  <img src="app-icon.png" width="88" alt="Free Radar">
</p>

<h1 align="center">Free Radar</h1>

<p align="center">
  <a href="https://github.com/rw0104/-free-radar/releases/latest"><img src="https://img.shields.io/github/v/release/rw0104/-free-radar?label=release&color=blue" alt="Release"></a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%2B-0078D4" alt="Windows">
  <img src="https://img.shields.io/badge/Tauri-2.x-24C8D8" alt="Tauri 2">
  <img src="https://img.shields.io/badge/Rust-1.92-DEA584" alt="Rust">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License"></a>
</p>

<p align="center">
  每 12 小时自动追踪 <a href="https://openrouter.ai/models">OpenRouter</a> 免费模型的上新与下架<br>
  A tiny desktop radar that watches OpenRouter's free models for you. Tauri 2 (Rust + system WebView), only a few MB.
</p>

![Free Radar 截图](docs/screenshot-light.png)

## ✨ 功能

- **定时巡检** — 每 12 小时自动抓取,启动即抓一次,支持一键手动刷新
- **上新 / 下架对比** — 任意两张快照 diff:新增绿色、下架红色,时间线涨跌一览
- **模型档案** — 每个模型的首次发现、最后出现、**下架时间**与在架状态
- **官方风格模态图标** — 文本 / 图像 / 音频 / 视频 / 文件,输入 → 输出一目了然
- **一键直达** — 点击模型名或 ↗ 按钮,直接在浏览器打开该模型的 OpenRouter 页面
- **明暗双主题** — 跟随系统自动切换,也可手动指定;支持减少动态等系统无障碍偏好
- **轻量** — 无内嵌 Chromium,使用系统 WebView2,安装包仅数 MB

## 📥 下载安装

前往 [Releases](https://github.com/rw0104/-free-radar/releases/latest):

| 文件 | 说明 |
|---|---|
| `free-radar_0.1.0_x64-setup.exe` | 安装版(NSIS,推荐) |
| `free-radar_0.1.0_x64_en-US.msi` | MSI 安装包 |
| `free-radar_0.1.0_x64_portable.exe` | 便携版,单文件直接运行 |

系统要求:Windows 10 / 11(x64,系统自带 WebView2)。

## 🛠 从源码构建

```powershell
git clone https://github.com/rw0104/-free-radar.git
cd -free-radar
npm install
npm run tauri dev     # 本地开发
npm run tauri build   # 构建安装包
```

前提:Node.js ≥ 18、Rust stable(MSVC 工具链)、WebView2(Win10/11 自带)。

## 🧭 工作原理

- **数据源**:`GET https://openrouter.ai/api/v1/models`(公开接口,无需鉴权)
- **免费判定**:模型 `id` 以 `:free` 结尾,或 `pricing.prompt` 与 `pricing.completion` 均为 `"0"`
- **快照存储**:`%APPDATA%\com.demo.free-radar\snapshots\<unix时间戳>.json`,永久可追溯
- **调度**:位于 Rust 端(tokio interval),应用运行期间每 12 小时触发;重新启动会补抓一次
- **下架时间口径**:`removed_at` = 该模型首次从快照中缺席的时刻(桌面端无法感知确切下架秒)

## 📌 Roadmap

- [ ] 系统托盘常驻,关闭窗口后继续巡检
- [ ] 开机自启
- [ ] 检测到上新 / 下架时弹出系统通知
- [ ] macOS / Linux 构建

## 📄 License

[MIT](LICENSE) © 2026 rw0104
