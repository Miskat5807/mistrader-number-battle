
const API_URL =const API_URL = "https://misty-mud-8849.miskat5807.workers.dev";

const app = document.getElementById("app");

app.innerHTML = `
  <div class="game">
    <h1>MISTRADER</h1>
    <h2>NUMBER BATTLE</h2>
    <p class="sub">Challenge your friend. Win the battle.</p>

    <input id="playerName" placeholder="Enter your name" maxlength="20">

    <button id="createRoom">CREATE ROOM</button>

    <div class="divider">OR JOIN A ROOM</div>

    <input id="roomCode" placeholder="Enter room code" maxlength="6">

    <button id="joinRoom">JOIN ROOM</button>

    <button id="randomMatch" class="secondary">RANDOM MATCH</button>

    <div id="result"></div>
  </div>
`;

const style = document.createElement("style");

style.textContent = `
  * { box-sizing: border-box; }

  body {
    margin: 0;
    min-height: 100vh;
    background: #0b1120;
    color: white;
    font-family: Arial, sans-serif;
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 20px;
  }

  .game {
    width: 100%;
    max-width: 400px;
    text-align: center;
    background: #172238;
    padding: 28px 20px;
    border-radius: 18px;
    box-shadow: 0 10px 35px #0006;
  }

  h1 {
    color: #38bdf8;
    margin-bottom: 5px;
    letter-spacing: 3px;
  }

  h2 {
    margin-top: 0;
    font-size: 22px;
  }

  .sub {
    color: #aab7ca;
    margin-bottom: 25px;
  }

  input {
    width: 100%;
    padding: 15px;
    margin: 9px 0;
    border: 1px solid #475569;
    border-radius: 10px;
    background: #0b1120;
    color: white;
    font-size: 16px;
    outline: none;
  }

  button {
    width: 100%;
    padding: 15px;
    margin-top: 12px;
    border: none;
    border-radius: 10px;
    background: #0284c7;
    color: white;
    font-size: 16px;
    font-weight: bold;
    cursor: pointer;
  }

  button:disabled {
    opacity: 0.5;
  }

  .secondary {
    background: #334155;
  }

  .divider {
    margin: 22px 0 10px;
    color: #94a3b8;
    font-size: 13px;
  }

  #result {
    margin-top: 20px;
    overflow-wrap: anywhere;
    line-height: 1.6;
  }

  .room-code {
    font-size: 28px;
    color: #38bdf8;
    letter-spacing: 5px;
    font-weight: bold;
    margin: 12px;
  }
`;

document.head.appendChild(style);

const result = document.getElementById("result");
const nameInput = document.getElementById("playerName");
const codeInput = document.getElementById("roomCode");
const createButton = document.getElementById("createRoom");
const joinButton = document.getElementById("joinRoom");
const randomButton = document.getElementById("randomMatch");

function playerName() {
  return nameInput.value.trim() || "Player";
}

async function apiRequest(path, method = "GET", body = null) {
  const options = {
    method,
    headers: {
      "Content-Type": "application/json"
    }
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(API_URL + path, options);
  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.error || "Something went wrong");
  }

  return data;
}

createButton.addEventListener("click", async () => {
  createButton.disabled = true;
  result.textContent = "Creating room...";

  try {
    const data = await apiRequest(
      "/api/rooms",
      "POST",
      { playerName: playerName() }
    );

    const code = data.room.code;

    result.innerHTML = `
      <p>Room created successfully!</p>
      <p>Your Room Code:</p>
      <div class="room-code">${code}</div>
      <button id="copyCode">COPY ROOM CODE</button>
      <p>Share this code with your friend.</p>
      <p id="roomStatus">Waiting for Player 2...</p>
    `;

    document.getElementById("copyCode").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(code);
        document.getElementById("roomStatus").textContent =
          "Room code copied!";
      } catch {
        document.getElementById("roomStatus").textContent =
          "Please copy the code manually: " + code;
      }
    });

  } catch (error) {
    result.textContent = "Error: " + error.message;
  } finally {
    createButton.disabled = false;
  }
});

joinButton.addEventListener("click", async () => {
  const code = codeInput.value.trim().toUpperCase();

  if (!code) {
    result.textContent = "Please enter a room code.";
    return;
  }

  joinButton.disabled = true;
  result.textContent = "Joining room...";

  try {
    const data = await apiRequest(
      "/api/rooms/" + encodeURIComponent(code) + "/join",
      "POST",
      { playerName: playerName() }
    );

    result.textContent =
      "Successfully joined room " + data.room.code +
      "! Both players are connected.";

  } catch (error) {
    result.textContent = "Error: " + error.message;
  } finally {
    joinButton.disabled = false;
  }
});

randomButton.addEventListener("click", () => {
  result.textContent = "Random Match will be added in the next update.";
});
