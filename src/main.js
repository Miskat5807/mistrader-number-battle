const API_URL = "https://odd-union-85a3miskatv3.miskat5807.workers.dev";
const app = document.getElementById("app");

let playerId = "";
let roomCode = "";
let room = null;
let polling = null;
let busy = false;
let pollingBusy = false;
let lastRenderedRoom = "";

function saveSession() {
  localStorage.setItem("mnb_player", JSON.stringify({
    playerId,
    roomCode
  }));
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

async function api(path, method = "GET", body = null) {
  const options = {
    method,
    headers: { "Content-Type": "application/json" }
  };

  if (body !== null) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(API_URL + path, options);
  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.error || "Something went wrong");
  }

  return data;
}

function showMessage(message) {
  const box = document.getElementById("message");
  if (box) box.textContent = message;
}

function stopPolling() {
  if (polling) clearInterval(polling);
  polling = null;
}

function isTyping() {
  const active = document.activeElement;

  return !!(
    active &&
    active.matches("input, textarea, select") &&
    active.closest("#lockForm, #guessForm")
  );
}

function homeScreen() {
  stopPolling();

  room = null;
  roomCode = "";
  playerId = "";
  lastRenderedRoom = "";

  localStorage.removeItem("mnb_player");

  app.innerHTML = `
    <div class="shell">
      <div class="logo">MISTRADER</div>
      <h1>NUMBER <span>BATTLE</span></h1>
      <p class="sub">CHALLENGE YOUR FRIEND. FIND THE SECRET NUMBER.</p>

      <section class="panel">
        <h2>CREATE ROOM</h2>

        <form id="createForm">
          <input name="name" maxlength="20"
            placeholder="Your player name" required>

          <p class="field-label">Choose number of rounds</p>

          <div class="round-options">
            <label>
              <input type="radio" name="rounds" value="5" checked>
              5 Rounds
            </label>

            <label>
              <input type="radio" name="rounds" value="10">
              10 Rounds
            </label>
          </div>

          <button class="primary" type="submit">CREATE ROOM</button>
        </form>
      </section>

      <section class="panel">
        <h2>JOIN ROOM</h2>

        <form id="joinForm">
          <input name="name" maxlength="20"
            placeholder="Your player name" required>

          <input name="code" maxlength="6"
            placeholder="ENTER ROOM CODE" required>

          <button class="secondary" type="submit">JOIN BATTLE</button>
        </form>
      </section>

      <p id="message" class="message"></p>
      <p class="foot">MISTRADER NUMBER BATTLE · 1 VS 1</p>
    </div>`;
}

function playerCard(player, index) {
  return `
    <div class="player">
      <div class="player-icon">${index + 1}</div>

      <div>
        <b>${escapeHTML(player.name)}</b>
        <small>PLAYER ${index + 1}</small>
      </div>

      <strong>${player.score} PTS</strong>
    </div>`;
}

