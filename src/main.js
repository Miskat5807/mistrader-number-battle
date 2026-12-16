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
  getDocs,
  query,
  orderBy,
  limit,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";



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

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const root = document.getElementById("app");

let currentUser = null;
let currentRoom = null;
let currentScreen = "loading";

let displayName = "Player";
let roomCode = "";
let playerId = "";

let busy = false;
let pollTimer = null;
let clockTimer = null;

let errorMessage = "";
let successMessage = "";
let chatMessages = [];
let localAttempts = [];

let selectedRounds = 5;

let soundEnabled = true;
let audioContext = null;
let lastSoundSecond = -1;

const $ = id => document.getElementById(id);

// ======================================
// BASIC HELPERS
// ======================================

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showError(message) {
  errorMessage = message;
  successMessage = "";
  render();
}

function showSuccess(message) {
  successMessage = message;
  errorMessage = "";
  render();
}

function stopTimers() {
  if (pollTimer) clearInterval(pollTimer);
  if (clockTimer) clearInterval(clockTimer);

  pollTimer = null;
  clockTimer = null;
}

function getToken() {
  if (!currentUser) {
    throw new Error("Please login first.");
  }

  return currentUser.getIdToken();
}

// ======================================
// SOUND SYSTEM
// ======================================

function getAudio() {
  if (!audioContext) {
    const AudioClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioClass) return null;

    audioContext = new AudioClass();
  }

  if (audioContext.state === "suspended") {
    audioContext.resume();
  }

  return audioContext;
}

function playTone(frequency = 700, duration = 0.12) {
  if (!soundEnabled) return;

  try {
    const audio = getAudio();
    if (!audio) return;

    const oscillator = audio.createOscillator();
    const gain = audio.createGain();

    oscillator.type = "sine";
    oscillator.frequency.value = frequency;

    gain.gain.setValueAtTime(0.12, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      audio.currentTime + duration
    );

    oscillator.connect(gain);
    gain.connect(audio.destination);

    oscillator.start();
    oscillator.stop(audio.currentTime + duration);
  } catch (error) {
    console.log("Audio:", error.message);
  }
}

function playCountingSound(second) {
  if (!soundEnabled || second === lastSoundSecond) return;

  lastSoundSecond = second;

  if (second <= 5 && second > 0) {
    playTone(950, 0.16);
  } else if (second > 0) {
    playTone(550, 0.08);
  }
}

function toggleSound() {
  soundEnabled = !soundEnabled;

  if (soundEnabled) {
    playTone(750, 0.15);
  }

  render();
}

// ======================================
// API CONNECTION
// ======================================

async function api(path, method = "GET", body = null) {
  const token = await getToken();

  const response = await fetch(API_URL + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + token
    },
    body: body !== null ? JSON.stringify(body) : undefined
  });

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error("Invalid server response.");
  }

  if (!response.ok || data.success === false) {
    throw new Error(data.message || "Server request failed.");
  }

  return data;
}

// ======================================
// SAFE ACTION HANDLER
// ======================================

async function runBusy(action) {
  if (busy) return;

  busy = true;

  try {
    await action();
  } catch (error) {
    errorMessage = error.message || "Something went wrong.";
    successMessage = "";
  } finally {
    busy = false;
    render();
  }
}

