
const API_URL = "https://bold-forest-e989mylove.miskat5807.workers.dev";

const app = document.querySelector("#app");

let playerId = localStorage.getItem("mnb_playerId") || "";
let playerName = localStorage.getItem("mnb_playerName") || "";
let roomCode = localStorage.getItem("mnb_roomCode") || "";
let room = null;
let timerInterval = null;
let pollingInterval = null;
let busy = false;

const style = document.createElement("style");
style.textContent = `
*{box-sizing:border-box}
body{margin:0;background:#080d19;color:#f5f7ff;font-family:Arial,sans-serif}
button,input,select{font:inherit}
#app{max-width:520px;margin:auto;padding:18px;min-height:100vh}
.card{background:#121b2d;border:1px solid #263550;border-radius:18px;padding:18px;margin:14px 0}
h1{text-align:center;font-size:27px;color:#65e6c2}
h2{font-size:21px}
p{color:#b8c5d9;line-height:1.5}
input,select{width:100%;padding:14px;border-radius:11px;border:1px solid #34445f;background:#0b1424;color:white;margin:8px 0}
button{width:100%;padding:14px;border:0;border-radius:11px;background:#55dfbd;color:#07131b;font-weight:bold;margin:7px 0;cursor:pointer}
button.secondary{background:#263752;color:white}
button:disabled{opacity:.5}
.big{font-size:34px;font-weight:bold;text-align:center;color:#65e6c2}
.muted{color:#91a1ba;font-size:13px}
.row{display:flex;gap:10px}
.row>*{flex:1;min-width:0}
.attempt{padding:10px;border-bottom:1px solid #293850;display:flex;justify-content:space-between}
.good{color:#65e6a8}.bad{color:#ff8d8d}.timer{font-size:38px;text-align:center;color:#ffd36b;font-weight:bold}
.score{display:flex;justify-content:space-between;gap:10px}
.score div{background:#0b1424;padding:12px;border-radius:12px;flex:1;text-align:center}
`;
document.head.appendChild(style);

function escapeHTML(value) {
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
    throw new Error(result.message || "Server se connection nahi hua.");
  }
  return result;
}

function showError(error) {
  alert(error.message || "Kuch problem hui. Dobara try karo.");
}

function saveSession() {
  localStorage.setItem("mnb_playerId", playerId);
  localStorage.setItem("mnb_playerName", playerName);
  localStorage.setItem("mnb_roomCode", roomCode);
}

function stopPolling() {
  clearInterval(pollingInterval);
  clearInterval(timerInterval);
}

function getPlayer(id) {
  return room?.players?.find(p => p.id === id);
}

function getMyPlayer() {
  return getPlayer(playerId);
}

function getGame() {
  return room?.game || {};
}

function getAttempts() {
  return getGame().attempts || [];
}

function isMyTurn() {
  return getGame().guesserId === playerId ||
         getGame().currentPlayerId === playerId;
}

function startPolling() {
  clearInterval(pollingInterval);
  pollingInterval = setInterval(refreshRoom, 1200);
}

async function refreshRoom() {
  if (!roomCode || busy) return;
  try {
    const result = await api("/api/rooms/" + encodeURIComponent(roomCode));
    room = result.room;
    render();
  } catch (e) {
    console.log(e.message);
  }
}

function homeScreen() {
  stopPolling();
  app.innerHTML = `
    <h1>MISTRADER<br>NUMBER BATTLE</h1>
    <p style="text-align:center">Challenge your friend in a 1v1 number battle.</p>
    <div class="card">
      <h2>Create Room</h2>
      <input id="name" placeholder="Apna naam likho" maxlength="18" value="${escapeHTML(playerName)}">
      <label>Rounds select karo</label>
      <select id="rounds">
        <option value="5">5 Rounds</option>
        <option value="10">10 Rounds</option>
      </select>
      <button id="create">CREATE ROOM</button>
    </div>
    <div class="card">
      <h2>Join Room</h2>
      <input id="joinName" placeholder="Apna naam" maxlength="18" value="${escapeHTML(playerName)}">
      <input id="code" placeholder="Room code" maxlength="8">
      <button id="join">JOIN ROOM</button>
    </div>
    <p class="muted" style="text-align:center">No account required. Play with a friend.</p>
  `;

  document.querySelector("#create").onclick = createRoom;
  document.querySelector("#join").onclick = joinRoom;
}

async function createRoom() {
  const name = document.querySelector("#name").value.trim();
  const rounds = Number(document.querySelector("#rounds").value);
  if (!name) return alert("Pehle apna naam likho.");

  try {
    busy = true;
    const result = await api("/api/rooms", "POST", {name, rounds});
    playerName = name;
    playerId = result.playerId;
    roomCode = result.code || result.room?.code;
    room = result.room;
    saveSession();
    busy = false;
    startPolling();
    render();
  } catch (e) {
    busy = false;
    showError(e);
  }
}

