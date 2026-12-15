
const API_URL = "https://purple-surf-1f9amiskatloge.miskat5807.workers.dev";
const app = document.querySelector("#app");

const TURN_SECONDS = 30;

let playerId = localStorage.getItem("mnb_playerId") || "";
let playerName = localStorage.getItem("mnb_playerName") || "";
let roomCode = localStorage.getItem("mnb_roomCode") || "";
let room = null;

let pollTimer = null;
let heartbeatTimer = null;
let countdownTimer = null;
let busy = false;
let soundEnabled = localStorage.getItem("mnb_sound") === "on";
let audioContext = null;
let lastSoundSecond = -1;
let lastDeadline = 0;

const style = document.createElement("style");
style.textContent = `
*{box-sizing:border-box}
body{margin:0;background:#080d19;color:#f5f7ff;font-family:Arial,sans-serif}
#app{max-width:540px;margin:auto;padding:16px;min-height:100vh}
h1{text-align:center;color:#65e6c2;font-size:27px}
h2{font-size:20px}
p{color:#c0cce0;line-height:1.5}
.card{background:#121b2d;border:1px solid #263550;border-radius:17px;padding:17px;margin:14px 0}
input,select{width:100%;padding:14px;border-radius:10px;border:1px solid #34445f;background:#0b1424;color:white;margin:8px 0}
button{width:100%;padding:14px;border:0;border-radius:10px;background:#55dfbd;color:#07131b;font-weight:bold;margin:7px 0}
button.secondary{background:#263752;color:white}
button:disabled{opacity:.5}
.big{font-size:35px;text-align:center;font-weight:bold;color:#65e6c2}
.muted{font-size:13px;color:#91a1ba}
.row{display:flex;gap:10px}
.row>*{flex:1;min-width:0}
.players{display:flex;gap:10px}
.players>div{flex:1;min-width:0;background:#0b1424;padding:12px;border-radius:12px;text-align:center;overflow-wrap:anywhere}
.timer{font-size:40px;text-align:center;color:#ffd36b;font-weight:bold;margin:12px}
.attempt{display:flex;justify-content:space-between;gap:10px;padding:10px 2px;border-bottom:1px solid #293850}
.good{color:#65e6a8}.bad{color:#ff8d8d}
.secret{background:#0b1424;border:1px solid #55dfbd;border-radius:12px;padding:12px;text-align:center}
.chatBox{background:#0b1424;border:1px solid #263550;border-radius:12px;padding:12px;max-height:260px;overflow-y:auto;display:flex;flex-direction:column;gap:8px}
.chatMessage{background:#263752;border-radius:12px;padding:10px;max-width:88%;align-self:flex-start;overflow-wrap:anywhere}
.chatMessage.mine{background:#155343;align-self:flex-end}
.chatName{font-size:11px;color:#a9d9cc;font-weight:bold;margin-bottom:4px}
.chatTime{font-size:10px;color:#a0aec0;margin-top:5px}
.chatRow{display:flex;gap:7px;align-items:center}
.chatRow input{flex:1;min-width:0}
.chatRow button{width:55px;flex:none}
hr{border:0;border-top:1px solid #293850;margin:18px 0}
`;
document.head.appendChild(style);

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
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

function stopUpdates() {
  clearInterval(pollTimer);
  clearInterval(heartbeatTimer);
  clearInterval(countdownTimer);
  pollTimer = heartbeatTimer = countdownTimer = null;
  lastDeadline = 0;
}

function getPlayer(id) {
  return room?.players?.find(p => p.id === id);
}

function getGame() {
  return room?.game || {};
}

function getTotalRounds() {
  return Number(room?.totalRounds || Number(room?.rounds || 0) * 2);
}

function showError(error) {
  alert(error?.message || "Something went wrong.");
}

async function runBusy(fn) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (error) {
    showError(error);
  } finally {
    busy = false;
  }
}

// SOUND
function audio() {
  const AudioClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioClass) return null;
  if (!audioContext) audioContext = new AudioClass();
  return audioContext;
}

async function enableAudio() {
  const ctx = audio();
  if (ctx?.state === "suspended") await ctx.resume();
}

