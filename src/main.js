const API_URL = "https://morning-butterfly-fcf7love2.miskat5807.workers.dev";

const app = document.querySelector("#app");

let playerId = localStorage.getItem("mnb_playerId") || "";
let playerName = localStorage.getItem("mnb_playerName") || "";
let roomCode = localStorage.getItem("mnb_roomCode") || "";
let room = null;
let pollingInterval = null;
let timerInterval = null;
let busy = false;
let lastRoomJSON = "";

const style = document.createElement("style");
style.textContent = `
*{box-sizing:border-box}
body{margin:0;background:#080d19;color:#f5f7ff;font-family:Arial,sans-serif}
button,input,select{font:inherit}
#app{max-width:520px;margin:auto;padding:18px;min-height:100vh}
h1{text-align:center;font-size:27px;color:#65e6c2}
h2{font-size:20px}
p{color:#b8c5d9;line-height:1.5}
.card{background:#121b2d;border:1px solid #263550;border-radius:18px;padding:18px;margin:14px 0}
input,select{width:100%;padding:14px;border-radius:11px;border:1px solid #34445f;background:#0b1424;color:white;margin:8px 0}
button{width:100%;padding:14px;border:0;border-radius:11px;background:#55dfbd;color:#07131b;font-weight:bold;margin:7px 0;cursor:pointer}
button.secondary{background:#263752;color:white}
button:disabled{opacity:.5}
.big{font-size:34px;font-weight:bold;text-align:center;color:#65e6c2}
.muted{color:#91a1ba;font-size:13px}
.row{display:flex;gap:10px}
.row>*{flex:1;min-width:0}
.score{display:flex;gap:10px}
.score div{background:#0b1424;padding:12px;border-radius:12px;flex:1;text-align:center;min-width:0}
.timer{font-size:38px;text-align:center;color:#ffd36b;font-weight:bold}
.attempt{padding:11px 3px;border-bottom:1px solid #293850;display:flex;justify-content:space-between;gap:10px}
.good{color:#65e6a8}.bad{color:#ff8d8d}
hr{border:0;border-top:1px solid #293850;margin:18px 0}
`;
document.head.appendChild(style);

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[c]);
}

async function api(path, method = "GET", data = null) {
  const response = await fetch(API_URL + path, {
    method,
    headers: {"Content-Type":"application/json"},
    body: data ? JSON.stringify(data) : undefined
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.success === false) {
    throw new Error(result.error || result.message || "Server error");
  }
  return result;
}

function saveSession() {
  localStorage.setItem("mnb_playerId", playerId);
  localStorage.setItem("mnb_playerName", playerName);
  localStorage.setItem("mnb_roomCode", roomCode);
}

function stopTimers() {
  clearInterval(pollingInterval);
  clearInterval(timerInterval);
}

function player(id) {
  return room?.players?.find(p => p.id === id);
}

function myPlayer() {
  return player(playerId);
}

function game() {
  return room?.game || {};
}

function attempts() {
  return game().attempts || [];
}

function homeScreen() {
  stopTimers();
  app.innerHTML = `
    <h1>MISTRADER<br>NUMBER BATTLE</h1>
    <p style="text-align:center">Play a real-time 1v1 number battle.</p>

    <div class="card">
      <h2>Create Room</h2>
      <input id="createName" maxlength="20" placeholder="Your name" value="${esc(playerName)}">
      <label>Number of rounds</label>
      <select id="rounds">
        <option value="5">5 Rounds</option>
        <option value="10">10 Rounds</option>
      </select>
      <button id="create">CREATE ROOM</button>
    </div>

    <div class="card">
      <h2>Join Room</h2>
      <input id="joinName" maxlength="20" placeholder="Your name" value="${esc(playerName)}">
      <input id="joinCode" maxlength="8" placeholder="Enter room code">
      <button id="join">JOIN ROOM</button>
    </div>
    <p class="muted" style="text-align:center">No login required.</p>
  `;

  document.querySelector("#create").onclick = createRoom;
  document.querySelector("#join").onclick = joinRoom;
}

async function createRoom() {
  const name = document.querySelector("#createName").value.trim();
  const rounds = Number(document.querySelector("#rounds").value);

  if (!name) return alert("Apna naam likho.");

  await runBusy(async () => {
    const result = await api("/api/rooms", "POST", {
      name,
      playerName: name,
      rounds
    });

    playerName = name;
    playerId = result.playerId;
    roomCode = result.code;
    room = result.room;
    saveSession();
    beginGameUpdates();
  });
}

async function joinRoom() {
  const name = document.querySelector("#joinName").value.trim();
  const code = document.querySelector("#joinCode").value.trim().toUpperCase();

  if (!name || !code) return alert("Naam aur room code bharo.");

  await runBusy(async () => {
    const result = await api(
      "/api/rooms/" + encodeURIComponent(code) + "/join",
      "POST",
      {name, playerName:name}
    );

    playerName = name;
    playerId = result.playerId;
    roomCode = result.code;
    room = result.room;
    saveSession();
    beginGameUpdates();
  });
}

async function runBusy(fn) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (e) {
    alert(e.message);
  } finally {
    busy = false;
  }
}

