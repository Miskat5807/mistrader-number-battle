
import { initializeApp } from "firebase/app";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInAnonymously,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "firebase/auth";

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
} from "firebase/firestore";
const firebaseConfig = {
  apiKey: "AIzaSyAl8vGCm5o2fPiTETi5wn8_ascnNASMLmg",
  authDomain: "mistrader-number-battle.firebaseapp.com",
  projectId: "mistrader-number-battle",
  storageBucket: "mistrader-number-battle.firebasestorage.app",
  messagingSenderId: "223044234689",
  appId: "1:223044234689:web:df0c03360c22505fd95340"
};

const API_URL = "https://round-haze-ca07mistrader-auth-game.miskat5807.workers.dev";
const TURN_SECONDS = 30;
const MAX_NAME = 20;

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);

const app = document.querySelector("#app");

let currentUser = null;
let playerName = "";
let profilePhotoData = "";
let selectedRounds = 5;
let room = null;
let roomCode = "";
let timerInterval = null;
let pollInterval = null;
let heartbeatInterval = null;
let busy = false;
let soundEnabled = localStorage.getItem("sound") !== "off";
let audioContext = null;
function unlockAudio() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioContext) audioContext = new AudioCtx();
    if (audioContext.state === "suspended") audioContext.resume();
  } catch {}
}
document.addEventListener("pointerdown", unlockAudio, { once: true });
let historySaved = false;

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  })[c]);
}

function style() {
  if (document.querySelector("#mnb-style")) return;
  const s = document.createElement("style");
  s.id = "mnb-style";
  s.textContent = `
    *{box-sizing:border-box}
    body{margin:0;min-height:100dvh;background:#080d19;color:#f5f7ff;font-family:Arial,sans-serif}
    input{font-size:16px;scroll-margin-bottom:180px;touch-action:manipulation}
    .wrap{padding-bottom:env(safe-area-inset-bottom)}
    button,input{font:inherit}
    button{cursor:pointer;border:0;border-radius:11px;padding:13px 16px;font-weight:700}
    button:disabled{opacity:.5}
    input{width:100%;padding:13px;border-radius:10px;border:1px solid #34425d;background:#111b2d;color:white;margin:7px 0 13px}
    .wrap{width:min(100% - 24px,650px);margin:24px auto}
    .top{text-align:center;margin-bottom:22px}
    .logo{font-size:29px;font-weight:900;letter-spacing:1px;color:#68e0ff}
    .sub{color:#9ba9c2;font-size:13px;margin-top:6px}
    .card{background:#111a2b;border:1px solid #263752;border-radius:17px;padding:19px;margin:13px 0}
    h2,h3{margin:5px 0 15px}
    label{display:block;color:#b9c7dc;font-size:13px;margin-top:8px}
    .primary{background:#16b8dc;color:#06111c;width:100%}
    .secondary{background:#253650;color:white}
    .row{display:flex;gap:9px;align-items:center}
    .row>*{flex:1;min-width:0}
    .center{text-align:center}
    .muted{color:#9ba9c2}
    .green{color:#52e5a2}
    .code{font-size:29px;letter-spacing:5px;color:#65e3ff;font-weight:900}
    .player{background:#1b2940;border-radius:12px;padding:12px;margin:8px 0}
    .pill{display:inline-block;padding:6px 10px;border-radius:20px;background:#243b54;color:#7de7ff;font-size:12px}
    .timer{font-size:42px;font-weight:900;color:#ffd166;text-align:center}
    .hint{font-size:22px;font-weight:900;text-align:center;padding:12px}
    .attempt{display:flex;justify-content:space-between;padding:9px;border-bottom:1px solid #29364c}
    .chatbox{height:180px;overflow:auto;background:#0a1220;padding:10px;border-radius:10px}
    .msg{padding:7px 3px;border-bottom:1px solid #1d2a3d;overflow-wrap:anywhere}
    .tabs{display:flex;gap:8px;margin-bottom:12px}
    .tabs button{flex:1}
    .small{font-size:12px}
    .social{display:flex;align-items:center;justify-content:center;gap:9px;color:#8adfff;text-decoration:none;margin:18px;font-weight:700}
    .social svg{width:25px;height:25px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
    .navtools{display:flex;justify-content:space-between;gap:10px;margin:0 0 14px}
    .navtools button{padding:10px 14px}
    .profile-panel{display:none;background:#1b2940;border:1px solid #34425d;border-radius:13px;padding:14px;margin:0 0 14px}
    .profile-panel.open{display:block}
    .profile-id{overflow-wrap:anywhere;font-size:11px;color:#aebbd0;margin:6px 0}
    .profile-avatar{width:76px;height:76px;border-radius:50%;object-fit:cover;border:2px solid #68e0ff;background:#253650;display:block;margin:12px 0}
    .profile-photo-wrap{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
    .photo-upload-label{display:inline-flex;align-items:center;justify-content:center;background:#20344d;border:1px solid #3b5878;color:#dff7ff;border-radius:10px;padding:11px 14px;font-size:13px;font-weight:700;cursor:pointer}
    .photo-upload-label input{display:none}
    .round-picker{background:linear-gradient(145deg,#14243a,#101a2b);border:1px solid #31506b;border-radius:18px;padding:20px;margin:13px 0;box-shadow:0 16px 40px #0005}
    .round-picker-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px}
    .round-picker-title{font-size:21px;font-weight:900;color:#f4fbff}
    .round-picker-sub{font-size:12px;color:#9db1c9;line-height:1.5;margin-bottom:16px}
    .round-options{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px}
    .round-option{min-height:66px!important;padding:8px 4px!important;border:1px solid #354b67!important;background:#17283e!important;color:#dceafa!important;border-radius:12px!important;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px}
    .round-option strong{font-size:21px;line-height:1}
    .round-option span{font-size:9px;color:#9db1c9;font-weight:600}
    .round-option.active{background:linear-gradient(145deg,#0c9dbb,#25c7d9)!important;color:#04131c!important;border:1px solid #72efff!important;box-shadow:0 0 0 2px #38d9ef30,0 8px 20px #04b6d433}
    .round-option.active span{color:#073044}
    .round-selection-summary{display:flex;align-items:center;justify-content:space-between;background:#0c1728;border:1px solid #2b405b;border-radius:11px;padding:12px 14px;margin:15px 0;color:#a9bdd4;font-size:12px}
    .round-selection-summary b{color:#66e5f4;font-size:18px}
    .round-picker-actions{display:flex;gap:9px;margin-top:12px}
    .round-picker-actions button{flex:1}
    @media(max-width:380px){.round-options{gap:7px}.round-option{min-height:60px!important}}
    .navtools .secondary{width:auto}
  `;
  document.head.appendChild(s);
}

