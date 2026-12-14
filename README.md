# 智库 APP

不用酒馆、单独能用的 NovelAI 生图 APP。作者：if love

网页（`www/`）用 Capacitor 包成安卓 APP，最低 Android 8。

## 怎么拿到 APK

用 GitHub 自动打包，不用在自己电脑上装安卓工具。

1. 打开本仓库 `app-android-0.2.6` 分支的 Actions 页，进入成功的「打包智库 APK」。
2. 在页面底部下载 `zhiku-app-apk`，解压得到 `zhiku-app-0.2.6.apk`。

`signing/debug.keystore` 是固定签名。以后的版本用同一个签名打，可以直接覆盖安装，数据不会丢。别删这个文件。

0.2.6 源码包采用另一套页面结构，角色、衣柜、漫画和共享页仍显示「下一版做」。之前 `app-android-0.2` 分支中的这些功能保留在旧分支，尚未移植进此分支。安装 0.2.6 前先在旧版的「设置 → 数据」导出完整备份；不要把 0.2.6 当作旧版功能的完整升级。

本分支保留之前指定的应用图标；源码包自带的新图标没有覆盖它。

## 在电脑上构建（可选）

要 Node 20、JDK 17、Android SDK（platforms;android-34、build-tools;34.0.0）。

```
npm install
npm install @capacitor-community/media@^6.0.0
npm install @capacitor-community/keep-awake@^5.0.0
npx cap add android
sed -i 's/minSdkVersion = [0-9]*/minSdkVersion = 26/' android/variables.gradle
npx capacitor-assets generate --android
npx cap sync android
cp signing/debug.keystore ~/.android/debug.keystore
cd android && ./gradlew assembleDebug
```

## 在浏览器里调试

```
cd www && python3 -m http.server 8765
```

打开 `http://localhost:8765`。浏览器里 NovelAI 和 AI 接口会碰到跨域，只能配合模拟接口测；APP 里走原生请求（CapacitorHttp），没有跨域问题。

## 代码在哪

| 文件 | 做什么 |
|---|---|
| `www/js/lib/model.js` | 画师库数据结构、画师串解析，照搬酒馆版 `__mod_model`，不要手改 |
| `www/js/lib/nai.js` | NovelAI 请求体、返回解析、错误说明、排队重试，照搬酒馆版 `__mod_nai` |
| `www/js/lib/quality.js` | 各模型的质量词和负面预设，照搬酒馆版 |
| `www/js/lib/ai.js` | AI 接口、预设（能导入酒馆预设）、快捷修正、写成标签、认同人 |
| `www/js/lib/http.js` | 网络请求：APP 里走 CapacitorHttp，浏览器里走 fetch |
| `www/js/lib/db.js` | IndexedDB 存数据、自动备份；原图存 App 私有目录，缩略图单独存 |
| `www/js/app.js` | 生图页、参数、历史、看大图、参考图、选角色、固定词 |
| `www/js/lib.js` | 画师库、画师串编辑页 |
| `www/js/settings.js` | 设置：NovelAI、AI 预设、接口、数据导入（先确认再导）导出 |
| `www/js/queue.js` | 批量出例图、批量出图，排队存在本地，关掉再开接着出 |
| `www/js/extra.js` | 撤销重做、回收站、拉黑和黑名单、改动记录、常用片段、随机词卡、提示词体检、口令分享、看图找画师、开始用的引导 |
| `www/js/log.js` | 日志（每次请求都记，不记 key），复制、读剪贴板 |
| `www/js/kit.js` | 图标（一套线条图标）、设置行 |

字体是思源黑体（Noto Sans CJK SC，SIL OFL 1.1），按 GB2312 常用字裁过，在 `www/fonts/`。
