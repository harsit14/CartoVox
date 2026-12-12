/* Interactive previews of the app’s Discover maps on their native shapes.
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

  const TAU = 2 * Math.PI;
  let shape = "", texture;
  const isPlane = () => shape === "flat" || shape === "disc";

  // Rotate the complete sheet in its own plane. Fit its diagonal so every
  // corner stays on screen, even when the narrow edge faces the viewer.
  function drawPlane() {
    const round = shape === "disc";
    const w = round ? .99 : .98 * tw / Math.hypot(tw, th);
    const h = round ? w : w * th / tw;
    const outline = new Path2D();
    if (round) outline.arc(0, 0, .464, 0, TAU);
    else outline.rect(-w / 2, -h / 2, w, h);

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.scale(size, size);
    ctx.translate(.5, .458);
    const edge = ctx.createLinearGradient(-.45, 0, .45, 0);
    edge.addColorStop(0, "#15304a");
    edge.addColorStop(.26, "#68abc3");
    edge.addColorStop(.53, "#265371");
    edge.addColorStop(1, "#051223");
    const layers = [[.086, "#071423"], [.08, "#ccaa67"], [.077, "#11273c"],
      [.064, "#315066"], [.059, "#0b1b2c"], [.044, edge], [.009, "#98d5eb"]];
    for (const [depth, color] of layers) {
      ctx.save();
      ctx.translate(0, depth);
      ctx.scale(1, round ? .68 : .78);
      ctx.rotate(-offset * TAU);
      ctx.fillStyle = color;
      ctx.fill(outline);
      ctx.restore();
    }
    ctx.scale(1, round ? .68 : .78);
    ctx.rotate(-offset * TAU);
    ctx.clip(outline);
    ctx.drawImage(texture, -w / 2, -h / 2, w, h);
    ctx.strokeStyle = "#e3ca8b";
    ctx.lineWidth = .006;
    ctx.stroke(outline);
    ctx.restore();
  }

  // Trace the doughnut once per size. The Discover texture's middle row is
  // the outer equator, and its two horizontal edges meet on the inner shore.
  function torusSurface(x, y) {
    const radius = 2.04; // The Hollow Crown's major radius in tube radii
    const scale = 3.24, sin = .77, cos = Math.sqrt(1 - sin * sin);
    x *= scale;
    y *= scale;
    let depth = scale;
    for (let i = 0; i < 48 && depth > -scale; i++) {
      const front = depth * cos - y * sin;
      const up = depth * sin + y * cos;
      const r = Math.sqrt(x * x + front * front);
      const d = r - radius;
      const step = Math.sqrt(d * d + up * up) - 1;
      if (step < .001) {
        const light = (-.48 * x + .12 * front) * d / r + .87 * up;
        return [.5 + Math.atan2(x, front) / TAU, .5 - Math.atan2(up, d) / TAU,
          .37 + .76 * Math.max(0, light)];
      }
      depth -= step;
    }
  }

  // A Ringworld is a wide band. Only the inward-facing surface carries land.
  // Negative light marks the near side, which is the habitat's outer hull.
  function ringSurface(x, y) {
    if (Math.abs(x) >= .93) return;
    const z = Math.sqrt(.93 * .93 - x * x);
    for (const front of [z, -z]) {
      const v = .5 - (y + front * .49) / .69;
      if (v < 0 || v >= 1) continue;
      // Drag follows the land on the far side, facing the viewer.
      const u = .5 + Math.atan2(x, -front) / TAU;
      if (v < .016 || v > .984) return [u, v, 0];
      const light = .35 + .68 * z - .28 * x;
      return [u, v, front > 0 ? -light : light + .15];
    }
  }

  function habitatLookup(surface) {
    const count = size * size;
    const idx = new Uint32Array(count), lon = new Float32Array(count);
    const row = new Uint32Array(count), shade = new Float32Array(count);
    let n = 0;
    for (let j = 0; j < size; j++) {
      const y = 1 - (j + .5) * 2 / size;
      for (let i = 0; i < size; i++) {
        const hit = surface((i + .5) * 2 / size - 1, y);
        if (!hit) continue;
        idx[n] = j * size + i;
        lon[n] = hit[0];
        row[n] = Math.floor(hit[1] * th) % th * tw;
        shade[n++] = hit[2];
      }
    }
    return { idx: idx.subarray(0, n), lon, row, shade };
  }

  function drawHabitat(off) {
    const { idx, lon, row, shade } = map;
    const pixels = frame.data;
    for (let k = 0; k < idx.length; k++) {
      const position = lon[k] + off;
      const u = position - Math.floor(position);
      const p = idx[k] * 4;
      let light = shade[k];
      if (light > 0) {
        const t = (row[k] + Math.floor(u * tw)) * 4;
        for (let c = 0; c < 3; c++) pixels[p + c] = texture[t + c] * light;
      } else {
        // Brass rails, structural ribs and windows along the exterior.
        const v = row[k] / (tw * th);
        const seam = u * 72 % 1;
        const brass = !light || seam < .045 || (v > .48 && v < .52 && seam < .7);
        light = light ? -light : 1;
        if (seam > .88 || v * 6 % 1 < .09) light *= .48;
        pixels[p] = (brass ? 234 : 39) * light;
        pixels[p + 1] = (brass ? 193 : 66) * light;
        pixels[p + 2] = (brass ? 115 : 84) * light;
      }
      pixels[p + 3] = 255;
    }
    ctx.putImageData(frame, 0, 0);
  }

  const setup = () => {
    const css = Math.round(canvas.clientWidth || box.clientWidth);
    if (!css) return false;
    // Supersample the coastlines at 1x. Cap the lookup tables for large
    // displays, while letting the directly drawn sheets use the full texture.
    const density = Math.max(1.5, Math.min(window.devicePixelRatio || 1, 3));
    const n = Math.min(isPlane() ? 1800 : 1360, Math.round(css * density));
    if (n === size) return true;
    size = n;
    canvas.width = canvas.height = size;
    ctx = canvas.getContext("2d");
    if (isPlane()) {
      ctx.imageSmoothingQuality = "high";
      return true;
    }
    frame = ctx.createImageData(size, size);
    out32 = new Uint32Array(frame.data.buffer);
    if (shape === "torus" || shape === "ringworld") {
      map = habitatLookup(shape === "torus" ? torusSurface : ringSurface);
      return true;
    }
    // For every pixel inside the disc: where it writes, which texture row,
    // and its longitude as a fraction of a turn.
    const count = size * size;
    const idx = new Uint32Array(count), row = new Uint32Array(count);
    const lon = new Float32Array(count);
    let used = 0;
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
        idx[used] = j * size + i;
        row[used] = Math.min(th - 1, Math.floor((0.5 - lat / Math.PI) * th)) * tw;
        lon[used++] = lo;
      }
    }
    map = { idx: idx.subarray(0, used), row, lon };
    return true;
  };

  const draw = () => {
    if (!size) return;
    if (isPlane()) return drawPlane();
    const off = ((offset % 1) + 1) % 1;
    if (map.shade) return drawHabitat(off);
    const { idx, row, lon } = map;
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
    const should = visible && !paused && !still.matches && !document.hidden && size;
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
    const nextShape = ["disc", "flat", "ringworld", "torus"].includes(data.kind) ? data.kind : "";
    if (shape !== nextShape || tw !== img.naturalWidth || th !== img.naturalHeight) {
      size = 0;
      map = null;
    }
    shape = nextShape;
    if (shape) box.dataset.shape = shape;
    else delete box.dataset.shape;
    tw = img.naturalWidth; th = img.naturalHeight;
    if (isPlane()) {
      texture = img;
      tex32 = frame = out32 = null;
    } else {
      const scratch = document.createElement("canvas");
      scratch.width = tw; scratch.height = th;
      const sctx = scratch.getContext("2d", { willReadFrequently: true });
      sctx.drawImage(img, 0, 0);
      texture = sctx.getImageData(0, 0, tw, th).data;
      tex32 = new Uint32Array(texture.buffer);
    }
    box.dataset.planet = data.kind;
    offset = Number(data.start);
    drag = null;
    box.classList.remove("is-dragging");
    if (!setup()) return;
    draw();
    box.classList.add("is-live");
    box.querySelector(".mono").textContent = data.world + " · seed " + data.seed;
    box.querySelector(".globe-hint").textContent = "Drag or use ← → to turn.";
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", data.world + ", " + button.textContent.trim() + ". Use left and right arrows to turn.");
    // Reuse the decoded texture for the backdrop. Reassigning the lazy
    // image's src can schedule another fetch during rapid selections.
    img.className = "library-map";
    img.alt = "";
    section.querySelector(".library-map").replaceWith(img);
    section.querySelector(".planet-story").textContent = data.description;
    const [name, action] = section.querySelectorAll(".planet-build b");
    name.textContent = data.world;
    action.textContent = shape ? "Use this" : "Build this world";
    for (const pick of picks.children) pick.setAttribute("aria-pressed", String(pick === button));
    toggle.hidden = still.matches;
    play();
  };
  for (const button of picks.children) button.addEventListener("click", () => select(button));
  picks.hidden = false;
  // Leave the small poster in place until the visitor approaches the picker.
  const initial = picks.querySelector('[aria-pressed="true"]');
  if ("IntersectionObserver" in window) {
    const preload = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      preload.disconnect();
      if (!request) select(initial);
    }, { rootMargin: "400px 0px" });
    preload.observe(section);
  } else {
    select(initial);
  }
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
    resizeTimer = setTimeout(() => { if (texture && setup()) draw(); }, 150);
  });

  // Drag to turn: the reader's own hand, so it works under reduced motion too.
  canvas.addEventListener("pointerdown", (e) => {
    if (!size) return;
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