function shell(content) {
  style();
  const active = document.activeElement;
  const activeId = active && app.contains(active) ? active.id : "";
  const activeValue = activeId ? active.value : null;
  app.innerHTML = `
    <div class="wrap">
      ${currentUser ? `<div class="navtools"><button class="secondary" onclick="backToHome()">← Back</button><button class="secondary" onclick="toggleProfile()">👤 Profile</button></div><div class="profile-panel" id="profilePanel"><b>My Profile</b><img class="profile-avatar" id="profileAvatar" src="${escapeHTML(profilePhotoData || currentUser.photoURL || "")}" alt="Profile picture"><div class="profile-id">${escapeHTML(playerName)}</div><div class="profile-photo-wrap"><label class="photo-upload-label">📷 Choose photo<input id="profilePhotoInput" type="file" accept="image/*" onchange="uploadProfilePhoto(event)"></label><span class="muted small">JPG / PNG · up to 5 MB</span></div><button class="secondary" style="width:100%" onclick="editName()">Edit Player Name</button><div class="profile-id">Player ID: ${escapeHTML(currentUser.uid)}</div><button class="secondary" onclick="copyPlayerId()">Copy Player ID</button>${roomCode ? `<div class="profile-id">Room Code: ${escapeHTML(roomCode)}</div>` : ""}<button class="secondary" style="width:100%;margin-top:8px" onclick="matchHistory()">Match History</button></div>` : ""}
      <header class="top">
        <div class="logo">MISTRADER</div>
        <div style="font-weight:800;letter-spacing:3px">NUMBER BATTLE</div>
        <div class="sub">CHALLENGE YOUR FRIEND • 1 VS 1</div>
      </header>
      ${content}
      <a class="social" href="https://www.instagram.com/_mistrader58/" target="_blank" rel="noopener" aria-label="Open Instagram"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"></rect><circle cx="12" cy="12" r="4"></circle><circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none"></circle></svg></a>
    </div>`;
  if (activeId) {
    const next = document.getElementById(activeId);
    if (next) {
      if (activeValue !== null) next.value = activeValue;
      next.focus({ preventScroll: true });
      requestAnimationFrame(() => next.scrollIntoView({ block: "center", behavior: "smooth" }));
    }
  }
}

