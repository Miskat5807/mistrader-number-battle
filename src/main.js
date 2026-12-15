
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  collection,
  getDocs,
  query,
  orderBy,
  limit
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

/* ================================
   MISTRADER NUMBER BATTLE
   Firebase + Cloudflare Worker V8
================================ */

const firebaseConfig = {
  apiKey: "AIzaSyAl8vGCm5o2fPiTETi5wn8_ascnNASMLmg",
  authDomain: "mistrader-number-battle.firebaseapp.com",
  projectId: "mistrader-number-battle",
  storageBucket: "mistrader-number-battle.firebasestorage.app",
  messagingSenderId: "223044234689",
  appId: "1:223044234689:web:df0c03360c22505fd95340"
};

const API_URL = "https://round-haze-ca07mistrader-auth-game.miskat5807.workers.dev";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

await setPersistence(auth, browserLocalPersistence);

let currentUser = null;
let currentRoom = null;
let playerId = null;
let roomCode = null;
let playerName = "";
let screen = "loading";
let busy = false;
let pollTimer = null;
let heartbeatTimer = null;
let savedHistoryFor = "";
let lastChatCount = 0;

const root = document.getElementById("app") || document.body;

function addStyles() {
  if (document.getElementById("mistrader-style")) return;

  const style = document.createElement("style");
  style.id = "mistrader-style";
  style.textContent = `
  *{box-sizing:border-box}
  body{margin:0;background:#0b0d12;color:#f5f5f5;font-family:Arial,sans-serif}
  button,input,select{font:inherit}
  button{cursor:pointer}
  .app{max-width:520px;margin:auto;padding:18px;min-height:100vh;padding-bottom:45px}
  .brand{text-align:center;padding:22px 5px}
  .brand h1{font-size:27px;letter-spacing:1.5px;margin:0;color:#fff}
  .brand p{color:#9299a8;font-size:12px;letter-spacing:3px}
  .panel{background:#151923;border:1px solid #272e3d;border-radius:17px;padding:18px;margin:13px 0}
  .title{font-size:21px;font-weight:800;margin:5px 0 16px}
  .muted{color:#9ca5b5;font-size:13px;line-height:1.5}
  .field{width:100%;padding:14px;background:#0c1018;border:1px solid #343d50;color:white;border-radius:10px;margin:7px 0 13px;outline:none}
  .btn{width:100%;border:0;border-radius:11px;padding:14px;margin:6px 0;background:#e8b847;color:#151515;font-weight:800}
  .btn.secondary{background:#252d3c;color:white;border:1px solid #3b465b}
  .btn.danger{background:#9f3434;color:white}
  .btn:disabled{opacity:.45;cursor:not-allowed}
  .row{display:flex;gap:9px;align-items:center}
  .row>*{flex:1;min-width:0}
  .tag{display:inline-block;background:#273348;color:#dce7ff;border-radius:20px;padding:7px 11px;font-size:12px}
  .code{font-size:30px;letter-spacing:6px;font-weight:900;text-align:center;color:#f3c65e;padding:12px}
  .score{display:flex;justify-content:space-between;gap:8px}
  .score>div{background:#202838;border-radius:12px;padding:12px;flex:1;text-align:center}
  .big{font-size:25px;font-weight:900}
  .number-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:12px 0}
  .number-grid button{padding:13px 2px;background:#202838;color:white;border:1px solid #39445a;border-radius:9px;font-weight:bold}
  .number-grid button.selected{background:#e8b847;color:#111}
  .hint{font-size:22px;font-weight:900;text-align:center;padding:16px;color:#f2c65e}
  .chatbox{height:190px;overflow:auto;background:#0d1119;padding:10px;border-radius:10px;margin:10px 0}
  .chatmsg{padding:7px 0;border-bottom:1px solid #252c38;font-size:13px;overflow-wrap:anywhere}
  .chatmsg b{color:#eac45d}
  .status{text-align:center;padding:12px;color:#aab4c4;font-size:13px}
  .history-item{padding:12px 0;border-bottom:1px solid #303746}
  .error{color:#ff8585;background:#391f27;padding:10px;border-radius:9px;margin:8px 0;font-size:13px}
  .success{color:#8fe4ad}
  a{color:#e9c35f}
  `;
  document.head.appendChild(style);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
}

