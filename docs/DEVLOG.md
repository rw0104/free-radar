# Free Radar 开发文档

> OpenRouter 免费模型雷达 —— 每 12 小时自动抓取 OpenRouter 免费模型列表,
> 记录上新/下架历史,支持按种类筛选对比。
>
> 技术栈:Tauri 2.x(Rust 后端 + 系统 WebView)+ Vite + TypeScript(无前端框架)

---

## 需求清单

| # | 需求 | 状态 |
|---|------|------|
| 1 | 每 12 小时抓取一次 OpenRouter 免费模型列表 | ✅ Rust 后端 tokio 定时器 |
| 2 | 记录上新(新增模型)/下架模型 | ✅ 快照落盘 + diff 计算 |
| 3 | 使用时间记录(每次抓取时间、模型发布时间 created 字段) | ✅ 快照时间戳 + 模型 created 展示 |
| 4 | 区分模型种类(provider / 输入模态 / 输出模态 / 上下文长度) | ✅ 列表筛选 + 统计图 |
| 5 | 手动「立即刷新」 | ✅ |
| 6 | 开发过程文档化 | 🔄 本文档持续更新 |

## 关键决策记录

### D1 框架选型:Tauri 2.x(2026-08-23)
候选:Electron(重,内嵌 Chromium,~100MB)、Wails(Go)、Neutralino、Tauri 2。
选择 **Tauri 2**:Rust 后端性能好、使用 OS 原生 WebView、产物仅数 MB、v2 支持移动端,
是当前轻量化桌面框架事实标准。本机已具备 Node 24 + Rust 1.92 工具链。

### D2 数据源与「免费」判定(2026-08-23)
接口:`GET https://openrouter.ai/api/v1/models`(无需鉴权,实测返回 422 个模型)。
判定为免费:`id` 以 `:free` 结尾 **或** `pricing.prompt == "0"` 且 `pricing.completion == "0"`。
实测当前免费模型 22 个。解析采用宽容模式(逐字段提取,容忍上游 schema 变更)。

### D3 存储方案:JSON 快照文件而非 SQLite(2026-08-23)
每次抓取生成 `{unix时间戳}.json` 存于 `%APPDATA%/com.demo.free-radar/snapshots/`。
理由:数据量极小(每快照约几十 KB)、零额外编译依赖、天然可追溯;
历史查询在内存中完成即可。未来数据量大了可平滑迁移 SQLite。

### D4 调度位置:Rust 后端而非前端 setInterval(2026-08-23)
定时器放 Rust(tokio interval),应用运行期间即使最小化也稳定执行;
每次成功后向前端 emit `snapshot-updated` 事件驱动 UI 刷新。
注意:桌面应用关闭后进程退出,定时自然停止;下次启动会立即补一次抓取。

---

## 进度日志

### 2026-08-23
- [x] 环境检查:Node v24.16.0 / npm 11.13.0 / rustc 1.92.0 / Python 3.12.10
- [x] API 可用性验证:`/api/v1/models` 返回 422 个模型,22 个免费
- [x] create-tauri-app 脚手架(vanilla-ts 模板)
- [x] 后端实现:`lib.rs` 完成 —— reqwest 抓取 / 免费过滤 / 快照 JSON 落盘 /
      `diff_snapshots` 上新下架对比 / tokio interval 12h 定时器(启动即抓一次)/
      6 个 Tauri command(`refresh_now`、`list_snapshots`、`get_snapshot`、
      `latest_snapshot`、`diff_snapshots`、`get_interval_secs`)
- [x] 前端实现:`index.html + main.ts + styles.css`,双 Tab(当前列表 / 历史与上新),
      搜索 + 提供方/模态筛选 + 排序、提供方分布条形图、快照时间线(带涨跌标记)、
      双快照 diff(新增绿 / 下架红)、NEW 徽章(上架 <14 天)、12h 倒计时
- [x] 编译验证:cargo check ✅;tsc + vite build ✅(JS 仅 8KB)
- [x] Release 构建冒烟测试 ✅
      - `npm run tauri build` 产出:`free-radar.exe`(单文件)、
        MSI 安装包、NSIS 安装包
      - 启动后自动完成首抓:`%APPDATA%\com.demo.free-radar\snapshots\<ts>.json`(7.9KB)
      - 快照内容校验:total=422 free=22,name/provider/modality 解析正确

### 2026-08-23(图标重制)
- [x] D5 决策:弃用 Tauri 默认图标(与大量客户端撞脸),改为自绘「雷达扫描」专属 logo
      —— 深空圆角底板 + 同心雷达环 + 蓝色扫描扇面 + 白色中心枢纽 + 3 个绿色信号点
      (呼应「探测到免费模型」主题)
- [x] 生成脚本入库:`scripts/gen_icon.py`(Pillow 绘制,4x 超采样,可复现/可调色)
- [x] `npx tauri icon app-icon.png` 重生成全套平台图标(ico/icns/png/Square*/iOS/Android)
- [x] 修复:扫描扇面溢出圆角底板 —— 所有图层与底板 mask 做 `ImageChops.multiply` 裁剪;
      扇面收窄至 64°
- [x] 应用内顶栏 emoji 替换为真 logo(`src/assets/icon.png`)
- [x] 重新 `tauri build` 并冒烟验证通过(exe/MSI/NSIS 均已嵌入新图标)

