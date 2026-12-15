
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  limit,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

// ==========================================
// MISTRADER NUMBER BATTLE
// PART 1 OF 2
// ==========================================

const firebaseConfig = {
  apiKey: "AIzaSyAl8vGCm5o2fPiTETi5wn8_ascnNASMLmg",
  authDomain: "mistrader-number-battle.firebaseapp.com",
  projectId: "mistrader-number-battle",
  storageBucket: "mistrader-number-battle.firebasestorage.app",
  messagingSenderId: "223044234689",
  appId: "1:223044234689:web:df0c03360c22505fd95340"
};

const API_URL =
  "https://round-haze-ca07mistrader-auth-game.miskat5807.workers.dev";

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);

const root = document.getElementById("app");

let currentUser = null;
let currentRoom = null;
let roomCode = "";
let playerId = "";
let busy = false;
let pollTimer = null;
let clockTimer = null;
let chatMessages = [];
let currentScreen = "loading";
let errorMessage = "";
let successMessage = "";

const $ = (id) => document.getElementById(id);

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showMessage(message, type = "error") {
  errorMessage = type === "error" ? message : "";
  successMessage = type === "success" ? message : "";
  render();
}

function stopTimers() {
  if (pollTimer) clearInterval(pollTimer);
  if (clockTimer) clearInterval(clockTimer);

  pollTimer = null;
  clockTimer = null;
}

function getToken() {
  return currentUser ? currentUser.getIdToken() : Promise.reject(
    new Error("Please login first.")
  );
}

async function api(path, method = "GET", body = null) {
  const token = await getToken();

  const response = await fetch(API_URL + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + token
    },
    body: body ? JSON.stringify(body) : undefined
  });

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error("Server response invalid.");
  }

  if (!response.ok || data.success === false) {
    throw new Error(data.message || "Something went wrong.");
  }

  return data;
}

async function runBusy(action) {
  if (busy) return;

  busy = true;
  

  try {
    await action();
  } catch (error) {
    errorMessage = error.message || "An error occurred.";
  } finally {
    busy = false;
    render();
  }
}

function addStyles() {
  if ($("mistrader-style")) return;

  const style = document.createElement("style");
  style.id = "mistrader-style";

  style.textContent = `
    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      background: #080d19;
      color: #f8fafc;
      font-family: Arial, sans-serif;
    }

    button, input {
      font: inherit;
    }

    button {
      cursor: pointer;
    }

    .app-wrap {
      width: 100%;
      max-width: 520px;
      min-height: 100vh;
      margin: auto;
      padding: 18px;
    }

    .brand {
      text-align: center;
      padding: 22px 5px;
    }

    .brand h1 {
      margin: 0;
      font-size: 27px;
      font-weight: 900;
      letter-spacing: 1px;
      color: #38bdf8;
    }

    .brand p {
      color: #94a3b8;
      font-size: 13px;
    }

    .panel {
      background: #111a2b;
      border: 1px solid #26364d;
      border-radius: 17px;
      padding: 19px;
      margin-bottom: 16px;
    }

    .panel h2 {
      margin-top: 0;
      font-size: 20px;
    }

    .field {
      width: 100%;
      padding: 14px;
      margin: 8px 0;
      color: white;
      background: #080f1d;
      border: 1px solid #334155;
      border-radius: 10px;
      outline: none;
    }

    .field:focus {
      border-color: #38bdf8;
    }

    .btn {
      width: 100%;
      border: 0;
      border-radius: 11px;
      padding: 14px;
      margin-top: 10px;
      font-weight: 800;
      color: #06111e;
      background: #38bdf8;
    }

    .btn.secondary {
      background: #26364d;
      color: white;
    }

    .btn.danger {
      background: #ef4444;
      color: white;
    }

    .btn:disabled {
      opacity: .5;
      cursor: not-allowed;
    }

    .message {
      padding: 11px;
      border-radius: 9px;
      margin-bottom: 12px;
      font-size: 13px;
      overflow-wrap: anywhere;
    }

    .error {
      background: #451a1a;
      color: #fecaca;
    }

    .success {
      background: #123b2a;
      color: #bbf7d0;
    }

    .muted {
      color: #94a3b8;
      font-size: 13px;
    }

    .hidden {
      display: none !important;
    }

    .row {
      display: flex;
      gap: 10px;
      align-items: center;
    }

    .row > * {
      flex: 1;
      min-width: 0;
    }

    .score-box {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      padding: 14px;
      background: #080f1d;
      border-radius: 12px;
      margin: 12px 0;
    }

    .number-display {
      font-size: 35px;
      font-weight: 900;
      text-align: center;
      padding: 20px;
      color: #38bdf8;
    }

    .chat-box {
      height: 220px;
      overflow-y: auto;
      background: #080f1d;
      border-radius: 10px;
      padding: 12px;
      margin: 12px 0;
    }

    .chat-line {
      margin: 9px 0;
      overflow-wrap: anywhere;
      font-size: 13px;
    }

    .chat-name {
      color: #38bdf8;
      font-weight: bold;
    }

    .top-line {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }

    @media (max-width: 360px) {
      .app-wrap {
        padding: 12px;
      }

      .brand h1 {
        font-size: 23px;
      }
    }
  `;

  document.head.appendChild(style);
}

