/* Eyad Mahmoudi · portfolio: core interactions */
(() => {
  "use strict";
  document.documentElement.classList.add("js");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

  /* ---------- scroll: progress bar + mobile bar state ---------- */
  const bar = document.getElementById("progress-bar");
  const mbar = document.querySelector(".mbar");
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
      mbar.classList.toggle("is-scrolled", y > 20);
      ticking = false;
    });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- mobile menu ---------- */
  const toggle = document.querySelector(".mbar__toggle");
  const menu = document.getElementById("mbar-menu");
  const setMenu = (open) => { toggle.setAttribute("aria-expanded", String(open)); menu.classList.toggle("is-open", open); };
  toggle.addEventListener("click", () => setMenu(toggle.getAttribute("aria-expanded") !== "true"));
  menu.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && menu.classList.contains("is-open")) { setMenu(false); toggle.focus(); } });

  /* ---------- reveal on scroll (staggered) ---------- */
  const reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !reduceMotion.matches) {
    const show = (entries, io) => {
      let i = 0;
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.style.transitionDelay = `${Math.min(i++, 5) * 80}ms`;
        entry.target.classList.add("is-visible");
        io.unobserve(entry.target);
      });
    };
    const io = new IntersectionObserver(show, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });
    /* on wide screens the left column is pinned: what sits at its bottom never scrolls up into view, so don't wait for it */
    const wide = window.matchMedia("(min-width: 1100px)"), side = [...reveals].filter((el) => el.closest(".side"));
    const showSide = () => { if (wide.matches) side.forEach((el, i) => { el.style.transitionDelay = `${Math.min(i, 5) * 80}ms`; el.classList.add("is-visible"); }); };
    reveals.forEach((el) => io.observe(el));
    requestAnimationFrame(showSide); wide.addEventListener("change", showSide);
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
  }

  /* ---------- active section in navs ---------- */
  const navLinks = [...document.querySelectorAll(".snav a, .mbar__menu a[href^='#']")];
  const setActive = (id) => navLinks.forEach((a) => {
    const on = a.getAttribute("href") === `#${id}`;
    a.classList.toggle("is-active", on);
    if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
  });
  const navTargets = { about: "about", research: "research", experience: "experience", hackathons: "experience", projects: "projects", personal: "projects", news: "news", skills: "news", education: "news", contact: "contact" };
  if ("IntersectionObserver" in window) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) setActive(navTargets[e.target.id] || e.target.id); });
    }, { rootMargin: "-40% 0px -55% 0px" });
    document.querySelectorAll("#stage, main section[id]").forEach((s) => spy.observe(s)); // #stage has no link: back at the top, nothing is highlighted
  }

  /* ---------- typewriter pitch ---------- */
  const typer = document.getElementById("typer-text");
  if (typer && !reduceMotion.matches) {
    const words = ["hospitals with missing data", "real-time cameras", "products people actually use"];
    let w = 0, c = words[0].length, deleting = true;
    const tick = () => {
      const word = words[w];
      if (deleting) {
        c--;
        if (c <= 0) { deleting = false; w = (w + 1) % words.length; }
      } else {
        c++;
        if (c >= words[w].length) { deleting = true; typer.textContent = words[w]; return setTimeout(tick, 2200); }
      }
      typer.textContent = (deleting ? word : words[w]).slice(0, Math.max(0, c));
      setTimeout(tick, deleting ? 28 : 55);
    };
    setTimeout(tick, 2600);
  }

  /* ---------- count-up numbers ---------- */
  const counts = document.querySelectorAll(".count");
  if ("IntersectionObserver" in window && !reduceMotion.matches) {
    const co = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        co.unobserve(e.target);
        const to = +e.target.dataset.to, t0 = performance.now(), dur = 1400;
        const step = (t) => {
          const p = Math.min(1, (t - t0) / dur), eased = 1 - Math.pow(1 - p, 3);
          e.target.textContent = Math.round(to * eased);
          if (p < 1) requestAnimationFrame(step);
        };
        e.target.textContent = "0";
        requestAnimationFrame(step);
      });
    }, { threshold: 0.6 });
    counts.forEach((el) => co.observe(el));
  }

  /* ---------- project filters ---------- */
  const filters = document.querySelectorAll(".filter");
  const projects = document.querySelectorAll("#project-grid .project");
  const empty = document.getElementById("grid-empty");
  filters.forEach((btn) => btn.addEventListener("click", () => {
    const f = btn.dataset.filter;
    filters.forEach((b) => { const on = b === btn; b.classList.toggle("is-active", on); b.setAttribute("aria-pressed", String(on)); });
    let shown = 0;
    projects.forEach((p) => {
      const match = f === "all" || p.dataset.type.split(" ").includes(f);
      const wasHidden = p.classList.contains("is-hidden");
      p.classList.toggle("is-hidden", !match);
      if (match) {
        shown++;
        p.classList.add("is-visible");
        if (wasHidden && !reduceMotion.matches) {
          p.classList.remove("is-entering"); void p.offsetWidth; p.classList.add("is-entering");
        }
      }
    });
    empty.hidden = shown > 0;
  }));

  /* ---------- tilt + glare on cards ---------- */
  if (finePointer.matches) {
    document.querySelectorAll(".tilt").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        if (reduceMotion.matches) return;
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        card.style.setProperty("--ry", `${(x - 0.5) * 8}deg`);
        card.style.setProperty("--rx", `${(0.5 - y) * 8}deg`);
        card.style.setProperty("--gx", `${x * 100}%`);
        card.style.setProperty("--gy", `${y * 100}%`);
      });
      card.addEventListener("pointerleave", () => { card.style.setProperty("--rx", "0deg"); card.style.setProperty("--ry", "0deg"); });
    });
  }

  /* ---------- cursor spotlight ---------- */
  const spot = document.querySelector(".spotlight");
  if (spot && finePointer.matches) {
    let sr = 0;
    window.addEventListener("pointermove", (e) => {
      if (reduceMotion.matches) return;
      cancelAnimationFrame(sr);
      sr = requestAnimationFrame(() => {
        spot.style.setProperty("--mx", `${e.clientX}px`);
        spot.style.setProperty("--my", `${e.clientY}px`);
        spot.classList.add("is-on");
      });
    }, { passive: true });
    document.addEventListener("pointerleave", () => spot.classList.remove("is-on"));
  }

  /* ---------- copy email + toast ---------- */
  const toast = document.querySelector(".toast");
  let tt;
  const showToast = (msg) => { toast.textContent = msg; toast.classList.add("is-on"); clearTimeout(tt); tt = setTimeout(() => toast.classList.remove("is-on"), 1800); };
  document.querySelectorAll("[data-copy]").forEach((btn) => btn.addEventListener("click", async () => {
    const text = btn.dataset.copy;
    try { await navigator.clipboard.writeText(text); }
    catch {
      const ta = Object.assign(document.createElement("textarea"), { value: text });
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch {}
      ta.remove();
    }
    btn.textContent = "copied ✓"; showToast("Email copied to clipboard");
    setTimeout(() => { btn.textContent = "copy"; }, 1800);
  }));

  /* ---------- hero android: three.js, fetched only after the page has loaded ---------- */
  const stage = document.getElementById("stage"), figure = document.getElementById("android");
  if (stage && figure) {
    const root = document.documentElement;
    const still = () => {
      root.classList.remove("fig");
      if (stage.querySelector(".stage__still")) return;
      figure.remove();
      stage.prepend(Object.assign(new Image(), { className: "stage__still", src: "figure/android.webp", alt: "" }));
    };
    const canRun = () => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } };
    const ok = !navigator.connection?.saveData && canRun();
    root.classList.toggle("fig", ok); // makes room for the objects before anything is scrolled
    const load = () => {
      if (!ok) return still();
      import("./figure/android.js?v=2")
        .then((m) => m.mount({ canvas: figure, stage, data: "figure/android.bin?v=2", shapes: "figure/shapes.bin?v=2", reduced: reduceMotion.matches }))
        .then(() => stage.classList.add("is-live"))
        .catch(still);
    };
    const soon = () => ("requestIdleCallback" in window ? requestIdleCallback(load, { timeout: 800 }) : setTimeout(load, 200));
    if (document.readyState === "complete") soon(); else window.addEventListener("load", soon, { once: true });
  }

  /* ---------- background: drifting "federated" constellation ---------- */
  const canvas = document.getElementById("bg-canvas");
  if (canvas && canvas.getContext) {
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, nodes = [], raf = 0;
    const pointer = { x: -9999, y: -9999 };
    const build = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(80, Math.max(26, (w * h) / 20000)));
      nodes = Array.from({ length: count }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.2, vy: (Math.random() - 0.5) * 0.2,
        r: Math.random() * 1.5 + 0.6, hub: Math.random() < 0.08, ph: Math.random() * Math.PI * 2,
      }));
    };
    const draw = (t = 0) => {
      ctx.clearRect(0, 0, w, h);
      const maxD = Math.min(150, w / 6);
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j], d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < maxD) {
            ctx.strokeStyle = `rgba(56, 214, 255, ${(1 - d / maxD) * (a.hub || b.hub ? 0.32 : 0.12)})`;
            ctx.lineWidth = a.hub || b.hub ? 0.9 : 0.6;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
      }
      for (const n of nodes) {
        const near = Math.hypot(n.x - pointer.x, n.y - pointer.y) < 130;
        const tw = 0.5 + 0.5 * Math.sin(t / 900 + n.ph);
        ctx.fillStyle = n.hub ? `rgba(56, 214, 255, ${0.7 + 0.3 * tw})` : near ? "rgba(190, 240, 255, 0.95)" : `rgba(160, 190, 220, ${0.3 + 0.3 * tw})`;
        ctx.beginPath(); ctx.arc(n.x, n.y, n.hub ? n.r + 1.6 : n.r, 0, Math.PI * 2); ctx.fill();
        if (n.hub) { ctx.strokeStyle = `rgba(56, 214, 255, ${0.12 + 0.2 * tw})`; ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 6 + 3 * tw, 0, Math.PI * 2); ctx.stroke(); }
      }
    };
    let odd = false;
    const step = (t) => {
      raf = requestAnimationFrame(step);
      if ((odd = !odd)) return; // the dots drift slowly: every second frame looks the same and costs half
      for (const n of nodes) {
        const dx = n.x - pointer.x, dy = n.y - pointer.y, d = Math.hypot(dx, dy);
        if (d < 130 && d > 0.01) { n.x += (dx / d) * 1.4; n.y += (dy / d) * 1.4; }
        n.x += n.vx * 2; n.y += n.vy * 2;
        if (n.x < -20) n.x = w + 20; else if (n.x > w + 20) n.x = -20;
        if (n.y < -20) n.y = h + 20; else if (n.y > h + 20) n.y = -20;
      }
      draw(t);
    };
    const start = () => {
      cancelAnimationFrame(raf);
      if (reduceMotion.matches || document.hidden) { draw(); return; }
      raf = requestAnimationFrame(step);
    };
    build(); start();
    let rt;
    window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { build(); start(); }, 150); });
    window.addEventListener("pointermove", (e) => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });
    document.addEventListener("pointerleave", () => { pointer.x = pointer.y = -9999; });
    document.addEventListener("visibilitychange", start);
    reduceMotion.addEventListener?.("change", start);
  }
})();