function gameScreen() {
  if (!room) return;

  const me = room.players.findIndex(p => p.id === playerId);

  if (me < 0) {
    showMessage("This player is not part of this room.");
    return;
  }

  const creator = me === 0;
  const game = room.game;
  const round = room.currentRound;
  const setterIndex = (round - 1) % 2;
  const isSetter = me === setterIndex;
  const isGuesser = me === 1 - setterIndex;

  let content = "";

  if (room.status === "waiting") {
    content = `
      <h2>WAITING FOR PLAYER 2</h2>
      <p>Share this room code with your friend.</p>`;
  }

  else if (room.status === "ready") {
    content = creator
      ? `
        <h2>BOTH PLAYERS CONNECTED!</h2>
        <p>You selected ${room.rounds} rounds.</p>
        <button class="primary" data-action="start">
          START GAME
        </button>`
      : `
        <h2>WAITING FOR HOST</h2>
        <p>The room creator will start the game.</p>`;
  }

  else if (room.status === "finished") {
    const a = room.players[0];
    const b = room.players[1];

    const winner =
      a.score === b.score ? null :
      a.score > b.score ? a : b;

    content = `
      <h2>🏆 BATTLE FINISHED</h2>
      <h1>${winner ? escapeHTML(winner.name) + " WINS!" : "IT'S A DRAW!"}</h1>
      <p>Final Score: ${a.score} - ${b.score}</p>

      <button class="secondary" data-action="home">
        BACK TO HOME
      </button>`;
  }

  else if (room.status === "playing") {

    if (!game) {
      content = `
        <h2>ROUND ${round} OF ${room.rounds}</h2>

        <p>
          ${escapeHTML(room.players[setterIndex].name)}
          must lock a secret number.
        </p>

        ${isSetter
          ? `
            <form id="lockForm">
              <input name="number" type="number"
                inputmode="numeric"
                min="1" max="100"
                placeholder="Secret number 1-100"
                required>

              <button class="primary" type="submit">
                LOCK NUMBER
              </button>
            </form>`
          : `
            <h2>WAITING FOR SECRET NUMBER</h2>
            <p>Your opponent is choosing a number.</p>`
        }`;
    }

    else if (!game.completed) {
      content = `
        <h2>ROUND ${round} OF ${room.rounds}</h2>

        <div class="attempts">
          ATTEMPTS: ${game.attempts} / ${game.maxAttempts}
        </div>

        ${game.lastHint
          ? `<div class="hint">${escapeHTML(game.lastHint)}</div>`
          : ""}

        ${isGuesser
          ? `
            <form id="guessForm">
              <input name="number" type="number"
                inputmode="numeric"
                min="1" max="100"
                placeholder="Guess 1 to 100"
                required>

              <button class="primary" type="submit">
                SUBMIT GUESS
              </button>
            </form>`
          : `
            <h2>YOUR OPPONENT IS GUESSING</h2>
            <p>Wait for their next guess.</p>`
        }`;
    }

    else {
      content = `
        <h2>ROUND ${round} COMPLETED</h2>

        <div class="hint">
          ${escapeHTML(game.lastHint || game.result)}
        </div>

        <h1>SECRET NUMBER: ${game.secretNumber ?? "Hidden"}</h1>

        <p>
          ${escapeHTML(
            game.result === "correct"
              ? "Correct guess!"
              : "All attempts used!"
          )}
        </p>

        ${creator
          ? `
            <button class="primary" data-action="next">
              NEXT ROUND
            </button>`
          : `
            <p>Waiting for room creator to continue...</p>`
        }`;
    }
  }

  app.innerHTML = `
    <div class="shell">
      <div class="logo">MISTRADER</div>
      <h1>NUMBER <span>BATTLE</span></h1>

      <div class="room-code">
        ROOM CODE: <b>${room.code}</b>
        <button class="copy" data-action="copy">COPY</button>
      </div>

      <div class="scoreboard">
        ${room.players.map(playerCard).join("")}
      </div>

      <section class="panel game-panel">
        ${content}
      </section>

      <p id="message" class="message"></p>
      <p class="live-status">● LIVE GAME UPDATES ON</p>

      <p class="foot">
        ROUND ${room.currentRound} · ${room.rounds} TOTAL ROUNDS
      </p>
    </div>`;

  lastRenderedRoom = JSON.stringify(room);
}

// AUTOMATIC ROOM UPDATE
async function refreshRoom(force = false) {
  if (!roomCode || pollingBusy) return;

  pollingBusy = true;

  try {
    const data = await api("/api/rooms/" + roomCode);
    const newRoom = data.room;
    const newSignature = JSON.stringify(newRoom);

    room = newRoom;

    // Nothing changed: do not redraw the screen.
    if (!force && newSignature === lastRenderedRoom) {
      return;
    }

    // Never disturb the keyboard or typed number.
    if (isTyping()) {
      return;
    }

    gameScreen();

    if (room.status === "finished") {
      stopPolling();
    }

  } catch (error) {
    showMessage(error.message);
  } finally {
    pollingBusy = false;
  }
}

function startPolling() {
  stopPolling();

  // Check room status every second.
  polling = setInterval(() => {
    refreshRoom();
  }, 1000);
}

async function createRoom(form) {
  const name = form.elements.name.value.trim();
  const rounds = Number(form.elements.rounds.value);

  const data = await api("/api/rooms", "POST", {
    playerName: name,
    rounds
  });

  playerId = data.playerId;
  roomCode = data.code;
  room = data.room;

  saveSession();
  gameScreen();
  startPolling();
}

async function joinRoom(form) {
  const name = form.elements.name.value.trim();
  const code = form.elements.code.value.trim().toUpperCase();

  const data = await api(
    "/api/rooms/" + code + "/join",
    "POST",
    { playerName: name }
  );

  playerId = data.playerId;
  roomCode = data.code;
  room = data.room;

  saveSession();
  gameScreen();
  startPolling();
}

// FORM EVENTS
app.addEventListener("submit", async event => {
  event.preventDefault();

  if (busy) return;
  busy = true;

  try {
    const form = event.target;

    if (form.id === "createForm") {
      await createRoom(form);
    }

    else if (form.id === "joinForm") {
      await joinRoom(form);
    }

    else if (form.id === "lockForm") {
      const number = Number(form.elements.number.value);

      const result = await api(
        `/api/rooms/${roomCode}/lock`,
        "POST",
        { playerId, number }
      );

      room = result.room;
      gameScreen();
    }

    else if (form.id === "guessForm") {
      const number = Number(form.elements.number.value);

      const result = await api(
        `/api/rooms/${roomCode}/guess`,
        "POST",
        { playerId, number }
      );

      room = result.room;
      gameScreen();
    }

  } catch (error) {
    showMessage(error.message);
  } finally {
    busy = false;
  }
});

