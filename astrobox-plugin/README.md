# 腕上AI伴侣 · API Level 5

伴侣版本 1.1.8。使用支持 V5 的 AstroBox 导入。dist/ 提供 V5 分发文件，回退时可从 [旧版发布页](https://github.com/LiYH2008/miband10pro-ai/releases/tag/v1.1.14) 下载原版 V4。两版使用相同插件名，请勿同时运行。

## 结构

- web/ 使用 AstroBox Web SDK，打包时将 HTML、CSS 和 JS 合并成单个 index.html。
- src/guest.rs 接入 V5 设备、剪贴板、互联和定时器事件。src/sync.rs 管理配置推送、读取和超时。src/protocol.rs 沿用原有消息格式。
- 仅在主动点「保存方案」时将地址、模型和接口类型写入插件的 /data/profiles.json，最多保留 8 组。不要在地址或模型名里填密钥。切换服务地址时请重新填写密钥。
- 「读取配置」会从手环取回完整表单。未保存的修改在关闭页面后可能丢失。插件不转发模型请求，网桥仍由独立的 FetchBridge 提供。

## 构建

在 astrobox-plugin 目录中执行，需安装 Rust、Python 3 和 Node.js 22.12+。SDK 使用官方 [AstroBox 插件系统](https://github.com/AstralSightStudios/AstroBox-NG-Module-PluginSystem/tree/6910c2b12bc384f6603ac4b3f856460ec70859d6/sdk/v5) 源码。WIT 来自 [官方模板锁定的提交](https://github.com/AstralSightStudios/AstroBox-Plugin-WIT/tree/4eb0c0839f316aed147e60809fb347fd85e073fb)，许可文本随附于 wit/。

```powershell
rustup target add wasm32-wasip2
git clone https://github.com/AstralSightStudios/AstroBox-NG-Module-PluginSystem target/sdk-source
git -C target/sdk-source checkout 6910c2b12bc384f6603ac4b3f856460ec70859d6
npm install --no-save --package-lock=false --install-links ./target/sdk-source/sdk/v5
python scripts/build_dist.py --release --package --out ../dist/liyh-ai-companion-1.1.8.abp
```

## 测试

在 Windows 使用已安装的原生 Rust 工具链运行测试。页面测试需要 Playwright 与 Chromium，可用 CHROME_PATH 指定本机浏览器路径。

```powershell
cargo test --lib --locked --target x86_64-pc-windows-gnu
python -m zipfile -e ../dist/liyh-ai-companion-1.1.8.abp target/check-v5
node scripts/test_web.cjs target/check-v5/index.html
```

模拟测试不连接实际蓝牙设备。真机测试建议先读取，再推送，最后重新读取确认。确认方案在重新打开后仍可选用，密钥和提示词不会随方案保存。
