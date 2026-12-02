# 坡道牵引 · 个人代理

这个 Worker 为坡道牵引的四人房间转发游戏输入和状态。任何知道 Worker 链接的人都能创建房间。客人用房间码加入，房主退出后房间关闭。

1. 解压下载包。创建名为 `slope-haul-turn-proxy` 的 GitHub 仓库，初始化 README，把 `worker.mjs`、`wrangler.toml` 和 `README.md` 上传到仓库根目录。已有同名仓库时，直接替换根目录中的三个文件。
2. 在 Cloudflare 打开 **Workers & Pages → Create application → Connect GitHub** 并选择仓库。根目录保持默认，构建命令留空，部署命令使用 `npx wrangler deploy`。Worker 名称需要和 `wrangler.toml` 一致。Wrangler 会创建房间所需的 Durable Object，部署无需填写环境变量或密钥。
3. 复制 Cloudflare 提供的 `https://…workers.dev` 地址。在主机和客机的试玩 App 里打开「设置 → 个人代理 → 连接已有代理」，分别粘贴同一个地址并保存。房主创建房间后，将房间码发给客人。

旧版 TURN 工程升级后可沿用原来的 Worker 地址。双方更新 App 后，重新保存地址以启用新版中继。部署后的 `/health` 应返回 `{"service":"slope-haul-relay","version":2}`。
