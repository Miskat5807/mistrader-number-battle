
const API_URL = "https://purple-surf-1f9amiskatloge.miskat5807.workers.dev";
const app = document.querySelector("#app");
const TURN_SECONDS = 30;
let playerId = localStorage.getItem("mnb_playerId") || "";
let playerName = localStorage.getItem("mnb_playerName") || "";
let roomCode = localStorage.getItem("mnb_roomCode") || "";
let room = null, pollTimer = null, heartbeatTimer = null, countdownTimer = null;
let busy = false, soundEnabled = localStorage.getItem("mnb_sound") === "on";
let audioContext = null, lastSoundSecond = -1, lastDeadline = 0;

const style = document.createElement("style");
style.textContent = `
*{box-sizing:border-box}body{margin:0;background:#080d19;color:#f5f7ff;font-family:Arial,sans-serif}#app{max-width:540px;margin:auto;padding:16px 16px 90px;min-height:100vh}
h1{text-align:center;color:#65e6c2;font-size:24px}h2{font-size:20px}p{color:#c0cce0;line-height:1.5}.card{background:#121b2d;border:1px solid #263550;border-radius:17px;padding:17px;margin:14px 0}
input,select{width:100%;padding:14px;border-radius:10px;border:1px solid #34445f;background:#0b1424;color:white;margin:8px 0}button{width:100%;padding:14px;border:0;border-radius:10px;background:#55dfbd;color:#07131b;font-weight:bold;margin:7px 0}button.secondary{background:#263752;color:white}button:disabled{opacity:.5}
.big{font-size:35px;text-align:center;font-weight:bold;color:#65e6c2}.muted{font-size:13px;color:#91a1ba}.row{display:flex;gap:10px}.row>*{flex:1;min-width:0}.players{display:flex;gap:10px}.players>div{flex:1;min-width:0;background:#0b1424;padding:12px;border-radius:12px;text-align:center;overflow-wrap:anywhere}
.timer{font-size:40px;text-align:center;color:#ffd36b;font-weight:bold;margin:12px}.attempt{display:flex;justify-content:space-between;gap:10px;padding:10px 2px;border-bottom:1px solid #293850}.good{color:#65e6a8}.bad{color:#ff8d8d}.secret{background:#0b1424;border:1px solid #55dfbd;border-radius:12px;padding:12px;text-align:center}
.chatBox{background:#0b1424;border:1px solid #263550;border-radius:12px;padding:12px;max-height:260px;overflow-y:auto;display:flex;flex-direction:column;gap:8px}.chatMessage{background:#263752;border-radius:12px;padding:10px;max-width:88%;align-self:flex-start;overflow-wrap:anywhere}.chatMessage.mine{background:#155343;align-self:flex-end}.chatName{font-size:11px;color:#a9d9cc;font-weight:bold;margin-bottom:4px}.chatTime{font-size:10px;color:#a0aec0;margin-top:5px}.chatRow{display:flex;gap:7px;align-items:center}.chatRow input{flex:1;min-width:0}.chatRow button{width:55px;flex:none}hr{border:0;border-top:1px solid #293850;margin:18px 0}
.brand{display:flex;align-items:center;justify-content:center;gap:10px;margin:5px auto 8px}.brandMark{width:62px;height:62px;flex:none}.brandWords{font-weight:900;letter-spacing:1.5px;text-align:left;line-height:1.08}.brandWords .top{display:block;color:#f4f7ff;font-size:17px}.brandWords .bottom{display:block;color:#65e6c2;font-size:19px}.brandTag{text-align:center;color:#91a1ba;font-size:11px;letter-spacing:3px;margin:0 0 18px}.instagramFab{position:fixed;right:17px;bottom:17px;width:52px;height:52px;border-radius:50%;background:#d9468f;color:white;display:flex;align-items:center;justify-content:center;box-shadow:0 5px 22px #0009;z-index:999;text-decoration:none;border:2px solid #fff4}.instagramFab svg{width:27px;height:27px}.sectionTitle{color:#65e6c2}
`;
document.head.appendChild(style);

function brandHeader(){return `<div class="brand"><svg class="brandMark" viewBox="0 0 100 100" role="img" aria-label="Mistrader crown candle logo"><defs><linearGradient id="mnbg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#8affdf"/><stop offset="1" stop-color="#18a98c"/></linearGradient></defs><path d="M12 35 27 45 39 24 50 43 63 24 75 45 89 35 82 61H19Z" fill="none" stroke="url(#mnbg)" stroke-width="5" stroke-linejoin="round"/><path d="M24 67H76M29 76H71" stroke="#65e6c2" stroke-width="5" stroke-linecap="round"/><path d="M35 58V47M45 58V35M55 58V43M65 58V29" stroke="#f5f7ff" stroke-width="4" stroke-linecap="round"/><path d="M31 47h8M41 35h8M51 43h8M61 29h8" stroke="#65e6c2" stroke-width="3"/></svg><div class="brandWords"><span class="top">MISTRADER</span><span class="bottom">NUMBER BATTLE</span></div></div><div class="brandTag">THINK · GUESS · WIN</div>`}

