const TURN_SECONDS = 30;
const DISCONNECT_SECONDS = 60;
const MAX_CONSECUTIVE_TIMEOUTS = 4;
const MAX_CHAT_MESSAGES = 200;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function response(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function verifyFirebaseToken(token, projectId) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid token");

  const decode = s => JSON.parse(atob(s.replace(/-/g, "+").replace(/_/g, "/")));
  const header = decode(parts[0]);
  const claims = decode(parts[1]);

  if (header.alg !== "RS256" || !header.kid) throw new Error("Invalid token algorithm");

  const keysResponse = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  if (!keysResponse.ok) throw new Error("Could not verify Firebase keys");

  const keys = await keysResponse.json();
  const jwk = keys.keys.find(k => k.kid === header.kid);
  if (!jwk) throw new Error("Signing key not found");

  const publicKey = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const signature = Uint8Array.from(atob(parts[2].replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, signature, new TextEncoder().encode(parts[0] + "." + parts[1]));
  if (!valid) throw new Error("Invalid token signature");

  const now = Math.floor(Date.now() / 1000);
  if (
    claims.aud !== projectId ||
    claims.iss !== \`https://securetoken.google.com/\${projectId}\` ||
    !claims.sub ||
    claims.sub.length > 128 ||
    claims.exp <= now ||
    claims.iat > now ||
    claims.auth_time > now
  ) throw new Error("Expired or invalid Firebase session");

  return { uid: claims.sub, email: claims.email || "" };
}

function makeId() { return crypto.randomUUID(); }

function makeRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

async function readRoom(env, code) {
  const data = await env.ROOMS.get(code);
  return data ? JSON.parse(data) : null;
}

async function saveRoom(env, room) {
  await env.ROOMS.put(room.code, JSON.stringify(room));
}

function findUser(room, uid) {
  return room.players.find(p => p.uid === uid);
}

function createRound(room) {
  const index = (room.currentRound - 1) % 2;
  const setter = room.players[index];
  const guesser = room.players[1 - index];
  room.game = {
    setterId: setter.id,
    guesserId: guesser.id,
    secretNumber: null,
    secretLocked: false,
    attempts: [],
    deadline: null,
    completed: false,
    winnerId: null,
    result: null,
  };
}

function finishRound(room, result, winnerId = null) {
  const game = room.game;
  if (!game || game.completed) return;
  game.completed = true;
  game.result = result;
  game.winnerId = winnerId;
  game.deadline = null;
  room.history.push({
    round: room.currentRound,
    roundNumber: room.currentRound,
    setterId: game.setterId,
    guesserId: game.guesserId,
    secretNumber: game.secretNumber,
    attempts: [...game.attempts],
    attemptCount: game.attempts.length,
    winnerId,
    result,
  });
}

function calculateAttemptTotals(room) {
  return room.players.map(player => ({
    playerId: player.id,
    uid: player.uid,
    name: player.name,
    attempts: room.history
      .filter(r => r.guesserId === player.id)
      .reduce((sum, r) => sum + (r.attempts || []).length, 0),
  }));
}

function finishMatchByAttempts(room) {
  const totals = calculateAttemptTotals(room);
  let winnerId = null;
  if (totals[0].attempts < totals[1].attempts) winnerId = totals[0].playerId;
  else if (totals[1].attempts < totals[0].attempts) winnerId = totals[1].playerId;
  room.status = "finished";
  room.finalResult = { totals, winnerId, isDraw: winnerId === null, endReason: "COMPLETED" };
}

function finishMatchByPlayerOut(room, id) {
  if (room.status === "finished") return;
  const other = room.players.find(p => p.id !== id);
  if (room.game && !room.game.completed) finishRound(room, "PLAYER_OUT", other?.id);
  room.status = "finished";
  room.finalResult = {
    totals: calculateAttemptTotals(room),
    winnerId: other?.id || null,
    isDraw: !other,
    endReason: "PLAYER_OUT",
    outPlayerId: id,
  };
}

function finishMatchByDisconnect(room, id) {
  if (room.status === "finished") return;
  const other = room.players.find(p => p.id !== id);
  if (room.game && !room.game.completed) finishRound(room, "DISCONNECTED", other?.id);
  room.status = "finished";
  room.finalResult = {
    totals: calculateAttemptTotals(room),
    winnerId: other?.id || null,
    isDraw: !other,
    endReason: "DISCONNECTED",
    disconnectedPlayerId: id,
  };
}

function processTimeout(room) {
  const g = room.game;
  if (!g || g.completed || !g.secretLocked || !g.deadline || Date.now() < g.deadline) return false;
  const id = g.guesserId;
  g.attempts.push({ number: null, result: "TIMEOUT", time: Date.now() });
  room.timeoutStreaks[id] = (room.timeoutStreaks[id] || 0) + 1;
  if (room.timeoutStreaks[id] >= MAX_CONSECUTIVE_TIMEOUTS) finishMatchByPlayerOut(room, id);
  else g.deadline = Date.now() + TURN_SECONDS * 1000;
  return true;
}

function processDisconnect(room) {
  if (room.status !== "playing" || room.players.length !== 2) return false;
  const now = Date.now();
  const disconnected = room.players.find(p => now - Number(room.lastSeen[p.id] || 0) > DISCONNECT_SECONDS * 1000);
  if (!disconnected) return false;
  finishMatchByDisconnect(room, disconnected.id);
  return true;
}

function publicRoom(room, viewerId) {
  const copy = JSON.parse(JSON.stringify(room));
  if (copy.game && !copy.game.completed && copy.game.setterId !== viewerId) copy.game.secretNumber = null;
  delete copy.lastSeen;
  return copy;
}

async function handleRequest(request, env, user) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (path === "/") return response({
    success: true,
    message: "MISTRADER NUMBER BATTLE authenticated worker",
    version: "8.1",
    authenticated: true,
  });

  if (path === "/api/rooms" && method === "POST") {
    const body = await request.json();
    const name = String(body.name || body.playerName || "").trim();
    const rounds = Number(body.rounds);
    if (!name) return response({ success: false, message: "Player name required" }, 400);
    if (!Number.isInteger(rounds) || rounds < 3 || rounds > 10) return response({ success: false, message: "Select 3 to 10 rounds" }, 400);

    let code;
    while (await env.ROOMS.get(code = makeRoomCode())) {}
    const playerId = makeId();
    const now = Date.now();
    const room = {
      code,
      status: "waiting",
      rounds,
      roundsPerPlayer: rounds,
      totalRounds: rounds * 2,
      creatorId: playerId,
      players: [{ id: playerId, uid: user.uid, email: user.email, name: name.slice(0, 20) }],
      currentRound: 0,
      game: null,
      history: [],
      chat: [],
      timeoutStreaks: { [playerId]: 0 },
      lastSeen: { [playerId]: now },
      finalResult: null,
      createdAt: now,
    };
    await saveRoom(env, room);
    return response({ success: true, code, playerId, room: publicRoom(room, playerId) });
  }

  const join = path.match(/^\/api\/rooms\/([A-Z0-9]+)\/join$/);
  if (join && method === "POST") {
    const room = await readRoom(env, join[1]);
    if (!room) return response({ success: false, message: "Room not found" }, 404);
    if (room.status !== "waiting") return response({ success: false, message: "Game already started" }, 400);
    if (room.players.length >= 2) return response({ success: false, message: "Room is full" }, 400);
    if (room.players.some(p => p.uid === user.uid)) return response({ success: false, message: "You are already in this room" }, 400);
    const body = await request.json();
    const name = String(body.name || body.playerName || "").trim();
    if (!name) return response({ success: false, message: "Player name required" }, 400);
    const playerId = makeId();
    room.players.push({ id: playerId, uid: user.uid, email: user.email, name: name.slice(0, 20) });
    room.timeoutStreaks[playerId] = 0;
    room.lastSeen[playerId] = Date.now();
    await saveRoom(env, room);
    return response({ success: true, playerId, room: publicRoom(room, playerId) });
  }

  const match = path.match(/^\/api\/rooms\/([A-Z0-9]+)(?:\/(start|lock|guess|chat|heartbeat|next-round|leave))?$/);
  if (!match) return response({ success: false, message: "Route not found" }, 404);
  const code = match[1];
  const route = match[2] || "";
  const room = await readRoom(env, code);
  if (!room) return response({ success: false, message: "Room not found" }, 404);

  const ownedPlayer = findUser(room, user.uid);
  if (!ownedPlayer) return response({ success: false, message: "This account is not a player in this room" }, 403);

  const body = method === "POST" ? await request.json() : {};
  const playerId = ownedPlayer.id;

  if (route === "" && method === "GET") {
    let changed = false;
    if (room.status === "playing") {
      changed = processDisconnect(room) || changed;
      if (room.status === "playing" && room.game && playerId === room.game.guesserId) changed = processTimeout(room) || changed;
    }
    if (changed) await saveRoom(env, room);
    return response({ success: true, room: publicRoom(room, playerId) });
  }

  if (method !== "POST") return response({ success: false, message: "Method not allowed" }, 405);

  if (route === "leave") {
    if (room.status !== "finished") {
      finishMatchByPlayerOut(room, playerId);
      await saveRoom(env, room);
    }
    return response({ success: true, room: publicRoom(room, playerId) });
  }

  if (route === "heartbeat") {
    if (room.status !== "finished") {
      room.lastSeen[playerId] = Date.now();
      await saveRoom(env, room);
    }
    return response({ success: true, room: publicRoom(room, playerId) });
  }

  if (route === "chat") {
    if (room.status === "finished") return response({ success: false, message: "Chat is closed" }, 400);
    const message = String(body.message || "").trim();
    if (!message || message.length > 300) return response({ success: false, message: "Message must be 1 to 300 characters" }, 400);
    room.chat.push({ id: makeId(), playerId, uid: user.uid, name: ownedPlayer.name, message, time: Date.now() });
    room.chat = room.chat.slice(-MAX_CHAT_MESSAGES);
    room.lastSeen[playerId] = Date.now();
    await saveRoom(env, room);
    return response({ success: true, room: publicRoom(room, playerId) });
  }

  if (route === "start") {
    if (playerId !== room.creatorId) return response({ success: false, message: "Only room creator can start" }, 403);
    if (room.players.length !== 2 || room.status !== "waiting") return response({ success: false, message: "Room cannot start" }, 400);
    room.status = "playing";
    room.currentRound = 1;
    for (const p of room.players) {
      room.lastSeen[p.id] = Date.now();
      room.timeoutStreaks[p.id] = 0;
    }
    createRound(room);
  } else if (route === "lock") {
    const g = room.game;
    const n = Number(body.number);
    if (room.status !== "playing" || !g || playerId !== g.setterId || g.secretLocked) return response({ success: false, message: "Cannot lock number" }, 400);
    if (!Number.isInteger(n) || n < 1 || n > 100) return response({ success: false, message: "Number must be 1 to 100" }, 400);
    g.secretNumber = n;
    g.secretLocked = true;
    g.deadline = Date.now() + TURN_SECONDS * 1000;
    room.lastSeen[playerId] = Date.now();
  } else if (route === "guess") {
    const g = room.game;
    const n = Number(body.number);
    if (room.status !== "playing" || !g || playerId !== g.guesserId || !g.secretLocked || g.completed) return response({ success: false, message: "Guessing is not available" }, 400);
    if (Date.now() >= g.deadline) {
      processTimeout(room);
      await saveRoom(env, room);
      return response({ success: true, message: "Timeout counted", room: publicRoom(room, playerId) });
    }
    if (!Number.isInteger(n) || n < 1 || n > 100) return response({ success: false, message: "Guess must be 1 to 100" }, 400);
    const result = n === g.secretNumber ? "CORRECT" : n < g.secretNumber ? "HIGHER" : "LOWER";
    g.attempts.push({ number: n, result, time: Date.now() });
    room.timeoutStreaks[playerId] = 0;
    room.lastSeen[playerId] = Date.now();
    if (result === "CORRECT") finishRound(room, "CORRECT", g.guesserId);
    else g.deadline = Date.now() + TURN_SECONDS * 1000;
  } else if (route === "next-round") {
    if (playerId !== room.creatorId) return response({ success: false, message: "Only room creator can continue" }, 403);
    if (room.status !== "playing" || !room.game?.completed) return response({ success: false, message: "Round not complete" }, 400);
    if (room.currentRound >= room.totalRounds) finishMatchByAttempts(room);
    else {
      room.currentRound++;
      createRound(room);
    }
  } else {
    return response({ success: false, message: "Route not found" }, 404);
  }

  await saveRoom(env, room);
  return response({ success: true, room: publicRoom(room, playerId) });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
    try {
      if (!env.ROOMS) return response({ success: false, message: "ROOMS KV binding missing" }, 500);
      if (!env.FIREBASE_PROJECT_ID) return response({ success: false, message: "FIREBASE_PROJECT_ID missing" }, 500);
      const auth = request.headers.get("Authorization") || "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      if (!token) return response({ success: false, message: "Login required" }, 401);
      let user;
      try {
        user = await verifyFirebaseToken(token, env.FIREBASE_PROJECT_ID);
      } catch (e) {
        return response({ success: false, message: "Authentication failed: " + e.message }, 401);
      }
      return await handleRequest(request, env, user);
    } catch (e) {
      return response({ success: false, message: e.message || "Server error" }, 500);
    }
  },
};