function shell(content) {
  root.innerHTML = `
    <main class="app-wrap">
      <header class="brand">
        <h1>MISTRADER</h1>
        <p>NUMBER BATTLE · 1 VS 1</p>
      </header>

      ${errorMessage
        ? `<div class="message error">${escapeHTML(errorMessage)}</div>`
        : ""}

      ${successMessage
        ? `<div class="message success">${escapeHTML(successMessage)}</div>`
        : ""}

      ${content}
    </main>
  `;
}

function loadingScreen() {
  shell(`
    <section class="panel">
      <h2>Loading game...</h2>
      <p class="muted">Please wait.</p>
    </section>
  `);
}

function authScreen() {
  shell(`
    <section class="panel">
      <h2>Welcome to Number Battle</h2>
      <p class="muted">Login or create your account to play online.</p>

      <input id="email" class="field"
        type="email" placeholder="Email address"
        autocomplete="email">

      <input id="password" class="field"
        type="password" placeholder="Password"
        autocomplete="current-password">

      <button class="btn" id="loginBtn">
        LOGIN
      </button>

      <button class="btn secondary" id="signupBtn">
        CREATE ACCOUNT
      </button>
    </section>
  `);

  $("loginBtn").onclick = () => runBusy(async () => {
    const email = $("email").value.trim();
    const password = $("password").value;

    if (!email || !password) {
      throw new Error("Email and password required.");
    }

    await signInWithEmailAndPassword(auth, email, password);

    errorMessage = "";
    successMessage = "";
  });

  $("signupBtn").onclick = () => runBusy(async () => {
    const email = $("email").value.trim();
    const password = $("password").value;

    if (!email || !password) {
      throw new Error("Email and password required.");
    }

    if (password.length < 6) {
      throw new Error("Password must be at least 6 characters.");
    }

    await createUserWithEmailAndPassword(auth, email, password);

    errorMessage = "";
    successMessage = "";
  });
}

async function getDisplayName(user) {
  try {
    const userRef = doc(db, "users", user.uid);
    const snapshot = await getDoc(userRef);

    if (snapshot.exists() && snapshot.data().displayName) {
      return snapshot.data().displayName;
    }

    const name = user.email
      ? user.email.split("@")[0]
      : "Player";

    await setDoc(userRef, {
      uid: user.uid,
      displayName: name,
      email: user.email || "",
      createdAt: serverTimestamp()
    }, { merge: true });

    return name;
  } catch (error) {
    return user.email
      ? user.email.split("@")[0]
      : "Player";
  }
}

let displayName = "Player";