function instagramButton(){
 if(document.querySelector(".instagramFab"))return;
 const a=document.createElement("a");
 a.className="instagramFab";
 a.href="https://www.instagram.com/_mistrader58?knvt=cTBmNTIwbDUxZXls";
 a.target="_blank";
 a.rel="noopener noreferrer";
 a.setAttribute("aria-label","Open Mistrader Instagram");
 a.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01" stroke-width="3" stroke-linecap="round"/></svg>`;
 document.body.appendChild(a);
}

function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c])}

async function api(path,method="GET",data=null){
 const r=await fetch(API_URL+path,{method,headers:{"Content-Type":"application/json"},body:data?JSON.stringify(data):undefined});
 const out=await r.json().catch(()=>({}));
 if(!r.ok||out.success===false)throw new Error(out.error||out.message||"Server error");
 return out;
}

function saveSession(){
 localStorage.setItem("mnb_playerId",playerId);
 localStorage.setItem("mnb_playerName",playerName);
 localStorage.setItem("mnb_roomCode",roomCode);
}

function stopUpdates(){
 clearInterval(pollTimer);
 clearInterval(heartbeatTimer);
 clearInterval(countdownTimer);
 pollTimer=heartbeatTimer=countdownTimer=null;
 lastDeadline=0;
}

function getPlayer(id){return room?.players?.find(p=>p.id===id)}
function getGame(){return room?.game||{}}
function getTotalRounds(){return Number(room?.totalRounds||Number(room?.rounds||0)*2)}
function showError(e){alert(e?.message||"Something went wrong.")}

async function runBusy(fn){
 if(busy)return;
 busy=true;
 try{await fn()}catch(e){showError(e)}
 finally{busy=false}
}

function audio(){
 const A=window.AudioContext||window.webkitAudioContext;
 if(!A)return null;
 if(!audioContext)audioContext=new A();
 return audioContext;
}

async function enableAudio(){
 const c=audio();
 if(c?.state==="suspended")await c.resume();
}

function tone(freq=800,duration=.08,volume=.06){
 if(!soundEnabled)return;
 try{
  const c=audio();
  if(!c||c.state!=="running")return;
  const o=c.createOscillator(),g=c.createGain();
  o.type="sine";
  o.frequency.value=freq;
  g.gain.setValueAtTime(volume,c.currentTime);
  g.gain.exponentialRampToValueAtTime(.001,c.currentTime+duration);
  o.connect(g);
  g.connect(c.destination);
  o.start();
  o.stop(c.currentTime+duration);
 }catch(e){console.log(e)}
}

async function toggleSound(){
 soundEnabled=!soundEnabled;
 localStorage.setItem("mnb_sound",soundEnabled?"on":"off");
 if(soundEnabled){await enableAudio();tone(900,.1,.08)}
 render();
}

function soundButton(){return `<button class="secondary" id="soundToggle">${soundEnabled?"🔊 SOUND ON":"🔇 SOUND OFF"}</button>`}
function connectSound(){const b=document.querySelector("#soundToggle");if(b)b.onclick=toggleSound}

function homeScreen(){
 stopUpdates();
 app.innerHTML=`${brandHeader()}<p style="text-align:center">Play a real-time 1v1 number battle.</p><div class="card"><h2>Create Room</h2><input id="createName" maxlength="20" placeholder="Your name" value="${esc(playerName)}"><label>Rounds per player</label><select id="rounds">${Array.from({length:8},(_,i)=>{const n=i+3;return `<option value="${n}">${n} rounds each (${n*2} total)</option>`}).join("")}</select><button id="create">CREATE ROOM</button></div><div class="card"><h2>Join Room</h2><input id="joinName" maxlength="20" placeholder="Your name" value="${esc(playerName)}"><input id="joinCode" maxlength="8" placeholder="Enter room code"><button id="join">JOIN ROOM</button></div>${soundButton()}<p class="muted" style="text-align:center">No login required. Good luck!</p>`;
 document.querySelector("#create").onclick=createRoom;
 document.querySelector("#join").onclick=joinRoom;
 connectSound();
 instagramButton();
}

