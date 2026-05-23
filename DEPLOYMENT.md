# 手机部署说明

这是一个零后端的静态 Web/PWA 应用，可以部署到 Vercel、Netlify、Cloudflare Pages 或任意 HTTPS 静态托管。

## 本地预览

```bash
npm run dev
```

然后打开 `http://127.0.0.1:5173/`。

## 手机访问

前置摄像头权限在手机浏览器中要求 HTTPS，只有 `localhost` 例外。部署后请使用 HTTPS 地址在手机上打开。

推荐流程：

1. 将整个项目上传到 GitHub。
2. 在 Vercel、Netlify 或 Cloudflare Pages 中导入该仓库。
3. 构建命令留空。
4. 输出目录填写项目根目录，或按平台选择静态站点根目录。
5. 部署完成后，用手机打开 HTTPS URL。
6. iOS Safari 可通过“分享 -> 添加到主屏幕”安装成类 App 体验。

## 隐私与性能

- 前置摄像头画面只在浏览器本地用于估算面部/凝视方向，不会上传到服务器。
- 眼动估算使用低频采样，shader 继续按 `requestAnimationFrame` 渲染。
- 如果手机发热或掉帧，可以降低 `main.js` 中的 shader DPR 上限或眼动采样频率。
