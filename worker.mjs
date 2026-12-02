const protocol = { service: "slope-haul-turn-proxy", version: 1 };

export default {
  async fetch(request, env) {
    const origin = request.headers.get("origin");
    const path = new URL(request.url).pathname;
    if (!env.APP_ORIGIN || origin !== env.APP_ORIGIN) {
      return Response.json({ error: "请在 Worker 设置正确的 APP_ORIGIN" }, { status: 403 });
    }
    const headers = {
      "access-control-allow-origin": origin,
      "access-control-allow-headers": "Authorization",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "cache-control": "no-store",
      "vary": "Origin"
    };
    const reply = (body, status = 200) => Response.json(body, { status, headers });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (!/^[a-f0-9]{64}$/.test(env.PROXY_KEY ?? "") || !env.TURN_KEY_ID || !env.TURN_API_TOKEN) {
      return reply({ error: "缺少 Worker 密钥或 TURN 配置" }, 503);
    }
    const provided = request.headers.get("authorization") ?? "";
    const expected = "Bearer " + env.PROXY_KEY;
    if (provided.length !== expected.length) return reply({ error: "连接密钥不匹配" }, 401);
    let difference = 0;
    for (let i = 0; i < expected.length; i++) difference |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
    if (difference) return reply({ error: "连接密钥不匹配" }, 401);
    if (path === "/health" && request.method === "GET") return reply(protocol);
    if (path !== "/ice" || request.method !== "POST") return reply({ error: "接口不存在" }, 404);
    try {
      const url = `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID)}/credentials/generate-ice-servers`;
      const response = await fetch(url, {
        method: "POST",
        headers: { authorization: `Bearer ${env.TURN_API_TOKEN}`, "content-type": "application/json" },
        body: JSON.stringify({ ttl: 3600 }),
        signal: AbortSignal.timeout(12_000)
      });
      if (!response.ok) return reply({ error: "Cloudflare TURN 发放凭据失败" }, 502);
      const result = await response.json();
      if (!Array.isArray(result.iceServers)) return reply({ error: "Cloudflare TURN 响应格式错误" }, 502);
      return reply({ ...protocol, iceServers: result.iceServers });
    } catch {
      return reply({ error: "Cloudflare TURN 暂时不可用" }, 502);
    }
  }
};