async function uploadProfilePhoto(event) {
  const file = event?.target?.files?.[0];
  if (!file || !currentUser) return;
  if (!file.type.startsWith("image/")) { alert("Please choose an image file."); event.target.value = ""; return; }
  if (file.size > 5 * 1024 * 1024) { alert("Image must be 5 MB or smaller."); event.target.value = ""; return; }
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = 160; canvas.height = 160;
    const ctx = canvas.getContext("2d");
    const scale = Math.max(160 / bitmap.width, 160 / bitmap.height);
    const w = bitmap.width * scale, h = bitmap.height * scale;
    ctx.drawImage(bitmap, (160 - w) / 2, (160 - h) / 2, w, h);
    bitmap.close();
    const photoData = canvas.toDataURL("image/jpeg", 0.68);
    await setDoc(doc(db, "users", currentUser.uid), {
      uid: currentUser.uid, photoDataUrl: photoData, updatedAt: Date.now()
    }, { merge: true });
    profilePhotoData = photoData;
    const avatar = document.querySelector("#profileAvatar");
    if (avatar) { avatar.src = photoData; avatar.style.display = "block"; }
    alert("Profile picture saved.");
  } catch (e) {
    console.error("Profile photo save failed:", e);
    alert("Photo save failed. Check your internet connection and Firestore security rules. " + e.message);
  } finally { event.target.value = ""; }
}
async function toggleProfile() {
  const panel = document.querySelector("#profilePanel");
  if (!panel) return;
  panel.classList.toggle("open");
  if (!panel.classList.contains("open") || panel.dataset.loaded === "yes") return;
  try {
    const snap = await getDocs(collection(db, "users", currentUser.uid, "matches"));
    const matches = snap.docs.map(d => d.data());
    const wins = matches.filter(m => m.isWinner && !m.isDraw).length;
    const losses = matches.filter(m => !m.isWinner && !m.isDraw).length;
    const draws = matches.filter(m => m.isDraw).length;
    const total = wins + losses + draws;
    const pct = total ? Math.round(wins / total * 100) : 0;
    const stats = document.createElement("div");
    stats.className = "profile-id";
    stats.innerHTML = `<b>Match Stats</b><div>Total matches: ${total}</div><div>Wins: ${wins} · Losses: ${losses} · Draws: ${draws}</div><div>Win percentage: ${pct}%</div>`;
    panel.appendChild(stats);
    panel.dataset.loaded = "yes";
  } catch (e) { alert("Could not load profile stats: " + e.message); }
}
function copyPlayerId() {
  if (!currentUser?.uid) return;
  navigator.clipboard?.writeText(currentUser.uid).then(() => alert("Player ID copied."));
}
async function backToHome() {
  if (room && (room.status === "playing" || room.status === "waiting")) {
    if (!confirm("Leave this match? Your opponent will be declared the winner.")) return;
    try {
      const data = await api(`/api/rooms/${roomCode}/leave`, "POST", {});
      room = data.room;
      if (room.status === "finished") await saveMatchHistory();
      stopUpdates();
      render();
      return;
    } catch (e) {
      alert("Could not leave the match: " + e.message);
      return;
    }
  }
  stopUpdates();
  homeScreen();
}
function resumeRoom() {
  if (!room || !roomCode) return;
  beginUpdates();
  render();
}
function stopUpdates() {
  clearInterval(pollInterval);
  clearInterval(heartbeatInterval);
  clearInterval(timerInterval);
  timerInterval = null;
}

function playTone(frequency = 700, duration = 100, volume = 0.055) {
  if (!soundEnabled) return;
  try {
    unlockAudio();
    if (!audioContext || audioContext.state !== "running") return;
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    osc.frequency.value = frequency;
    osc.connect(gain);
    gain.connect(audioContext.destination);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, Math.min(volume, 0.12)), now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration / 1000);
    osc.start(now);
    osc.stop(now + duration / 1000 + 0.02);
  } catch {}
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  localStorage.setItem("sound", soundEnabled ? "on" : "off");
  render();
}

function soundButton() {
  return `<button class="secondary" onclick="toggleSound()">${soundEnabled ? "🔊 Sound ON" : "🔇 Sound OFF"}</button>`;
}

async function api(path, method = "GET", body = null) {
  if (!currentUser) throw new Error("Please login first.");
  const token = await currentUser.getIdToken();
  const options = {
    method,
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + token
    }
  };
  if (body !== null) options.body = JSON.stringify(body);
  const res = await fetch(API_URL + path, options);
  const data = await res.json();
  if (!res.ok || data.success === false) {
    throw new Error(data.message || "Server error");
  }
  return data;
}

async function saveProfile(name) {
  await setDoc(doc(db, "users", currentUser.uid), {
    uid: currentUser.uid,
    email: currentUser.email || "",
    name,
    updatedAt: Date.now()
  }, { merge: true });
}

async function getProfile() {
  const snap = await getDoc(doc(db, "users", currentUser.uid));
  if (snap.exists()) { playerName = snap.data().name || ""; profilePhotoData = snap.data().photoDataUrl || ""; }
  if (!playerName) playerName = currentUser.displayName || currentUser.email?.split("@")[0] || "Player";
  localStorage.setItem("playerName", playerName);
}

function authScreen() {
  shell(`
    <div class="card">
      <h2 class="center">Welcome to Number Battle</h2>
      <p class="muted center">Choose how you want to play</p>
      <button class="primary" onclick="guestLogin()">GUEST LOGIN</button>
      <div class="tabs" style="margin-top:12px">
        <button class="secondary" onclick="showLogin()">Email Login</button>
        <button class="secondary" onclick="showSignup()">Create Account</button>
      </div>
      <div id="authForm"></div>
    </div>`);
  showLogin();
}

async function guestLogin() {
  try {
    const result = await signInAnonymously(auth);
    await updateProfile(result.user, { displayName: "Guest" });
    currentUser = result.user;
    playerName = "Guest";
    homeScreen();
  } catch (e) {
    const message = e.code === "auth/operation-not-allowed"
      ? "Guest Login is not enabled in Firebase yet. Enable Anonymous sign-in in Firebase Authentication."
      : e.message;
    alert(message);
  }
}

