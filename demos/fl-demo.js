/* Federated learning toy demo.
   ILLUSTRATIVE SIMULATION ONLY: the "accuracy" below comes from a made-up formula,
   not from any experiment. It only shows the intuition that missing and uneven
   modalities across clients hurt the global model. */
(() => {
  "use strict";
  const root = document.getElementById("fl-demo");
  if (!root) return;

  const svg = document.getElementById("fl-svg");
  const list = document.getElementById("fl-clients");
  const accOut = document.getElementById("fl-acc");
  const barEl = document.getElementById("fl-bar");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const NS = "http://www.w3.org/2000/svg";
  const C = 200, R = 148;

  const clients = ["A", "B", "C", "D", "E"].map((id, i) => {
    const ang = (-90 + i * 72) * (Math.PI / 180);
    return { id, name: `Hospital ${id}`, image: true, text: true, x: C + R * Math.cos(ang), y: C + R * Math.sin(ang), t: Math.random() };
  });

  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };

  /* ---------- build SVG ---------- */
  const defs = el("defs", {}, svg);
  const g = el("radialGradient", { id: "srvGrad" }, defs);
  el("stop", { offset: "0%", "stop-color": "#8be9ff" }, g);
  el("stop", { offset: "60%", "stop-color": "#38d6ff" }, g);
  el("stop", { offset: "100%", "stop-color": "#1d4ed8" }, g);

  const linkLayer = el("g", {}, svg);
  const packetLayer = el("g", {}, svg);
  const nodeLayer = el("g", {}, svg);

  clients.forEach((c) => {
    // two slightly offset links: upload (client → server) and broadcast (server → client)
    const dx = C - c.x, dy = C - c.y, len = Math.hypot(dx, dy);
    const ox = (-dy / len) * 4, oy = (dx / len) * 4;
    const sx = c.x + (dx / len) * 34, sy = c.y + (dy / len) * 34; // start at node edge
    const ex = C - (dx / len) * 40, ey = C - (dy / len) * 40;     // stop at server edge
    c.path = { sx, sy, ex, ey, ox, oy };
    c.up = el("line", { class: "fl-link", x1: sx + ox, y1: sy + oy, x2: ex + ox, y2: ey + oy }, linkLayer);
    c.down = el("line", { class: "fl-link fl-link--back", x1: ex - ox, y1: ey - oy, x2: sx - ox, y2: sy - oy }, linkLayer);
    c.packet = el("circle", { class: "fl-packet", r: 3, cx: sx, cy: sy }, packetLayer);
    c.packetBack = el("circle", { class: "fl-packet", r: 2.2, cx: ex, cy: ey, fill: "#7cc4ff" }, packetLayer);

    const node = el("g", { class: "fl-node", transform: `translate(${c.x} ${c.y})` }, nodeLayer);
    el("circle", { class: "ring", r: 30 }, node);
    // image modality icon (a little x-ray frame)
    c.imgIcon = el("g", { class: "mod" }, node);
    el("rect", { x: -17, y: -10, width: 14, height: 16, rx: 2, fill: "#38d6ff" }, c.imgIcon);
    el("path", { d: "M-10 -7 v10 M-14 -4 h8 M-14 0 h8", stroke: "#001620", "stroke-width": 1.2 }, c.imgIcon);
    // text modality icon (report lines)
    c.txtIcon = el("g", { class: "mod" }, node);
    el("rect", { x: 3, y: -10, width: 14, height: 16, rx: 2, fill: "#7cc4ff" }, c.txtIcon);
    el("path", { d: "M6 -6 h8 M6 -2 h8 M6 2 h5", stroke: "#001620", "stroke-width": 1.2 }, c.txtIcon);
    const label = el("text", { y: 20 }, node);
    label.textContent = c.id;
    c.node = node;
  });

  const server = el("g", { class: "fl-server" }, nodeLayer);
  el("circle", { class: "halo", cx: C, cy: C, r: 36, "stroke-width": 1.5 }, server);
  el("circle", { cx: C, cy: C, r: 36 }, server);
  const st = el("text", { x: C, y: C - 2, "text-anchor": "middle", "font-family": "JetBrains Mono, monospace", "font-size": 10, fill: "#001620", "font-weight": 600 }, server);
  st.textContent = "SERVER";
  const st2 = el("text", { x: C, y: C + 11, "text-anchor": "middle", "font-family": "JetBrains Mono, monospace", "font-size": 8, fill: "#001620" }, server);
  st2.textContent = "aggregate";

  /* ---------- client toggles ---------- */
  clients.forEach((c) => {
    const li = document.createElement("li");
    li.className = "fl__client";
    li.innerHTML = `
      <span class="fl__client-name"><i aria-hidden="true"></i>${c.name}</span>
      <span class="fl__toggles">
        <button type="button" class="mod-toggle" data-mod="image" aria-pressed="true" aria-label="${c.name}: image modality">Image</button>
        <button type="button" class="mod-toggle" data-mod="text" aria-pressed="true" aria-label="${c.name}: text modality">Text</button>
      </span>`;
    li.querySelectorAll(".mod-toggle").forEach((b) => {
      b.addEventListener("click", () => { c[b.dataset.mod] = !c[b.dataset.mod]; update(); });
    });
    c.li = li;
    list.appendChild(li);
  });

  root.querySelectorAll("[data-preset]").forEach((b) => {
    b.addEventListener("click", () => {
      const p = b.dataset.preset;
      clients.forEach((c) => {
        if (p === "all") { c.image = true; c.text = true; }
        else if (p === "image") { c.image = true; c.text = false; }
        else {
          const r = Math.random();
          c.image = r > 0.25; c.text = r < 0.25 || Math.random() > 0.5;
          if (Math.random() < 0.12) { c.image = false; c.text = false; }
        }
      });
      update();
    });
  });

  /* ---------- the made-up formula ----------
     each client contributes  q = 0.6·image + 0.4·text
     coverage   = mean(q)                       (how much signal reaches the server)
     mismatch   = std(q)                        (how different clients' inputs are)
     accuracy   = 10 + 80·coverage^0.8 − 30·mismatch   (percent, clamped)          */
  function score() {
    const q = clients.map((c) => 0.6 * +c.image + 0.4 * +c.text);
    const mean = q.reduce((a, b) => a + b, 0) / q.length;
    const std = Math.sqrt(q.reduce((a, b) => a + (b - mean) ** 2, 0) / q.length);
    if (mean === 0) return { acc: 0, q };
    const acc = 10 + 80 * Math.pow(mean, 0.8) - 30 * std;
    return { acc: Math.max(5, Math.min(92, acc)), q };
  }

  function update() {
    const { acc, q } = score();
    clients.forEach((c, i) => {
      const state = c.image && c.text ? "full" : c.image || c.text ? "partial" : "empty";
      c.state = state; c.q = q[i];
      c.node.setAttribute("class", `fl-node is-${state}`);
      c.li.className = `fl__client is-${state}`;
      c.imgIcon.classList.toggle("off", !c.image);
      c.txtIcon.classList.toggle("off", !c.text);
      c.li.querySelector('[data-mod="image"]').setAttribute("aria-pressed", String(c.image));
      c.li.querySelector('[data-mod="text"]').setAttribute("aria-pressed", String(c.text));
      for (const line of [c.up, c.down]) {
        line.classList.toggle("is-off", state === "empty");
        line.classList.toggle("is-weak", state === "partial");
      }
      c.packet.style.display = c.packetBack.style.display = state === "empty" ? "none" : "";
    });
    const active = clients.filter((c) => c.state !== "empty").length;
    accOut.textContent = active ? `${acc.toFixed(1)}%` : "no data";
    barEl.style.width = `${acc}%`;
    barEl.style.backgroundPosition = `${-(100 - acc) * 2}px 0`;
    root.setAttribute("data-active", active);
  }

  /* ---------- packet animation ---------- */
  let raf = 0, running = false, last = 0;
  function frame(ts) {
    const dt = Math.min(50, ts - (last || ts)); last = ts;
    clients.forEach((c) => {
      if (c.state === "empty") return;
      const speed = c.state === "full" ? 0.00055 : 0.0003;
      c.t = (c.t + dt * speed) % 1;
      const { sx, sy, ex, ey, ox, oy } = c.path;
      c.packet.setAttribute("cx", sx + ox + (ex - sx) * c.t);
      c.packet.setAttribute("cy", sy + oy + (ey - sy) * c.t);
      const tb = (c.t + 0.5) % 1;
      c.packetBack.setAttribute("cx", ex - ox + (sx - ex) * tb);
      c.packetBack.setAttribute("cy", ey - oy + (sy - ey) * tb);
    });
    raf = requestAnimationFrame(frame);
  }
  function setRunning(on) {
    on = on && !reduceMotion.matches && !document.hidden;
    if (on === running) return;
    running = on;
    cancelAnimationFrame(raf);
    if (on) { last = 0; raf = requestAnimationFrame(frame); }
  }
  let inView = false;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => { inView = e.isIntersecting; setRunning(inView); }).observe(root);
  }
  document.addEventListener("visibilitychange", () => setRunning(inView));

  // static placement for reduced motion
  clients.forEach((c) => {
    const { sx, sy, ex, ey, ox, oy } = c.path;
    c.packet.setAttribute("cx", sx + ox + (ex - sx) * 0.5);
    c.packet.setAttribute("cy", sy + oy + (ey - sy) * 0.5);
  });
  update();
})();