async function createRoom(){
 const name=document.querySelector("#createName").value.trim();
 const rounds=Number(document.querySelector("#rounds").value);
 if(!name)return alert("Apna naam likho.");
 await runBusy(async()=>{
  const r=await api("/api/rooms","POST",{name,playerName:name,rounds});
  playerName=name;playerId=r.playerId;room=r.room;roomCode=r.code||r.room.code;
  saveSession();beginUpdates();
 });
}

async function joinRoom(){
 const name=document.querySelector("#joinName").value.trim();
 const code=document.querySelector("#joinCode").value.trim().toUpperCase();
 if(!name||!code)return alert("Naam aur room code bharo.");
 await runBusy(async()=>{
  const r=await api("/api/rooms/"+encodeURIComponent(code)+"/join","POST",{name,playerName:name});
  playerName=name;playerId=r.playerId;room=r.room;roomCode=r.room.code||code;
  saveSession();beginUpdates();
 });
}

function beginUpdates(){
 stopUpdates();
 render();
 pollTimer=setInterval(refreshRoom,1800);
 heartbeatTimer=setInterval(sendHeartbeat,15000);
}

async function sendHeartbeat(){
 if(!roomCode||!playerId||document.visibilityState!=="visible")return;
 try{await api("/api/rooms/"+encodeURIComponent(roomCode)+"/heartbeat","POST",{playerId})}
 catch(e){console.log("Heartbeat:",e.message)}
}

async function refreshRoom(){
 if(!roomCode||!playerId||busy)return;
 const active=document.activeElement;
 if(active&&app.contains(active)&&["INPUT","TEXTAREA","SELECT"].includes(active.tagName))return;
 try{
  const r=await api("/api/rooms/"+encodeURIComponent(roomCode)+"?playerId="+encodeURIComponent(playerId));
  if(!r.room)return;
  if(JSON.stringify(r.room)!==JSON.stringify(room)){room=r.room;render()}
 }catch(e){console.log("Refresh:",e.message)}
}

async function action(path,data={}){
 await runBusy(async()=>{
  const r=await api("/api/rooms/"+encodeURIComponent(roomCode)+path,"POST",{playerId,...data});
  if(r.room)room=r.room;
  render();
 });
}

function leaveRoom(){
 stopUpdates();
 room=null;roomCode="";playerId="";
 localStorage.removeItem("mnb_roomCode");
 localStorage.removeItem("mnb_playerId");
 homeScreen();
}

function lobbyScreen(){
 const players=room.players||[];
 app.innerHTML=`${brandHeader()}<h1>ROOM LOBBY</h1><div class="card"><p class="muted">ROOM CODE</p><div class="big">${esc(room.code)}</div><button class="secondary" id="copy">COPY ROOM CODE</button><h2>Players (${players.length}/2)</h2>${players.map(p=>`<p>👤 <b>${esc(p.name)}</b> ${p.id===playerId?"(You)":""}</p>`).join("")}<p>Rounds per player: <b>${room.rounds}</b></p><p>Total match rounds: <b>${getTotalRounds()}</b></p>${players.length<2?"<p>Waiting for second player...</p>":""}${players.length===2&&players[0].id===playerId?`<button id="start">START MATCH</button>`:""}${players.length===2&&players[0].id!==playerId?"<p>Room creator will start the game.</p>":""}</div>${soundButton()}<button class="secondary" id="leave">BACK TO HOME</button>`;
 document.querySelector("#copy").onclick=async()=>{
  try{await navigator.clipboard.writeText(room.code);alert("Room code copied!")}
  catch{alert("Room code: "+room.code)}
 };
 document.querySelector("#leave").onclick=leaveRoom;
 const s=document.querySelector("#start");
 if(s)s.onclick=()=>action("/start");
 connectSound();
 instagramButton();
}

function timerValue(){
 const d=Number(getGame().deadline||0);
 return d?Math.max(0,Math.ceil((d-Date.now())/1000)):TURN_SECONDS;
}

function startTimer(){
 clearInterval(countdownTimer);
 const g=getGame();
 if(!g.secretLocked||g.completed||!g.deadline)return;
 const d=Number(g.deadline);
 if(d!==lastDeadline){lastDeadline=d;lastSoundSecond=-1}
 countdownTimer=setInterval(()=>{
  const s=timerValue(),el=document.querySelector("#timer");
  if(el)el.textContent=s+"s";
  if(soundEnabled&&s>0&&s!==lastSoundSecond){
   lastSoundSecond=s;
   tone(s<=3?1250:760,.08,s<=3?.12:.05);
  }
  if(s===0){tone(430,.3,.12);clearInterval(countdownTimer)}
 },200);
}