function showLogin() {
  document.querySelector("#authForm").innerHTML = `
    <label>Email</label><input id="email" type="email" placeholder="Enter email">
    <label>Password</label><input id="password" type="password" placeholder="Password">
    <button class="primary" onclick="login()">LOGIN</button>`;
}

function showSignup() {
  document.querySelector("#authForm").innerHTML = `
    <label>Player Name</label><input id="newName" maxlength="20" placeholder="Your game name">
    <label>Email</label><input id="email" type="email" placeholder="Enter email">
    <label>Password</label><input id="password" type="password" placeholder="At least 6 characters">
    <button class="primary" onclick="signup()">CREATE ACCOUNT</button>`;
}

async function login() {
  try {
    const email = document.querySelector("#email").value.trim();
    const password = document.querySelector("#password").value;
    if (!email || !password) throw new Error("Enter email and password.");
    await signInWithEmailAndPassword(auth, email, password);
  } catch (e) { alert(e.message); }
}

async function signup() {
  try {
    const name = document.querySelector("#newName").value.trim();
    const email = document.querySelector("#email").value.trim();
    const password = document.querySelector("#password").value;
    if (!name || name.length > MAX_NAME) throw new Error("Enter a player name up to 20 characters.");
    if (!email || password.length < 6) throw new Error("Enter a valid email and password of at least 6 characters.");
    const result = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(result.user, { displayName: name });
    currentUser = result.user;
    playerName = name;
    await saveProfile(name);
    homeScreen();
  } catch (e) { alert(e.message); }
}

async function logout() {
  stopUpdates();
  room = null;
  roomCode = "";
  localStorage.removeItem("roomCode");
  await signOut(auth);
}

function homeScreen() {
  stopUpdates();
  shell(`
    <div class="card">
      <div class="row">
        <div><h2>Hi, ${escapeHTML(playerName)}</h2><div class="muted small">${currentUser?.isAnonymous ? "Guest Account" : escapeHTML(currentUser?.email)}</div></div>
        <button class="secondary" onclick="logout()">Logout</button>
      </div>
      ${room && roomCode && room.status !== "finished" ? `<button class="primary" onclick="resumeRoom()">RESUME MATCH</button>` : ""}
      <button class="primary" onclick="showRoundPicker()">CREATE ROOM</button>
      <h3 style="margin-top:20px">Join Room</h3>
      <input id="joinCode" maxlength="6" placeholder="Enter 6 character room code">
      <button class="secondary" style="width:100%" onclick="joinRoom()">JOIN ROOM</button>
      <div class="row" style="margin-top:12px">
        <button class="secondary" onclick="matchHistory()">Match History</button>
        <button class="secondary" onclick="editName()">Edit Name</button>
      </div>
      <div style="margin-top:12px">${soundButton()}</div>
    </div>`);
}

async function editName() {
  const name = prompt("Enter player name:", playerName);
  if (!name?.trim()) return;
  if (name.trim().length > MAX_NAME) return alert("Maximum 20 characters.");
  playerName = name.trim();
  await updateProfile(currentUser, { displayName: playerName });
  await saveProfile(playerName);
  homeScreen();
}

function showRoundPicker() {
  selectedRounds = 5;
  shell(`
    <div class="round-picker">
      <div class="round-picker-head"><div class="round-picker-title">⚔️ Choose your battle</div><span class="pill">1 VS 1</span></div>
      <p class="round-picker-sub">Select how many rounds each player gets. More rounds mean a longer battle.</p>
      <div class="round-options">
        ${[3,4,5,6,7,8,9,10].map(n => `<button class="round-option ${n === selectedRounds ? "active" : ""}" id="roundOption${n}" onclick="selectRounds(${n})"><strong>${n}</strong><span>${n === 1 ? "ROUND" : "ROUNDS"}</span></button>`).join("")}
      </div>
      <div class="round-selection-summary"><span>Rounds per player</span><b id="roundSummary">${selectedRounds}</b></div>
      <div class="round-picker-actions"><button class="secondary" onclick="homeScreen()">CANCEL</button><button class="primary" onclick="createRoom()">CREATE ROOM →</button></div>
    </div>`);
}
function selectRounds(value) {
  selectedRounds = Math.max(3, Math.min(10, Number(value) || 5));
  document.querySelectorAll(".round-option").forEach(button => button.classList.remove("active"));
  document.querySelector("#roundOption" + selectedRounds)?.classList.add("active");
  const summary = document.querySelector("#roundSummary");
  if (summary) summary.textContent = selectedRounds;
}
async function createRoom() {
  try {
    if (busy) return;
    busy = true;
    const data = await api("/api/rooms", "POST", { name: playerName, rounds: selectedRounds });
    roomCode = data.code;
    localStorage.setItem("roomCode", roomCode);
    room = data.room;
    historySaved = false;
    beginUpdates();
    render();
  } catch (e) { alert(e.message); }
  finally { busy = false; }
}

