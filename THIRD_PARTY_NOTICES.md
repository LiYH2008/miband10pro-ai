# 第三方数据与依赖说明

本项目主体以 AGPL-3.0 发布。以下第三方数据/依赖保留各自许可证，分发时请一并保留本说明与对应许可证文本。

## Vela_input_method

- 组件、中文词库与键盘图标来自 [NEORUAA/Vela_input_method](https://github.com/NEORUAA/Vela_input_method/tree/b6afb1108d710e62d1e98a0466f26e1fa5e0faf4)，由[小米 Vela 拓展组件文档](https://iot.mi.com/vela/quickapp/zh/guide/developer-materials/extension-components.html#input-method)收录。
- Copyright (c) 2024 NEORUAA，MIT 许可证全文见 `band-app/src/keyboard/LICENSE.txt`。
- 腕上AI 采用矩形中英文全键盘和九宫格，调整候选分页、单字表加载、按键及宿主编辑事件。在上游单字表后补充旧版拼音表独有的音节和单字，保留其原有相对顺序。

## pinyin-pro

- 用途：生成拼音音节到汉字的映射表（`tools/data/dict1.mjs` 等）。
- 许可证：MIT License
- 版权：Copyright (c) 2022-present zh-lx
- 许可证全文：`tools/data/pinyin-pro-LICENSE.txt`
- 项目地址：<https://github.com/zh-lx/pinyin-pro>

## SUBTLEX-CH-CHR

- 用途：汉字字频排序（`tools/data/SUBTLEX-CH-CHR.json`）。
- 许可证：Creative Commons Attribution 4.0 International（CC BY 4.0）
- 来源：Cai, Q., & Brysbaert, M. (2010). SUBTLEX-CH: Chinese word and character frequencies based on film subtitles. PLoS ONE, 5(6), e10729.
- 数据地址：<https://doi.org/10.1371/journal.pone.0010729>
- 说明：本项目仅使用字频对候选字排序，未分发原始字幕语料。

## segmentit / jieba 词典

- 用途：生成常用词表与词频（`tools/data/words.json`）。
- 说明：`tools/extract_words.mjs` 从 segmentit 内置 jieba 词典抽取 2~4 字常用词，仅保留词语、拼音与词频，未分发完整词典。
- 项目地址：<https://github.com/linonetwo/segmentit>

## AstroBox 插件 WIT 定义

`astrobox-plugin/wit/deps/` 中的接口定义来自 AstroBox 插件开发工具链，仅用于构建本插件；其版权与许可证归 AstroBox 项目所有。

## 开发依赖

`aiot-toolkit`、`@aiot-toolkit/jsc`、`wit-bindgen`、`serde_json` 等仅用于构建，按各自许可证使用，不随本项目源代码再授权。
