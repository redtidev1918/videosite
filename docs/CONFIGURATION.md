# 配置视频站

中文 · [English](/en/CONFIGURATION.md)

[最小配置](https://github.com/redtidev1918/videosite/blob/main/videos.example.json)可以直接用作 videos.json。init 保留已有配置，add 注册工程内的文件。重复添加同一路径会跳过，标题和顺序可以直接编辑。ID 使用小写字母、数字、短横线或下划线，以字母或数字开头，需唯一并避开 Windows 设备名。

- 为单个视频增加 `"chapters": [3, {"time": 8, "title": "细节"}]` 可生成章节按钮，单位为秒。用 `"cover_at": 2` 指定封面时间。
- 设置顶层 `routes`，让首页和播放器显示线路菜单。每站使用相同的影片 ID 和线路配置。仅含数字序号的旧链接仍按原顺序定位，播放器切换时保留视频、进度及暂停状态。当前站按来源和路径识别，不会列为目标。也可单独使用旧版 `backup_url`。

```json
{"routes": [
  {"name": "Primary", "url": "https://example.org/gallery/"},
  {"name": "CDN", "url": "https://cdn.example.org/"},
  {"name": "Mirror", "url": "https://mirror.example.org/"}
]}
```

- `worker_name` 默认为 videosite，`worker_chunk_mib` 可选 1、2、4、8，默认 4。
- 工具探测视频信息，按高度保留不超过原片的 720p、540p、480p。更小的视频生成单档，奇数高度向下取偶数。支持静音、竖屏和多视频。自动档根据网络和窗口选择清晰度。可手动切档、调倍速和恢复进度。播放器内使用 K 暂停或继续，方向键跳转，M 静音，F 全屏，Esc 关闭。
- 顶层设置 `"collections": {"showcase": "作品展示"}`，影片设置 `"collection": "showcase"` 即可分组。访问 `#showcase` 直达该分组。访问 `?video=demo&t=3&paused=1#showcase` 打开指定视频并暂停在第 3 秒。
- 顶层可选 `"brand"`（`name`、`accent`、`mark: "slashes"|"dot"|"none"`、`links`）定制顶栏标识与主题强调色；可选 `"portfolio"`（`heading`、`subtitle`、`projects[]`）开启首屏作品总览，与分组详情页共享统一的无边框 16:10 封面卡片、左下角圆形液态玻璃播放珠和原生浅/深色切换；可选 `"hero": true|false` 控制宽幅轮播显隐。
- 顶层 `credits` 接受文本列表，用于在页脚显示作者、素材或音乐的署名，支持安全的行内 HTTPS 链接 `[显示名](https://...)`。
- `retain_hls_from` 可填写本地已验证的发布 ID 列表。换版期间，这些归档中的旧 HLS 媒体会保留在两个发布包里，供尚未刷新的页面读取。当前页面和 MP4 回退文件使用现行配置。

- **MP4 回退会公开原文件及其元数据**。请使用自己有权发布的媒体。建议采用浏览器支持的 H.264、可选 AAC 和 faststart。构建不会转码回退文件。
