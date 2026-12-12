let endTime = 0;
let remaining = 120;
let running = false;
let interval = null;
let panel = null;
let mount = null;

export function mountRestTimer(node = null) {
  mount = node;
  if (!panel) return;
  mount?.toggleAttribute('data-resting',remaining>0);
  (mount || document.body).appendChild(panel);
  panel.hidden = !mount && !document.querySelector('.nav-item.active[data-page="workout"], button.active[data-page="workout"]');
}


function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

function updateTimer() {
  if (running) {
    remaining = Math.max(
      0,
      Math.ceil((endTime - Date.now()) / 1000)
    );
  }

  if (!panel) return;
  mount?.toggleAttribute('data-resting',remaining>0);

  panel.querySelector('#forge-rest-time').textContent =
    formatTime(remaining);

  panel.querySelector('#forge-rest-pause').textContent =
    running ? 'Pause' : 'Resume';

  if (remaining === 0) {
    running = false;
    clearInterval(interval);

    panel.querySelector('#forge-rest-status').textContent =
      'READY FOR YOUR NEXT SET';
    panel.querySelector('#forge-rest-skip').textContent='Next set →';

    if (!panel.hidden && navigator.vibrate) navigator.vibrate(200);
  }
}

function createPanel() {
  if (panel) return;

  panel = document.createElement('div');
  panel.id = 'forge-rest-timer';

  panel.style.cssText = `
    position: fixed;
    bottom: calc(85px + env(safe-area-inset-bottom));
    left: 16px;
    right: 16px;
    max-width: 460px;
    margin: auto;
    background: #1c1c1e;
    color: #ffffff;
    border: 1px solid #3a3a3c;
    border-radius: 20px;
    padding: 18px;
    z-index: 9999;
    box-shadow: 0 8px 32px rgba(0,0,0,.45);
    font-family: inherit;
  `;

  panel.innerHTML = `
    <div id="forge-rest-status" style="
      color: #c6fa79;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 2px;
      text-align: center;
    ">REST TIMER</div>

    <div id="forge-rest-time" style="
      font-size: 48px;
      font-weight: 700;
      text-align: center;
      font-variant-numeric: tabular-nums;
      margin: 8px 0 14px;
    ">2:00</div>

    <div style="
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
    ">
      <button id="forge-rest-minus">−15s</button>
      <button id="forge-rest-pause">Pause</button>
      <button id="forge-rest-plus">+15s</button>
    </div>

    <button id="forge-rest-skip" style="
      width: 100%;
      margin-top: 10px;
    ">Skip rest →</button>
  `;

  panel.querySelectorAll('button').forEach(button => {
    button.style.cssText += `
      border: 0;
      border-radius: 10px;
      padding: 12px;
      background: #303033;
      color: #ffffff;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    `;
  });

  const skip = panel.querySelector('#forge-rest-skip');
  skip.style.background = '#c6fa79';
  skip.style.color = '#111111';

  panel.querySelector('#forge-rest-minus').onclick =
    () => adjustRest(-15);

  panel.querySelector('#forge-rest-plus').onclick =
    () => adjustRest(15);

  panel.querySelector('#forge-rest-pause').onclick =
    toggleRest;

  skip.onclick = stopRestTimer;

  (mount || document.body).appendChild(panel);
}

function adjustRest(seconds) {
  if (running) {
    remaining = Math.max(
      0,
      Math.ceil((endTime - Date.now()) / 1000)
    );
  }

  remaining = Math.max(0, remaining + seconds);

  if (running) {
    endTime = Date.now() + remaining * 1000;
  }

  updateTimer();
}

function toggleRest() {
  if (running) {
    updateTimer();
    running = false;
    clearInterval(interval);
  } else if (remaining > 0) {
    running = true;
    endTime = Date.now() + remaining * 1000;
    clearInterval(interval);
    interval = setInterval(updateTimer, 250);
  }

  updateTimer();
}

export function startRestTimer(seconds = 120) {
  clearInterval(interval);

  remaining = seconds;
  endTime = Date.now() + seconds * 1000;
  running = true;

  createPanel();

  panel.querySelector('#forge-rest-status').textContent =
    'REST TIMER';
  panel.querySelector('#forge-rest-skip').textContent='Skip rest →';

  updateTimer();
  interval = setInterval(updateTimer, 250);
}

export function stopRestTimer() {
  clearInterval(interval);

  running = false;
  remaining = 0;
  mount?.removeAttribute('data-resting');

  if (panel) {
    panel.remove();
    panel = null;
  }
}
