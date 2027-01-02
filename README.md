# 腕上AI · 小米手环 9 Pro / 10 Pro / 11

在手环上使用自己的 AI 接口，支持 OpenAI Chat Completions 和 Responses。可在手环上直接配置，也可通过 AstroBox 插件「腕上AI伴侣」同步配置。

**[下载快应用 v1.1.15](https://github.com/LiYH2008/miband10pro-ai/releases/download/v1.1.15/com.liyh.aichat.release.1.1.15.rpk)**　[旧版伴侣 V4](https://github.com/LiYH2008/miband10pro-ai/releases/download/v1.1.15/liyh-ai-companion-1.1.7.abp)　[GitHub Release](https://github.com/LiYH2008/miband10pro-ai/releases/tag/v1.1.15)　[历史更新](CHANGELOG.md)

[![通过 AstroBox 获取](https://astrobox.online/goab/zhcn/gray.svg)](https://abox.run/open?source=resv2&id=com.liyh.aichat&provider=OfficialV2) 「快应用」

[![通过 AstroBox 获取](https://astrobox.online/goab/zhcn/white.svg)](https://abox.run/open?source=plugin&name=%E8%85%95%E4%B8%8AAI%E4%BC%B4%E4%BE%A3) 「插件」

## 腕上AI伴侣 · API Level 5

[下载新版伴侣 ABP](https://github.com/LiYH2008/miband10pro-ai/raw/refs/heads/main/astrobox-plugin/dist/腕上AI伴侣.abp) · [构建与测试](astrobox-plugin/README.md)

适用于支持 API Level 5 的 AstroBox（2.3.0 起）。新版已完成电脑端测试，采用全新网页界面和 Rust 后端，支持深浅色模式、密钥显隐和 8 套本地配置方案。伴侣仅同步配置，网桥仍由独立的 FetchBridge 提供。

新版与旧版都标为 v1.1.7。若未提示更新，可手动导入上方新版 ABP。快应用 v1.1.15 无需重装。

## v1.1.15 · 小米手环 11 适配与双键盘

小米手环 9 Pro、10 Pro 和 11 共用一个 RPK。**小米手环 11 已通过模拟器测试，尚未完成实机验证。** 已安装腕上AI伴侣 v1.1.7 的用户只需更新快应用。

### 本次更新

- **适配手环 11 胶囊屏**。聊天、设置、关于、文本编辑和键盘根据屏幕比例切换布局。即使暂时无法识别机型，窄屏布局也能生效。
- **全键盘与九宫格可切换**。在「设置 → 输入偏好 → 键盘布局」选择，偏好保存在手环上。九宫格通过连点选择字母，中文候选可以展开翻页，每页最多 12 项。
- **扩充中文候选**。取消旧版每个拼音最多 15 个候选的限制，支持 415 个拼音音节。词组按需读取，读取失败时仍可输入单字。
- **改进机型识别**。手环 11 通过 FetchBridge 联网。识别超时或失败时，本次请求先走网桥，下次测试连接或发消息时重新识别。
- **重整项目目录**。核心逻辑、页面、键盘、图片和样式分开维护。宽屏与窄屏共用页面逻辑，沿用原有配置和对话存储键。

## 快速开始

| 机型 | 布局 | 联网方式 |
| --- | --- | --- |
| 小米手环 9 Pro | 336 × 480 宽屏 | 优先原生 Fetch，接口不可用或 HTTPS 探测失败时回退到 FetchBridge |
| 小米手环 10 Pro | 336 × 480 宽屏 | FetchBridge |
| 小米手环 11 | 212 × 520 窄屏 | FetchBridge |

1. 用 AstroBox 安装上方的 RPK。需要从电脑同步配置时，再安装伴侣 ABP。
2. 按上表启用独立的 **FetchBridge** 插件。伴侣只负责同步配置。两个插件同时监听需使用 **AstroBox v2.3.0 或更新版本**。
3. 在伴侣填写 Base URL、API Key 和模型名称，点击「推送到手环」，也可以在手环设置里直接填写。
4. 打开「设置 → 测试连接」，依次检查机型、配置、联网方式和 API 结果。首次联网若网桥无回应，请在 FetchBridge 中添加监听 `com.liyh.aichat`。

## 功能

### 手环快应用

- 点击聊天页顶部标题切换三段独立对话。等待回复时可以切换，回复会回到原对话。点击失败提示可重发原文，后续提问不会带上发送失败的消息。
- 只加载当前对话的完整记录。每段保存最近 30 条，界面显示最近 20 条，请求最多携带 10 条对话消息。系统提示词单独发送，模型输出上限为 1,000 token。
- 在「设置 → 输入偏好 → 键盘布局」中选择全键盘或九宫格。布局保存在手环上，适用于聊天和配置编辑。默认全键盘，左右滑动查看按键。
- [Vela 输入法组件](https://github.com/NEORUAA/Vela_input_method)的九宫格采用连点选字母。以输入 b 为例，连点两次 ABC。下一个字母也在 ABC 时，先点左上角确认。可直接点候选上屏，点下箭头展开，每页最多 12 项。切到英文后点 123 输入数字和符号。
- 设置页：OpenAI Chat / OpenAI Responses 双端点、Base URL（自动补 `/v1`）、API Key、模型名称、系统提示词、测试连接
- 关于页：版本、作者、免责声明、使用提示
- 配置接收：AstroBox 插件推送 / 拉取配置（`ai_config_push` / `ai_config_pull`）

### AstroBox 插件「腕上AI伴侣」

- 选择端点、填写 Base URL / API Key / 模型 / 系统提示词
- 一键拉起手环应用并推送配置，等待手环 `ai_config_ack` 确认
- 从手环读取现有配置回填
- 显示手环连接状态、应用是否安装、手环端版本

## 日志与隐私

插件不把互联报文原文写进日志，避免 API Key 随日志落盘：

- 收包日志只输出事件类型、字节长度和「Key 是否已设置」，不输出任何配置值。
- 解析失败时只记录 `unparsed <长度>`，同样不输出原文。
- 通用脱敏函数 `protocol::redact_secrets` 会掩码 `apiKey` / `token` / `secret` / `password` 等键，并把 `sk-...`、`Bearer ...` 形状的密钥替换成占位符，含 `payloadText` 二次编码的情况。
- API Key 默认隐藏，可手动切换显示。
- API Key 保存在手环本地存储。联网时，原生 Fetch 或 FetchBridge 将它作为 Authorization 请求头发给你配置的 API 服务。

单元测试覆盖了上述脱敏行为（`cargo test --lib --target x86_64-pc-windows-gnu`）。

## Base URL 规则

| 你填的 | 实际请求 |
| --- | --- |
| `https://api.openai.com` | `https://api.openai.com/v1/chat/completions` |
| `https://api.openai.com/v1` | 原样保留，不重复加 `/v1` |
| `https://xxx.com/api/v3` | 原样保留（识别 `/vN` 版本段） |
| `https://api.openai.com/v1/chat/completions` | 自动剥掉端点，只留 base |

端点选 `OpenAI Responses` 时，请求路径是 `.../responses`，请求体用 `instructions` + `input` 结构。

## 项目结构

```text
band-app/                   手环快应用
  src/
    core/                   AI 请求、会话、联网、配置同步与本地存储
    pages/                  聊天、设置、关于和文本编辑的页面模板与交互
    ui/
      shared/               共用样式
      wide/                 宽屏布局（9 Pro、10 Pro）
      narrow/               窄屏布局（手环 11）
    keyboard/               全键盘、九宫格、词库、编辑和输入偏好
    assets/                 应用图标 logo.png 和公共界面图片
    manifest.json           应用信息、权限和页面路由
  dist/                     本地构建生成的 RPK
astrobox-plugin/            腕上AI伴侣
tools/                      布局与联网、输入法、本地数据测试及开发工具
  legacy-pinyin/            旧版拼音实现，不随 RPK 分发
media/                      展示图片
downloads/                  已发布的快应用安装包
manifest_v2.json            AstroBox 分发清单
```

调整某一类屏幕时，修改 `ui/wide/` 或 `ui/narrow/` 中对应的同名 CSS 文件。机型识别在 `core/device.js`，联网路径选择在 `core/net.js`，配置同步在 `core/sync.js`。调整模型请求和对话持久化时，分别查看 `core/llm.js` 和 `core/sessions.js`。

## 构建与测试

在仓库根目录执行 `npm --prefix band-app test` 可运行三组本机测试，覆盖双屏布局与模拟联网、两套键盘与候选翻页、旧配置与会话兼容性。

手环端：

```powershell
cd band-app
npm install
npm test           # 本机模拟测试
npm run build      # 调试包，自签 debug 证书
npm run release    # 发布包写入 dist/，版本读取自 src/manifest.json
```

依赖 `aiot-toolkit` 2.0.5 与 `@aiot-toolkit/jsc`。仓库不包含任何签名私钥；`band-app/sign/` 已被 `.gitignore` 排除，构建发布包前请按 AIoT 文档配置自己的证书（或使用调试签名）。

伴侣插件使用官方 V5 SDK，详见[构建说明](astrobox-plugin/README.md)。

## 互联协议

插件 → 手环：

```json
{"type":"ai_config_push","config":{"endpoint":"openai","baseUrl":"https://api.openai.com","apiKey":"sk-...","model":"gpt-4o-mini","systemPrompt":"..."}}
{"type":"ai_config_pull"}
{"type":"ai_ping"}
```

手环 → 插件：

```json
{"type":"ai_config_ack","ok":true,"message":"已保存到本机","versionName":"1.1.15","versionCode":11015}
{"type":"ai_config","config":{...}}
{"type":"ai_pong","versionName":"1.1.15","versionCode":11015}
```

## 联网说明（重要，请先读）

9 Pro 优先原生直连，10 Pro、手环 11 和未识别机型使用 FetchBridge。腕上AI伴侣只处理配置消息。以下协议仅适用于网桥路径。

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

- 本地方案仅保存服务地址、模型和接口类型。重开后可点「读取配置」恢复完整表单。
- 对同包名只允许一个监听者的 AstroBox 版本无法同时向两个插件投递消息。要让配置同步和联网共存，请使用支持向多个监听者分发消息的版本。
- 中文输入使用离线单字表及按需读取的词组分片。旧版拼音生成工具仅用于历史版本。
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
- [MiWear InterconnectFetch（FetchBridge 网桥）](https://github.com/AstralSightStudios/AstroBox-NG-Plugin-MiWear-InterconnectFetch)：为 10 Pro、手环 11 和无法原生直连的 9 Pro 转发请求。
- [无源流沙](https://www.bandbbs.cn/threads/14585)：小米手环开源界面规范与设计素材，1.1.7 界面重构参考其开源界面。

## 反馈与贡献

遇到问题请到 [Issues](https://github.com/LiYH2008/miband10pro-ai/issues) 提交，附上：

- 手环型号、手环端版本、插件版本
- 复现步骤与报错文案
- 如涉及联网，附 FetchBridge 状态和 AstroBox 日志片段（请先涂掉 API Key）

欢迎 Pull Request。提交前请确保不包含任何 API Key、签名私钥或本地配置。