function showError(message) {
  const el = document.getElementById("message");
  if (el) el.innerHTML = `<div class="error">${escapeHTML(message)}</div>`;
  else alert(message);
}

function showMessage(message) {
  const el = document.getElementById("message");
  if (el) el.innerHTML = `<div class="success">${escapeHTML(message)}</div>`;
}

async function api(path, method = "GET", data = null) {
  if (!auth.currentUser) throw new Error("Please login first.");

  const token = await auth.currentUser.getIdToken();

  const options = {
    method,
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json"
    }
  };

  if (data) options.body = JSON.stringify(data);

  const res = await fetch(API_URL + path, options);
  const result = await res.json();

  if (!res.ok || result.success === false) {
    throw new Error(result.message || "Server request failed");
  }

  return result;
}

function stopTimers() {
  if (pollTimer) clearInterval(pollTimer);
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  pollTimer = null;
  heartbeatTimer = null;
}

function startTimers() {
  stopTimers();

  pollTimer = setInterval(async () => {
    if (!roomCode || !currentUser) return;
    try {
      const result = await api(`/api/rooms/${roomCode}`);
      currentRoom = result.room;
      render();
      await saveFinishedHistory();
    } catch (e) {
      console.error(e);
    }
  }, 1800);

  heartbeatTimer = setInterval(async () => {
    if (!roomCode || !currentUser) return;
    try {
      await api(`/api/rooms/${roomCode}/heartbeat`, "POST", {});
    } catch (e) {
      console.error(e);
    }
  }, 15000);
}

function shell(content) {
  root.innerHTML = `
    <div class="app">
      <header class="brand">
        <h1>MISTRADER</h1>
        <p>NUMBER BATTLE</p>
      </header>
      ${content}
      <div id="message"></div>
      <div class="status">MISTRADER NUMBER BATTLE · Online Game</div>
    </div>`;
}

function authScreen() {
  screen = "auth";
  shell(`
    <section class="panel">
      <div class="title">Welcome to Number Battle</div>
      <p class="muted">Login or create your account to play online.</p>
      <input class="field" id="email" type="email" placeholder="Email address">
      <input class="field" id="password" type="password" placeholder="Password">
      <input class="field" id="username" placeholder="Your player name (signup only)">
      <button class="btn" id="login">LOGIN</button>
      <button class="btn secondary" id="signup">CREATE ACCOUNT</button>
    </section>
  `);

  document.getElementById("login").onclick = async () => {
    await runBusy(async () => {
      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value;
      await signInWithEmailAndPassword(auth, email, password);
    });
  };

  document.getElementById("signup").onclick = async () => {
    await runBusy(async () => {
      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value;
      const name = document.getElementById("username").value.trim();

      if (name.length < 2) throw new Error("Enter a player name.");
      if (password.length < 6) throw new Error("Password must be at least 6 characters.");

      const credential = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(credential.user, { displayName: name });

      await setDoc(doc(db, "users", credential.user.uid), {
        uid: credential.user.uid,
        name,
        email,
        createdAt: new Date().toISOString()
      });
    });
  };
}

async function runBusy(fn) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (e) {
    showError(e.message || "Something went wrong");
  } finally {
    busy = false;
  }
}

async function getDisplayName() {
  if (!currentUser) return "Player";

  if (currentUser.displayName) return currentUser.displayName;

  try {
    const snap = await getDoc(doc(db, "users", currentUser.uid));
    if (snap.exists() && snap.data().name) return snap.data().name;
  } catch (e) {
    console.error(e);
  }

  return currentUser.email?.split("@")[0] || "Player";
}