async function joinRoom() {
  try {
    const code = document.querySelector("#joinCode").value.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error("Enter a valid 6 character room code.");
    const data = await api(`/api/rooms/${code}/join`, "POST", { name: playerName });
    roomCode = code;
    localStorage.setItem("roomCode", roomCode);
    room = data.room;
    historySaved = false;
    beginUpdates();
    render();
  } catch (e) { alert(e.message); }
}

function getMe() {
  return room?.players?.find(p => p.uid === currentUser.uid);
}

function getOpponent() {
  return room?.players?.find(p => p.uid !== currentUser.uid);
}

function beginUpdates() {
  stopUpdates();
  refreshRoom();
  pollInterval = setInterval(refreshRoom, 1800);
  heartbeatInterval = setInterval(async () => {
    try {
      const data = await api(`/api/rooms/${roomCode}/heartbeat`, "POST", {});
      room = data.room;
    } catch {}
  }, 15000);
}

async function refreshRoom() {
  if (!roomCode || !currentUser) return;
  try {
    const data = await api(`/api/rooms/${roomCode}`);
    room = data.room;
    if (room.status === "finished") await saveMatchHistory();
    render();
  } catch (e) {
    if (e.message.includes("not a player")) {
      stopUpdates();
      alert(e.message);
      roomCode = "";
      localStorage.removeItem("roomCode");
      homeScreen();
    }
  }
}

async function action(route, body = {}) {
  if (busy) return;
  busy = true;
  try {
    const data = await api(`/api/rooms/${roomCode}/${route}`, "POST", body);
    room = data.room;
    if (room.status === "finished") await saveMatchHistory();
    render();
  } catch (e) {
    alert(e.message);
  } finally {
    busy = false;
  }
}

function startMatch() { action("start"); }

function lockNumber() {
  const number = Number(document.querySelector("#secretNumber").value);
  if (!Number.isInteger(number) || number < 1 || number > 100) return alert("Choose a number from 1 to 100.");
  action("lock", { number });
}

function makeGuess() {
  const number = Number(document.querySelector("#guessNumber").value);
  if (!Number.isInteger(number) || number < 1 || number > 100) return alert("Guess from 1 to 100.");
  action("guess", { number });
}

function sendChat() {
  const input = document.querySelector("#chatInput");
  const message = input.value.trim();
  if (!message) return;
  if (message.length > 300) return alert("Maximum 300 characters.");
  input.value = "";
  action("chat", { message });
}

async function saveMatchHistory() {
  if (historySaved || !room || room.status !== "finished") return;
  historySaved = true;
  try {
    const me = getMe();
    const result = room.finalResult || {};
    const record = {
      uid: currentUser.uid,
      roomCode,
      playerName: me?.name || playerName,
      opponent: getOpponent()?.name || "Opponent",
      winnerId: result.winnerId || null,
      isWinner: result.winnerId === me?.id,
      isDraw: !!result.isDraw,
      myAttempts: result.totals?.find(x => x.uid === currentUser.uid)?.attempts || 0,
      players: (room.players || []).map(p => ({ id: p.id, uid: p.uid, name: p.name })),
      rounds: (room.history || []).map(r => ({
        ...r,
        setterName: room.players?.find(p => p.id === r.setterId || p.uid === r.setterId)?.name || "Player",
        guesserName: room.players?.find(p => p.id === r.guesserId || p.uid === r.guesserId)?.name || "Player"
      })),
      totalRounds: room.totalRounds || 0,
      endReason: result.endReason || "COMPLETED",
      completedAt: Date.now()
    };
    await setDoc(doc(db, "users", currentUser.uid, "matches", roomCode), record);
  } catch (e) {
    historySaved = false;
    console.error("History save failed:", e);
  }
}