### 2026-08-23(功能迭代:下架时间 / 直达链接 / 模态图标)
- [x] D6 决策:「下架时间」的口径 —— 桌面端无法感知模型确切下架时刻,
      采用快照链推断:`removed_at = 首次缺席的快照时间`,`last_seen = 最后一次在榜时间`。
      新增后端命令 `get_model_presence`:升序遍历全部快照,聚合出每个模型的
      first_seen / last_seen / removed_at / active
- [x] 新增「模型档案」Tab:状态(在架●绿/已下架●灰)、首次发现、最后出现、
      下架时间(红),支持搜索 + 状态筛选;已下架行淡化
- [x] 模型名与「↗」按钮可点击,经 tauri-plugin-opener 打开
      `https://openrouter.ai/<id>`(diff 视图的新增/下架条目同样可点)
- [x] 模态列改为 OpenRouter 官方风格图标:文本/图像/音频/视频/文件 五种内联 SVG
      徽章(输入→输出),悬停显示中文名与完整模态串;未知模态降级为首字母徽章
- [x] diff 视图条目补充「下架确认于/首次发现于 <快照时间>」
- [x] cargo check ✅ · tsc + vite build ✅ · tauri build + 冒烟测试 ✅
      (期间踩坑:旧进程未退出导致 exe 被占用 os error 5,杀进程后重试成功)

### 2026-08-23(图标嵌入修复 + Apple 设计语言重制界面)

**D7 决策:界面按 Apple 设计语言重制**(应用户要求,采用 apple-design skill)
- 半透明材质工具栏/状态栏:`backdrop-filter: blur(20px) saturate(180%)`,内容从其下滚过
- macOS 分段控件替代 Tab:滑动 thumb(transform 200ms ease-out)
- iOS 风格分组列表(group-header + 圆角 hairline 组体),系统蓝 accent(#007AFF/#0A84FF)
- **明暗双主题**:CSS 变量双套 token,默认跟随系统 `prefers-color-scheme`,
  工具栏 ◐/○/● 按钮手动循环(auto/light/dark),localStorage 持久化
- 即时按压反馈(`:active` scale 0.96,90ms);支持 `prefers-reduced-motion /
  reduced-transparency / contrast: more` 三项系统无障碍偏好
- 系统字体排印:负字重大标题、tabular-nums 数字、层级靠字重+字号

**布局挤压根因与修复**(用户截图:顶栏按钮被压成竖排、统计被裁)
- 根因:顶栏塞了两个完整日期时间串(各约 150px),1100px 最小窗宽下 flex 溢出
- 修复:工具栏时间改紧凑格式(当天只显示 HH:MM,悬浮看全量);
  统计区 `min-width: 0` 可压缩;1240/1120/1010/920px 四级断点逐级隐藏次要信息;
  内容改为单一滚动区,`max-width: 1240px` 居中,超宽屏不再拉伸

**exe 图标未更新根因与修复**(用户截图:任务栏仍是旧 Tauri 图标)
- 根因:只替换了 `icons/icon.ico` 而 Rust 源码未变,cargo 不重编,
  `tauri-build` 未把新图标嵌入 exe 资源
- 修复:`build.rs` 增加 `cargo:rerun-if-changed=icons/icon.ico`,
  重编后 exe 内嵌图标已验证为新雷达 logo(`ExtractAssociatedIcon` 提取确认)

**验证**:`PrintWindow` 真机截图 —— 浅色主题渲染正确、分段控件/分组列表/模态图标/
NEW 徽章/紧凑统计全部就位,响应式断点生效(约 955 CSS px 下标签自动隐藏),
12h 定时器正常触发(状态栏显示抓取完成 + 倒计时 11时59分)

## 开发过程问题记录

| 时间 | 问题 | 处理 |
|------|------|------|
| Day1 | `cargo check` 报 `Snapshot` 未实现 `Deserialize`(从磁盘读回需要) | 给 `Snapshot`/`FreeModel` 补 `derive(Deserialize)` |
| Day1 | vite build 报 top-level await 不在默认 target 内 | Tauri 运行于系统 WebView2(现代内核),`vite.config.ts` 设 `build.target: "esnext"` |
| Day1 | release 构建警告 unused variable `ts` | 文件名时间戳仅用于过滤,改为布尔判断 |
| 图标 | 扫描扇面绘制超出圆角底板,左上角穿出 | 全图层与底板 mask 做 `ImageChops.multiply` 裁剪,扇面收窄至 64° |

## 构建产物位置

```
src-tauri\target\release\free-radar.exe                          # 单文件可执行
src-tauri\target\release\bundle\msi\free-radar_0.1.0_x64_en-US.msi
src-tauri\target\release\bundle\nsis\free-radar_0.1.0_x64-setup.exe
```

## 运行时数据目录

```
%APPDATA%\com.demo.free-radar\snapshots\<unix秒>.json   # 每次抓取一张快照
```

## 数据结构

```
Snapshot {
  fetched_at_unix : i64      // 抓取时刻(Unix 秒)
  total_models    : usize    // 当日全量模型数
  free_count      : usize    // 免费模型数
  models          : [FreeModel]
}
FreeModel {
  id, name, provider,        // provider 取 id 首段,如 "nvidia"
  created,                   // 模型上架时间(API created 字段)
  context_length,
  modality,                  // 如 "text+image->text"
  input_modalities, output_modalities
}
```

## 已知限制 / TODO
- 应用关闭期间不抓取(重启即补抓);如需后台常驻可加系统托盘或开机自启(TODO)
- 未做托盘图标与开机自启(TODO)