function beginGameUpdates() {
  lastRoomJSON = JSON.stringify(room);
  render();
  clearInterval(pollingInterval);
  pollingInterval = setInterval(refreshRoom, 1200);
}

// KEYBOARD FIX: focused input ke dauran render nahi hoga.
async function refreshRoom() {
  if (!roomCode || busy) return;

  const active = document.activeElement;

  const isTyping =
    active &&
    app.contains(active) &&
    (
      active.tagName === "INPUT" ||
      active.tagName === "TEXTAREA" ||
      active.tagName === "SELECT"
    );

  if (isTyping) return;

  try {
    const result = await api(
      "/api/rooms/" + encodeURIComponent(roomCode)
    );

    if (!result.room) return;

    const json = JSON.stringify(result.room);

    if (json !== lastRoomJSON) {
      room = result.room;
      lastRoomJSON = json;
      render();
    }
  } catch (e) {
    console.log(e.message);
  }
}

async function action(path, data = {}) {
  await runBusy(async () => {
    const result = await api(
      "/api/rooms/" + encodeURIComponent(roomCode) + path,
      "POST",
      {playerId, ...data}
    );

    if (result.room) {
      room = result.room;
      lastRoomJSON = JSON.stringify(room);
    }

    render();
  });
}

function lobbyScreen() {
  const players = room.players || [];

  app.innerHTML = `
    <h1>ROOM LOBBY</h1>
    <div class="card">
      <p class="muted">ROOM CODE</p>
      <div class="big">${esc(room.code)}</div>
      <button class="secondary" id="copy">COPY ROOM CODE</button>
      <h2>Players (${players.length}/2)</h2>
      ${players.map(p=>`
        <p>👤 <b>${esc(p.name)}</b> ${p.id === playerId ? "(You)" : ""}</p>
      `).join("")}
      <p>Rounds: <b>${room.rounds}</b></p>
      ${players.length < 2 ? "<p>Waiting for second player...</p>" : ""}
      ${players.length === 2 && players[0].id === playerId
        ? "<button id='start'>START ROUND 1</button>" : ""}
      ${players.length === 2 && players[0].id !== playerId
        ? "<p>Room creator will start the game.</p>" : ""}
    </div>
    <button class="secondary" id="leave">BACK TO HOME</button>
  `;

  document.querySelector("#copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      alert("Room code copied!");
    } catch {
      alert("Room code: " + room.code);
    }
  };

  document.querySelector("#leave").onclick = leaveRoom;

  const start = document.querySelector("#start");
  if (start) start.onclick = () => action("/start");
}

function timerValue() {
  const deadline = Number(game().deadline || 0);
  if (!deadline) return 10;
  return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}

function attemptList(list) {
  if (!list?.length) return "<p class='muted'>No attempts yet.</p>";

  return list.map((a, i) => {
    const result = String(a.result || "").toUpperCase();
    let label = result;

    if (result === "HIGHER") label = "Go Higher ↑";
    if (result === "LOWER") label = "Go Lower ↓";
    if (result === "CORRECT") label = "Correct!";
    if (result === "TIMEOUT") label = "Timeout";

    const cls = result === "CORRECT" ? "good" :
      result === "TIMEOUT" ? "bad" : "";

    return `<div class="attempt">
      <span>${i+1}. ${a.number === null ? "No guess" : esc(a.number)}</span>
      <b class="${cls}">${label}</b>
    </div>`;
  }).join("");
}

