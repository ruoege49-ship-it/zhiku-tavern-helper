# 智库 APP

不用酒馆、单独能用的 NovelAI 生图 APP。作者：if love

网页（`www/`）用 Capacitor 包成安卓 APP，最低 Android 8。

## 怎么拿到 APK

用 GitHub 自动打包，不用在自己电脑上装安卓工具。

1. 打开本仓库 `app-android-0.2` 分支的 **Actions** 页，进入最新一次成功的「打包智库 APK」。
2. 在 Artifacts 下载 `zhiku-app-apk`，解压得到 `zhiku-app-0.2.0.apk`，传到安卓手机并安装。

`signing/debug.keystore` 是固定签名。以后的版本用同一个签名打，可以直接覆盖安装，数据不会丢。别删这个文件。

## 搬画师库和其他数据

打开 App 的「画师」→「导入数据」，选择酒馆版导出的智库 JSON、画师串包 JSON，或 App「设置」→「数据」导出的完整 ZIP。导入前会自动备份。完整 ZIP 包含画师例图、角色头像、衣服图片、参考图和历史图片；导入后会把图片路径改成这台手机上的路径。

导入前会显示分类和处理方式：同名跳过、同名覆盖、全部替换。接口 key 不会从导入包写入本机。设置 → 数据里可以导出完整包、设置自动备份，设置 → 日志可查看最近 7 天的请求与错误。

酒馆版只有 JSON 时，里面的 `/user/` 图片路径仍指向原酒馆。需要在 App 的「设置」→「数据」填酒馆地址才能读取这些图片；离线搬图请使用包含图片的完整 ZIP。

## 新增整理与分享

画师库长按画师串或画师，可以拉黑、分享口令或删除。拉黑项仍可手动生图；随机选串会跳过。删除的画师串、角色、衣服、固定词和图片先进入设置 → 回收站，默认保留 7 天，可恢复。画师串编辑页的「记录」保存最近 30 版。

生图输入和画师串输入可展开编辑，支持撤销、重做和常用片段。设置 → 数据可从剪贴板导入口令，或从相册识别二维码。画师库右上角的放大镜可选图查找相似例图。

批量生图时会发通知，通知栏显示数量和文字进度，并提供暂停、停止操作。当前使用本地通知，锁屏后系统可能暂停 WebView；开始批量时 App 会提示这一点。口令可以生成二维码和图片卡；勾选例图后若二维码装不下，会自动关掉例图。

## 在电脑上构建（可选）

要 Node 20、JDK 17、Android SDK（platforms;android-34、build-tools;34.0.0）。

```
npm install
npm install @capacitor-community/media@^6.0.0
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
| `www/js/app.js` | 生图页、参数、历史、看图、参考图、选角色、固定词 |
| `www/js/lib.js` | 画师库 |
| `www/js/settings.js` | 设置：NovelAI、AI 预设、接口、数据导入导出 |

字体是思源黑体（Noto Sans CJK SC，SIL OFL 1.1），按 GB2312 常用字裁过，在 `www/fonts/`。
