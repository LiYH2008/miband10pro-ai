# 腕上AI · 小米手环 9 Pro / 10 Pro AI 聊天

[![通过 AstroBox 获取](https://astrobox.online/goab/zhcn/gray.svg)](https://abox.run/open?source=resv2&id=com.liyh.aichat&provider=OfficialV2) 「快应用」

[![通过 AstroBox 获取](https://astrobox.online/goab/zhcn/white.svg)](https://abox.run/open?source=plugin&name=%E8%85%95%E4%B8%8AAI%E4%BC%B4%E4%BE%A3) 「插件」

腕上AI 是适用于小米手环 9 Pro 和 10 Pro 的 Vela 快应用。可用 AstroBox 插件「腕上AI伴侣」从电脑同步接口配置。

- [下载 v1.1.14 快应用和伴侣 1.1.7](https://github.com/LiYH2008/miband10pro-ai/releases/tag/v1.1.14)　作者：LiYH
- 仓库：<https://github.com/LiYH2008/miband10pro-ai>
- 许可证：GNU Affero General Public License v3.0（AGPL-3.0）

## v1.1.14 · 三段独立对话与失败重发

腕上AI v1.1.14 已在小米手环 9 Pro 和 10 Pro 上通过实机测试。两款手环共用同一个 RPK。本次随附腕上AI伴侣 v1.1.7，已安装该版本的用户只需更新快应用。

- **三段独立对话**。点击聊天页顶部的对话标题即可切换，旧记录保留在对话 1。等待回复时也能切换，回复会回到原对话。清空操作只影响当前对话。
- **按需加载记录**。仅当前对话的完整历史常驻内存。每段本地保留最近 30 条聊天记录，界面显示最近 20 条，每次请求最多携带 10 条对话消息。
- **失败后可重发原文**。点失败提示即可重试，无需重新输入。直接发送新问题时，应用会跳过上次失败的提问，避免模型同时回答两个问题。

## v1.1.11 · 小米手环 9 Pro 和 10 Pro 联网与诊断

小米手环 9 Pro 和 10 Pro 均已通过实机测试，两款机型都能正常识别。

- 9 Pro 优先使用原生 Fetch。首次访问接口时先发送不带 API Key 的 GET 探测请求。原生接口缺失、HTTPS 探测失败或 5 秒内无响应时，自动改用 FetchBridge。
- 10 Pro 继续通过 FetchBridge 联网。无法识别机型时显示「未知设备」，也走网桥。
- 打开「设置 → 测试连接」，依次查看机型、配置、联网方式和 API 结果。缺少配置时也能查看机型。聊天后可在「联网诊断」查看最近一次请求的路径和状态。
- 降低重复计费风险。正式请求发出后，原生请求超时或报错不会再切换网桥重发，网桥发送确认丢失时也不会自动重发。请核对服务端记录后再决定是否重试。
- Chat Completions 和 Responses 两种接口共通过 18 项电脑模拟测试，每次测试服务端只收到一次 POST。

### 安装包

- 快应用 `com.liyh.aichat.release.1.1.11.rpk` 使用本地发布签名重新构建，包内版本为 1.1.11（11011）。已安装版本码 11012 的测试用户无需降级，功能相同。
- 腕上AI伴侣 `liyh-ai-companion-1.1.7.abp` 仅负责配置同步，已修复逐字输入时输入框失焦的问题。使用网桥时请另行启用 FetchBridge。两个插件同时监听需要 AstroBox v2.3.0 或以上版本。

## 伴侣 1.1.7 修复输入失焦

- 在 Base URL、API Key、模型名称和系统提示词里输入时，不再每个字符都重绘表单。
- 编辑内容实时记录，离开输入框后刷新「当前值」。剪贴板粘贴和清空可继续使用。

## 1.1.10 / 伴侣 1.1.6 连接诊断与监听共存

- 腕上AI伴侣负责配置同步，该版本的 AI 请求全部由 FetchBridge 转发。
- 伴侣在同一设备连接期间复用已登记的监听，检测到手环应用仍在运行时会复用现有页面。
- 设置页的「测试连接」区分缺少配置、网桥无回应、API 鉴权失败和连接成功。
- **监听共存要求 AstroBox v2.3.0 或更新版本。** 满足此要求时，可保持两个插件同时启用，在同步配置前后无需切换监听。

## 1.1.8 长聊与中文输入优化

- 聊天页最多显示最近 20 条消息，本地保存最近 30 条。每次发给模型的对话上下文仍为最近 10 条，系统提示词单独传入。
- 保留逐字显示，减少动画期间的布局计算和重复刷新。
- 中文输入最多保留 15 个候选，每页 3 个。候选栏改为点击翻页，减少按键和切换键盘页时的重复工作。
- 两种接口的输出预算均提升至 1,000 token。用户输入沿用原有长度限制。
- 电脑端已模拟验证 18 轮对话、重新打开聊天页，以及中英文各 1,000 token 的回复经网桥代码完整传递。此版本也已完成小米手环 10 Pro 实机测试。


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

## 功能

手环端（MD3 深色界面）

- 聊天页：气泡对话、逐字显示、思考中动画、失败重试条
- 26 键键盘：中英切换、拼音候选（415 音节 / 8500+ 汉字 / 2510 常用词，按真实字频排序）、数字符号层
- 设置页：OpenAI Chat / OpenAI Responses 双端点、Base URL（自动补 `/v1`）、API Key、模型名称、系统提示词、测试连接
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
- API Key 保存在手环本地存储。联网时，原生 Fetch 或 FetchBridge 将它作为 Authorization 请求头发给你配置的 API 服务。

单元测试覆盖了上述脱敏行为（`cargo test --lib --target x86_64-pc-windows-gnu`）。

## 快速开始

1. 安装手环端 **v1.1.14** 的 RPK 和腕上AI伴侣 **1.1.7** 的 ABP。可从 [Releases](https://github.com/LiYH2008/miband10pro-ai/releases) 下载，也可按下方「构建」章节生成安装包。
2. 使用 **AstroBox v2.3.0 或更新版本**连接手环，按需启用腕上AI伴侣。10 Pro 和需要回退网桥的 9 Pro 还需启用 FetchBridge。已有监听可以继续使用，首次联网超时时请在 FetchBridge 内添加 `com.liyh.aichat`。
3. 在伴侣里填写接口信息并点「推送到手环」，也可以直接在手环设置里填写。用手环上的「测试连接」确认联网。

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
npm run release    # 发布包：dist/com.liyh.aichat.release.1.1.14.rpk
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

9 Pro 优先原生直连，10 Pro 和未识别机型使用 FetchBridge。腕上AI伴侣只处理配置消息。以下协议仅适用于网桥路径。

FetchBridge 收到请求时可补齐自身列表条目。首次安装后，如果 AstroBox 宿主还没有为 FetchBridge 登记监听，需在 FetchBridge 里添加一次。联网协议如下：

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

**1.1.7 实机测试已通过**。已在小米手环 10 Pro 上完成 FetchBridge 联网端到端测试，握手、请求转发和响应接收均正常。若遇到请求超时，请先确认 FetchBridge 已监听 `com.liyh.aichat`，再查看设置页「联网诊断」中的请求 ID、状态码与响应片段。

## 已知限制

- 插件宿主没有 storage 接口，插件不保存配置；重开后点「读取手环配置」回填。
- 对同包名只允许一个监听者的 AstroBox 版本无法同时向两个插件投递消息。要让配置同步和联网共存，请使用支持向多个监听者分发消息的版本。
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
- [MiWear InterconnectFetch（FetchBridge 网桥）](https://github.com/AstralSightStudios/AstroBox-NG-Plugin-MiWear-InterconnectFetch)：为 10 Pro 和无法原生直连的 9 Pro 转发请求。
- [无源流沙](https://www.bandbbs.cn/threads/14585)：小米手环开源界面规范与设计素材，1.1.7 界面重构参考其开源界面。

## 反馈与贡献

遇到问题请到 [Issues](https://github.com/LiYH2008/miband10pro-ai/issues) 提交，附上：

- 手环型号、手环端版本、插件版本
- 复现步骤与报错文案
- 如涉及联网，附 FetchBridge 状态和 AstroBox 日志片段（请先涂掉 API Key）

欢迎 Pull Request。提交前请确保不包含任何 API Key、签名私钥或本地配置。
