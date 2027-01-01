/* Three small touches: the name is made of dots and alternates between English and Arabic, plus a "try it" in the Shadda and Hwayejna cards. */
(() => {
  "use strict";
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- the name: always drawn in dots, it keeps changing between English and Arabic ---------- */
  const name = document.querySelector(".side__title .grad");
  if (name && !calm.matches && document.fonts) {
    const EVERY = 3500, MORPH = 900; /* ms: from one change to the next, and the change itself */
    const title = name.closest(".side__title");
    const canvas = Object.assign(document.createElement("canvas"), { className: "name-dots" });
    canvas.setAttribute("aria-hidden", "true"); /* the real text stays in the page for screen readers and search */
    const ctx = canvas.getContext("2d");
    const PAD = 36, COUNT = 2200;
    const stops = [[56, 214, 255], [59, 130, 246], [139, 92, 246]];
    const colors = Array.from({ length: 65 }, (_, i) => { const u = Math.min(1.999, i / 32), a = stops[u | 0], b = stops[(u | 0) + 1]; return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * (u % 1))).join()})`; });
    const lag = Array.from({ length: COUNT }, () => Math.random() * 0.35);
    let W = 0, H = 0, base = 0, cap = 0, dot = 1.5, words = [], lang = 0, pos = [], from = [], start = 0, span = MORPH, fading = false, raf = 0, timer = 0, seen = true, ready = false;

    const place = () => {
      const t = title.getBoundingClientRect(), n = name.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = n.width + PAD * 2; H = n.height + PAD * 2; dot = 1.5 * Math.max(1, n.width / 185); /* same texture on big screens */
      const probe = document.createElement("i"); probe.style.cssText = "display:inline-block;width:0;height:0"; name.append(probe); /* where the real text line sits */
      base = probe.getBoundingClientRect().bottom - n.top + PAD; probe.remove();
      canvas.width = W * dpr; canvas.height = H * dpr;
      canvas.style.cssText = `left:${n.left - t.left - PAD}px;top:${n.top - t.top - PAD}px;width:${W}px;height:${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    /* sample points inside a word drawn in the same box as the real text */
    const points = (word, font, fit) => {
      const c = document.createElement("canvas"); c.width = Math.ceil(W); c.height = Math.ceil(H);
      const g = c.getContext("2d", { willReadFrequently: true });
      g.font = font; g.textBaseline = "alphabetic";
      if (fit) { /* Arabic: as tall as the capital E, on the same line, starting where the English name starts */
        const m = g.measureText(word), w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, k = Math.min((W - PAD * 2) / w, cap / m.actualBoundingBoxAscent);
        g.translate(PAD, base); g.scale(k, k); g.fillText(word, m.actualBoundingBoxLeft + 2, 0);
      } else { cap = g.measureText("E").actualBoundingBoxAscent; g.fillText(word, PAD, base); }
      const d = g.getImageData(0, 0, c.width, c.height).data, px = [];
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 130) px.push([x, y]);
      return Array.from({ length: COUNT }, () => { const p = px[(Math.random() * px.length) | 0] || [W / 2, H / 2]; return [p[0] + Math.random(), p[1] + Math.random()]; });
    };
    const scatter = (pts) => pts.map(([x, y]) => { const a = Math.random() * 6.283, r = 14 + Math.random() * 34; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
    const paint = (p) => {
      const to = words[lang];
      ctx.clearRect(0, 0, W, H); ctx.globalAlpha = 0.9;
      for (let i = 0; i < COUNT; i++) {
        const q = Math.min(1, Math.max(0, p * 1.35 - lag[i])), e = 1 - Math.pow(1 - q, 3);
        const x = from[i][0] + (to[i][0] - from[i][0]) * e, y = from[i][1] + (to[i][1] - from[i][1]) * e;
        pos[i] = [x, y];
        if (fading) ctx.globalAlpha = 0.15 + 0.75 * e;
        ctx.fillStyle = colors[Math.min(64, Math.max(0, ((x - PAD) / (W - PAD * 2)) * 64)) | 0];
        ctx.fillRect(x, y, dot, dot);
      }
    };
    /* nothing is drawn between two changes, and the clock stops while the name is off screen or the tab is hidden */
    const arm = () => { clearTimeout(timer); if (ready && seen && !document.hidden) timer = setTimeout(() => change(1 - lang), EVERY - MORPH); };
    const step = (t) => { const p = Math.min(1, Math.max(0, (t - start) / span)); paint(p); if (p < 1) raf = requestAnimationFrame(step); else { raf = 0; fading = false; arm(); } };
    const play = (ms) => { clearTimeout(timer); cancelAnimationFrame(raf); span = ms; start = performance.now(); raf = requestAnimationFrame(step); };
    const change = (next) => { from = pos.slice(); lang = next; fading = false; play(MORPH); }; /* starts from where the dots are, so a click halfway never jumps */
    const sample = () => { place(); words = [points(name.textContent.trim(), getComputedStyle(name).font), points("إياد", "800 120px Cairo, sans-serif", true)]; };
    const redo = () => { if (!ready) return; cancelAnimationFrame(raf); raf = 0; fading = false; sample(); from = words[lang]; paint(1); arm(); };

    const begin = () => {
      sample(); from = scatter(words[0]); fading = true; ready = true;
      canvas.classList.add("is-on"); play(1300);
      const spot = () => `${name.offsetWidth} ${name.offsetLeft} ${name.offsetTop}`;
      let was = spot();
      new ResizeObserver(() => { const now = spot(); if (now !== was) { was = now; redo(); } }).observe(title);
      new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (!raf) arm(); }).observe(title);
      document.addEventListener("visibilitychange", () => { if (!raf) arm(); });
      name.addEventListener("click", () => change(1 - lang));
    };
    title.appendChild(canvas);
    name.classList.add("is-dots");
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const plain = () => { ready = false; canvas.remove(); name.classList.remove("is-dots"); }; /* if anything fails, the normal text shows */
    const fonts = Promise.all([document.fonts.load('700 80px "Space Grotesk"'), document.fonts.load("800 80px Cairo", "إياد")]).catch(() => {});
    let late = false;
    Promise.race([fonts, wait(1500).then(() => { late = true; })]).then(() => wait(250)).then(begin).then(() => late && fonts.then(redo)).catch(plain);
  }

  /* ---------- Shadda: stretch the letter ---------- */
  const hold = document.getElementById("shadda-hold");
  if (hold) {
    const word = document.getElementById("shadda-word"), out = document.getElementById("shadda-value"), wave = document.getElementById("shadda-wave");
    const BARS = 41, mid = BARS / 2, noise = Array.from({ length: BARS }, (_, i) => 0.1 + 0.2 * Math.abs(Math.sin(i * 1.9) * Math.cos(i * 0.7)));
    wave.innerHTML = "<i></i>".repeat(BARS);
    const bars = [...wave.children];
    const update = () => {
      const v = +hold.value, half = 1 + v * 1.35;
      out.value = v;
      word.textContent = v === 1 ? "السّلام" : "ال" + "س".repeat(v) + "لام";
      word.style.fontSize = "";
      if (word.scrollWidth > word.clientWidth) word.style.fontSize = `${parseFloat(getComputedStyle(word).fontSize) * (word.clientWidth / word.scrollWidth) * 0.97}px`;
      bars.forEach((b, i) => {
        const held = Math.abs(i + 0.5 - mid) < half;
        b.classList.toggle("is-held", held);
        b.style.transform = `scaleY(${held ? 0.72 + 0.28 * Math.abs(Math.sin(i * 1.3)) : noise[i]})`;
      });
    };
    hold.addEventListener("input", update);
    window.addEventListener("resize", update);
    document.fonts?.ready.then(update);
    update();
  }

  /* ---------- Hwayejna: pick a size, see what is left ---------- */
  const sizes = document.getElementById("hw-sizes");
  if (sizes) {
    const stock = { S: [1, 0, 1, 0], M: [1, 1, 1, 0], L: [1, 1, 1, 1], XL: [0, 1, 1, 1] };
    const items = [...document.querySelectorAll("#hw-rack li")], note = document.getElementById("hw-note"), buttons = [...sizes.querySelectorAll("button")];
    const pick = (size) => {
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.size === size)));
      items.forEach((li, i) => li.classList.toggle("is-out", !stock[size][i]));
      note.textContent = `Size ${size}: ${stock[size].filter(Boolean).length} of 4 in stock`;
    };
    sizes.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) pick(b.dataset.size); });
    pick("M");
  }

  /* ---------- Flamiste: an order arrives at the cashier ---------- */
  const send = document.getElementById("fl-send");
  if (send) {
    const list = document.getElementById("fl-orders"), note = document.getElementById("fl-note");
    const people = [["Lina", "Delivery", "1 150 DA"], ["Amine", "Takeaway", "950 DA"], ["Sara", "On site", "1 900 DA"], ["Karim", "Takeaway", "800 DA"]];
    let next = 0;
    send.addEventListener("click", () => {
      const [name, mode, total] = people[next++ % people.length], li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.className = "try__order is-new";
      for (const t of [name, mode, total]) { const x = document.createElement("span"); x.textContent = t; b.append(x); }
      b.addEventListener("click", () => {
        if (!b.classList.contains("is-new")) return;
        b.classList.remove("is-new"); b.children[1].textContent = "In 15 min"; note.textContent = `${name}'s order is confirmed.`;
      });
      li.append(b); list.prepend(li); if (list.children.length > 3) list.lastElementChild.remove();
      note.textContent = `It rings. Tap ${name} to confirm.`;
    });
  }
})();