async function joinRoom() {
  const name = document.querySelector("#joinName").value.trim();
  const code = document.querySelector("#code").value.trim().toUpperCase();
  if (!name || !code) return alert("Naam aur room code dono bharo.");

  try {
    busy = true;
    const result = await api("/api/rooms/" + encodeURIComponent(code) + "/join", "POST", {name});
    playerName = name;
    playerId = result.playerId;
    roomCode = result.code || result.room?.code || code;
    room = result.room;
    saveSession();
    busy = false;
    startPolling();
    render();
  } catch (e) {
    busy = false;
    showError(e);
  }
}

async function action(path, data = {}) {
  try {
    busy = true;
    const result = await api("/api/rooms/" + encodeURIComponent(roomCode) + path, "POST", {
      playerId,
      ...data
    });
    if (result.room) room = result.room;
    busy = false;
    render();
    refreshRoom();
  } catch (e) {
    busy = false;
    showError(e);
    refreshRoom();
  }
}

function lobbyScreen() {
  const players = room.players || [];
  app.innerHTML = `
    <h1>ROOM LOBBY</h1>
    <div class="card">
      <p class="muted">ROOM CODE</p>
      <div class="big">${escapeHTML(room.code)}</div>
      <button class="secondary" id="copy">COPY ROOM CODE</button>
      <h2>Players</h2>
      ${players.map(p => `<p>👤 ${escapeHTML(p.name)}</p>`).join("")}
      <p>Rounds: <b>${room.rounds}</b></p>
      ${players.length < 2 ? "<p>Dusre player ka wait ho raha hai...</p>" : ""}
      ${players.length >= 2 && players[0].id === playerId
        ? '<button id="start">START GAME</button>' : ""}
    </div>
    <button class="secondary" id="back">BACK</button>
  `;
  document.querySelector("#copy").onclick = () =>
    navigator.clipboard?.writeText(room.code).then(() => alert("Room code copied!"));
  document.querySelector("#back").onclick = () => {
    stopPolling(); roomCode = ""; room = null; saveSession(); homeScreen();
  };
  const start = document.querySelector("#start");
  if (start) start.onclick = () => action("/start");
}

function timerValue() {
  const deadline = getGame().deadline;
  if (!deadline) return 10;
  return Math.max(0, Math.ceil((Number(deadline) - Date.now()) / 1000));
}

function attemptsHTML(attempts) {
  if (!attempts.length) return "<p class='muted'>Abhi koi attempt nahi hua.</p>";
  return attempts.map((a, i) => {
    const result = String(a.result || "").toUpperCase();
    const label = result === "TIMEOUT" ? "TIMEOUT" :
      result === "CORRECT" ? "CORRECT" :
      result === "HIGHER" ? "Higher" :
      result === "LOWER" ? "Lower" : result || "Wrong";
    const cls = result === "CORRECT" ? "good" : result === "TIMEOUT" ? "bad" : "";
    return `<div class="attempt"><span>${i+1}. ${a.number ?? "No number"}</span><b class="${cls}">${escapeHTML(label)}</b></div>`;
  }).join("");
}

function updateTimer() {
  const el = document.querySelector("#timer");
  if (el) el.textContent = timerValue() + "s";
}

