# DESIGN ATLAS Studio

Library 收录视觉风格、版式、字体和案例。Lab 支持输入自己的文案实时试排。Studio 根据图像比例、亮度、留白和标题关键词推荐参考，支持锁定设计元素、生成任务编号和导出 JSON。

## 公开风格参考页

[打开 DESIGN ATLAS 风格参考](https://raycao1122-droid.github.io/design-atlas/#studio)。公开页只用于浏览真实案例与复制风格参考到 ChatGPT，不收集照片、文案或任务。保留原有 Library、Lab、Studio 作为本地及私人部署流程。

公开页由 `python3 public_build.py <输出 HTML>` 生成，图片仍由原有解包脚本提供。解包后可用 `node tests/test_public_picker.cjs` 验证手机宽度、搜索和复制。

## 本地使用

打开 `index.html`，或运行 `python3 -m http.server 8000 --bind 127.0.0.1`。运行 `python3 assets/unpack_case_images.py`，即可校验并解压 178 张案例研究图，用于离线浏览。字体实验使用 Google Fonts，加载失败时显示系统替代字体。

## 私人部署

1. 将 `data/drive-metadata.example.json` 复制为 `data/drive-metadata.json` 并填入自己的核心档案、元素档案、任务和反馈目录 ID。
2. 运行 `python3 build.py`。修改元素表后，先运行 `python3 studio_build.py`，再运行一次构建。
3. 在 Google Apps Script 独立项目中建立 `Code`、`Config`、`Rules` 脚本和 `Index` HTML，复制 `gas/` 中对应文件及清单。
4. 部署为网页应用，执行身份选自己，访问权限设为「仅限自己」。首次使用需要 Google Drive 读写权限。
5. 网页中打开 Studio，保存一个任务，按编号重新检索。生产环境的 Google 授权与验收需要由部署账号完成。

Google Drive 使用 `deliverables/` 内的核心目录与元素目录。请将仓库里的配置留空，并在自己的项目内填写实际文件与目录 ID。

## 验证

解压图档并安装 Pillow 后运行 `python3 tests/validate_data.py`。用 `node tests/test_gas.cjs` 验证 Apps Script 服务逻辑。安装 Playwright 和 Chromium 后可运行 `node tests/test_browser.cjs`。Studio 测试使用本机 Drive 替身，运行前将 `ATLAS_ORIGINAL` 指向一张有权使用的测试照片，再运行 `node tests/test_studio.cjs`。

## 素材来源

案例索引记录作品来源和权利依据，馆藏图档的使用条件以对应机构说明为准。22 件当代案例的条目保留来源链接。字体许可文本位于 `data/font-licenses/`。