function homeScreen() {
  screen = "home";
  shell(`
    <section class="panel">
      <div class="title">Welcome, ${escapeHTML(playerName)}</div>
      <p class="muted">Ready to challenge another player?</p>
      <button class="btn" id="create">CREATE ROOM</button>
      <button class="btn secondary" id="join">JOIN ROOM</button>
      <button class="btn secondary" id="history">MATCH HISTORY</button>
      <button class="btn secondary" id="profile">MY PROFILE</button>
      <button class="btn danger" id="logout">LOG OUT</button>
    </section>
    <section class="panel">
      <p class="muted">Game rules</p>
      <p>• Secret number range: 1–100</p>
      <p>• Each guessing turn: 30 seconds</p>
      <p>• Higher / Lower hints</p>
      <p>• Players alternate roles every round</p>
    </section>
    <p class="muted" style="text-align:center">
      <a href="https://www.instagram.com/_mistrader58/" target="_blank" rel="noopener">Instagram · @mistrader58</a>
    </p>
  `);

  document.getElementById("create").onclick = createRoomScreen;
  document.getElementById("join").onclick = joinRoomScreen;
  document.getElementById("history").onclick = historyScreen;
  document.getElementById("profile").onclick = profileScreen;
  document.getElementById("logout").onclick = async () => {
    stopTimers();
    localStorage.removeItem("mnb_room");
    localStorage.removeItem("mnb_player");
    await signOut(auth);
  };
}

function createRoomScreen() {
  screen = "create";
  shell(`
    <section class="panel">
      <div class="title">Create New Room</div>
      <label class="muted">Player name</label>
      <input class="field" id="playerName" value="${escapeHTML(playerName)}">
      <label class="muted">Rounds per player</label>
      <select class="field" id="rounds">
        <option value="3">3 rounds each</option>
        <option value="5" selected>5 rounds each</option>
        <option value="7">7 rounds each</option>
        <option value="10">10 rounds each</option>
      </select>
      <button class="btn" id="makeRoom">CREATE ROOM</button>
      <button class="btn secondary" id="back">BACK</button>
    </section>
  `);

  document.getElementById("back").onclick = homeScreen;
  document.getElementById("makeRoom").onclick = () => runBusy(async () => {
    playerName = document.getElementById("playerName").value.trim();
    if (!playerName) throw new Error("Enter your player name.");

    const rounds = Number(document.getElementById("rounds").value);
    const result = await api("/api/rooms", "POST", {
      name: playerName,
      playerName,
      rounds
    });

    playerId = result.playerId;
    roomCode = result.code;
    currentRoom = result.room;
    localStorage.setItem("mnb_room", roomCode);
    localStorage.setItem("mnb_player", playerId);
    startTimers();
    render();
  });
}

function joinRoomScreen() {
  screen = "join";
  shell(`
    <section class="panel">
      <div class="title">Join Room</div>
      <input class="field" id="joinName" value="${escapeHTML(playerName)}" placeholder="Your player name">
      <input class="field" id="roomCode" maxlength="6" placeholder="Enter 6 digit room code">
      <button class="btn" id="joinRoom">JOIN GAME</button>
      <button class="btn secondary" id="back">BACK</button>
    </section>
  `);

  document.getElementById("back").onclick = homeScreen;
  document.getElementById("joinRoom").onclick = () => runBusy(async () => {
    playerName = document.getElementById("joinName").value.trim();
    const code = document.getElementById("roomCode").value.trim().toUpperCase();

    if (!playerName) throw new Error("Enter your name.");
    if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error("Enter a valid 6-character room code.");

    const result = await api(`/api/rooms/${code}/join`, "POST", {
      name: playerName,
      playerName
    });

    playerId = result.playerId;
    roomCode = code;
    currentRoom = result.room;
    localStorage.setItem("mnb_room", roomCode);
    localStorage.setItem("mnb_player", playerId);
    startTimers();
    render();
  });
}

function playerById(id) {
  return currentRoom?.players?.find(p => p.id === id);
}

function isMyTurn() {
  return currentRoom?.game?.setterId === playerId ||
    currentRoom?.game?.guesserId === playerId;
}

function lobbyScreen() {
  screen = "lobby";
  const players = currentRoom.players || [];

  shell(`
    <section class="panel">
      <div class="title">Room Lobby</div>
      <div class="code">${escapeHTML(roomCode)}</div>
      <p class="muted" style="text-align:center">Share this code with your opponent.</p>
      <button class="btn secondary" id="copy">COPY ROOM CODE</button>
      <hr style="border-color:#303746">
      <p><b>Players</b></p>
      ${players.map(p => `<p>👤 ${escapeHTML(p.name)}</p>`).join("")}
      <p class="muted">${players.length}/2 players joined</p>
      ${playerId === currentRoom.creatorId
        ? `<button class="btn" id="start" ${players.length !== 2 ? "disabled" : ""}>START GAME</button>`
        : `<p class="status">Waiting for room creator to start...</p>`}
      <button class="btn secondary" id="home">BACK TO HOME</button>
    </section>
  `);

  document.getElementById("copy").onclick = async () => {
    await navigator.clipboard.writeText(roomCode);
    showMessage("Room code copied!");
  };

  document.getElementById("home").onclick = leaveRoom;

  const start = document.getElementById("start");
  if (start) start.onclick = () => runBusy(async () => {
    const result = await api(`/api/rooms/${roomCode}/start`, "POST", {});
    currentRoom = result.room;
    render();
  });
}

