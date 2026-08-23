<p align="center">
  <img src="app-icon.png" width="88" alt="Free Radar">
</p>

<h1 align="center">Free Radar</h1>

<p align="center">
  <a href="https://github.com/rw0104/free-radar/releases/latest"><img src="https://img.shields.io/github/v/release/rw0104/free-radar?label=release&color=blue" alt="Release"></a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%2B-0078D4" alt="Windows">
  <img src="https://img.shields.io/badge/Tauri-2.x-24C8D8" alt="Tauri 2">
  <img src="https://img.shields.io/badge/Rust-1.92-DEA584" alt="Rust">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License"></a>
</p>

<p align="center">
  姣?12 灏忔椂鑷姩杩借釜 <a href="https://openrouter.ai/models">OpenRouter</a> 鍏嶈垂妯″瀷鐨勪笂鏂颁笌涓嬫灦<br>
  A tiny desktop radar that watches OpenRouter's free models for you. Tauri 2 (Rust + system WebView), only a few MB.
</p>

![Free Radar 鎴浘](docs/screenshot-light.png)

## 鉁?鍔熻兘

- **瀹氭椂宸℃** 鈥?姣?12 灏忔椂鑷姩鎶撳彇,鍚姩鍗虫姄涓€娆?鏀寔涓€閿墜鍔ㄥ埛鏂?- **涓婃柊 / 涓嬫灦瀵规瘮** 鈥?浠绘剰涓ゅ紶蹇収 diff:鏂板缁胯壊銆佷笅鏋剁孩鑹?鏃堕棿绾挎定璺屼竴瑙?- **妯″瀷妗ｆ** 鈥?姣忎釜妯″瀷鐨勯娆″彂鐜般€佹渶鍚庡嚭鐜般€?*涓嬫灦鏃堕棿**涓庡湪鏋剁姸鎬?- **瀹樻柟椋庢牸妯℃€佸浘鏍?* 鈥?鏂囨湰 / 鍥惧儚 / 闊抽 / 瑙嗛 / 鏂囦欢,杈撳叆 鈫?杈撳嚭涓€鐩簡鐒?- **涓€閿洿杈?* 鈥?鐐瑰嚮妯″瀷鍚嶆垨 鈫?鎸夐挳,鐩存帴鍦ㄦ祻瑙堝櫒鎵撳紑璇ユā鍨嬬殑 OpenRouter 椤甸潰
- **鏄庢殫鍙屼富棰?* 鈥?璺熼殢绯荤粺鑷姩鍒囨崲,涔熷彲鎵嬪姩鎸囧畾;鏀寔鍑忓皯鍔ㄦ€佺瓑绯荤粺鏃犻殰纰嶅亸濂?- **杞婚噺** 鈥?鏃犲唴宓?Chromium,浣跨敤绯荤粺 WebView2,瀹夎鍖呬粎鏁?MB

## 馃摜 涓嬭浇瀹夎

鍓嶅線 [Releases](https://github.com/rw0104/free-radar/releases/latest):

| 鏂囦欢 | 璇存槑 |
|---|---|
| `free-radar_0.1.0_x64-setup.exe` | 瀹夎鐗?NSIS,鎺ㄨ崘) |
| `free-radar_0.1.0_x64_en-US.msi` | MSI 瀹夎鍖?|
| `free-radar_0.1.0_x64_portable.exe` | 渚挎惡鐗?鍗曟枃浠剁洿鎺ヨ繍琛?|

绯荤粺瑕佹眰:Windows 10 / 11(x64,绯荤粺鑷甫 WebView2)銆?
## 馃洜 浠庢簮鐮佹瀯寤?
```powershell
git clone https://github.com/rw0104/free-radar.git
cd free-radar
npm install
npm run tauri dev     # 鏈湴寮€鍙?npm run tauri build   # 鏋勫缓瀹夎鍖?```

鍓嶆彁:Node.js 鈮?18銆丷ust stable(MSVC 宸ュ叿閾?銆乄ebView2(Win10/11 鑷甫)銆?
## 馃Л 宸ヤ綔鍘熺悊

- **鏁版嵁婧?*:`GET https://openrouter.ai/api/v1/models`(鍏紑鎺ュ彛,鏃犻渶閴存潈)
- **鍏嶈垂鍒ゅ畾**:妯″瀷 `id` 浠?`:free` 缁撳熬,鎴?`pricing.prompt` 涓?`pricing.completion` 鍧囦负 `"0"`
- **蹇収瀛樺偍**:`%APPDATA%\com.demo.free-radar\snapshots\<unix鏃堕棿鎴?.json`,姘镐箙鍙拷婧?- **璋冨害**:浣嶄簬 Rust 绔?tokio interval),搴旂敤杩愯鏈熼棿姣?12 灏忔椂瑙﹀彂;閲嶆柊鍚姩浼氳ˉ鎶撲竴娆?- **涓嬫灦鏃堕棿鍙ｅ緞**:`removed_at` = 璇ユā鍨嬮娆′粠蹇収涓己甯殑鏃跺埢(妗岄潰绔棤娉曟劅鐭ョ‘鍒囦笅鏋剁)

## 馃搶 Roadmap

- [ ] 绯荤粺鎵樼洏甯搁┗,鍏抽棴绐楀彛鍚庣户缁贰妫€
- [ ] 寮€鏈鸿嚜鍚?- [ ] 妫€娴嬪埌涓婃柊 / 涓嬫灦鏃跺脊鍑虹郴缁熼€氱煡
- [ ] macOS / Linux 鏋勫缓

## 馃搫 License

[MIT](LICENSE) 漏 2026 rw0104