function gameScreen() {
  const game = getGame();
  const players = room.players || [];
  const me = getMyPlayer();
  const setter = getPlayer(game.setterId);
  const guesser = getPlayer(game.guesserId);
  const completed = game.completed === true || game.status === "completed";
  const attempts = getAttempts();

  app.innerHTML = `
    <h1>NUMBER BATTLE</h1>
    <div class="card">
      <div class="score">
        ${players.map(p => `<div><b>${escapeHTML(p.name)}</b><br><span class="big">${p.score || 0}</span><small>Wins</small></div>`).join("")}
      </div>
      <p style="text-align:center">Round ${room.currentRound} / ${room.rounds}</p>
      <p style="text-align:center">You are: <b>${escapeHTML(me?.name || playerName)}</b></p>
    </div>
    <div class="card">
      ${completed ? `
        <h2>Round Complete!</h2>
        <div class="big">${game.secretNumber ?? "?"}</div>
        <p>Secret number</p>
        <p>Winner: <b>${escapeHTML(getPlayer(game.winnerId)?.name || "Player")}</b></p>
        <h2>Attempts</h2>${attemptsHTML(attempts)}
        ${players[0]?.id === playerId
          ? `<button id="next">${room.currentRound >= room.rounds ? "SHOW FINAL SUMMARY" : "NEXT ROUND"}</button>`
          : "<p>Host ke next round shuru karne ka wait karo...</p>"}
      ` : `
        <h2>${setter ? escapeHTML(setter.name) : "Player"}: Secret number lock karo</h2>
        ${game.secretLocked
          ? `<p>Secret number lock ho chuka hai.</p>`
          : setter?.id === playerId
            ? `<p>1 se 100 ke beech number choose karo. Opponent ise guess karega.</p>
               <input id="secret" type="number" min="1" max="100" placeholder="Secret number">
               <button id="lock">LOCK NUMBER</button>`
            : "<p>Opponent ke secret number lock karne ka wait karo...</p>"}
        ${game.secretLocked ? `
          <hr>
          <h2>${guesser ? escapeHTML(guesser.name) : "Player"} ki baari</h2>
          ${guesser?.id === playerId ? `
            <div class="timer" id="timer">${timerValue()}s</div>
            <p>Har attempt ke liye 10 seconds. Galat guess ya timeout record hoga. Attempts unlimited hain.</p>
            <input id="guess" type="number" min="1" max="100" placeholder="1 se 100 tak guess karo">
            <button id="sendGuess">SUBMIT GUESS</button>
          ` : "<p>Opponent ke guess ka wait karo...</p>"}
          <h2>Attempt History</h2>${attemptsHTML(attempts)}
        ` : ""}
      `}
    </div>
    <button class="secondary" id="home">LEAVE ROOM</button>
  `;

  const lock = document.querySelector("#lock");
  if (lock) lock.onclick = () => {
    const number = Number(document.querySelector("#secret").value);
    if (!Number.isInteger(number) || number < 1 || number > 100)
      return alert("1 se 100 ke beech number choose karo.");
    action("/lock", {number});
  };

  const guess = document.querySelector("#sendGuess");
  if (guess) guess.onclick = () => {
    const number = Number(document.querySelector("#guess").value);
    if (!Number.isInteger(number) || number < 1 || number > 100)
      return alert("1 se 100 ke beech valid number likho.");
    action("/guess", {number});
  };

  const next = document.querySelector("#next");
  if (next) next.onclick = () => action("/next-round");

  document.querySelector("#home").onclick = () => {
    stopPolling();
    roomCode = ""; room = null; saveSession(); homeScreen();
  };

  clearInterval(timerInterval);
  if (!completed && game.secretLocked && guesser?.id === playerId) {
    timerInterval = setInterval(updateTimer, 250);
  }
}

function summaryScreen() {
  const players = room.players || [];
  const history = room.history || [];
  const winner = players.slice().sort((a,b) => (b.score || 0) - (a.score || 0))[0];
  const tied = players.length === 2 && (players[0].score || 0) === (players[1].score || 0);

  app.innerHTML = `
    <h1>FINAL MATCH SUMMARY</h1>
    <div class="card">
      <div class="big">${tied ? "DRAW!" : "🏆 " + escapeHTML(winner?.name || "Winner")}</div>
      <p style="text-align:center">Final result</p>
      <div class="score">
        ${players.map(p => `<div><b>${escapeHTML(p.name)}</b><br><span class="big">${p.score || 0}</span><small>Round wins</small></div>`).join("")}
      </div>
    </div>
    ${history.map(h => `
      <div class="card">
        <h2>Round ${h.round}</h2>
        <p>Number setter: <b>${escapeHTML(getPlayer(h.setterId)?.name || "Player")}</b></p>
        <p>Guesser: <b>${escapeHTML(getPlayer(h.guesserId)?.name || "Player")}</b></p>
        <p>Secret number: <b>${h.secretNumber}</b></p>
        <p>Round winner: <b>${escapeHTML(getPlayer(h.winnerId)?.name || "Player")}</b></p>
        <p>Total attempts: <b>${(h.attempts || []).length}</b></p>
        <h2>Complete attempt record</h2>
        ${attemptsHTML(h.attempts || [])}
      </div>
    `).join("")}
    <button id="home">BACK TO HOME</button>
  `;
  document.querySelector("#home").onclick = () => {
    stopPolling(); roomCode = ""; room = null; saveSession(); homeScreen();
  };
}

function render() {
  if (!room) return homeScreen();
  if (room.status === "finished") return summaryScreen();
  if (room.status === "waiting") return lobbyScreen();
  return gameScreen();
}

async function restoreSession() {
  if (!roomCode || !playerId) return homeScreen();
  try {
    const result = await api("/api/rooms/" + encodeURIComponent(roomCode));
    room = result.room;
    if (!room) throw new Error("Room nahi mila.");
    startPolling();
    render();
  } catch (e) {
    roomCode = "";
    saveSession();
    homeScreen();
  }
}

restoreSession();
  
