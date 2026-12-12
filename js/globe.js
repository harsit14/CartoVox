/* Wrap the app’s equirectangular maps around a draggable orthographic globe.
   Cache the latitude and longitude lookup until the canvas or map size changes. */
(() => {
  "use strict";
  const box = document.querySelector(".library .globe");
  if (!box) return;
  const canvas = box.querySelector("canvas");
  const section = box.closest(".library");
  const picks = section.querySelector(".world-picks");
  const toggle = box.querySelector(".turn-toggle");
  if (!canvas || !canvas.getContext) return;

  const TILT = 18 * Math.PI / 180;
  let paused = false;
  const TURN_SECONDS = 150;   // one whole turn
  const FPS = 24;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");

  let tex32 = null, tw = 0, th = 0;
  let size = 0, map = null, frame = null, out32 = null, ctx = null;
  let offset = 0, last = 0, running = false, visible = true, raf = 0;
  let drag = null;

  const setup = () => {
    const css = Math.round(canvas.clientWidth || box.clientWidth);
    if (!css) return false;
    const n = Math.min(900, Math.round(css * Math.min(window.devicePixelRatio || 1, 1.5)));
    if (n === size && map) return true;
    size = n;
    canvas.width = canvas.height = size;
    ctx = canvas.getContext("2d");
    frame = ctx.createImageData(size, size);
    out32 = new Uint32Array(frame.data.buffer);
    // For every pixel inside the disc: where it writes, which texture row,
    // and its longitude as a fraction of a turn.
    const idx = [], row = [], lon = [];
    const ct = Math.cos(TILT), st = Math.sin(TILT);
    for (let j = 0; j < size; j++) {
      const y = 1 - (j + 0.5) / size * 2;
      for (let i = 0; i < size; i++) {
        const x = (i + 0.5) / size * 2 - 1;
        const rr = x * x + y * y;
        if (rr > 1) continue;
        const z = Math.sqrt(1 - rr);
        const y2 = y * ct + z * st;
        const z2 = -y * st + z * ct;
        const lat = Math.asin(Math.max(-1, Math.min(1, y2)));
        const lo = Math.atan2(x, z2) / (2 * Math.PI) + 0.5;
        idx.push(j * size + i);
        row.push(Math.min(th - 1, Math.floor((0.5 - lat / Math.PI) * th)) * tw);
        lon.push(lo);
      }
    }
    map = { idx: Int32Array.from(idx), row: Int32Array.from(row), lon: Float32Array.from(lon) };
    return true;
  };

  const draw = () => {
    if (!map) return;
    const { idx, row, lon } = map;
    const off = ((offset % 1) + 1) % 1;
    for (let k = 0, n = idx.length; k < n; k++) {
      // Longitude wraps with a modulo, so the texture's two edges meet.
      let u = lon[k] + off;
      u -= Math.floor(u);
      out32[idx[k]] = tex32[row[k] + Math.min(tw - 1, (u * tw) | 0)];
    }
    ctx.putImageData(frame, 0, 0);
  };

  const tick = (now) => {
    raf = 0;
    if (!running) return;
    if (!drag && now - last >= 1000 / FPS) {
      const dt = last ? Math.min(0.25, (now - last) / 1000) : 0;
      last = now;
      offset -= dt / TURN_SECONDS;   // eastward, as a planet turns
      draw();
    }
    raf = requestAnimationFrame(tick);
  };
  const play = () => {
    const should = visible && !paused && !still.matches && !document.hidden && map;
    if (should && !running) { running = true; last = 0; raf = requestAnimationFrame(tick); }
    if (!should && running) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
  };

  let request = 0;
  const select = async button => {
    const ticket = ++request;
    const data = button.dataset;
    const img = new Image();
    img.src = data.src;
    try {
      await img.decode();
    } catch {
      if (ticket === request) box.querySelector(".globe-hint").textContent = "Preview unavailable. Try another world.";
      return;
    }
    if (ticket !== request) return;
    if (tw !== img.naturalWidth || th !== img.naturalHeight) size = 0;
    tw = img.naturalWidth; th = img.naturalHeight;
    const scratch = document.createElement("canvas");
    scratch.width = tw; scratch.height = th;
    const sctx = scratch.getContext("2d", { willReadFrequently: true });
    sctx.drawImage(img, 0, 0);
    tex32 = new Uint32Array(sctx.getImageData(0, 0, tw, th).data.buffer);
    box.dataset.planet = data.kind;
    offset = Number(data.start);
    drag = null;
    if (!setup()) return;
    draw();
    box.classList.add("is-live");
    box.querySelector(".mono").textContent = data.world + " · seed " + data.seed;
    box.querySelector(".globe-hint").textContent = "Drag or use ← → to turn.";
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", data.world + " globe. Use left and right arrows to turn.");
    section.querySelector(".library-map").src = img.src;
    section.querySelector(".planet-story").textContent = data.description;
    section.querySelector(".planet-build b").textContent = data.world;
    for (const pick of picks.children) pick.setAttribute("aria-pressed", String(pick === button));
    toggle.hidden = still.matches;
    play();
  };
  for (const button of picks.children) button.addEventListener("click", () => select(button));
  picks.hidden = false;
  select(picks.firstElementChild);
  toggle.onclick = () => {
    paused = !paused;
    toggle.textContent = paused ? "Resume" : "Pause";
    play();
  };
  canvas.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    offset += event.key === "ArrowLeft" ? .04 : -.04;
    draw();
  });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      play();
    }).observe(box);
  }
  document.addEventListener("visibilitychange", play);
  still.addEventListener?.("change", () => { toggle.hidden = still.matches; play(); });
  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (tex32 && setup()) draw(); }, 150);
  });

  // Drag to turn: the reader's own hand, so it works under reduced motion too.
  canvas.addEventListener("pointerdown", (e) => {
    if (!map) return;
    drag = { x: e.clientX, o: offset };
    canvas.setPointerCapture(e.pointerId);
    box.classList.add("is-dragging");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    offset = drag.o - (e.clientX - drag.x) / (box.clientWidth * Math.PI);
    draw();
  });
  const end = () => { drag = null; box.classList.remove("is-dragging"); last = 0; };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
})();