function gameScreen() {
  screen = "game";
  const game = currentRoom.game;
  const setter = playerById(game.setterId);
  const guesser = playerById(game.guesserId);
  const isSetter = game.setterId === playerId;
  const isGuesser = game.guesserId === playerId;
  const attempts = game.attempts || [];
  const deadline = game.deadline || 0;
  const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));

  const history = currentRoom.history || [];
  const myAttempts = history
    .filter(r => r.guesserId === playerId)
    .reduce((sum, r) => sum + (r.attempts || []).length, 0);

  shell(`
    <section class="panel">
      <div class="row">
        <div><span class="tag">ROUND ${currentRoom.currentRound}/${currentRoom.totalRounds}</span></div>
        <div style="text-align:right"><span class="tag">ROOM ${escapeHTML(roomCode)}</span></div>
      </div>
      <div class="score" style="margin-top:14px">
        <div><div class="muted">Setter</div><b>${escapeHTML(setter?.name || "")}</b></div>
        <div><div class="muted">Guesser</div><b>${escapeHTML(guesser?.name || "")}</b></div>
      </div>
      ${isSetter && !game.secretLocked ? `
        <div class="title" style="margin-top:20px">Choose Secret Number</div>
        <p class="muted">Select a number from 1 to 100. Your opponent cannot see it.</p>
        <input class="field" id="secretNumber" type="number" min="1" max="100" placeholder="Your secret number">
        <button class="btn" id="lockNumber">LOCK NUMBER</button>
      ` : ""}
      ${isSetter && game.secretLocked && !game.completed ? `
        <div class="hint">Your secret number is locked 🔒</div>
        <p class="muted" style="text-align:center">Waiting for ${escapeHTML(guesser?.name || "opponent")} to guess.</p>
      ` : ""}
      ${isGuesser && game.secretLocked && !game.completed ? `
        <div class="title" style="margin-top:18px">Guess the Number</div>
        <div class="hint" id="timer">⏱ ${seconds} seconds</div>
        <input class="field" id="guessNumber" type="number" min="1" max="100" placeholder="Enter number 1–100">
        <button class="btn" id="submitGuess">SUBMIT GUESS</button>
      ` : ""}
      ${game.completed ? `
        <div class="hint">${game.result === "CORRECT" ? "ROUND COMPLETE 🎉" : escapeHTML(game.result || "ROUND COMPLETE")}</div>
        <p class="muted" style="text-align:center">Secret number: <b>${game.secretNumber ?? "Not available"}</b></p>
        <p class="muted" style="text-align:center">Attempts this round: ${attempts.length}</p>
        ${playerId === currentRoom.creatorId
          ? `<button class="btn" id="nextRound">${currentRoom.currentRound >= currentRoom.totalRounds ? "SHOW FINAL RESULT" : "NEXT ROUND"}</button>`
          : `<p class="status">Waiting for next round...</p>`}
      ` : ""}
      <div style="margin-top:15px">
        <p class="muted">Attempts this round</p>
        ${attempts.map(a => `<div class="history-item">${a.number === null ? "Timeout" : "Guess: " + a.number} · <b>${escapeHTML(a.result)}</b></div>`).join("") || `<p class="muted">No guesses yet.</p>`}
      </div>
      <p class="muted">Your total guesses: ${myAttempts}</p>
    </section>
    ${chatMarkup()}
  `);

  const lock = document.getElementById("lockNumber");
  if (lock) lock.onclick = () => runBusy(async () => {
    const number = Number(document.getElementById("secretNumber").value);
    if (!Number.isInteger(number) || number < 1 || number > 100) {
      throw new Error("Choose a number from 1 to 100.");
    }
    const result = await api(`/api/rooms/${roomCode}/lock`, "POST", { number });
    currentRoom = result.room;
    render();
  });

  const guess = document.getElementById("submitGuess");
  if (guess) guess.onclick = () => runBusy(async () => {
    const number = Number(document.getElementById("guessNumber").value);
    if (!Number.isInteger(number) || number < 1 || number > 100) {
      throw new Error("Guess must be between 1 and 100.");
    }
    const result = await api(`/api/rooms/${roomCode}/guess`, "POST", { number });
    currentRoom = result.room;
    render();
  });

  const next = document.getElementById("nextRound");
  if (next) next.onclick = () => runBusy(async () => {
    const result = await api(`/api/rooms/${roomCode}/next-round`, "POST", {});
    currentRoom = result.room;
    render();
    await saveFinishedHistory();
  });

  const chatForm = document.getElementById("chatForm");
  if (chatForm) chatForm.onsubmit = async e => {
    e.preventDefault();
    await sendChat();
  };

  updateTimer();
}