async function matchHistory() {
  try {
    const q = query(
      collection(db, "users", currentUser.uid, "matches"),
      orderBy("completedAt", "desc"),
      limit(30)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map(d => d.data());
    shell(`
      <div class="card">
        <button class="secondary" onclick="homeScreen()">← Back</button>
        <h2>Match History</h2>
        ${items.length ? items.map(m => `
          <div class="player">
            <div class="row"><b>${escapeHTML(m.roomCode)}</b><span class="${m.isWinner ? "green" : "muted"}">${m.isWinner ? "WIN" : m.isDraw ? "DRAW" : "FINISHED"}</span></div>
            <div class="muted small">Player 1: ${escapeHTML(m.playerName || "Player 1")}</div>
            <div class="muted small">Player 2: ${escapeHTML(m.opponent || "Player 2")}</div>
            <div class="small">Your attempts: ${Number(m.myAttempts || 0)} · Total rounds: ${Number(m.totalRounds || (m.rounds || []).length)}</div>
            <div class="muted small">${new Date(m.completedAt).toLocaleString()}</div>
            ${(m.rounds || []).map(r => {
              const attempts = Array.isArray(r.attempts) ? r.attempts : [];
              return `<div class="player"><b>Round ${escapeHTML(r.round ?? r.roundNumber ?? "?")}</b><div class="small">Setter: ${escapeHTML(r.setterName || "Player")} · Guesser: ${escapeHTML(r.guesserName || "Player")}</div><div class="small">Secret: ${r.secretNumber ?? "Not recorded"} · Attempts: ${r.attemptCount ?? attempts.length}</div>${attempts.map((a,i) => `<div class="attempt"><b>#${i+1} · ${a.number ?? "No guess"}</b><span>${escapeHTML(a.result || "No hint")}</span></div>`).join("")}<div class="small">${escapeHTML(r.result || "Round completed")}</div></div>`;
            }).join("")}
          </div>`).join("") : `<p class="muted center">No completed matches yet.</p>`}
      </div>`);
  } catch (e) { alert(e.message); }
}

function lobbyScreen() {
  const me = getMe();
  const creator = me?.id === room.creatorId;
  shell(`
    <div class="card center">
      <h2>Room Lobby</h2>
      <div class="muted">Share this code with your opponent</div>
      <div class="code">${escapeHTML(room.code)}</div>
      <button class="secondary" onclick="copyRoomCode()">Copy Code</button>
      <h3 style="margin-top:22px">Players</h3>
      ${room.players.map(p => `
        <div class="player">${escapeHTML(p.name)}
          ${p.id === room.creatorId ? '<span class="pill">CREATOR</span>' : ""}
          ${p.uid === currentUser.uid ? '<span class="pill">YOU</span>' : ""}
        </div>`).join("")}
      ${room.players.length < 2 ? `<p class="muted">Waiting for second player...</p>` :
        creator ? `<button class="primary" onclick="startMatch()">START MATCH</button>` :
        `<p class="muted">Waiting for creator to start.</p>`}
      <p class="muted small">Total rounds: ${room.totalRounds}</p>
      ${soundButton()}
    </div>`);
}

function copyRoomCode() {
  navigator.clipboard?.writeText(room.code).then(() => alert("Room code copied."));
}

function timerValue() {
  const deadline = room?.game?.deadline;
  if (!deadline) return TURN_SECONDS;
  return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}

function attemptList() {
  return (room.game?.attempts || []).slice().reverse().map(a => `
    <div class="attempt">
      <b>${a.number === null ? "No guess" : a.number}</b>
      <span>${escapeHTML(a.result)}</span>
    </div>`).join("") || `<p class="muted center">No attempts yet.</p>`;
}

function chatHTML() {
  return (room.chat || []).map(m => `
    <div class="msg"><b>${escapeHTML(m.name)}:</b> ${escapeHTML(m.message)}</div>
  `).join("");
}

function gameScreen() {
  const g = room.game;
  const me = getMe();
  const setter = !!me && (me.id === g.setterId || me.uid === g.setterId);
  const guesser = !!me && (me.id === g.guesserId || me.uid === g.guesserId);
  const opponent = getOpponent();
  const remaining = timerValue();

  let playArea = "";
  if (g.completed) {
    playArea = `
      <div class="hint green">ROUND COMPLETED</div>
      <p class="center">Secret number: <b>${g.secretNumber ?? "Hidden"}</b></p>
      <p class="center">${escapeHTML(g.result || "")}</p>
      ${me.id === room.creatorId ?
        `<button class="primary" onclick="action('next-round')">${room.currentRound >= room.totalRounds ? "FINISH MATCH" : "NEXT ROUND"}</button>` :
        `<p class="muted center">Waiting for next round...</p>`}`;
  } else if (setter) {
    playArea = g.secretLocked ?
      `<div class="hint green">NUMBER LOCKED</div><p class="center">Your opponent is guessing.</p><p class="muted center">Secret number: ${g.secretNumber}</p>` :
      `<h3 class="center">Choose Your Secret Number</h3><input id="secretNumber" type="number" inputmode="numeric" min="1" max="100" placeholder="1 to 100"><button class="primary" onclick="lockNumber()">LOCK NUMBER</button>`;
  } else if (guesser) {
    playArea = g.secretLocked ?
      `<div class="timer" id="timer">${remaining}</div><div class="hint">GUESS THE NUMBER</div><p class="muted center">Range: 1 to 100</p><input id="guessNumber" type="number" inputmode="numeric" min="1" max="100" placeholder="Your guess"><button class="primary" onclick="makeGuess()">SUBMIT GUESS</button>` :
      `<p class="muted center">Waiting for opponent to lock a number...</p>`;
  }

  shell(`
    <div class="card">
      <div class="row"><span class="pill">ROUND ${room.currentRound} / ${room.totalRounds}</span>${soundButton()}</div>
      <div class="row">
        <div class="player"><b>${escapeHTML(me.name)}</b><div class="small muted">YOU</div></div>
        <div class="player"><b>${escapeHTML(opponent?.name || "Opponent")}</b><div class="small muted">OPPONENT</div></div>
      </div>
      <h3 class="center">${setter ? "You set the number" : guesser ? "You guess the number" : "Connecting your turn..."}</h3>
      ${playArea}
    </div>
    <div class="card"><h3>Attempt History</h3>${attemptList()}</div>
    <div class="card">
      <h3>Live Chat</h3>
      <div class="chatbox" id="chatBox">${chatHTML()}</div>
      <div class="row" style="margin-top:10px">
        <input id="chatInput" maxlength="300" placeholder="Write a message..." onkeydown="if(event.key==='Enter')sendChat()">
        <button class="primary" onclick="sendChat()">Send</button>
      </div>
    </div>`);

  const box = document.querySelector("#chatBox");
  if (box) box.scrollTop = box.scrollHeight;
  if (guesser && !g.completed && g.secretLocked) startTimer();
}

function startTimer() {
  if (timerInterval) return;
  let previous = -1;
  timerInterval = setInterval(() => {
    if (!room?.game || room.game.completed) {
      clearInterval(timerInterval);
      timerInterval = null;
      return;
    }
    const value = timerValue();
    const el = document.querySelector("#timer");
    if (el) el.textContent = value;
    if (value !== previous && value > 0) {
      if (value <= 5) {
        const urgency = 6 - value;
        playTone(950 + urgency * 130, 120, 0.065 + urgency * 0.009);
      } else {
        playTone(520, 65, 0.035);
      }
    }
    if (value === 0 && previous !== 0) playTone(1750, 280, 0.12);
    previous = value;
  }, 250);
}

function playerNameById(id) {
  return room?.players?.find(p => p.id === id || p.uid === id)?.name || "Player";
}

function roundDetailsHTML(r) {
  const setter = playerNameById(r.setterId);
  const guesser = playerNameById(r.guesserId);
  const attempts = Array.isArray(r.attempts) ? r.attempts : [];
  return `
    <div class="player">
      <b>Round ${escapeHTML(r.round ?? r.roundNumber ?? "?")}</b>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0">
        <div class="player"><div class="small muted">NUMBER SET BY</div><b>${escapeHTML(setter)}</b></div>
        <div class="player"><div class="small muted">NUMBER GUESSED BY</div><b>${escapeHTML(guesser)}</b></div>
      </div>
      <div class="small">Secret number: <b>${r.secretNumber ?? "Not recorded"}</b></div>
      <div class="small">Total guesses: ${r.attemptCount ?? attempts.length}</div>
      <div class="small muted" style="margin-top:10px">Guess history</div>
      ${attempts.length ? attempts.map((a, i) => `
        <div class="attempt">
          <b>#${i + 1} · ${a.number ?? "No guess"}</b>
          <span>${escapeHTML(a.result || "No hint")}</span>
        </div>`).join("") : `<div class="small muted">No guess details were saved for this round.</div>`}
      <div class="small" style="margin-top:8px">${escapeHTML(r.result || "Round completed")}</div>
    </div>`;
}


function makeResultPoster() {
  const result = room?.finalResult || {};
  const me = getMe();
  const winner = (room?.players || []).find(p => p.id === result.winnerId || p.uid === result.winnerId);
  const isWinner = result.winnerId && (result.winnerId === me?.id || result.winnerId === me?.uid);
  const canvas = document.createElement("canvas");
  canvas.width = 1080; canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
  bg.addColorStop(0, "#071426"); bg.addColorStop(1, "#142c49");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1080, 1350);
  ctx.strokeStyle = "#39d5f0"; ctx.lineWidth = 8;
  ctx.strokeRect(36, 36, 1008, 1278);
  ctx.textAlign = "center";
  ctx.fillStyle = "#68e0ff"; ctx.font = "bold 66px Arial";
  ctx.fillText("MISTRADER", 540, 170);
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 48px Arial";
  ctx.fillText("NUMBER BATTLE", 540, 235);
  ctx.font = "120px Arial";
  ctx.fillText(result.isDraw ? "🤝" : isWinner ? "🏆" : "🎮", 540, 440);
  ctx.fillStyle = "#ffd166"; ctx.font = "bold 72px Arial";
  ctx.fillText(result.isDraw ? "MATCH DRAW" : isWinner ? "YOU WIN!" : "MATCH FINISHED", 540, 565);
  ctx.fillStyle = "#eaf4ff"; ctx.font = "bold 44px Arial";
  ctx.fillText(winner ? winner.name + " is the winner!" : "Battle completed", 540, 650);
  ctx.fillStyle = "#a9c3df"; ctx.font = "36px Arial";
  ctx.fillText("Players", 540, 770);
  (room?.players || []).slice(0,2).forEach((p,i) => {
    const y = 840 + i*110;
    ctx.fillStyle = "#1d3b59"; ctx.fillRect(150,y-58,780,82);
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 38px Arial";
    ctx.fillText(p.name, 540, y);
  });
  ctx.fillStyle = "#68e0ff"; ctx.font = "32px Arial";
  ctx.fillText("Play with your friends", 540, 1135);
  ctx.fillStyle = "#ffffff"; ctx.font = "28px Arial";
  ctx.fillText("instagram.com/_mistrader58", 540, 1200);
  ctx.fillStyle = "#7f9bb8"; ctx.font = "24px Arial";
  ctx.fillText("Room: " + (roomCode || "NUMBER BATTLE"), 540, 1260);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Poster could not be created.")), "image/png"));
}