function dashboardScreen() {
  shell(`
    <section class="panel">
      <div class="top-line">
        <div>
          <h2>Game Lobby</h2>
          <p class="muted">Welcome, ${escapeHTML(displayName)}</p>
        </div>
        <button class="btn secondary" id="logoutBtn"
          style="width:auto;margin:0;padding:10px">
          Logout
        </button>
      </div>
    </section>

    <section class="panel">
      <h2>Your Player Name</h2>
      <input id="playerNameInput" class="field"
        maxlength="20"
        value="${escapeHTML(displayName)}"
        placeholder="Enter your game name">
      <button class="btn" id="saveNameBtn">SAVE PLAYER NAME</button>
    </section>

    <section class="panel">
      <h2>Create a Room</h2>
      <p class="muted">Create a private room and invite your friend.</p>
      <button class="btn" id="createRoomBtn">CREATE ROOM</button>
    </section>

    <section class="panel">
      <h2>Join a Room</h2>
      <input id="joinCode" class="field"
        placeholder="Enter room code" maxlength="12">
      <button class="btn secondary" id="joinRoomBtn">JOIN ROOM</button>
    </section>

    <section class="panel">
      <h2>Your Account</h2>
      <p class="muted">${escapeHTML(currentUser.email || "")}</p>
      <button class="btn secondary" id="historyBtn">MATCH HISTORY</button>
    </section>
  `);

  $("saveNameBtn").onclick = () => runBusy(async () => {
    const newName = $("playerNameInput").value.trim();

    if (!newName) throw new Error("Player name required.");
    if (newName.length > 20) throw new Error("Maximum 20 characters.");

    await setDoc(doc(db, "users", currentUser.uid), {
      uid: currentUser.uid,
      displayName: newName
    }, { merge: true });

    displayName = newName;
    successMessage = "Player name saved!";
    errorMessage = "";
  });

  $("logoutBtn").onclick = () => runBusy(async () => {
    stopTimers();
    await signOut(auth);
  });

  $("createRoomBtn").onclick = () => runBusy(async () => {
    const result = await api("/api/rooms", "POST", {
      name: displayName
    });

    currentRoom = result.room;
    roomCode = currentRoom.code;
    playerId = result.playerId || "";
    currentScreen = "room";
    render();
  });

  $("joinRoomBtn").onclick = () => runBusy(async () => {
    const code = $("joinCode").value.trim().toUpperCase();
    if (!code) throw new Error("Enter room code.");

    const result = await api(
      `/api/rooms/${encodeURIComponent(code)}/join`,
      "POST",
      { name: displayName }
    );

    currentRoom = result.room;
    roomCode = currentRoom.code;
    playerId = result.playerId || "";
    currentScreen = "room";
    render();
  });

  $("historyBtn").onclick = () => {
    currentScreen = "history";
    render();
  };
}



async function refreshRoom() {
  if (!roomCode || !currentUser) return;

  try {
    const result = await api(
      `/api/rooms/${encodeURIComponent(roomCode)}`
    );

    if (result.room) {
      currentRoom = result.room;
      render();
    }
  } catch (error) {
    errorMessage = error.message;
    render();
  }
}

function startTimers() {
  stopTimers();

  pollTimer = setInterval(async () => {
    if (busy || !roomCode || !currentUser) return;

    try {
      const result = await api(
        `/api/rooms/${encodeURIComponent(roomCode)}`
      );

      if (result.room) {
        currentRoom = result.room;
        render();
      }
    } catch (error) {
      console.log("Room refresh:", error.message);
    }
  }, 1800);

  clockTimer = setInterval(() => {
    const timer = $("roundTimer");

    if (!timer || !currentRoom) return;

    const deadline = currentRoom.deadline || currentRoom.endsAt;

    if (deadline) {
      const remaining = Math.max(
        0,
        Math.ceil((new Date(deadline).getTime() - Date.now()) / 1000)
      );

      timer.textContent = remaining + "s";
    }
  }, 500);
}

