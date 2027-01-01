/* Three small touches: the name forms once from particles, plus a "try it" in the Shadda and Hwayejna cards. */
(() => {
  "use strict";
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- the name: one short entrance, then still ---------- */
  const name = document.querySelector(".side__title .grad");
  if (name && !calm.matches && document.fonts) {
    const title = name.closest(".side__title");
    const canvas = Object.assign(document.createElement("canvas"), { className: "name-dots" });
    canvas.setAttribute("aria-hidden", "true");
    const ctx = canvas.getContext("2d");
    const PAD = 36, COUNT = 2200;
    const stops = [[56, 214, 255], [59, 130, 246], [139, 92, 246]];
    let W = 0, H = 0, busy = false;

    const place = () => {
      const t = title.getBoundingClientRect(), n = name.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = n.width + PAD * 2; H = n.height + PAD * 2;
      canvas.width = W * dpr; canvas.height = H * dpr;
      canvas.style.cssText = `left:${n.left - t.left - PAD}px;top:${n.top - t.top - PAD}px;width:${W}px;height:${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    /* sample points inside a word drawn in the same box as the real text */
    const points = (word, font, fit) => {
      const c = document.createElement("canvas"); c.width = Math.ceil(W); c.height = Math.ceil(H);
      const g = c.getContext("2d", { willReadFrequently: true });
      g.font = font; g.textBaseline = "alphabetic";
      const m = g.measureText(word), w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      const k = fit ? Math.min((W - PAD * 2) / w, (H - PAD * 2.1) / h) : 1;
      g.translate(fit ? W / 2 : PAD, H / 2 - (fit ? 3 : 0)); g.scale(k, k);
      g.fillText(word, fit ? (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2 : 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      const d = g.getImageData(0, 0, c.width, c.height).data, px = [];
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 130) px.push([x, y]);
      return Array.from({ length: COUNT }, () => { const p = px[(Math.random() * px.length) | 0] || [W / 2, H / 2]; return [p[0] + Math.random(), p[1] + Math.random()]; });
    };
    const scatter = (pts) => pts.map(([x, y]) => { const a = Math.random() * 6.283, r = 14 + Math.random() * 34; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
    const lag = Array.from({ length: COUNT }, () => Math.random() * 0.35);
    const paint = (from, to, p, fade) => {
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < COUNT; i++) {
        const q = Math.min(1, Math.max(0, p * 1.35 - lag[i])), e = 1 - Math.pow(1 - q, 3);
        const x = from[i][0] + (to[i][0] - from[i][0]) * e, y = from[i][1] + (to[i][1] - from[i][1]) * e;
        const u = Math.min(1.999, Math.max(0, (x - PAD) / (W - PAD * 2)) * 2), s = stops[u | 0], n = stops[(u | 0) + 1], f = u % 1;
        ctx.fillStyle = `rgba(${s.map((v, j) => Math.round(v + (n[j] - v) * f)).join()},${fade ? 0.15 + 0.75 * e : 0.9})`;
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    };
    const run = (from, to, ms, fade) => new Promise((done) => {
      const t0 = performance.now();
      const step = (t) => { const p = Math.min(1, (t - t0) / ms); paint(from, to, p, fade); if (p < 1) requestAnimationFrame(step); else done(); };
      requestAnimationFrame(step);
    });
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const latin = () => points(name.textContent.trim(), getComputedStyle(name).font);
    const show = (dots) => { name.classList.toggle("is-dots", dots); canvas.classList.toggle("is-on", dots); };

    const intro = async () => {
      busy = true; place();
      const to = latin();
      show(true); await run(scatter(to), to, 1300, true); show(false);
      await wait(400); busy = false;
    };
    /* tap the name: it turns into Arabic for a moment, then back */
    const swap = async () => {
      if (busy || calm.matches) return;
      busy = true; place();
      const a = latin(), b = points("إياد", "800 120px Cairo, sans-serif", true);
      paint(a, a, 1); show(true); await wait(200);
      await run(a, b, 800); await wait(1300); await run(b, a, 800);
      show(false); await wait(300); busy = false;
    };
    title.appendChild(canvas);
    name.classList.add("is-dots");
    const safety = setTimeout(() => name.classList.remove("is-dots"), 4000); /* the name can never stay hidden */
    Promise.race([Promise.all([document.fonts.load('700 80px "Space Grotesk"'), document.fonts.load("800 80px Cairo", "إياد")]), wait(1500)])
      .catch(() => {}).then(() => wait(250)).then(intro).catch(() => show(false)).finally(() => { clearTimeout(safety); });
    name.addEventListener("click", swap);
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