function gameScreen() {
  const g = game();
  const players = room.players || [];
  const setter = player(g.setterId);
  const guesser = player(g.guesserId);

  const completed = g.completed === true;
  const locked = g.secretLocked === true;

  app.innerHTML = `
    <h1>NUMBER BATTLE</h1>

    <div class="card">
      <div class="score">
        ${players.map(p => `
          <div>
            <b>${esc(p.name)} ${p.id === playerId ? "(You)" : ""}</b>
            <div class="big">${p.score || 0}</div>
            <small>Round wins</small>
          </div>
        `).join("")}
      </div>
      <p style="text-align:center">ROUND ${room.currentRound} / ${room.rounds}</p>
    </div>

    <div class="card">
      ${completed ? `
        <h2>Round ${room.currentRound} completed!</h2>
        <div class="big">${g.secretNumber ?? "?"}</div>
        <p>Secret number</p>
        <p>Round winner: <b>${esc(player(g.winnerId)?.name || "Player")}</b></p>
        <h2>All attempts</h2>
        ${attemptList(g.attempts)}
        ${players[0].id === playerId
          ? `<button id="next">${room.currentRound >= room.rounds ? "SHOW FINAL SUMMARY" : "START NEXT ROUND"}</button>`
          : "<p>Waiting for room creator...</p>"}
      ` : `
        <h2>Number setter</h2>
        <p><b>${esc(setter?.name || "Waiting...")}</b> must lock a secret number.</p>

        ${!locked && g.setterId === playerId ? `
          <p>Choose a secret number between 1 and 100.</p>
          <input id="secret" type="number" min="1" max="100" placeholder="Secret number">
          <button id="lock">LOCK SECRET NUMBER</button>
        ` : ""}

        ${!locked && g.setterId !== playerId
          ? "<p>Waiting for the number setter to lock the number...</p>" : ""}

        ${locked ? `
          <hr>
          <h2>Guessing turn</h2>
          <p><b>${esc(guesser?.name || "Player")}</b> is guessing.</p>

          ${g.guesserId === playerId ? `
            <div class="timer" id="timer">${timerValue()}s</div>
            <p>10 seconds per attempt. Unlimited attempts. Timeout counts as a wrong attempt.</p>
            <input id="guess" type="number" min="1" max="100" placeholder="Guess 1 to 100">
            <button id="submitGuess">SUBMIT GUESS</button>
          ` : "<p>Waiting for opponent's guess...</p>"}

          <h2>Attempt history</h2>
          ${attemptList(g.attempts)}
        ` : ""}
      `}
    </div>

    <button class="secondary" id="leave">LEAVE ROOM</button>
  `;

  const lock = document.querySelector("#lock");
  if (lock) lock.onclick = () => {
    const number = Number(document.querySelector("#secret").value);
    if (!Number.isInteger(number) || number < 1 || number > 100)
      return alert("Number 1 se 100 ke beech hona chahiye.");
    action("/lock", {number});
  };

  const submit = document.querySelector("#submitGuess");
  if (submit) submit.onclick = () => {
    const number = Number(document.querySelector("#guess").value);
    if (!Number.isInteger(number) || number < 1 || number > 100)
      return alert("Guess 1 se 100 ke beech hona chahiye.");
    action("/guess", {number});
  };

  const next = document.querySelector("#next");
  if (next) next.onclick = () => action("/next-round");

  document.querySelector("#leave").onclick = leaveRoom;

  clearInterval(timerInterval);

  if (locked && !completed && g.guesserId === playerId) {
    timerInterval = setInterval(() => {
      const el = document.querySelector("#timer");
      if (el) el.textContent = timerValue() + "s";
    }, 250);
  }
}

function summaryScreen() {
  const players = room.players || [];
  const history = room.history || [];

  const tied = players.length === 2 &&
    Number(players[0].score) === Number(players[1].score);

  const winner = players.slice().sort(
    (a,b) => Number(b.score) - Number(a.score)
  )[0];

  app.innerHTML = `
    <h1>FINAL MATCH SUMMARY</h1>
    <div class="card">
      <div class="big">${tied ? "DRAW!" : "🏆 " + esc(winner?.name || "Winner")}</div>
      <p style="text-align:center">Final Match Result</p>
      <div class="score">
        ${players.map(p => `
          <div>
            <b>${esc(p.name)}</b>
            <div class="big">${p.score || 0}</div>
            <small>Round wins</small>
          </div>
        `).join("")}
      </div>
    </div>

    ${history.map(h => `
      <div class="card">
        <h2>ROUND ${h.round}</h2>
        <p>Number setter: <b>${esc(player(h.setterId)?.name || "Player")}</b></p>
        <p>Guesser: <b>${esc(player(h.guesserId)?.name || "Player")}</b></p>
        <p>Secret number: <b>${h.secretNumber}</b></p>
        <p>Winner: <b>${esc(player(h.winnerId)?.name || "Player")}</b></p>
        <p>Total attempts: <b>${(h.attempts || []).length}</b></p>
        <h2>Complete attempt record</h2>
        ${attemptList(h.attempts || [])}
      </div>
    `).join("")}

    <button id="home">BACK TO HOME</button>
  `;

  document.querySelector("#home").onclick = leaveRoom;
}

function leaveRoom() {
  stopTimers();
  roomCode = "";
  room = null;
  lastRoomJSON = "";
  saveSession();
  homeScreen();
}

function render() {
  if (!room) return homeScreen();

  if (room.status === "waiting" || room.status === "ready") {
    return lobbyScreen();
  }

  if (room.status === "finished") {
    stopTimers();
    return summaryScreen();
  }

  return gameScreen();
}

async function restoreSession() {
  if (!roomCode || !playerId) return homeScreen();

  try {
    const result = await api(
      "/api/rooms/" + encodeURIComponent(roomCode)
    );

    room = result.room;

    if (!room.players?.some(p => p.id === playerId)) {
      throw new Error("Player session not found");
    }

    beginGameUpdates();
  } catch {
    roomCode = "";
    room = null;
    saveSession();
    homeScreen();
  }
}

restoreSession();
  