function tone(freq = 800, duration = 0.08, volume = 0.06) {
  if (!soundEnabled) return;
  try {
    const ctx = audio();
    if (!ctx || ctx.state !== "running") return;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + duration);
  } catch (error) {
    console.log(error);
  }
}

async function toggleSound() {
  soundEnabled = !soundEnabled;
  localStorage.setItem("mnb_sound", soundEnabled ? "on" : "off");
  if (soundEnabled) {
    await enableAudio();
    tone(900, 0.1, 0.08);
  }
  render();
}

function soundButton() {
  return `<button class="secondary" id="soundToggle">${soundEnabled ? "🔊 SOUND ON" : "🔇 SOUND OFF"}</button>`;
}

function connectSound() {
  const button = document.querySelector("#soundToggle");
  if (button) button.onclick = toggleSound;
}

// HOME
function homeScreen() {
  stopUpdates();
  app.innerHTML = `
    <h1>MISTRADER<br>NUMBER BATTLE</h1>
    <p style="text-align:center">Play a real-time 1v1 number battle.</p>

    <div class="card">
      <h2>Create Room</h2>
      <input id="createName" maxlength="20" placeholder="Your name" value="${esc(playerName)}">
      <label>Rounds per player</label>
      <select id="rounds">
        ${Array.from({length:8},(_,i)=>{
          const n=i+3;
          return `<option value="${n}">${n} rounds each (${n*2} total)</option>`;
        }).join("")}
      </select>
      <button id="create">CREATE ROOM</button>
    </div>

    <div class="card">
      <h2>Join Room</h2>
      <input id="joinName" maxlength="20" placeholder="Your name" value="${esc(playerName)}">
      <input id="joinCode" maxlength="8" placeholder="Enter room code">
      <button id="join">JOIN ROOM</button>
    </div>
    ${soundButton()}
    <p class="muted" style="text-align:center">No login required.</p>
  `;

  document.querySelector("#create").onclick = createRoom;
  document.querySelector("#join").onclick = joinRoom;
  connectSound();
}

async function createRoom() {
  const name = document.querySelector("#createName").value.trim();
  const rounds = Number(document.querySelector("#rounds").value);
  if (!name) return alert("Apna naam likho.");

  await runBusy(async () => {
    const result = await api("/api/rooms", "POST", {
      name, playerName:name, rounds
    });
    playerName = name;
    playerId = result.playerId;
    room = result.room;
    roomCode = result.code || result.room.code;
    saveSession();
    beginUpdates();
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
    room = result.room;
    roomCode = result.room.code || code;
    saveSession();
    beginUpdates();
  });
}

// ROOM UPDATES
function beginUpdates() {
  stopUpdates();
  render();
  pollTimer = setInterval(refreshRoom, 1800);
  heartbeatTimer = setInterval(sendHeartbeat, 15000);
}

async function sendHeartbeat() {
  if (!roomCode || !playerId || document.visibilityState !== "visible") return;
  try {
    await api(
      "/api/rooms/" + encodeURIComponent(roomCode) + "/heartbeat",
      "POST",
      {playerId}
    );
  } catch (error) {
    console.log("Heartbeat:", error.message);
  }
}

async function refreshRoom() {
  if (!roomCode || !playerId || busy) return;

  const active = document.activeElement;
  if (active && app.contains(active) &&
      ["INPUT","TEXTAREA","SELECT"].includes(active.tagName)) return;

  try {
    const result = await api(
      "/api/rooms/" + encodeURIComponent(roomCode) +
      "?playerId=" + encodeURIComponent(playerId)
    );
    if (!result.room) return;
    const newRoom = result.room;
    if (JSON.stringify(newRoom) !== JSON.stringify(room)) {
      room = newRoom;
      render();
    }
  } catch (error) {
    console.log("Refresh:", error.message);
  }
}

async function action(path, data = {}) {
  await runBusy(async () => {
    const result = await api(
      "/api/rooms/" + encodeURIComponent(roomCode) + path,
      "POST",
      {playerId, ...data}
    );
    if (result.room) room = result.room;
    render();
  });
}

function leaveRoom() {
  stopUpdates();
  room = null;
  roomCode = "";
  playerId = "";
  localStorage.removeItem("mnb_roomCode");
  localStorage.removeItem("mnb_playerId");
  homeScreen();
}

