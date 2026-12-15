const API_URL = "https://purple-surf-1f9amiskatloge.miskat5807.workers.dev";

const app = document.querySelector("#app");

let playerId = localStorage.getItem("mnb_playerId") || "";
let playerName = localStorage.getItem("mnb_playerName") || "";
let roomCode = localStorage.getItem("mnb_roomCode") || "";
let room = null;

let pollingInterval = null;
let heartbeatInterval = null;
let timerInterval = null;
let busy = false;
let lastRoomJSON = "";

let soundEnabled = localStorage.getItem("mnb_sound") === "on";
let audioContext = null;
let soundLastSecond = -1;
let soundDeadline = 0;
let timeoutBeepPlayed = false;

const TURN_SECONDS = 30;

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
.row{display:flex;gap:10px;align-items:center}
.row>*{flex:1;min-width:0}
.score{display:flex;gap:10px}
.score div{background:#0b1424;padding:12px;border-radius:12px;flex:1;text-align:center;min-width:0}
.timer{font-size:38px;text-align:center;color:#ffd36b;font-weight:bold}
.attempt{padding:11px 3px;border-bottom:1px solid #293850;display:flex;justify-content:space-between;gap:10px}
.good{color:#65e6a8}.bad{color:#ff8d8d}
hr{border:0;border-top:1px solid #293850;margin:18px 0}
.soundButton{background:#263752;color:white}
.secretBox{background:#0b1424;border:1px solid #55dfbd;border-radius:12px;padding:13px;text-align:center;margin:12px 0}
.chatBox{background:#0b1424;border:1px solid #263550;border-radius:13px;padding:12px;max-height:280px;overflow-y:auto;display:flex;flex-direction:column;gap:9px}
.chatMessage{background:#263752;border-radius:12px;padding:10px;max-width:88%;align-self:flex-start;overflow-wrap:anywhere}
.chatMessage.mine{background:#155343;align-self:flex-end}
.chatName{font-size:11px;color:#a9d9cc;margin-bottom:4px;font-weight:bold}
.chatTime{font-size:10px;color:#a0aec0;margin-top:5px}
.chatInputRow{display:flex;gap:7px;align-items:center}
.chatInputRow input{flex:1;min-width:0;margin:7px 0}
.chatInputRow button{width:55px;flex:none;margin:7px 0;padding:13px}
.chatEmpty{text-align:center;color:#91a1ba;font-size:13px;padding:18px}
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
  clearInterval(heartbeatInterval);
  clearInterval(timerInterval);
  pollingInterval = null;
  heartbeatInterval = null;
  timerInterval = null;
  stopTicking();
}

function player(id) {
  return room?.players?.find(p => p.id === id);
}

function game() {
  return room?.game || {};
}

function totalRounds() {
  return Number(room?.totalRounds || Number(room?.rounds || 0) * 2);
}

// ---------------- SOUND ----------------

function getAudioContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioContext) audioContext = new AudioContextClass();
  return audioContext;
}

async function enableAudio() {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") await ctx.resume();
  } catch (e) {
    console.log(e);
  }
}

function playTone(frequency = 800, duration = 0.08, volume = 0.07) {
  if (!soundEnabled) return;

  try {
    const ctx = getAudioContext();
    if (!ctx || ctx.state !== "running") return;

    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + duration);
  } catch (e) {
    console.log(e);
  }
}

function playTick(seconds) {
  if (seconds <= 3) playTone(1250, 0.13, 0.12);
  else playTone(760, 0.07, 0.055);
}

function playTimeoutSound() {
  playTone(430, 0.35, 0.13);
  setTimeout(() => playTone(300, 0.4, 0.13), 180);
}

function stopTicking() {
  clearInterval(timerInterval);
  timerInterval = null;
  soundLastSecond = -1;
  soundDeadline = 0;
  timeoutBeepPlayed = false;
}

async function toggleSound() {
  soundEnabled = !soundEnabled;
  localStorage.setItem("mnb_sound", soundEnabled ? "on" : "off");

  if (soundEnabled) {
    await enableAudio();
    playTone(900, 0.1, 0.08);
  }

  render();
}

function soundButtonHTML() {
  return `<button class="soundButton" id="soundToggle">${soundEnabled ? "🔊 SOUND ON" : "🔇 SOUND OFF"}</button>`;
}

function connectSoundButton() {
  const button = document.querySelector("#soundToggle");
  if (button) button.onclick = toggleSound;
}

// ---------------- HOME ----------------

function homeScreen() {
  stopTimers();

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
          return `<option value="${n}">${n} Rounds Each (${n*2} Total)</option>`;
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

    ${soundButtonHTML()}
    <p class="muted" style="text-align:center">No login required.</p>
  `;

  document.querySelector("#create").onclick = createRoom;
  document.querySelector("#join").onclick = joinRoom;
  connectSoundButton();
}

async function createRoom() {
  const name = document.querySelector("#createName").value.trim();
  const rounds = Number(document.querySelector("#rounds").value);

  if (!name) return alert("Apna naam likho.");

  await runBusy(async () => {
    const result = await api("/api/rooms", "POST", {name, playerName:name, rounds});

    playerName = name;
    playerId = result.playerId;
    room = result.room;
    roomCode = result.code || result.room.code;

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
    room = result.room;
    roomCode = result.room.code || code;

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

// ---------------- UPDATES AND HEARTBEAT ----------------

function beginGameUpdates() {
  lastRoomJSON = JSON.stringify(room);
  render();

  clearInterval(pollingInterval);
  clearInterval(heartbeatInterval);

  pollingInterval = setInterval(refreshRoom, 1500);

  heartbeatInterval = setInterval(sendHeartbeat, 15000);
}

async function sendHeartbeat() {
  if (!roomCode || !playerId || document.visibilityState !== "visible") return;

  try {
    const result = await api(
      "/api/rooms/" + encodeURIComponent(roomCode) + "/heartbeat",
      "POST",
      {playerId}
    );

    if (result.room) {
      const json = JSON.stringify(result.room);
      if (json !== lastRoomJSON) {
        room = result.room;
        lastRoomJSON = json;
        render();
      }
    }
  } catch (e) {
    console.log("Heartbeat:", e.message);
  }
}

async function refreshRoom() {
  if (!roomCode || busy) return;

  const active = document.activeElement;
  const isTyping = active && app.contains(active) &&
    ["INPUT","TEXTAREA","SELECT"].includes(active.tagName);

  if (isTyping) return;

  try {
    const result = await api(
      "/api/rooms/" + encodeURIComponent(roomCode) +
      "?playerId=" + encodeURIComponent(playerId)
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

// ---------------- LOBBY ----------------

function lobbyScreen() {
  const players = room.players || [];

  app.innerHTML = `
    <h1>ROOM LOBBY</h1>
    <div class="card">
      <p class="muted">ROOM CODE</p>
      <div class="big">${esc(room.code)}</div>
      <button class="secondary" id="copy">COPY ROOM CODE</button>
      <h2>Players (${players.length}/2)</h2>
      ${players.map(p=>`<p>👤 <b>${esc(p.name)}</b> ${p.id===playerId?"(You)":""}</p>`).join("")}
      <p>Rounds per player: <b>${room.rounds}</b></p>
      <p>Total match rounds: <b>${totalRounds()}</b></p>
      ${players.length<2?"<p>Waiting for second player...</p>":""}
      ${players.length===2 && players[0].id===playerId?"<button id='start'>START MATCH</button>":""}
      ${players.length===2 && players[0].id!==playerId?"<p>Room creator will start the game.</p>":""}
    </div>
    ${soundButtonHTML()}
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

  connectSoundButton();
}

// ---------------- TIMER ----------------

function timerValue() {
  const deadline = Number(game().deadline || 0);
  if (!deadline) return TURN_SECONDS;
  return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}

function startGameTimer() {
  clearInterval(timerInterval);

  const g = game();

  if (!g.secretLocked || g.completed || !g.deadline) {
    stopTicking();
    return;
  }

  const currentDeadline = Number(g.deadline);

  if (soundDeadline !== currentDeadline) {
    soundDeadline = currentDeadline;
    soundLastSecond = -1;
    timeoutBeepPlayed = false;
  }

  timerInterval = setInterval(() => {
    const remaining = timerValue();
    const el = document.querySelector("#timer");

    if (el) el.textContent = remaining + "s";

    if (remaining > 0 && remaining !== soundLastSecond) {
      soundLastSecond = remaining;
      playTick(remaining);
    }

    if (remaining === 0 && !timeoutBeepPlayed) {
      timeoutBeepPlayed = true;
      playTimeoutSound();
    }
  }, 150);
}

// ---------------- ATTEMPTS ----------------

function attemptList(list) {
  if (!list?.length) return "<p class='muted'>No attempts yet.</p>";

  return list.map((a,i) => {
    const result = String(a.result || "").toUpperCase();
    let label = result;

    if (result==="HIGHER") label="Go Higher ↑";
    if (result==="LOWER") label="Go Lower ↓";
    if (result==="CORRECT") label="Correct!";
    if (result==="TIMEOUT") label="Timeout";

    const cls = result==="CORRECT" ? "good" : result==="TIMEOUT" ? "bad" : "";

    return `<div class="attempt">
      <span>${i+1}. ${a.number===null?"No guess":esc(a.number)}</span>
      <b class="${cls}">${label}</b>
    </div>`;
  }).join("");
}

// ---------------- CHAT ----------------

function chatHTML() {
  const messages = room.chat || [];

  return `
    <div class="card" id="chatCard">
      <h2>💬 LIVE CHAT</h2>

      <div class="chatBox" id="chatMessages">
        ${messages.length ? messages.map(m => `
          <div class="chatMessage ${m.playerId===playerId?"mine":""}">
            <div class="chatName">${esc(m.name)} ${m.playerId===playerId?"(You)":""}</div>
            <div>${esc(m.message)}</div>
            <div class="chatTime">${m.time ? new Date(m.time).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) : ""}</div>
          </div>
        `).join("") : `<div class="chatEmpty">No messages yet. Say hello!</div>`}
      </div>

      <div class="chatInputRow">
        <input id="chatInput" maxlength="300" placeholder="Type a message...">
        <button id="sendChat" aria-label="Send message">➤</button>
      </div>
      <p class="muted">Maximum 300 characters per message.</p>
    </div>
  `;
}

async function sendChatMessage() {
  const input = document.querySelector("#chatInput");
  const message = input?.value.trim();

  if (!message) return;
  if (message.length > 300) return alert("Maximum 300 characters.");

  const sendButton = document.querySelector("#sendChat");
  if (sendButton) sendButton.disabled = true;

  try {
    const result = await api(
      "/api/rooms/" + encodeURIComponent(roomCode) + "/chat",
      "POST",
      {playerId, message}
    );

    if (result.room) {
      room = result.room;
      lastRoomJSON = JSON.stringify(room);
      render();

      const box = document.querySelector("#chatMessages");
      if (box) box.scrollTop = box.scrollHeight;
    }
  } catch (e) {
    alert(e.message);
  } finally {
    const button = document.querySelector("#sendChat");
    if (button) button.disabled = false;
  }
}

function connectChat() {
  const input = document.querySelector("#chatInput");
  const button = document.querySelector("#sendChat");

  if (button) button.onclick = sendChatMessage;

  if (input) {
    input.addEventListener("keydown", e => {
      if (e.key === "Enter") {
        e.preventDefault();
        sendChatMessage();
      }
    });
  }

  const box = document.querySelector("#chatMessages");
  if (box) box.scrollTop = box.scrollHeight;
}

// ---------------- GAME SCREEN ----------------

function gameScreen() {
  const g = game();
  const players = room.players || [];
  const setter = player(g.setterId);
  const guesser = player(g.guesserId);

  const completed = g.completed === true;
  const locked = g.secretLocked === true;
  const isSetter = g.setterId === playerId;
  const isGuesser = g.guesserId === playerId;

  app.innerHTML = `
    <h1>NUMBER BATTLE</h1>

    <div class="card">
      <div class="score">
        ${players.map(p=>`
          <div>
            <b>${esc(p.name)} ${p.id===playerId?"(You)":""}</b>
            <p class="muted">${p.id===g.setterId?"Number Setter":"Guesser"}</p>
          </div>
        `).join("")}
      </div>
      <p style="text-align:center">ROUND ${room.currentRound} / ${totalRounds()}</p>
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
        ${players[0].id===playerId
          ? `<button id="next">${room.currentRound>=totalRounds()?"SHOW FINAL SUMMARY":"START NEXT ROUND"}</button>`
          : "<p>Waiting for room creator...</p>"}
      ` : `
        <h2>Number setter</h2>
        <p><b>${esc(setter?.name||"Waiting...")}</b> is the number setter.</p>

        ${!locked && isSetter ? `
          <p>Choose a secret number between 1 and 100.</p>
          <input id="secret" type="number" min="1" max="100" placeholder="Secret number">
          <button id="lock">LOCK SECRET NUMBER</button>
        ` : ""}

        ${!locked && !isSetter ? "<p>Waiting for the number setter to lock the number...</p>" : ""}

        ${locked ? `
          <div class="secretBox">
            ${isSetter
              ? `<p>Your secret number</p><div class="big">${g.secretNumber ?? "?"}</div>`
              : "<p>🔒 Opponent's secret number is hidden</p>"}
          </div>

          <hr>
          <h2>Guessing turn</h2>
          <p><b>${esc(guesser?.name||"Player")}</b> is guessing.</p>
          <div class="timer" id="timer">${timerValue()}s</div>
          <p class="muted" style="text-align:center">30 seconds per attempt. Unlimited guesses.</p>

          ${isGuesser ? `
            <input id="guess" type="number" min="1" max="100" placeholder="Guess 1 to 100">
            <button id="submitGuess">SUBMIT GUESS</button>
          ` : "<p>Waiting for opponent's guess...</p>"}

          <h2>Attempt history</h2>
          ${attemptList(g.attempts)}
        ` : ""}
      `}
    </div>

    ${chatHTML()}
    ${soundButtonHTML()}
    <button class="secondary" id="leave">LEAVE ROOM</button>
  `;

  const lock = document.querySelector("#lock");

  if (lock) {
    lock.onclick = () => {
      const number = Number(document.querySelector("#secret").value);
      if (!Number.isInteger(number) || number<1 || number>100)
        return alert("Number 1 se 100 ke beech hona chahiye.");
      action("/lock", {number});
    };
  }

  const submit = document.querySelector("#submitGuess");

  if (submit) {
    submit.onclick = () => {
      const number = Number(document.querySelector("#guess").value);
      if (!Number.isInteger(number) || number<1 || number>100)
        return alert("Guess 1 se 100 ke beech hona chahiye.");

      stopTicking();
      action("/guess", {number});
    };
  }

  const next = document.querySelector("#next");
  if (next) next.onclick = () => action("/next-round");

  document.querySelector("#leave").onclick = leaveRoom;

  connectSoundButton();
  connectChat();

  if (locked && !completed) startGameTimer();
  else stopTicking();
}

// ---------------- FINAL SUMMARY ----------------

function summaryScreen() {
  const players = room.players || [];
  const history = room.history || [];
  const finalResult = room.finalResult || {};
  const total
