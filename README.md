# 智库 APP

不用酒馆、单独能用的 NovelAI 生图 APP。作者：if love

网页（`www/`）用 Capacitor 包成安卓 APP，最低 Android 8。

## 怎么拿到 APK

用 GitHub 自动打包，不用在自己电脑上装安卓工具。

1. 在 GitHub 新建一个仓库，比如 `zhiku-app`，公开、私有都行。
2. 把这个文件夹里的**全部内容**传上去。`.github` 是隐藏文件夹，也要传。
3. 传完会自动开始打包。打开仓库的 **Actions** 页，等「打包智库 APK」变成绿勾，大概 5 到 8 分钟。没自动开始的话，点左边「打包智库 APK」→ 右边 Run workflow。
4. 点进那次运行，页面最下面 Artifacts 里的 `zhiku-app-apk` 就是安装包（zip 里是 `zhiku-app-0.1.0.apk`）。

`signing/debug.keystore` 是固定签名。以后的版本用同一个签名打，可以直接覆盖安装，数据不会丢。别删这个文件。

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