// LOBBY
function lobbyScreen() {
  const players = room.players || [];
  app.innerHTML = `
    <h1>ROOM LOBBY</h1>
    <div class="card">
      <p class="muted">ROOM CODE</p>
      <div class="big">${esc(room.code)}</div>
      <button class="secondary" id="copy">COPY ROOM CODE</button>
      <h2>Players (${players.length}/2)</h2>
      ${players.map(p => `<p>👤 <b>${esc(p.name)}</b> ${p.id===playerId?"(You)":""}</p>`).join("")}
      <p>Rounds per player: <b>${room.rounds}</b></p>
      <p>Total match rounds: <b>${getTotalRounds()}</b></p>
      ${players.length < 2 ? "<p>Waiting for second player...</p>" : ""}
      ${players.length === 2 && players[0].id === playerId
        ? `<button id="start">START MATCH</button>` : ""}
      ${players.length === 2 && players[0].id !== playerId
        ? "<p>Room creator will start the game.</p>" : ""}
    </div>
    ${soundButton()}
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
  connectSound();
}

// TIMER
function timerValue() {
  const deadline = Number(getGame().deadline || 0);
  if (!deadline) return TURN_SECONDS;
  return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}

function startTimer() {
  clearInterval(countdownTimer);
  const g = getGame();

  if (!g.secretLocked || g.completed || !g.deadline) return;

  const deadline = Number(g.deadline);
  if (deadline !== lastDeadline) {
    lastDeadline = deadline;
    lastSoundSecond = -1;
  }

  countdownTimer = setInterval(() => {
    const seconds = timerValue();
    const element = document.querySelector("#timer");
    if (element) element.textContent = seconds + "s";

    if (soundEnabled && seconds > 0 && seconds !== lastSoundSecond) {
      lastSoundSecond = seconds;
      tone(seconds <= 3 ? 1250 : 760, 0.08, seconds <= 3 ? 0.12 : 0.05);
    }
    if (seconds === 0) {
      tone(430, 0.3, 0.12);
      clearInterval(countdownTimer);
    }
  }, 200);
}

// ATTEMPTS
function attemptList(list = []) {
  if (!list.length) return `<p class="muted">No attempts yet.</p>`;

  return list.map((attempt, index) => {
    const result = String(attempt.result || "").toUpperCase();
    let label = result;
    if (result === "HIGHER") label = "Go Higher ↑";
    if (result === "LOWER") label = "Go Lower ↓";
    if (result === "CORRECT") label = "Correct!";
    if (result === "TIMEOUT") label = "Timeout";

    const cls = result === "CORRECT" ? "good" :
      result === "TIMEOUT" ? "bad" : "";

    return `<div class="attempt">
      <span>${index+1}. ${attempt.number == null ? "No guess" : esc(attempt.number)}</span>
      <b class="${cls}">${label}</b>
    </div>`;
  }).join("");
}

// CHAT
function chatHTML() {
  const messages = room.chat || [];
  return `
    <div class="card">
      <h2>💬 LIVE CHAT</h2>
      <div class="chatBox" id="chatMessages">
        ${messages.length ? messages.map(m => `
          <div class="chatMessage ${m.playerId===playerId?"mine":""}">
            <div class="chatName">${esc(m.name)} ${m.playerId===playerId?"(You)":""}</div>
            <div>${esc(m.message)}</div>
            <div class="chatTime">${m.time ? new Date(m.time).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) : ""}</div>
          </div>
        `).join("") : `<p class="muted" style="text-align:center">No messages yet.</p>`}
      </div>
      <div class="chatRow">
        <input id="chatInput" maxlength="300" placeholder="Type a message...">
        <button id="sendChat">➤</button>
      </div>
      <p class="muted">Maximum 300 characters.</p>
    </div>
  `;
}

async function sendChat() {
  const input = document.querySelector("#chatInput");
  const message = input?.value.trim();
  if (!message) return;
  if (message.length > 300) return alert("Maximum 300 characters.");

  const button = document.querySelector("#sendChat");
  if (button) button.disabled = true;

  try {
    const result = await api(
      "/api/rooms/" + encodeURIComponent(roomCode) + "/chat",
      "POST",
      {playerId, message}
    );
    if (result.room) {
      room = result.room;
      render();
      const box = document.querySelector("#chatMessages");
      if (box) box.scrollTop = box.scrollHeight;
    }
  } catch (error) {
    showError(error);
  }
}

function connectChat() {
  const input = document.querySelector("#chatInput");
  const button = document.querySelector("#sendChat");
  if (button) button.onclick = sendChat;
  if (input) input.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      sendChat();
    }
  });
  const box = document.querySelector("#chatMessages");
  if (box) box.scrollTop = box.scrollHeight;
}

// GAME SCREEN
function gameScreen() {
  const g = getGame();
  const players = room.players || [];
  const setter = getPlayer(g.setterId);
  const guesser = getPlayer(g.guesserId);
  const completed = g.completed === true;
  const locked = g.secretLocked === true;
  const isSetter = g.setterId === playerId;
  const isGuesser = g.guesserId === playerId;

  app.innerHTML = `
    <h1>NUMBER BATTLE</h1>
    <div class="card">
      <div class="players">
        ${players.map(p => `
          <div>
            <b>${esc(p.name)} ${p.id===playerId?"(You)":""}</b>
            <p class="muted">${p.id===g.setterId?"Number Setter":"Guesser"}</p>
          </div>
        `).join("")}
      </div>
      <p style="text-align:center">ROUND ${room.currentRound || 1} / ${getTotalRounds()}</p>
      <p class="muted" style="text-align:center">${room.rounds} rounds each</p>
    </div>

    <div class="card">
      ${completed ? `
        <h2>Round ${room.currentRound} completed!</h2>
        <div class="big">${g.secretNumber ?? "?"}</div>
        <p>Secret number</p>
        <p>Setter: <b>${esc(setter?.name || "Player")}</b></p>
        <p>Guesser: <b>${esc(guesser?.name || "Player")}</b></p>
        <p>Attempts this round: <b>${(g.attempts||[]).length}</b></p>
        <h2>All attempts</h2>
        ${attemptList(g.attempts)}
        ${players[0]?.id===playerId
          ? `<button id="next">${room.currentRound>=getTotalRounds()?"SHOW FINAL SUMMARY":"START NEXT ROUND"}</button>`
          : "<p>Waiting for room creator...</p>"}
      ` : `
        <h2>Number Setter</h2>
        <p><b>${esc(setter?.name || "Waiting...")}</b> is the number setter.</p>

        ${!locked && isSetter ? `
          <p>Choose a secret number between 1 and 100.</p>
          <input id="secret" type="number" min="1" max="100" placeholder="Secret number">
          <button id="lock">LOCK SECRET NUMBER</button>
        ` : ""}

        ${!locked && !isSetter ? "<p>Waiting for setter to lock the number...</p>" : ""}

        ${locked ? `
          <div class="secret">
            ${isSetter
              ? `<p>Your secret number</p><div class="big">${g.secretNumber ?? "?"}</div>`
              : "<p>🔒 Opponent's secret number is hidden</p>"}
          </div>
          <hr>
          <h2>Guessing Turn</h2>
          <p><b>${esc(guesser?.name || "Player")}</b> is guessing.</p>
          <div class="timer" id="timer">${timerValue()}s</div>
          <p class="muted" style="text-align:center">30 seconds per attempt.</p>
          ${isGuesser ? `
            <input id="guess" type="number" min="1" max="100" placeholder="Guess 1 to 100">
            <button id="submitGuess">SUBMIT GUESS</button>
          ` : "<p>Waiting for opponent's guess...</p>"}
          <h2>Attempt History</h2>
          ${attemptList(g.attempts)}
        ` : ""}
      `}
    </div>

    ${chatHTML()}
    ${soundButton()}
    <button class="secondary" id="leave">LEAVE ROOM</button>
  `;

  const lock = document.querySelector("#lock");
  if (lock) lock.onclick = () => {
    const number = Number(document.querySelector("#secret").value);
    if (!Number.isInteger(number) || number < 1 || number > 100) {
      return alert("Number 1 se 100 ke beech hona chahiye.");
    }
    action("/lock", {number});
  };

  const submit = document.querySelector("#submitGuess");
  if (submit) submit.onclick = () => {
    const number = Number(document.querySelector("#guess").value);
    if (!Number.isInteger(number) || number < 1 || number > 100) {
      return alert("Guess 1 se 100 ke beech hona chahiye.");
    }
    clearInterval(countdownTimer);
    action("/guess", {number});
  };

  const next = document.querySelector("#next");
  if (next) next.onclick = () => action("/next-round");

  document.querySelector("#leave").onclick = leaveRoom;
  connectSound();
  connectChat();

  if (locked && !completed) startTimer();
  else clearInterval(countdownTimer);
}

// FINAL SUMMARY
function summaryScreen() {
  const players = room.players || [];
  const history = room.history || [];
  const result = room.finalResult || {};
  const totals = result.totals || {};

  const winner = players.find(p => p.id === result.winnerId);
  const reason = String(result.endReason || "").toUpperCase();

  const totalFor = id => {
    const value = totals[id];
    if (typeof value === "number") return value;
    if (value && typeof value.total === "number") return value.total;
    return history
      .filter(round => round.guesserId === id)
      .reduce((sum, round) => sum + (round.attempts || []).length, 0);
  };

  app.innerHTML = `
    <h1>MATCH FINISHED</h1>
    <div class="card">
      ${reason === "PLAYER_OUT" ? "<h2 class='bad'>PLAYER OUT</h2>" : ""}
      ${reason === "DISCONNECTED" ? "<h2 class='bad'>PLAYER DISCONNECTED</h2>" : ""}
      <h2 style="text-align:center">${winner ? "🏆 " + esc(winner.name) + " WINS!" : "DRAW!"}</h2>
      <p style="text-align:center">Fewer total guessing attempts wins.</p>
      <hr>
      ${players.map(p => `
        <div class="attempt">
          <b>${esc(p.name)}</b>
          <b>${totalFor(p.id)} attempts</b>
        </div>
      `).join("")}
    </div>

    <div class="card">
      <h2>ROUND BY ROUND SUMMARY</h2>
      ${history.length ? history.map((round, index) => {
        const setter = players.find(p => p.id === round.setterId);
        const guesser = players.find(p => p.id === round.guesserId);
        return `
          <hr>
          <h2>Round ${round.roundNumber || index+1}</h2>
          <p>Setter: <b>${esc(setter?.name || "Player")}</b
          
          <p>Guesser: <b>${esc(guesser?.name || "Player")}</b></p>
          <p>Secret number: <b>${round.secretNumber ?? "Unknown"}</b></p>
          <p>Attempts: <b>${(round.attempts || []).length}</b></p>
          ${attemptList(round.attempts || [])}
        `;
      }).join("") : "<p>No round history available.</p>"}
    </div>
    <button id="home">BACK TO HOME</button>
  `;

  document.querySelector("#home").onclick = leaveRoom;
}

function render() {
  if (!room) {
    homeScreen();
    return;
  }

  if (room.status === "finished" || room.finalResult) {
    stopUpdates();
    summaryScreen();
  } else if (room.status === "waiting") {
    lobbyScreen();
  } else {
    gameScreen();
  }
}

async function restoreSession() {
  if (!playerId || !roomCode) {
    homeScreen();
    return;
  }

  try {
    const result = await api(
      "/api/rooms/" + encodeURIComponent(roomCode) +
      "?playerId=" + encodeURIComponent(playerId)
    );

    if (!result.room) throw new Error("Room not found.");
    room = result.room;

    if (room.status === "finished" || room.finalResult) {
      stopUpdates();
      app.innerHTML = `
        <h1>TIMEOUT!</h1>
        <div class="card">
          <h2 style="text-align:center">NEW GAME START</h2>
          <p>This match has ended.</p>
        </div>
        <button id="home">BACK TO HOME</button>
      `;
      document.querySelector("#home").onclick = leaveRoom;
      return;
    }

    beginUpdates();
  } catch (error) {
    console.log(error);
    playerId = "";
    roomCode = "";
    localStorage.removeItem("mnb_playerId");
    localStorage.removeItem("mnb_roomCode");
    homeScreen();
  }
}

restoreSession();

