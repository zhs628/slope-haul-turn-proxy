# 坡道牵引个人代理

此 Worker 向已认证的 App 客户端发放短期 WebRTC TURN 凭据。游戏客户端直接连接 Cloudflare TURN。Worker 没有公开转发任意 URL 的接口。

1. 在 Cloudflare Realtime 创建 TURN key，记录 key ID 和 token。
2. 将这个目录部署为 Cloudflare Worker。可用 Cloudflare 控制台配置工程，或使用 Wrangler。若试玩站用了自己的域名，修改 `APP_ORIGIN` 为实际站点源。
3. 在 Worker 设置秘密变量 `TURN_KEY_ID`、`TURN_API_TOKEN` 和 `PROXY_KEY`。连接用的 `PROXY_KEY` 是自定的 64 位小写十六进制密钥。可用 `openssl rand -hex 32` 生成。
4. 回到「设置 → 个人代理 → 连接已有代理」，填写 Worker 的 HTTPS 地址和 `PROXY_KEY`。保存时 App 会检查健康状态并尝试获取 TURN 凭据。
5. 进入新房间时 App 会向 Worker 申请短期凭据。需要测试中继时，在开房前开启「下次进房强制 TURN」，并在联机页确认连接显示「TURN 中继」。

Cloudflare 的 TURN key ID 和 token 都留在 Worker 的秘密变量中。部署和流量由你自己的 Cloudflare 帐户管理。