async function downloadMatchResult() {
  try {
    const blob = await makeResultPoster();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "mistrader-number-battle-result.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch (e) {
    console.error(e);
    alert("Download failed: " + e.message);
  }
}

async function shareMatchToInstagram() {
  try {
    const blob = await makeResultPoster();
    const file = new File([blob], "mistrader-number-battle-result.png", { type: "image/png" });
    const result = room?.finalResult || {};
    const me = getMe();
    const winner = (room?.players || []).find(p => p.id === result.winnerId || p.uid === result.winnerId);
    const won = result.winnerId && (result.winnerId === me?.id || result.winnerId === me?.uid);
    const text = (result.isDraw ? "Our MISTRADER Number Battle ended in a draw!" : won ? "I won the MISTRADER Number Battle! 🏆" : "I played MISTRADER Number Battle! 🎮") + " Play here: " + location.origin;
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title: "MISTRADER Number Battle", text, files: [file] });
      return;
    }
    if (navigator.share) {
      await navigator.share({ title: "MISTRADER Number Battle", text });
      alert("Instagram share sheet does not support image sharing in this browser. You can download the result image and upload it to Instagram.");
      return;
    }
    await downloadMatchResult();
    alert("Image downloaded. Open Instagram and upload it to your Story or post.");
  } catch (e) {
    if (e.name !== "AbortError") {
      console.error(e);
      alert("Share failed. Please use Download Result and upload it to Instagram.");
    }
  }
}