function updateTimer() {
  const timer = document.getElementById("timer");
  if (!timer || !currentRoom?.game?.deadline) return;

  const seconds = Math.max(0, Math.ceil((currentRoom.game.deadline - Date.now()) / 1000));
  timer.textContent = `⏱ ${seconds} seconds`;
}

function chatMarkup() {
  const messages = currentRoom?.chat || [];

  return `
    <section class="panel">
      <div class="title">Live Chat</div>
      <div class="chatbox" id="chatbox">
        ${messages.map(m => `
          <div class="chatmsg">
            <b>${escapeHTML(m.name)}:</b>
            ${escapeHTML(m.message)}
          </div>
        `).join("") || `<p class="muted">No messages yet. Say hello!</p>`}
      </div>
      <form id="chatForm" class="row">
        <input class="field" id="chatInput" maxlength="300" placeholder="Type a message..." style="margin:0">
        <button class="btn" type="submit" style="flex:0 0 85px">SEND</button>
      </form>
    </section>
  `;
}

async function sendChat() {
  const input = document.getElementById("chatInput");
  const message = input?.value.trim();
  if (!message) return;

  try {
    const result = await api(`/api/rooms/${roomCode}/chat`, "POST", 
                             
 { message });
    currentRoom = result.room;
    render();
  } catch (e) {
    showError(e.message);
  }
}

async function saveFinishedHistory() {
  if (!currentRoom || currentRoom.status !== "finished" || !currentUser) return;

  const key = `${currentUser.uid}_${roomCode}`;
  if (savedHistoryFor === key) return;

  try {
    const totals = currentRoom.finalResult?.totals || [];
    const winnerId = currentRoom.finalResult?.winnerId || null;

    const record = {
      uid: currentUser.uid,
      roomCode,
      createdAt: new Date().toISOString(),
      winnerId,
      isWinner: winnerId === playerId,
      isDraw: !winnerId,
      endReason: currentRoom.finalResult?.endReason || "COMPLETED",
      players: currentRoom.players.map(p => ({
        id: p.id,
        name: p.name
      })),
      totals: totals.map(t => ({
        playerId: t.playerId,
        name: t.name,
        attempts: t.attempts
      })),
      history: (currentRoom.history || []).map(r => ({
        round: r.round,
        setterId: r.setterId,
        guesserId: r.guesserId,
        secretNumber: r.secretNumber,
        attempts: r.attempts || [],
        result: r.result || ""
      }))
    };

    await setDoc(
      doc(db, "users", currentUser.uid, "matches", roomCode),
      record,
      { merge: true }
    );

    savedHistoryFor = key;
  } catch (e) {
    console.error("History save failed:", e);
  }
}

function summaryScreen() {
  screen = "summary";
  const result = currentRoom.finalResult || {};
  const winner = playerById(result.winnerId);
  const totals = result.totals || [];

  shell(`
    <section class="panel">
      <div class="title" style="text-align:center">MATCH FINISHED</div>
      <div class="hint">${winner ? `🏆 ${escapeHTML(winner.name)} WINS!` : "🤝 MATCH DRAW"}</div>
      <div class="score">
        ${totals.map(t => `
          <div>
            <div class="muted">${escapeHTML(t.name)}</div>
            <div class="big">${t.attempts}</div>
            <div class="muted">Total guesses</div>
          </div>
        `).join("")}
      </div>
      <p class="muted" style="text-align:center;margin-top:16px">Room: ${escapeHTML(roomCode)}</p>
      <button class="btn" id="home">BACK TO HOME</button>
      <button class="btn secondary" id="history">VIEW MATCH HISTORY</button>
    </section>
    ${chatMarkup()}
  `);

  document.getElementById("home").onclick = leaveRoom;
  document.getElementById("history").onclick = historyScreen;
  saveFinishedHistory();
}

