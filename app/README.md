# 智库安卓 App

这是独立安装的智库，不需要 SillyTavern。安装 GitHub Actions 的 `zhiku-android-apk` 产物中的 APK；安卓首次安装时按系统提示允许安装来自当前下载应用的文件。包名为 `com.iflove.zhiku`，版本号跟仓库 `package.json` 一致。

## 从酒馆搬画师库

1. 在已更新的酒馆智库中打开「设置 → 数据 → 导出全部（含原图）」。得到一个 ZIP，里面有画师库 JSON 与未缩小的原图。
2. 把 ZIP 传到手机。在 App 中打开「设置 → 数据 → 导入全部」，用系统文件选择器选这个 ZIP。导入前会询问是否替换当前库。
3. 导入后打开画师库，检查画师串、标签、例图、角色和衣柜；在设置里单独填 NovelAI key 与 AI 接口。密钥不会随画师库包导出。

普通「导出」JSON 不带图片；「打包给 AI 看」会缩图，不能代替完整迁移包。完整包可能含私密图片，请自行保管。

## App 功能范围

保留画师库、生图、历史生图、共享、角色与衣柜、氛围与角色参考、AI 翻译和读图、设置、问题记录。聊天相关入口隐藏：正文插图、生图标记、双击与选段生图、漫画、摘要、楼层按钮、魔棒菜单，以及读取酒馆角色卡、世界书和人设的功能。App 不提供酒馆 key 通道和酒馆 API / 预设选项。

图片与画师库保存在 App 私有数据目录。清除 App 数据会删除这些内容；先用「导出全部」备份。导出的文件通过安卓分享面板保存到手机或传给其他应用。

## 构建与签名

在仓库根目录运行 `node tools/build-extension.mjs` 生成 `runtime.js`，然后在 `app/` 运行 `npm ci && npm run build:shim`，最后回到根目录运行 `node tools/build-app.mjs`。此脚本仅复制现成的 `runtime.js` 并执行 Capacitor sync，不重建扩展。安卓工程使用 JDK 21 和 Capacitor 8；GitHub Actions 的 Node 为 22。

Actions 优先读取 `ZK_KEYSTORE_BASE64`、`ZK_KEYSTORE_PASS`、`ZK_KEY_ALIAS`、`ZK_KEY_PASS` 四个 GitHub Secrets。未配置时使用仓库内固定的 `zhiku-default.jks`，使同一签名的后续 APK 可覆盖安装。以后准备长期发布时应改为私有 Secrets 签名，并妥善保存密钥；切换签名的 APK 无法直接覆盖旧签名安装包。