function summaryScreen() {
  const result = room.finalResult || {};
  const totals = result.totals || [];
  const me = getMe();
  const winner = room.players.find(p => p.id === result.winnerId || p.uid === result.winnerId);
  const isWinner = result.winnerId === me?.id || result.winnerId === me?.uid;
  const players = room.players || [];

  shell(`
    <div class="card center">
      <div style="font-size:42px">${result.isDraw ? "🤝" : isWinner ? "🏆" : "🎮"}</div>
      <h2>${result.isDraw ? "MATCH DRAW" : isWinner ? "YOU WIN!" : "MATCH FINISHED"}</h2>
      <p>${winner ? escapeHTML(winner.name) + " is the winner!" : "No winner"}</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        ${players.map((p, i) => {
          const total = totals.find(t => t.id === p.id || t.uid === p.uid || t.playerId === p.id);
          return `<div class="player"><b>PLAYER ${i + 1}</b><div>${escapeHTML(p.name)}</div><div class="small">${Number(total?.attempts || 0)} attempts</div></div>`;
        }).join("")}
      </div>
      <h3>Complete Round Summary</h3>
      ${(room.history || []).map(roundDetailsHTML).join("") || `<p class="muted">No round history available.</p>`}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:14px">
        <button class="primary" onclick="shareMatchToInstagram()">📤 SHARE RESULT</button>
        <button class="secondary" onclick="downloadMatchResult()">⬇ DOWNLOAD</button>
      </div>
      <button class="primary" style="margin-top:10px" onclick="leaveRoom()">BACK TO HOME</button>
      <button class="secondary" style="width:100%;margin-top:10px" onclick="matchHistory()">MATCH HISTORY</button>
    </div>`);
}

function leaveRoom() {
  stopUpdates();
  room = null;
  roomCode = "";
  historySaved = false;
  localStorage.removeItem("roomCode");
  homeScreen();
}

function render() {
  if (!room) return homeScreen();
  if (room.status === "finished") return summaryScreen();
  if (room.status === "waiting") return lobbyScreen();
  if (room.status === "playing") return gameScreen();
}

async function restoreSession() {
  const savedCode = localStorage.getItem("roomCode");
  if (!savedCode) return homeScreen();

  try {
    roomCode = savedCode;
    const data = await api(`/api/rooms/${roomCode}`);
    room = data.room;
    beginUpdates();
    render();
  } catch {
    roomCode = "";
    localStorage.removeItem("roomCode");
    homeScreen();
  }
}

Object.assign(window, {
  login, signup, guestLogin, showLogin, showSignup, logout,
  homeScreen, editName, createRoom, showRoundPicker, selectRounds, joinRoom,
  toggleSound, startMatch, lockNumber, makeGuess,
  sendChat, matchHistory, action, leaveRoom,
  copyRoomCode, toggleProfile, copyPlayerId, uploadProfilePhoto, backToHome, resumeRoom,
  shareMatchToInstagram, downloadMatchResult
});

onAuthStateChanged(auth, async user => {
  currentUser = user;

  if (!user) {
    stopUpdates();
    room = null;
    roomCode = "";
    authScreen();
    return;
  }

  try {
    if (user.isAnonymous) {
      playerName = user.displayName || "Guest";
    } else {
      await getProfile();
    }
    await restoreSession();
  } catch (e) {
    console.error(e);
    alert(e.message);
    homeScreen();
  }
});