// ======================================
// DESIGN AND STYLES
// ======================================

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

    button, input, select {
      font: inherit;
    }

    button {
      cursor: pointer;
    }

    .app-wrap {
      width: 100%;
      max-width: 540px;
      min-height: 100vh;
      margin: auto;
      padding: 16px;
    }

    .brand {
      text-align: center;
      padding: 22px 5px;
    }

    .brand h1 {
      margin: 0;
      color: #38bdf8;
      font-size: 28px;
      font-weight: 900;
      letter-spacing: 1px;
    }

    .brand p {
      color: #94a3b8;
      font-size: 13px;
    }

    .panel {
      background: #111a2b;
      border: 1px solid #26364d;
      border-radius: 17px;
      padding: 18px;
      margin-bottom: 15px;
    }

    .panel h2 {
      margin-top: 0;
      font-size: 20px;
    }

    .field {
      display: block;
      width: 100%;
      padding: 14px;
      margin: 9px 0;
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
      padding: 15px;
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
      padding: 12px;
      border-radius: 10px;
      margin-bottom: 13px;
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

    .top-line {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .top-line > * {
      min-width: 0;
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
      font-size: 36px;
      font-weight: 900;
      text-align: center;
      padding: 18px;
      color: #38bdf8;
      overflow-wrap: anywhere;
    }

    .round-options {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin: 12px 0;
    }

    .round-option {
      padding: 13px 5px;
      border-radius: 10px;
      border: 1px solid #334155;
      background: #080f1d;
      color: white;
      font-weight: bold;
    }

    .round-option.active {
      background: #38bdf8;
      color: #06111e;
      border-color: #38bdf8;
    }

    .sound-control {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      background: #080f1d;
      border-radius: 10px;
      padding: 12px;
      margin: 10px 0;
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

    .attempt-item {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      padding: 10px;
      margin: 7px 0;
      background: #080f1d;
      border-radius: 9px;
      font-size: 13px;
    }

    .hint {
      font-size: 20px;
      font-weight: bold;
      text-align: center;
      padding: 12px;
      color: #fbbf24;
    }

    @media(max-width:360px) {
      .app-wrap {
        padding: 11px;
      }

      .brand h1 {
        font-size: 23px;
      }
    }
  `;

  document.head.appendChild(style);
}

// ======================================
// PAGE SHELL
// ======================================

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
      <h2>Loading Number Battle...</h2>
      <p class="muted">Please wait.</p>
    </section>
  `);
}

// ======================================
// LOGIN AND SIGNUP
// ======================================

function authScreen() {
  shell(`
    <section class="panel">
      <h2>Welcome to Number Battle</h2>
      <p class="muted">
        Login or create your account.
      </p>

      <input id="email" class="field"
        type="email"
        placeholder="Email address"
        autocomplete="email">

      <input id="password" class="field"
        type="password"
        placeholder="Password"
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

// ======================================
// PLAYER PROFILE
// ======================================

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

// ======================================
// ROUND SELECTOR
// ======================================

function roundSelectorHTML() {
  return `
    <h2>Select Rounds</h2>
    <p class="muted">Choose how many rounds to play.</p>

    <div class="round-options">
      ${[3, 5, 7, 10].map(number => `
        <button type="button"
          class="round-option ${selectedRounds === number ? "active" : ""}"
          data-round="${number}">
          ${number}
        </button>
      `).join("")}
    </div>
  `;
}

// ======================================
// LOBBY
// ======================================

function dashboardScreen() {
  shell(`
    <section class="panel">
      <div class="top-line">
        <div>
          <h2>Game Lobby</h2>
          <p class="muted">
            Welcome, ${escapeHTML(displayName)}
          </p>
        </div>

        <button class="btn secondary"
          id="logoutBtn"
          style="width:auto;margin:0">
          Logout
        </button>
      </div>
    </section>

    <section class="panel">
      <h2>Your Player Name</h2>

      <input id="playerNameInput"
        class="field"
        maxlength="20"
        value="${escapeHTML(displayName)}"
        placeholder="Enter your game name">

      <button class="btn" id="saveNameBtn">
        SAVE PLAYER NAME
      </button>
    </section>

    <section class="panel">
      ${roundSelectorHTML()}

      <button class="btn" id="createRoomBtn">
        CREATE ROOM
      </button>
    </section>

    <section class="panel">
      <h2>Join a Room</h2>

      <input id="joinCode"
        class="field"
        maxlength="12"
        placeholder="Enter room code">

      <button class="btn secondary" id="joinRoomBtn">
        JOIN ROOM
      </button>
    </section>

    <section class="panel">
      <h2>Game Settings</h2>

      <div class="sound-control">
        <span>Counting and Timer Sound</span>
        <button class="btn ${soundEnabled ? "" : "secondary"}"
          id="soundBtn"
          style="width:auto;margin:0">
          ${soundEnabled ? "ON" : "OFF"}
        </button>
      </div>

      <p class="muted">
        Sound plays during the game countdown.
      </p>
    </section>

    <section class="panel">
      <h2>Your Account</h2>
      <p class="muted">
        ${escapeHTML(currentUser.email || "")}
      </p>

      <button class="btn secondary" id="historyBtn">
        MATCH HISTORY
      </button>
    </section>
  `);

  document.querySelectorAll("[data-round]").forEach(button => {
    button.onclick = () => {
      selectedRounds = Number(button.dataset.round);
      render();
    };
  });

  $("soundBtn").onclick = toggleSound;

  $("saveNameBtn").onclick = () => runBusy(async () => {
    const newName = $("playerNameInput").value.trim();

    if (!newName) {
      throw new Error("Player name required.");
    }

    if (newName.length > 20) {
      throw new Error("Maximum 20 characters.");
    }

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
      name: displayName,
      rounds: selectedRounds
    });

    currentRoom = result.room;
    roomCode = currentRoom.code;
    playerId = result.playerId || "";

    chatMessages = [];
    localAttempts = [];

    currentScreen = "room";
    render();
  });

  $("joinRoomBtn").onclick = () => runBusy(async () => {
    const code = $("joinCode").value.trim().toUpperCase();

    if (!code) {
      throw new Error("Enter room code.");
    }

    const result = await api(
      `/api/rooms/${encodeURIComponent(code)}/join`,
      "POST",
      { name: displayName }
    );

    currentRoom = result.room;
    roomCode = currentRoom.code;
    playerId = result.playerId || "";

    chatMessages = [];
    localAttempts = [];

    currentScreen = "room";
    render();
  });

  $("historyBtn").onclick = () => {
    currentScreen = "history";
    render();
  };
}

// ======================================
// ROOM HELPERS
// ======================================

function getPlayers() {
  return currentRoom?.players || [];
}

function getMyPlayer() {
  return getPlayers().find(player =>
    player.uid === currentUser?.uid
  );
}

function getOpponent() {
  return getPlayers().find(player =>
    player.uid !== currentUser?.uid
  );
}

function isCreator() {
  return currentRoom?.creatorUid === currentUser?.uid;
}

function getRound() {
  return currentRoom?.round || 1;
}

function getTotalRounds() {
  return currentRoom?.totalRounds ||
    currentRoom?.rounds ||
    selectedRounds;
}

// ======================================
// ROOM SCREEN
// ======================================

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
        Selected rounds: ${getTotalRounds()}
      </p>

      <p class="muted">
        ${players.length >= 2
          ? "Both players connected!"
          : "Waiting for opponent..."}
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
      showError("Copy failed. Copy the room code manually.");
    }
  };

  $("backLobbyBtn").onclick = () => runBusy(async () => {
    stopTimers();
    currentRoom = null;
    roomCode = "";
    playerId = "";
    currentScreen = "dashboard";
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
      chatMessages = [];
      localAttempts = [];
    });
  }
}

// ======================================
// ATTEMPT HISTORY
// ======================================

function getAttempts() {
  const attempts = currentRoom?.attempts;

  if (Array.isArray(attempts)) {
    return attempts;
  }

  return localAttempts;
}

function attemptsHTML() {
  const attempts = getAttempts();

  if (!attempts.length) {
    return `<p class="muted">No guesses yet.</p>`;
  }

  return attempts.map((item, index) => {
    const number = item.guess ?? item.number ?? "?";
    const hint = item.hint || item.result || "Attempt";

    return `
      <div class="attempt-item">
        <span>Attempt ${index + 1}: ${escapeHTML(number)}</span>
        <strong>${escapeHTML(hint)}</strong>
      </div>
    `;
  }).join("");
}

// ======================================
// GAME SCREEN
// ======================================

function gameScreen() {
  const players = getPlayers();
  const me = getMyPlayer();
  const opponent = getOpponent();

  const round = getRound();
  const totalRounds = getTotalRounds();

  const status = currentRoom?.status || "playing";

  const myTurn = currentRoom?.setterUid === currentUser.uid;
  const isGuessTurn = currentRoom?.guesserUid === currentUser.uid;

  const myScore = Number(me?.score || 0);
  const opponentScore = Number(opponent?.score || 0);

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
        Choose a secret number between 1 and 100.
        Your opponent cannot see it.
      </p>

      <input id="secretNumber"
        class="field"
        type="number"
        min="1"
        max="100"
        placeholder="Secret number">

      <button class="btn" id="lockNumberBtn">
        LOCK MY NUMBER
      </button>
    `;
  } else if (isGuessTurn) {
    actionHTML = `
      <h2>Guess the Number</h2>

      <p class="muted">
        Find the secret number between 1 and 100.
      </p>

      <input id="guessNumber"
        class="field"
        type="number"
        min="1"
        max="100"
        placeholder="Enter your guess">

      <button class="btn" id="guessBtn">
        SUBMIT GUESS
      </button>

      <div class="hint" id="hint">
        ${escapeHTML(currentRoom?.hint || "Make your guess")}
      </div>
    `;
  } else {
    actionHTML = `
      <h2>Opponent's Turn</h2>
      <p class="muted">
        Wait for the opponent to complete their move.
      </p>
    `;
  }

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

      ${currentRoom?.lastResult
        ? `<div class="message success">
             ${escapeHTML(currentRoom.lastResult)}
           </div>`
        : ""}

      ${actionHTML}

      <h2>Attempt History</h2>
      <div id="attemptHistory">
        ${attemptsHTML()}
      </div>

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
      <h2>Game Sound</h2>

      <div class="sound-control">
        <span>Counting and Timer Sound</span>
        <button class="btn ${soundEnabled ? "" : "secondary"}"
          id="gameSoundBtn"
          style="width:auto;margin:0">
          ${soundEnabled ? "ON" : "OFF"}
        </button>
      </div>
    </section>

    <section class="panel">
      <h2>Live Game Chat</h2>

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
        <input id="chatInput"
          class="field"
          maxlength="250"
          placeholder="Write a message...">

        <button class="btn" id="sendChatBtn"
          style="margin:8px 0">
          SEND
        </button>
      </div>
    </section>
  `);

  $("gameSoundBtn").onclick = toggleSound;

  const lockButton = $("lockNumberBtn");

  if (lockButton) {
    lockButton.onclick = () => runBusy(async () => {
      const number = Number($("secretNumber").value);

      if (!Number.isInteger(number) || number < 1 || number > 100) {
        throw new Error("Choose a number from 1 to 100.");
      }

      const result = await api(
        `/api/rooms/${encodeURIComponent(roomCode)}/lock`,
        "POST",
        { number }
      );

      currentRoom = result.room;
    });
  }

  const guessButton = $("guessBtn");

  if (guessButton) {
    guessButton.onclick = () => runBusy(async () => {
      const number = Number($("guessNumber").value);

      if (!Number.isInteger(number) || number < 1 || number > 100) {
        throw new Error("Enter a number from 1 to 100.");
      }

      const result = await api(
        `/api/rooms/${encodeURIComponent(roomCode)}/guess`,
        "POST",
        { guess: number }
      );

      currentRoom = result.room;

      localAttempts.push({
        guess: number,
        hint: result.room?.hint || "Submitted"
      });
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
      localAttempts = [];
    });
  }

  $("leaveGameBtn").onclick = () => runBusy(async () => {
    stopTimers();
    currentRoom = null;
    roomCode = "";
    playerId = "";
    currentScreen = "dashboard";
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

// ======================================
// CHAT
// ======================================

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
    showError(error.message);
  }
}

// ======================================
// ROOM REFRESH AND TIMER
// ======================================

async function refreshRoom() {
  if (!roomCode || !currentUser) return;

  try {
    const result = await api(
      `/api/rooms/${encodeURIComponent(roomCode)}`
    );

    if (result.room) {
      const previousStatus = currentRoom?.status;
      currentRoom = result.room;

      if (
        previousStatus !== currentRoom.status ||
        currentScreen === "room"
      ) {
        render();
      }
    }
  } catch (error) {
    console.log("Room refresh:", error.message);
  }
}

function startTimers() {
  stopTimers();
  lastSoundSecond = -1;

  pollTimer = setInterval(async () => {
    if (busy || !roomCode || !currentUser) return;

    await refreshRoom();
  }, 1800);

  clockTimer = setInterval(() => {
    const timer = $("roundTimer");

    if (!timer || !currentRoom) return;

    const deadline =
      currentRoom.deadline ||
      currentRoom.endsAt;

    if (!deadline) {
      timer.textContent = "--";
      return;
    }

    const remaining = Math.max(
      0,
      Math.ceil(
        (new Date(deadline).getTime() - Date.now()) / 1000
      )
    );

    timer.textContent = remaining + "s";

    if (remaining !== lastSoundSecond) {
      playCountingSound(remaining);
    }

    if (remaining === 0) {
      timer.textContent = "TIME UP";
    }
  }, 500);
}

// ======================================
// MATCH HISTORY
// ======================================

async function saveMatchHistory() {
  if (!currentRoom || !currentUser) return;

  if (currentRoom.status !== "finished") return;

  const matchId = String(currentRoom.code || roomCode);

  if (!matchId) return;

  const recordRef = doc(
    db,
    "users",
    currentUser.uid,
    "matches",
    matchId
  );

  const existing = await getDoc(recordRef);

  if (existing.exists()) return;

  const opponent = getOpponent();

  const myScore = Number(getMyPlayer()?.score || 0);
  const opponentScore = Number(opponent?.score || 0);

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

async function historyScreen() {
  shell(`
    <section class="panel">
      <h2>Match History</h2>
      <p class="muted">Your recent matches.</p>

      <div id="historyList">Loading...</div>

      <button class="btn secondary" id="historyBackBtn">
        BACK TO LOBBY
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

// ======================================
// MAIN RENDER
// ======================================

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

// ======================================
// AUTH SESSION
// ======================================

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

// ======================================
// INITIALIZE GAME
// ======================================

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
