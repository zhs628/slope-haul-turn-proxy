import { DurableObject } from "cloudflare:workers";

const roomPath = /^\/room\/([A-F0-9]{8})$/;
const buildPattern = /^[a-f0-9]{16}$/;
const protocol = { service: "slope-haul-relay", version: 2 };
const maxPlayers = 4;

function health(status = 200) {
  return Response.json(protocol, {
    status,
    headers: { "access-control-allow-origin": "*", "cache-control": "no-store" }
  });
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") return health(env.ROOMS ? 200 : 503);
    const room = roomPath.exec(url.pathname);
    if (!room) return new Response(null, { status: 404 });
    if (request.method !== "GET" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
      return new Response(null, { status: 426 });
    return env.ROOMS.get(env.ROOMS.idFromName(room[1])).fetch(request);
  }
};

export class RelayRoom extends DurableObject {
  rates = new WeakMap();

  fetch(request) {
    const params = new URL(request.url).searchParams;
    const role = params.get("role");
    const build = params.get("build");
    if (!buildPattern.test(build) || !["host", "guest"].includes(role))
      return new Response(null, { status: 400 });

    const existing = this.liveSockets();
    const host = existing.find(socket => socket.deserializeAttachment().id === "host");
    const hostState = host?.deserializeAttachment();
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    const response = new Response(null, { status: 101, webSocket: client });

    let error;
    if (role === "host" && host) error = "房间码冲突，请重新创建。";
    if (role === "guest") {
      if (!host) error = "房间已结束或房间码无效。请确认双方使用同一个 Worker。";
      else if (hostState.build !== build) error = "试玩版本不同，请退出并更新。";
      else if (existing.filter(socket => socket.deserializeAttachment().room === hostState.room).length >= maxPlayers)
        error = "房间已满。";
    }
    if (error) {
      server.send(JSON.stringify({ type: "error", error }));
      server.close(1008);
      return response;
    }

    const id = role === "host" ? "host" : crypto.randomUUID();
    const room = hostState?.room ?? crypto.randomUUID();
    server.serializeAttachment({ id, room, build });
    server.send(JSON.stringify({ type: "welcome", id }));
    if (host) this.deliver(host, { type: "joined", id });
    return response;
  }

  liveSockets() {
    return this.ctx.getWebSockets().filter(socket =>
      socket.readyState === WebSocket.OPEN && socket.deserializeAttachment());
  }

  deliver(socket, message) {
    try { socket.send(JSON.stringify(message)); } catch { /* The socket disconnected. */ }
  }

  webSocketMessage(socket, message) {
    const member = socket.deserializeAttachment();
    if (!member || typeof message !== "string" || message.length > 4608) {
      socket.close(1008);
      return;
    }
    const second = Math.floor(Date.now() / 1000);
    let rate = this.rates.get(socket);
    if (rate?.second !== second) {
      rate = { second, count: 0 };
      this.rates.set(socket, rate);
    }
    if (++rate.count > 300) {
      socket.close(1008);
      return;
    }
    let data;
    try { data = JSON.parse(message); } catch { return; }
    if (typeof data?.to !== "string" || typeof data.payload !== "string" || data.payload.length > 4096 ||
        (member.id === "host" ? data.to === "host" : data.to !== "host")) return;

    for (const target of this.liveSockets()) {
      const { id, room } = target.deserializeAttachment();
      if (room === member.room && id === data.to) {
        this.deliver(target, { type: "data", from: member.id, payload: data.payload });
        break;
      }
    }
  }

  webSocketClose(socket) {
    const member = socket.deserializeAttachment();
    if (!member) return;
    socket.serializeAttachment(null);
    for (const target of this.liveSockets()) {
      const { id, room } = target.deserializeAttachment();
      if (room !== member.room) continue;
      if (member.id === "host") target.close(4001, "Host left");
      else if (id === "host") this.deliver(target, { type: "left", id: member.id });
    }
  }

  webSocketError(socket) {
    this.webSocketClose(socket);
  }
}