async function historyScreen() {
  screen = "history";
  shell(`
    <section class="panel">
      <div class="title">Match History</div>
      <p class="muted">Loading your matches...</p>
      <button class="btn secondary" id="back">BACK</button>
    </section>
  `);
  document.getElementById("back").onclick = homeScreen;

  try {
    const matchesRef = collection(db, "users", currentUser.uid, "matches");
    const q = query(matchesRef, orderBy("createdAt", "desc"), limit(50));
    const snapshot = await getDocs(q);
    const items = snapshot.docs.map(d => d.data());

    shell(`
      <section class="panel">
        <div class="title">Match History</div>
        ${items.length ? items.map(m => `
          <div class="history-item">
            <b>Room ${escapeHTML(m.roomCode)}</b>
            <p class="muted">${escapeHTML(m.createdAt || "")}</p>
            <p>${m.isWinner ? "🏆 You won" : m.isDraw ? "Draw" : "Match completed"}</p>
            <p class="muted">${(m.totals || []).map(t => `${escapeHTML(t.name)}: ${t.attempts}`).join(" · ")}</p>
          </div>
        `).join("") : `<p class="muted">No completed matches saved yet.</p>`}
        <button class="btn secondary" id="back">BACK</button>
      </section>
    `);

    document.getElementById("back").onclick = homeScreen;
  } catch (e) {
    showError("Could not load match history: " + e.message);
  }
}

async function profileScreen() {
  screen = "profile";
  let totalMatches = 0;
  let wins = 0;

  try {
    const snapshot = await getDocs(collection(db, "users", currentUser.uid, "matches"));
    totalMatches = snapshot.size;
    snapshot.forEach(d => {
      if (d.data().isWinner) wins++;
    });
  } catch (e) {
    console.error(e);
  }

  shell(`
    <section class="panel">
      <div class="title">My Profile</div>
      <p><b>${escapeHTML(playerName)}</b></p>
      <p class="muted">${escapeHTML(currentUser.email || "")}</p>
      <div class="score">
        <div><div class="big">${totalMatches}</div><div class="muted">Matches</div></div>
        <div><div class="big">${wins}</div><div class="muted">Wins</div></div>
      </div>
      <button class="btn secondary" id="back">BACK</button>
    </section>
  `);

  document.getElementById("back").onclick = homeScreen;
}

async function leaveRoom() {
  stopTimers();
  currentRoom = null;
  roomCode = null;
  playerId = null;
  localStorage.removeItem("mnb_room");
  localStorage.removeItem("mnb_player");
  homeScreen();
}

async function restoreSession() {
  const savedCode = localStorage.getItem("mnb_room");
  const savedPlayer = localStorage.getItem("mnb_player");

  if (!savedCode || !savedPlayer || !currentUser) {
    homeScreen();
    return;
  }

  try {
    const result = await api(`/api/rooms/${savedCode}`);
    currentRoom = result.room;
    roomCode = savedCode;
    playerId = savedPlayer;
    startTimers();
    render();
  } catch (e) {
    localStorage.removeItem("mnb_room");
    localStorage.removeItem("mnb_player");
    homeScreen();
  }
}

function render() {
  if (!currentRoom) return;

  if (currentRoom.status === "finished") {
    summaryScreen();
  } else if (currentRoom.status === "waiting") {
    lobbyScreen();
  } else if (currentRoom.status === "playing") {
    gameScreen();
  }
}

addStyles();
shell(`<section class="panel"><div class="title">Loading...</div></section>`);

onAuthStateChanged(auth, async user => {
  stopTimers();
  currentUser = user;

  if (!user) {
    currentRoom = null;
    roomCode = null;
    playerId = null;
    authScreen();
    return;
  }

  playerName = await getDisplayName();
  await restoreSession();
});