function attemptList(list=[]){
 if(!list.length)return `<p class="muted">No attempts yet.</p>`;
 return list.map((a,i)=>{
  const r=String(a.result||"").toUpperCase();
  let label=r;
  if(r==="HIGHER")label="Go Higher ↑";
  if(r==="LOWER")label="Go Lower ↓";
  if(r==="CORRECT")label="Correct!";
  if(r==="TIMEOUT")label="Timeout";
  const cls=r==="CORRECT"?"good":r==="TIMEOUT"?"bad":"";
  return `<div class="attempt"><span>${i+1}. ${a.number==null?"No guess":esc(a.number)}</span><b class="${cls}">${label}</b></div>`;
 }).join("");
}

function chatHTML(){
 const msgs=room.chat||[];
 return `<div class="card"><h2>💬 LIVE CHAT</h2><div class="chatBox" id="chatMessages">${msgs.length?msgs.map(m=>`<div class="chatMessage ${m.playerId===playerId?"mine":""}"><div class="chatName">${esc(m.name)} ${m.playerId===playerId?"(You)":""}</div><div>${esc(m.message)}</div><div class="chatTime">${m.time?new Date(m.time).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):""}</div></div>`).join(""):`<p class="muted" style="text-align:center">No messages yet.</p>`}</div><div class="chatRow"><input id="chatInput" maxlength="300" placeholder="Type a message..."><button id="sendChat">➤</button></div><p class="muted">Maximum 300 characters.</p></div>`;
}

async function sendChat(){
 const input=document.querySelector("#chatInput"),message=input?.value.trim();
 if(!message)return;
 if(message.length>300)return alert("Maximum 300 characters.");
 const b=document.querySelector("#sendChat");
 if(b)b.disabled=true;
 try{
  const r=await api("/api/rooms/"+encodeURIComponent(roomCode)+"/chat","POST",{playerId,message});
  if(r.room){
   room=r.room;render();
   const box=document.querySelector("#chatMessages");
   if(box)box.scrollTop=box.scrollHeight;
  }
 }catch(e){showError(e)}
}

function connectChat(){
 const input=document.querySelector("#chatInput"),b=document.querySelector("#sendChat");
 if(b)b.onclick=sendChat;
 if(input)input.addEventListener("keydown",e=>{
  if(e.key==="Enter"){e.preventDefault();sendChat()}
 });
 const box=document.querySelector("#chatMessages");
 if(box)box.scrollTop=box.scrollHeight;
}

function gameScreen(){
 const g=getGame(),players=room.players||[],setter=getPlayer(g.setterId),guesser=getPlayer(g.guesserId);
 const completed=g.completed===true,locked=g.secretLocked===true;
 const isSetter=g.setterId===playerId,isGuesser=g.guesserId===playerId;
 app.innerHTML=`${brandHeader()}<div class="card"><div class="players">${players.map(p=>`<div><b>${esc(p.name)} ${p.id===playerId?"(You)":""}</b><p class="muted">${p.id===g.setterId?"Number Setter":"Guesser"}</p></div>`).join("")}</div><p style="text-align:center">ROUND ${room.currentRound||1} / ${getTotalRounds()}</p><p class="muted" style="text-align:center">${room.rounds} rounds each</p></div><div class="card">${completed?`<h2>Round ${room.currentRound} completed!</h2><div class="big">${g.secretNumber??"?"}</div><p>Secret number</p><p>Setter: <b>${esc(setter?.name||"Player")}</b></p><p>Guesser: <b>${esc(guesser?.name||"Player")}</b></p><p>Attempts this round: <b>${(g.attempts||[]).length}</b></p><h2>All attempts</h2>${attemptList(g.attempts)}${players[0]?.id===playerId?`<button id="next">${room.currentRound>=getTotalRounds()?"SHOW FINAL SUMMARY":"START NEXT ROUND"}</button>`:"<p>Waiting for room creator...</p>"}`:`<h2>Number Setter</h2><p><b>${esc(setter?.name||"Waiting...")}</b> is the number setter.</p>${!locked&&isSetter?`<p>Choose a secret number between 1 and 100.</p><input id="secret" type="number" min="1" max="100" placeholder="Secret number"><button id="lock">LOCK SECRET NUMBER</button>`:""}${!locked&&!isSetter?"<p>Waiting for setter to lock the number...</p>":""}${locked?`<div class="secret">${isSetter?`<p>Your secret number</p><div class="big">${g.secretNumber??"?"}</div>`:"<p>🔒 Opponent's secret number is hidden</p>"}</div><hr><h2>Guessing Turn</h2><p><b>${esc(guesser?.name||"Player")}</b> is guessing.</p><div class="timer" id="timer">${timerValue()}s</div><p class="muted" style="text-align:center">30 seconds per attempt.</p>${isGuesser?`<input id="guess" type="number" min="1" max="100" placeholder="Guess 1 to 100"><button id="submitGuess">SUBMIT GUESS</button>`:"<p>Waiting for opponent's guess...</p>"}<h2>Attempt History</h2>${attemptList(g.attempts)}`:""}`}</div>${chatHTML()}${soundButton()}<button class="secondary" id="leave">LEAVE ROOM</button>`;
 const lock=document.querySelector("#lock");
 if(lock)lock.onclick=()=>{
  const n=Number(document.querySelector("#secret").value);
  if(!Number.isInteger(n)||n<1||n>100)return alert("Number 1 se 100 ke beech hona chahiye.");
  action("/lock",{number:n});
 };
 const submit=document.querySelector("#submitGuess");
 if(submit)submit.onclick=()=>{
  const n=Number(document.querySelector("#guess").value);
  if(!Number.isInteger(n)||n<1||n>100)return alert("Guess 1 se 100 ke beech hona chahiye.");
  clearInterval(countdownTimer);
  action("/guess",{number:n});
 };
 const next=document.querySelector("#next");
 if(next)next.onclick=()=>action("/next-round");
 document.querySelector("#leave").onclick=leaveRoom;
 connectSound();
 connectChat();
 if(locked&&!completed)startTimer();
 else clearInterval(countdownTimer);
 instagramButton();
}