// BUTTON EVENTS
app.addEventListener("click", async event => {
  const button = event.target.closest("[data-action]");

  if (!button || busy) return;

  const action = button.dataset.action;
  busy = true;

  try {
    if (action === "start") {
      const result = await api(
        `/api/rooms/${roomCode}/start`,
        "POST",
        { playerId }
      );

      room = result.room;
      gameScreen();
    }

    else if (action === "next") {
      const result = await api(
        `/api/rooms/${roomCode}/next-round`,
        "POST",
        { playerId }
      );

      room = result.room;
      gameScreen();
    }

    else if (action === "copy") {
      await navigator.clipboard.writeText(roomCode);
      showMessage("Room code copied!");
    }

    else if (action === "home") {
      homeScreen();
    }

  } catch (error) {
    showMessage(error.message);
  } finally {
    busy = false;
  }
});

// DESIGN
const style = document.createElement("style");

style.textContent = `
*{box-sizing:border-box}

body{
  margin:0;
  background:#080d1b;
  color:#f4f6ff;
  font-family:Arial,sans-serif;
}

.shell{
  max-width:520px;
  margin:auto;
  padding:28px 18px;
  text-align:center;
}

.logo{
  font-size:14px;
  letter-spacing:5px;
  color:#8ea8ff;
  font-weight:bold;
}

h1{font-size:32px;margin:12px 0}
h1 span{color:#66e5c0}

.sub,.foot{
  color:#8995b5;
  font-size:12px;
  letter-spacing:1px;
  line-height:1.7;
}

.panel{
  background:#131c31;
  border:1px solid #263553;
  border-radius:18px;
  padding:22px;
  margin:20px 0;
  text-align:left;
}

.panel h2{text-align:center;font-size:18px}

input:not([type=radio]){
  width:100%;
  padding:15px;
  margin:8px 0;
  background:#080f20;
  border:1px solid #344565;
  border-radius:10px;
  color:white;
  font-size:16px;
}

.field-label{color:#aebbd5;font-size:13px}

.round-options{
  display:flex;
  justify-content:space-around;
  margin:15px 0;
}

.round-options label{
  padding:10px;
  background:#202c46;
  border-radius:10px;
}

button{
  width:100%;
  padding:15px;
  border:0;
  border-radius:10px;
  font-weight:bold;
  font-size:14px;
  cursor:pointer;
  margin-top:12px;
}

.primary{background:#62e4bd;color:#071b1b}
.secondary{background:#5678ed;color:white}

.message{
  color:#ffca75;
  min-height:22px;
  font-size:13px;
}

.room-code{
  background:#202b45;
  padding:16px;
  border-radius:12px;
  letter-spacing:2px;
}

.room-code b{
  color:#68e7c0;
  font-size:22px;
}

.copy{
  width:auto;
  padding:8px 12px;
  margin:0 0 0 8px;
  background:#42577e;
  color:white;
}

.player{
  display:flex;
  align-items:center;
  gap:12px;
  background:#131c31;
  border-radius:12px;
  padding:13px;
  margin-top:9px;
  text-align:left;
}

.player-icon{
  background:#304b78;
  padding:12px;
  border-radius:50%;
}

.player small{
  display:block;
  color:#8c9bb8;
  font-size:10px;
  margin-top:5px;
}

.player strong{
  margin-left:auto;
  color:#68e7c0;
}

.game-panel{
  text-align:center;
  min-height:190px;
}

.hint{
  font-size:25px;
  font-weight:bold;
  color:#68e7c0;
  margin:20px;
}

.attempts{
  background:#263553;
  padding:12px;
  border-radius:10px;
  margin:15px;
}

.live-status{
  color:#68e7c0;
  font-size:12px;
  letter-spacing:1px;
}

.foot{margin-top:28px}
`;

document.head.appendChild(style);

// OPEN HOME
homeScreen();

// RESTORE PREVIOUS ROOM
try {
  const saved = JSON.parse(
    localStorage.getItem("mnb_player") || "{}"
  );

  if (saved.roomCode && saved.playerId) {
    playerId = saved.playerId;
    roomCode = saved.roomCode;

    refreshRoom(true).then(() => {
      if (room) startPolling();
      else homeScreen();
    });
  }
} catch {
  homeScreen();
}