function getPlayers() {
  if (!currentRoom) return [];

  return currentRoom.players || [];
}

function getMyPlayer() {
  return getPlayers().find(player =>
    player.uid === currentUser.uid
  );
}

function isCreator() {
  return currentRoom &&
    currentRoom.creatorUid === currentUser.uid;
}

function roomScreen() {
  const players = getPlayers();

  shell(`
    <section class="panel">
      <h2>Waiting Room</h2>
      <p class="muted">Share this code with your friend.</p>

      <div class="number-display">
        ${escapeHTML(roomCode)}
      </div>

      <button class="btn secondary" id="copyCodeBtn">
        COPY ROOM CODE
      </button>

      <div class="score-box">
        <div>
          <strong>Player 1</strong>
          <p class="muted">
            ${escapeHTML(players[0]?.name || "Waiting...")}
          </p>
        </div>

        <div>
          <strong>Player 2</strong>
          <p class="muted">
            ${escapeHTML(players[1]?.name || "Waiting...")}
          </p>
        </div>
      </div>

      <p class="muted">
        ${players.length >= 2
          ? "Both players connected. Ready to play!"
          : "Waiting for another player to join..."}
      </p>

      ${isCreator() ? `
        <button class="btn" id="startGameBtn"
          ${players.length < 2 ? "disabled" : ""}>
          START GAME
        </button>
      ` : ""}
      
      <button class="btn secondary" id="backLobbyBtn">
        BACK TO LOBBY
      </button>
    </section>
  `);

  $("copyCodeBtn").onclick = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      successMessage = "Room code copied!";
      errorMessage = "";
      render();
    } catch {
      errorMessage = "Copy failed. Please copy the code manually.";
      render();
    }
  };

  $("backLobbyBtn").onclick = () => runBusy(async () => {
    stopTimers();
    currentRoom = null;
    roomCode = "";
    playerId = "";
    currentScreen = "dashboard";
    render();
  });

  const start = $("startGameBtn");

  if (start) {
    start.onclick = () => runBusy(async () => {
      const result = await api(
        `/api/rooms/${encodeURIComponent(roomCode)}/start`,
        "POST",
        {}
      );

      currentRoom = result.room;
      currentScreen = "game";
      render();
      startTimers();
    });
  }
}

