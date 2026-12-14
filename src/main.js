import './style.css';

document.querySelector('#app').innerHTML = `
  <main class="app">
    <header class="topbar">
      <div class="brand">MISTRADER <span>BATTLE</span></div>
      <div class="coins">🪙 1,000</div>
    </header>

    <section class="hero">
      <div class="tag">⚡ ONLINE MULTIPLAYER</div>
      <h1>NUMBER<br><span>BATTLE</span></h1>
      <p>Challenge your friends. Guess the number. Win the battle.</p>
    </section>

    <section class="menu">
      <button class="primary" id="create">⚔️ CREATE ROOM</button>
      <button class="secondary" id="join">🔑 JOIN ROOM</button>
      <button class="secondary" id="random">🎯 RANDOM MATCH</button>
    </section>

    <section id="message" class="message">
      Ready for battle?
    </section>

    <footer>5 OR 10 ROUNDS · 1 VS 1 · PLAY ONLINE</footer>
  </main>
`;

document.querySelector('#create').addEventListener('click', () => {
  document.querySelector('#message').textContent =
    'Room creation will be connected in the next step.';
});

document.querySelector('#join').addEventListener('click', () => {
  document.querySelector('#message').textContent =
    'Room joining will be connected in the next step.';
});

document.querySelector('#random').addEventListener('click', () => {
  document.querySelector('#message').textContent =
    'Random matchmaking will be connected in the next step.';
});