function summaryScreen(){
 const players=room.players||[],history=room.history||[],result=room.finalResult||{},totals=result.totals||{};
 const winner=players.find(p=>p.id===result.winnerId);
 const reason=String(result.endReason||"").toUpperCase();
 const totalFor=id=>{
  const v=totals[id];
  if(typeof v==="number")return v;
  if(v&&typeof v.total==="number")return v.total;
  return history.filter(r=>r.guesserId===id).reduce((s,r)=>s+(r.attempts||[]).length,0);
 };
 app.innerHTML=`${brandHeader()}<h1>MATCH FINISHED</h1><div class="card">${reason==="PLAYER_OUT"?"<h2 class='bad'>PLAYER OUT</h2>":""}${reason==="DISCONNECTED"?"<h2 class='bad'>PLAYER DISCONNECTED</h2>":""}<h2 style="text-align:center">${winner?"🏆 "+esc(winner.name)+" WINS!":"DRAW!"}</h2><p style="text-align:center">Fewer total guessing attempts wins.</p><hr>${players.map(p=>`<div class="attempt"><b>${esc(p.name)}</b><b>${totalFor(p.id)} attempts</b></div>`).join("")}</div><div class="card"><h2>ROUND BY ROUND SUMMARY</h2>${history.length?history.map((r,i)=>{
  const s=players.find(p=>p.id===r.setterId),g=players.find(p=>p.id===r.guesserId);
  return `<hr><h2>Round ${r.roundNumber||i+1}</h2><p>Setter: <b>${esc(s?.name||"Player")}</b></p><p>Guesser: <b>${esc(g?.name||"Player")}</b></p><p>Secret number: <b>${r.secretNumber??"Unknown"}</b></p><p>Attempts: <b>${(r.attempts||[]).length}</b></p>${attemptList(r.attempts||[])}`;
 }).join(""):"<p>No round history available.</p>"}</div><button id="home">BACK TO HOME</button>`;
 document.querySelector("#home").onclick=leaveRoom;
 instagramButton();
}

function render(){
 if(!room){homeScreen();return}
 if(room.status==="finished"||room.finalResult){stopUpdates();summaryScreen()}
 else if(room.status==="waiting")lobbyScreen();
 else gameScreen();
}

async function restoreSession(){
 if(!playerId||!roomCode){homeScreen();return}
 try{
  const r=await api("/api/rooms/"+encodeURIComponent(roomCode)+"?playerId="+encodeURIComponent(playerId));
  if(!r.room)throw new Error("Room not found.");
  room=r.room;
  if(room.status==="finished"||room.finalResult){stopUpdates();summaryScreen();return}
  beginUpdates();
 }catch(e){
  console.log(e);
  playerId="";roomCode="";
  localStorage.removeItem("mnb_playerId");
  localStorage.removeItem("mnb_roomCode");
  homeScreen();
 }
}

instagramButton();
restoreSession();
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    
