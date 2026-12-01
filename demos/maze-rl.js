/* Tabular Q-learning in a maze, rendered on canvas.
   The agent starts top-left (S) and must reach the goal bottom-right (G).
   Cell brightness = learned state value max_a Q(s, a). */
(() => {
  "use strict";
  const root = document.getElementById("maze-demo");
  if (!root) return;

  const board = document.getElementById("maze-canvas");
  const chart = document.getElementById("maze-chart");
  const btnTrain = document.getElementById("maze-train");
  const btnPath = document.getElementById("maze-path");
  const btnNew = document.getElementById("maze-new");
  const outEp = document.getElementById("maze-ep");
  const outSteps = document.getElementById("maze-steps");
  const outEps = document.getElementById("maze-eps");
  const status = document.getElementById("maze-status");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const N = 13;                       // grid incl. border walls
  const START = [1, 1], GOAL = [N - 2, N - 2];
  const ACTIONS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // up right down left
  const ALPHA = 0.5, GAMMA = 0.95, MAX_STEPS = 400, EPISODES_PER_RUN = 300;
  const COLORS = { bg: "#05070a", wall: "#1f2a3b", wallEdge: "#2c3a50", accent: "56, 214, 255", start: "#34d399", goal: "#fbbf24", trail: "rgba(124, 196, 255, 0.55)" };

  let grid, Q, episode, epsilon, history, lastTrail, training = false, raf = 0, pathAnim = 0, bestPath = null;

  /* ---------- maze generation: recursive backtracker + a few extra openings ---------- */
  function generate() {
    grid = Array.from({ length: N }, () => Array(N).fill(1)); // 1 = wall
    const stack = [[1, 1]];
    grid[1][1] = 0;
    while (stack.length) {
      const [x, y] = stack[stack.length - 1];
      const nbrs = [[2, 0], [-2, 0], [0, 2], [0, -2]]
        .map(([dx, dy]) => [x + dx, y + dy, dx, dy])
        .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < N - 1 && ny < N - 1 && grid[ny][nx] === 1);
      if (!nbrs.length) { stack.pop(); continue; }
      const [nx, ny, dx, dy] = nbrs[(Math.random() * nbrs.length) | 0];
      grid[y + dy / 2][x + dx / 2] = 0;
      grid[ny][nx] = 0;
      stack.push([nx, ny]);
    }
    // knock out some walls so there are multiple routes and a shortest one to discover
    let opened = 0;
    while (opened < 4) {
      const x = 2 + ((Math.random() * (N - 4)) | 0), y = 2 + ((Math.random() * (N - 4)) | 0);
      if (grid[y][x] !== 1) continue;
      const horiz = grid[y][x - 1] === 0 && grid[y][x + 1] === 0;
      const vert = grid[y - 1]?.[x] === 0 && grid[y + 1]?.[x] === 0;
      if (horiz !== vert) { grid[y][x] = 0; opened++; }
    }
  }

  function reset() {
    cancelAnimationFrame(raf); cancelAnimationFrame(pathAnim);
    training = false;
    generate();
    Q = Array.from({ length: N * N }, () => new Float32Array(4));
    episode = 0; epsilon = 1; history = []; lastTrail = []; bestPath = null;
    btnTrain.disabled = false; btnTrain.textContent = "▶ Train";
    btnPath.disabled = true;
    outEp.textContent = "0"; outSteps.textContent = "--"; outEps.textContent = "1.00";
    status.textContent = "Press Train to start learning.";
    draw(); drawChart();
  }

  /* ---------- Q-learning ---------- */
  const idx = (x, y) => y * N + x;
  const greedy = (s) => { const q = Q[s]; let b = 0; for (let a = 1; a < 4; a++) if (q[a] > q[b]) b = a; return b; };

  function runEpisode(record) {
    let [x, y] = START, steps = 0;
    const trail = record ? [[x, y]] : null;
    while (steps < MAX_STEPS) {
      const s = idx(x, y);
      const a = Math.random() < epsilon ? (Math.random() * 4) | 0 : greedy(s);
      let nx = x + ACTIONS[a][0], ny = y + ACTIONS[a][1], r = -1;
      if (grid[ny][nx] === 1) { nx = x; ny = y; r = -3; }       // bumped a wall
      const done = nx === GOAL[0] && ny === GOAL[1];
      if (done) r = 50;
      const s2 = idx(nx, ny);
      const target = done ? r : r + GAMMA * Math.max(...Q[s2]);
      Q[s][a] += ALPHA * (target - Q[s][a]);
      x = nx; y = ny; steps++;
      if (trail) trail.push([x, y]);
      if (done) break;
    }
    episode++;
    epsilon = Math.max(0.03, epsilon * 0.985);
    history.push(steps);
    if (trail) lastTrail = trail;
    return steps;
  }

  function updateStats() {
    outEp.textContent = String(episode);
    outSteps.textContent = String(history[history.length - 1] ?? "--");
    outEps.textContent = epsilon.toFixed(2);
  }

  function train() {
    if (training) return;
    cancelAnimationFrame(pathAnim);
    bestPath = null;
    training = true;
    btnTrain.disabled = true; btnPath.disabled = true; btnNew.disabled = true;
    status.textContent = "Exploring… the agent bumps into walls a lot at first.";
    const target = episode + EPISODES_PER_RUN;

    const finish = () => {
      training = false;
      btnTrain.disabled = false; btnNew.disabled = false; btnPath.disabled = false;
      btnTrain.textContent = "▶ Train more";
      updateStats(); draw(); drawChart();
      const p = greedyPath();
      status.textContent = p.reached
        ? `Learned a route in ${p.cells.length - 1} steps. Press Follow path.`
        : "Not converged yet. Train a bit more.";
    };

    if (reduceMotion.matches) {
      while (episode < target) runEpisode(episode === target - 1);
      finish();
      return;
    }
    const tick = () => {
      const k = episode < 30 ? 1 : episode < 120 ? 3 : 6;
      for (let i = 0; i < k && episode < target; i++) runEpisode(i === k - 1);
      updateStats(); draw(); drawChart();
      if (episode > 40 && status.textContent.startsWith("Exploring")) status.textContent = "Values are spreading back from the goal…";
      if (episode < target) raf = requestAnimationFrame(tick); else finish();
    };
    raf = requestAnimationFrame(tick);
  }

  function greedyPath() {
    let [x, y] = START;
    const cells = [[x, y]], seen = new Set([idx(x, y)]);
    while (!(x === GOAL[0] && y === GOAL[1])) {
      const a = greedy(idx(x, y));
      const nx = x + ACTIONS[a][0], ny = y + ACTIONS[a][1];
      if (grid[ny][nx] === 1 || seen.has(idx(nx, ny))) return { cells, reached: false };
      x = nx; y = ny; seen.add(idx(x, y)); cells.push([x, y]);
    }
    return { cells, reached: true };
  }

  function followPath() {
    const p = greedyPath();
    cancelAnimationFrame(pathAnim);
    if (!p.reached) { status.textContent = "The policy loops somewhere. Train more."; bestPath = p.cells; draw(); return; }
    lastTrail = [];
    if (reduceMotion.matches) { bestPath = p.cells; draw(); status.textContent = `Shortest learned route: ${p.cells.length - 1} steps.`; return; }
    let i = 0, lastT = 0;
    const step = (t) => {
      if (t - lastT > 70) { i++; lastT = t; bestPath = p.cells.slice(0, i + 1); draw(); }
      if (i < p.cells.length - 1) pathAnim = requestAnimationFrame(step);
      else status.textContent = `Reached the goal in ${p.cells.length - 1} steps.`;
    };
    status.textContent = "Following the greedy policy…";
    pathAnim = requestAnimationFrame(step);
  }

  /* ---------- rendering ---------- */
  function fit(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function draw() {
    const { ctx, w } = fit(board);
    const cs = w / N;
    ctx.fillStyle = COLORS.bg; ctx.fillRect(0, 0, w, w);

    // value range for heatmap
    let vmin = Infinity, vmax = -Infinity;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (grid[y][x]) continue;
      const v = Math.max(...Q[idx(x, y)]);
      if (v !== 0) { vmin = Math.min(vmin, v); vmax = Math.max(vmax, v); }
    }
    const range = vmax - vmin || 1;

    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const px = x * cs, py = y * cs;
      if (grid[y][x]) {
        ctx.fillStyle = COLORS.wall; ctx.fillRect(px, py, cs, cs);
        ctx.strokeStyle = COLORS.wallEdge; ctx.lineWidth = 1; ctx.strokeRect(px + 0.5, py + 0.5, cs - 1, cs - 1);
      } else {
        const v = Math.max(...Q[idx(x, y)]);
        if (v !== 0 && isFinite(vmin)) {
          const t = (v - vmin) / range;
          ctx.fillStyle = `rgba(${COLORS.accent}, ${0.05 + t * t * 0.55})`;
          ctx.fillRect(px + 1, py + 1, cs - 2, cs - 2);
        }
      }
    }

    // last training episode trail
    if (lastTrail.length > 1) {
      ctx.strokeStyle = COLORS.trail; ctx.lineWidth = Math.max(1, cs * 0.06);
      ctx.beginPath();
      lastTrail.forEach(([x, y], i) => { const cx = (x + 0.5) * cs, cy = (y + 0.5) * cs; i ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy); });
      ctx.stroke();
    }

    // learned path
    if (bestPath && bestPath.length) {
      ctx.save();
      ctx.shadowColor = "rgb(56, 214, 255)"; ctx.shadowBlur = 12;
      ctx.strokeStyle = "rgb(56, 214, 255)"; ctx.lineWidth = Math.max(2, cs * 0.18); ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath();
      bestPath.forEach(([x, y], i) => { const cx = (x + 0.5) * cs, cy = (y + 0.5) * cs; i ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy); });
      ctx.stroke();
      ctx.restore();
    }

    // start & goal
    const mark = ([x, y], color, label) => {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x * cs + cs * 0.15, y * cs + cs * 0.15, cs * 0.7, cs * 0.7, cs * 0.15) : ctx.rect(x * cs + cs * 0.15, y * cs + cs * 0.15, cs * 0.7, cs * 0.7);
      ctx.fill();
      ctx.fillStyle = "#001620"; ctx.font = `600 ${Math.round(cs * 0.4)}px "JetBrains Mono", monospace`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(label, (x + 0.5) * cs, (y + 0.53) * cs);
    };
    mark(START, COLORS.start, "S");
    mark(GOAL, COLORS.goal, "G");

    // agent at head of path
    if (bestPath && bestPath.length) {
      const [ax, ay] = bestPath[bestPath.length - 1];
      ctx.fillStyle = "#e8edf4";
      ctx.beginPath(); ctx.arc((ax + 0.5) * cs, (ay + 0.5) * cs, cs * 0.22, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawChart() {
    const { ctx, w, h } = fit(chart);
    ctx.clearRect(0, 0, w, h);
    if (history.length < 2) {
      ctx.strokeStyle = "#1e2735"; ctx.beginPath(); ctx.moveTo(0, h - 1); ctx.lineTo(w, h - 1); ctx.stroke();
      return;
    }
    const max = Math.log(MAX_STEPS + 1), min = Math.log(Math.min(...history) + 1) * 0.9;
    const yOf = (v) => h - 4 - ((Math.log(v + 1) - min) / (max - min || 1)) * (h - 8);
    const n = history.length;
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, "#fb7185"); grad.addColorStop(0.5, "#fbbf24"); grad.addColorStop(1, "#38d6ff");
    ctx.strokeStyle = grad; ctx.lineWidth = 1.5; ctx.lineJoin = "round";
    ctx.beginPath();
    history.forEach((v, i) => { const x = (i / (n - 1)) * w; i ? ctx.lineTo(x, yOf(v)) : ctx.moveTo(x, yOf(v)); });
    ctx.stroke();
  }

  btnTrain.addEventListener("click", train);
  btnPath.addEventListener("click", followPath);
  btnNew.addEventListener("click", reset);
  let rt;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { draw(); drawChart(); }, 120); });

  reset();
})();