function gameScreen() {
  const players = getPlayers();
  const me = getMyPlayer();

  const round = currentRoom.round || 1;
  const totalRounds = currentRoom.totalRounds || 10;
  const status = currentRoom.status || "playing";

  const myTurn = currentRoom.setterUid === currentUser.uid;
  const isGuessTurn = currentRoom.guesserUid === currentUser.uid;

  const myScore = me?.score || 0;

  const opponent = players.find(player =>
    player.uid !== currentUser.uid
  );

  const opponentScore = opponent?.score || 0;

  const completed = status === "finished";

  let actionHTML = "";

  if (completed) {
    actionHTML = `
      <h2>Match Finished!</h2>
      <div class="number-display">
        ${myScore > opponentScore
          ? "YOU WON!"
          : myScore < opponentScore
            ? "YOU LOST"
            : "DRAW"}
      </div>
    `;
  } else if (myTurn) {
    actionHTML = `
      <h2>Choose Your Secret Number</h2>
      <p class="muted">
        Your opponent will try to guess your number.
        Keep it secret!
      </p>

      <input id="secretNumber" class="field"
        type="number" min="1" max="100"
        placeholder="Choose 1 to 100">

      <button class="btn" id="lockNumberBtn">
        LOCK MY NUMBER
      </button>

      <p class="muted">
        Your number will remain hidden from your opponent.
      </p>
    `;
  } else if (isGuessTurn) {
    actionHTML = `
      <h2>Guess the Number</h2>
      <p class="muted">
        Enter a number between 1 and 100.
      </p>

      <input id="guessNumber" class="field"
        type="number" min="1" max="100"
        placeholder="Your guess">

      <button class="btn" id="guessBtn">
        SUBMIT GUESS
      </button>

      <div class="number-display" id="hint">
        ${escapeHTML(currentRoom.hint || "Make your guess")}
      </div>
    `;
  } else {
    actionHTML = `
      <h2>Opponent's Turn</h2>
      <p class="muted">
        Wait for the other player to finish this turn.
      </p>
    `;
  }

  const resultHTML = currentRoom.lastResult
    ? `<div class="message success">
        ${escapeHTML(currentRoom.lastResult)}
      </div>`
    : "";

  shell(`
    <section class="panel">
      <div class="top-line">
        <h2>NUMBER BATTLE</h2>
        <strong id="roundTimer">--</strong>
      </div>

      <p class="muted">
        Round ${round} of ${totalRounds}
      </p>

      <div class="score-box">
        <div>
          <strong>You</strong>
          <div>${myScore} points</div>
        </div>

        <div>
          <strong>${escapeHTML(opponent?.name || "Opponent")}</strong>
          <div>${opponentScore} points</div>
        </div>
      </div>

      ${resultHTML}
      ${actionHTML}

      ${completed && isCreator() ? `
        <button class="btn" id="nextRound">
          SHOW FINAL RESULT
        </button>
      ` : ""}

      <button class="btn secondary" id="leaveGameBtn">
        BACK TO LOBBY
      </button>
    </section>

    <section class="panel">
      <h2>Game Chat</h2>

      <div class="chat-box" id="chatBox">
        ${chatMessages.map(message => `
          <div class="chat-line">
            <span class="chat-name">
              ${escapeHTML(message.name || "Player")}:
            </span>
            ${escapeHTML(message.message || "")}
          </div>
        `).join("")}
      </div>

      <div class="row">
        <input id="chatInput" class="field"
          placeholder="Write a message..."
          maxlength="250">
        <button class="btn" id="sendChatBtn"
          style="margin:8px 0">
          SEND
        </button>
      </div>
    </section>
  `);

  const lockButton = $("lockNumberBtn");

  if (lockButton) {
    lockButton.onclick = () => runBusy(async () => {
      const number = Number($("secretNumber").value);

      if (!Number.isInteger(number) || number < 1 || number > 100) {
        throw new Error("Choose a whole number from 1 to 100.");
      }

      const result = await api(
        `/api/rooms/${encodeURIComponent(roomCode)}/lock`,
        "POST",
        { number }
      );

      currentRoom = result.room;
      render();
    });
  }

  const guessButton = $("guessBtn");

  if (guessButton) {
    guessButton.onclick = () => runBusy(async () => {
      const number = Number($("guessNumber").value);

      if (!Number.isInteger(number) || number < 1 || number > 100) {
        throw new Error("Enter a whole number from 1 to 100.");
      }

      const result = await api(
        `/api/rooms/${encodeURIComponent(roomCode)}/guess`,
        "POST",
        { guess: number }
      );

      currentRoom = result.room;
      render();
    });
  }

  const next = $("nextRound");

  if (next) {
    next.onclick = () => runBusy(async () => {
      const result = await api(
        `/api/rooms/${encodeURIComponent(roomCode)}/next`,
        "POST",
        {}
      );

      currentRoom = result.room;
      render();
    });
  }

  $("leaveGameBtn").onclick = () => runBusy(async () => {
    stopTimers();
    currentRoom = null;
    roomCode = "";
    playerId = "";
    currentScreen = "dashboard";
    render();
  });

  $("sendChatBtn").onclick = sendChat;

  $("chatInput").onkeydown = event => {
    if (event.key === "Enter") sendChat();
  };

  const chatBox = $("chatBox");

  if (chatBox) {
    chatBox.scrollTop = chatBox.scrollHeight;
  }
}

