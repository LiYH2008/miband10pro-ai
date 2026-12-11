# 腕上AI · 小米手环 10 Pro AI 聊天

[![通过 AstroBox 获取](https://astrobox.online/goab/zhcn/gray.svg)](https://astrobox.online/open?source=res&res=%E8%85%95%E4%B8%8AAI%E4%BC%B4%E4%BE%A3&provider=official)

一个给小米手环 10 Pro（Vela 快应用）用的 AI 聊天应用，外加一个 AstroBox 插件（都在同一仓库内），用来在电脑上把接口配置一键推到手表。

- 手环端：`band-app/` → `com.liyh.aichat.release.1.1.7.rpk`
- 电脑端：`astrobox-plugin/` → `腕上AI伴侣.abp`
- 版本：手环 1.1.7 / 插件 1.1.4　作者：LiYH
- 项目状态：初步测试版本，主流程已跑通；发现问题请提 Issue，欢迎 PR
- 仓库：<https://github.com/LiYH2008/miband10pro-ai>
- 许可证：GNU Affero General Public License v3.0（AGPL-3.0）

## 1.1.7 界面完全重构（HyperOS 风格）

界面参考 [无源流沙](https://www.bandbbs.cn/threads/14585) 的小米手环开源界面规范与设计素材重做，功能逻辑与通信协议未变。

- **配色换成 HyperOS 风格**：纯黑底 `#000000`、卡片 `#262626`、主色 `#0D84FF`，替换原 MD3 紫调；manifest 增加 `display.backgroundColor`，启动不再白闪。
- **新增位图资源目录 `src/common/ui/`**：AI 头像、返回、勾选、信息、更多、发送、连接状态、顶部/底部渐隐遮罩，形状与描边跟手环系统 UI 对齐。
- **聊天页重排**：顶部状态栏时钟 + 标题栏、AI 头像与名称、模型标签胶囊、空状态引导卡、思考中胶囊、独立的错误气泡样式，滚动区上下用渐隐遮罩收边。
- **设置页 / 关于页 / 输入页同步重排**：分组卡片、开关与芯片尺寸、行高、左右留白统一，设置项不再横向溢出。
- **键盘外观重做**：候选条保持 24 个候选横向滚动，键位尺寸、圆角、按压态与底行功能键按新规范重新绘制。
- 手环端版本 1.1.7（11007）。

## 插件 1.1.4 日志脱敏（官方源审核修订）

- 删除收包时打印完整互联报文的行为，改为只输出事件类型、字节长度与 Key 是否已设置。
- 新增 `protocol::redact_secrets`：敏感键名（`apiKey` / `token` / `secret` / `password` 等）整体掩码，`sk-...` 与 `Bearer ...` 形状密钥替换为占位符，`payloadText` 二次编码的内容也会先解开再清洗。
- 解析失败只记录 `unparsed <长度>`，不落原文。
- API Key 的「当前值」提示行改为首尾掩码，不再显示完整密钥。
- 新增 5 个脱敏单元测试，`cargo test --lib --target x86_64-pc-windows-gnu` 全部通过。

## 1.1.6 请求超时与候选词

- 手环端 HTTP 等待从 30 秒延长到 90 秒。此前 NewAPI 已计费、FetchBridge 显示 HTTP 正常，但手环端 30 秒先放弃等待，导致“电脑端成功、手环端超时”。
- 拼音候选从 5 个增加到 24 个，候选条改为横向滚动：默认显示约 5 个，左右滑动查看后面的候选。
- 每次按键或选字后候选条自动回到最左侧，首选字不会被滚出视野。
- 手环端版本升到 1.1.6（11006）。

## 1.1.1 互联通道修复（插件无法收发配置）

- **定时器事件没解包**：AstroBox v4 送达的 Timer payload 是 `{"kind":"timeout","payload":"do_push","timerId":N}` 信封，原实现直接与 `"do_push"` 比较，导致「推送到手环 / 读取配置」的延时任务从未执行。现在先解 `payload` 再分发。
- **注册时机错误**：原插件在设备连接时就注册互联，此时快应用尚未启动，通道随后失效。现在严格按「启动快应用 → 等 900ms → 注册互联 → 持续 hs_ping」的顺序，并在每轮重试时重新注册。
- **新增应用级握手**：插件每 600ms 发 `{"type":"hs_ping","session":...}`，手环回 `hs_pong` 后才发送配置，避免冷启动阶段消息被丢弃；16 次无响应才报错。
- 手环端 `plugin_link.js` 新增 `hs_ping` 应答（带版本号与当前配置），并保留原有 `ai_config_push / ai_config_pull / ai_ping` 协议。
- 插件版本升到 1.1.0，重新打包 `.abp`；手环端升到 1.1.1（11001）。

## 1.1.0 界面重构（针对第二轮真机反馈）

- **对话页被提示卡片撑满**：Vela 的 `scroll`/`div` 默认是 `flex-direction: row`，之前漏写 `column`，导致提示、气泡横排并被纵向拉伸。聊天、设置、关于页的滚动容器与卡片现在都显式纵向排列，子项加 `flex-shrink: 0`。
- **聊天页放不下键盘**：聊天页不再内嵌键盘，点击输入栏跳到独立 `pages/textinput` 输入页；输入页 56+80+36+302=474px，完整装在 480px 屏幕内。
- **键盘装不下**：改为 `swiper` 三页、每页 5 列大键：字母左半（qwert/asdfg/大写+zxcv）、字母右半（yuiop/hjkl/大写+bnm，含中英文标点）、数字符号页；左右滑动切换，底行固定「123/ABC、中/英、空格、退格、完成」。按键约 64×60px、字母 22px，单手点按不再误触。
- **DPI 偏小**：聊天正文 24px、标题 26px、设置项 20px、键盘字母 22px，输入栏 50px 高、发送键 72×50；设置行高 50px、芯片 38px。
- **设置页横向溢出**：`row-v` 改为 `flex: 1` + 单行省略，卡片不再被拉成整屏高。
- 关于页版本同步为 v1.1.0（11000）。

## 1.0.1 修复内容（针对第一轮真机反馈）

- **键盘打不进字**：组件 `$emit` 改为对象载荷（`{text}`），父页从 `e.detail.text` 取字符；按键行高从 34px 加到 44px，字号 17px，候选条 34px；键盘容器加 `flex-shrink:0`，聊天滚动区加 `min-height:0`，避免键盘被内容挤出屏幕。
- **整体 DPI 偏小**：聊天气泡 248→286px、正文 13→16px、输入栏 46→58px、发送键 56×34→64×44；设置页标题 20px、行高 34px、芯片 32px；关于页同步放大。
- **AstroBox 插件输入框不能改字**：插件 UI 的输入框是受控组件，收到 `INPUT` 事件后必须用新值重绘才会显示。现在每次输入都会更新状态并重绘（与官方 MiWear InterconnectFetch 插件同一做法）；同时去掉 `without_default_styles`，避免宿主默认输入样式被剥离。
- 插件每个字段新增「从剪贴板粘贴 / 清空」按钮：即使宿主输入框仍有兼容问题，也能把 Base URL、API Key 粘进去再推送。


## 功能

手环端（MD3 深色界面）

- 聊天页：气泡对话、逐字显示、思考中动画、失败重试条
- 26 键键盘：中英切换、拼音候选（415 音节 / 8500+ 汉字 / 2510 常用词，按真实字频排序）、数字符号层
- 设置页：OpenAI Chat / OpenAI Responses 双端点、Base URL（自动补 `/v1`）、API Key、模型名称、系统提示词、测试连接、清空对话
- 关于页：版本、作者、免责声明、使用提示
- 配置接收：AstroBox 插件推送 / 拉取配置（`ai_config_push` / `ai_config_pull`）

AstroBox 插件（`腕上AI伴侣`）

- 选择端点、填写 Base URL / API Key / 模型 / 系统提示词
- 一键拉起手环应用并推送配置，等待手环 `ai_config_ack` 确认
- 从手环读取现有配置回填（插件宿主没有持久化存储，重开插件后用它恢复表单）
- 显示手环连接状态、应用是否安装、手环端版本

## 日志与隐私

插件不把互联报文原文写进日志，避免 API Key 随日志落盘：

- 收包日志只输出事件类型、字节长度和「Key 是否已设置」，不输出任何配置值。
- 解析失败时只记录 `unparsed <长度>`，同样不输出原文。
- 通用脱敏函数 `protocol::redact_secrets` 会掩码 `apiKey` / `token` / `secret` / `password` 等键，并把 `sk-...`、`Bearer ...` 形状的密钥替换成占位符，含 `payloadText` 二次编码的情况。
- API Key 的「当前值」提示行只显示首尾片段，不显示完整密钥。
- API Key 只保存在手环本地存储，插件不上传到任何服务器。

单元测试覆盖了上述脱敏行为（`cargo test --lib --target x86_64-pc-windows-gnu`）。

## 快速开始

1. 获取手环端 rpk：从 [Releases](https://github.com/LiYH2008/miband10pro-ai/releases) 下载（如暂未上传，按下方“构建”章节生成），再用 AstroBox 的第三方应用安装功能安装（也可用小米运动健康的调试安装入口）。请把手环端更新到 **1.1.7**；插件依赖 `hs_ping` 握手，旧手环包不会应答。
2. 获取插件 `.abp`：从 Releases 下载或按“构建”章节生成，然后在 AstroBox → 插件 → 从本地安装，覆盖旧版后重启插件。
3. 在 AstroBox 插件市场安装并启用 **FetchBridge** 网桥，并在它里面把应用包名 `com.liyh.aichat` 设为「监听」（手环固件没有 `system.fetch`，联网必须由电脑侧转发）。
4. 打开插件，填写端点与密钥，点「推送到手环」；会先经历 1～3 秒“建立互通通道”，手环端回应后自动推送并显示成功。
5. 也可以完全跳过插件，直接在手环的「设置」里手动填写同样的内容。

## Base URL 规则

| 你填的 | 实际请求 |
| --- | --- |
| `https://api.openai.com` | `https://api.openai.com/v1/chat/completions` |
| `https://api.openai.com/v1` | 原样保留，不重复加 `/v1` |
| `https://xxx.com/api/v3` | 原样保留（识别 `/vN` 版本段） |
| `https://api.openai.com/v1/chat/completions` | 自动剥掉端点，只留 base |

端点选 `OpenAI Responses` 时，请求路径是 `.../responses`，请求体用 `instructions` + `input` 结构。

## 构建

手环端：

```powershell
cd band-app
npm install
npm run build      # 调试包，自签 debug 证书
npm run release    # 发布包：dist/com.liyh.aichat.release.1.1.7.rpk
```

依赖 `aiot-toolkit` 2.0.5 与 `@aiot-toolkit/jsc`。仓库不包含任何签名私钥；`band-app/sign/` 已被 `.gitignore` 排除，构建发布包前请按 AIoT 文档配置自己的证书（或使用调试签名）。

插件：

```powershell
cd astrobox-plugin
py -3 scripts/build_dist.py --release --package --target wasm32-wasip2
# 产物：dist/腕上AI伴侣.abp（内含 wasm + manifest.json + icon.png）
```

单测（协议编解码）：

```powershell
cargo test --target x86_64-pc-windows-msvc
```

## 互联协议

插件 → 手环：

```json
{"type":"ai_config_push","config":{"endpoint":"openai","baseUrl":"https://api.openai.com","apiKey":"sk-...","model":"gpt-4o-mini","systemPrompt":"..."}}
{"type":"ai_config_pull"}
{"type":"ai_ping"}
```

手环 → 插件：

```json
{"type":"ai_config_ack","ok":true,"message":"已保存到本机","versionName":"1.0.1","versionCode":10001}
{"type":"ai_config","config":{...}}
{"type":"ai_pong","versionName":"1.0.1","versionCode":10001}
```

## 联网说明（重要，请先读）

小米手环 10 Pro 的 Vela 固件没有实现 `system.fetch`，快应用自己发不出 HTTP 请求。AstroBox 的 Rust/WIT 插件接口里没有通用 HTTP 客户端（只有 `http-server`、`websocket`、`interconnect`），但它的 **JS 插件 SDK** 提供了 `AstroBox.network.fetch`——市面上「网桥 FetchBridge」正是用 JS 插件实现的转发器。

所以本项目采用方案一：手环端直接适配 **FetchBridge**，协议对齐其开源实现 `leset0ng/interconn-fetch`（手环端 `interconn-fetch-vela` + 插件端 `interconn-fetch-astrobox`）：

1. 首次通信需要 `__hs__` 握手：插件发 `{tag:"__hs__",count:0}`，手环回复 `count+1`，直到 `count>=2` 停止。`link.js` 已统一处理，业务层无感。
2. 请求：

```json
{"tag":"fetch","id":"f1-...","url":"https://...","options":{"method":"POST","headers":{...},"body":"..."}}
```

3. 响应：

```json
{"tag":"fetch","id":"f1-...","resp":{"status":200,"headers":{...},"body":"..."}}
```

`net.js` 解析时同时兼容 `status` / `statusCode` / `data.body` 等别名，方便换用其它网桥。

**仍需真机确认的部分**：本机没有装 FetchBridge，也没有连接手环做端到端验证。协议已按上述开源代码 1:1 对齐，若真机上仍超时，先确认 FetchBridge 里已对本应用包名 `com.liyh.aichat` 点了「监听」；再看聊天页/设置页的「网桥诊断」显示的 id、状态码与响应片段，据此调整 `net.js` 的 `pickStatus` / `pickBody`。

## 已知限制

- 插件宿主没有 storage 接口，插件不保存配置；重开后点「读取手环配置」回填。
- 配置插件与 FetchBridge 都会向同一包名注册互联监听。若你的 AstroBox 版本是「后注册者独占」，推送配置前可暂时关闭 FetchBridge 对该应用的监听，推送完成后再打开。
- 手环端词库为离线生成（`tools/gen_pinyin_dict.mjs`），新增词需要重新生成。
- 自签证书只适合测试；正式安装请用小米开发者证书重新签名。仓库不包含签名私钥。
- 本项目仅供学习与测试，接口费用、数据与合规责任由使用者自负。

## 许可证

本项目以 **GNU Affero General Public License v3.0（AGPL-3.0）** 发布，完整条款见 [LICENSE](LICENSE)。

如果你修改本项目并通过网络向他人提供服务，AGPL 要求你向用户提供对应的完整源代码。分发安装包时请同时保留本许可证与源码获取方式。

第三方数据与依赖的授权说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 致谢

本项目能跑通，离不开这些开源项目与社区工具：

- [AstroBox](https://github.com/AstralSightStudios/AstroBox-Repo)：跨平台穿戴设备工具箱，提供设备连接、快应用安装与插件运行时。
- [AstroBox 官方插件源](https://github.com/AstralSightStudios/AstroBox-NG-Plugin-Repo)：插件的分发与审核。
- [MiWear InterconnectFetch（FetchBridge 网桥）](https://github.com/AstralSightStudios/AstroBox-NG-Plugin-MiWear-InterconnectFetch)：手环固件没有 `system.fetch`，联网请求由它转发。
- [无源流沙](https://www.bandbbs.cn/threads/14585)：小米手环开源界面规范与设计素材，1.1.7 界面重构参考其开源界面。

## 反馈与贡献

当前是初步测试版本，功能可能继续调整。遇到问题请到 [Issues](https://github.com/LiYH2008/miband10pro-ai/issues) 提交，附上：

- 手环型号、手环端版本、插件版本
- 复现步骤与报错文案
- 如涉及联网，附 FetchBridge 状态和 AstroBox 日志片段（请先涂掉 API Key）

欢迎 Pull Request。提交前请确保不包含任何 API Key、签名私钥或本地配置。