async function sendChat() {
  if (busy) return;

  const input = $("chatInput");
  if (!input) return;

  const message = input.value.trim();

  if (!message) return;

  input.value = "";

  try {
    const result = await api(
      `/api/rooms/${encodeURIComponent(roomCode)}/chat`,
      "POST",
      { message }
    );

    if (result.messages) {
      chatMessages = result.messages;
    }

    if (result.room) {
      currentRoom = result.room;
    }

    render();
  } catch (error) {
    errorMessage = error.message;
    render();
  }
}

async function historyScreen() {
  shell(`
    <section class="panel">
      <h2>Match History</h2>
      <p class="muted">Your recent matches.</p>
      <div id="historyList">Loading history...</div>

      <button class="btn secondary" id="historyBackBtn">
        BACK
      </button>
    </section>
  `);

  $("historyBackBtn").onclick = () => {
    currentScreen = "dashboard";
    render();
  };

  try {
    const historyRef = collection(
      db,
      "users",
      currentUser.uid,
      "matches"
    );

    const historyQuery = query(
      historyRef,
      orderBy("createdAt", "desc"),
      limit(20)
    );

    const snapshot = await getDocs(historyQuery);

    const list = $("historyList");
    if (!list) return;

    if (snapshot.empty) {
      list.textContent = "No matches played yet.";
      return;
    }

    list.innerHTML = snapshot.docs.map(item => {
      const match = item.data();

      return `
        <div class="score-box">
          <div>
            <strong>${escapeHTML(match.result || "Match")}</strong>
            <p class="muted">
              ${escapeHTML(match.opponent || "Opponent")}
            </p>
          </div>
          <strong>${Number(match.score || 0)}</strong>
        </div>
      `;
    }).join("");
  } catch (error) {
    const list = $("historyList");

    if (list) {
      list.textContent = "Could not load match history.";
    }
  }
}

async function saveMatchHistory() {
  if (!currentRoom || !currentUser) return;

  if (currentRoom.status !== "finished") return;

  const matchId = currentRoom.code || roomCode;

  const recordRef = doc(
    db,
    "users",
    currentUser.uid,
    "matches",
    matchId
  );

  const existing = await getDoc(recordRef);

  if (existing.exists()) return;

  const opponent = getPlayers().find(player =>
    player.uid !== currentUser.uid
  );

  const myScore = getMyPlayer()?.score || 0;
  const opponentScore = opponent?.score || 0;

  const result = myScore > opponentScore
    ? "Won"
    : myScore < opponentScore
      ? "Lost"
      : "Draw";

  await setDoc(recordRef, {
    uid: currentUser.uid,
    opponent: opponent?.name || "Opponent",
    score: myScore,
    opponentScore,
    result,
    roomCode: matchId,
    createdAt: serverTimestamp()
  });
}

function render() {
  if (!root) return;

  if (!currentUser) {
    stopTimers();
    authScreen();
    return;
  }

  if (currentScreen === "loading") {
    loadingScreen();
    return;
  }

  if (currentScreen === "dashboard") {
    dashboardScreen();
    return;
  }

  if (currentScreen === "room") {
    roomScreen();
    startTimers();
    return;
  }

  if (currentScreen === "game") {
    gameScreen();
    startTimers();

    if (currentRoom?.status === "finished") {
      saveMatchHistory().catch(console.error);
    }

    return;
  }

  if (currentScreen === "history") {
    historyScreen();
    return;
  }

  dashboardScreen();
}

async function restoreSession(user) {
  currentUser = user;

  if (!user) {
    currentScreen = "auth";
    render();
    return;
  }

  displayName = await getDisplayName(user);

  currentScreen = "dashboard";
  errorMessage = "";
  successMessage = "";

  render();
}

async function initialize() {
  addStyles();
  loadingScreen();

  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (error) {
    console.log("Persistence warning:", error.message);
  }

  onAuthStateChanged(auth, async user => {
    try {
      await restoreSession(user);
    } catch (error) {
      errorMessage = error.message;
      currentScreen = "auth";
      render();
    }
  });
}

initialize();
