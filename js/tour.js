/* A different map for each studio workspace. The screenshots remain direct
   links when scripting or the native dialog is unavailable. */
(() => {
  const tour = document.querySelector("#uses");
  const entries = [
    "At dawn we left Selathilion with thirteen names on the manifest.",
    "Halfway across the gulf, the cook set a fourteenth place.",
    "At Duinidor, fourteen of us stepped ashore. Nobody asked who I was."
  ];
  for (const panel of tour.querySelectorAll(".tour")) {
    const tools = panel.querySelector(".chart-tools");
    const choices = tools.querySelectorAll(".layers button");
    tools.hidden = false;
    choices.forEach((choice, index) => {
      choice.addEventListener("click", () => {
        if (index === Number(panel.dataset.step)) return;
        panel.dataset.step = index;
        for (const button of choices) button.setAttribute("aria-pressed", String(button === choice));
        const log = panel.querySelector("blockquote");
        if (log) log.textContent = "“" + entries[index] + "”";
        if (panel.id === "use-simulate") trace(index);
      });
    });
  }

  const dialog = document.querySelector("#app-view");
  if (dialog.showModal) {
    for (const link of tour.querySelectorAll(".screen")) {
      link.addEventListener("click", event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const image = dialog.querySelector("img");
        image.alt = link.dataset.alt;
        image.src = dialog.querySelector("a").href = link.href;
        dialog.querySelector("span").textContent = "CartoVox · " + link.closest(".tour").id.slice(4);
        dialog.showModal();
      });
    }
    dialog.querySelector("button").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
      if (event.target === dialog) dialog.close();
    });
  }

  // Trace the wind and ocean velocity grids once per selection. Animate the
  // dashes along those paths only while the panel is visible.
  const map = tour.querySelector(".flow");
  const ctx = map.getContext("2d");
  const stop = tour.querySelector(".stop-flow");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const tools = map.closest(".chart").querySelector(".chart-tools");
  let paused = motion.matches;
  let fields, visible, raf, previous = 0, paths = [];
  tools.hidden = true;
  if (!ctx) return;
  ctx.scale(2, 2);

  function trace(layer) {
    if (!fields) return;
    paths = Array.from({length: 5}, () => new Path2D());
    let seed = 67543;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let n = 0; n < 1700; n++) {
      let x = random() * 600;
      let y = random() * 400;
      const path = paths[n % paths.length];
      path.moveTo(x, y);
      for (let i = 0; i < 34; i++) {
        if (x < 0 || y < 0 || x >= 600 || y >= 400) break;
        const p = (Math.floor(y / 2) * 600 + layer * 300 + Math.floor(x / 2)) * 4;
        const u = (fields[p] - 128) / 100;
        const v = (fields[p + 1] - 128) / 100;
        if (u*u + v*v < .012) break;
        x += u;
        y += v;
        path.lineTo(x, y);
      }
    }
    ctx.strokeStyle = layer ? "#70fffa" : "#fff4c5";
    draw(performance.now());
  }

  function draw(now) {
    ctx.clearRect(0, 0, 600, 400);
    paths.forEach((path, index) => {
      ctx.lineDashOffset = -(now * (.012 + index * .003) % 30);
      ctx.setLineDash([]);
      ctx.lineWidth = .36;
      ctx.globalAlpha = .3;
      ctx.stroke(path);
      ctx.setLineDash([7, 23]);
      ctx.globalAlpha = .85;
      ctx.lineWidth = .7;
      ctx.stroke(path);
    });
  }

  function tick(now) {
    raf = null;
    if (!visible || document.hidden || paused || !fields) return;
    if (now - previous >= 42) {
      previous = now;
      draw(now);
    }
    raf = requestAnimationFrame(tick);
  }

  function sync() {
    stop.title = paused ? "Animate flow" : "Pause flow";
    stop.setAttribute("aria-label", stop.title);
    stop.querySelector("path").setAttribute("d", paused ? "M6 4v16l13-8Z" : "M8 5v14M16 5v14");
    if (!raf) tick(performance.now());
  }

  async function load() {
    const grid = new Image();
    grid.src = map.dataset.field;
    try {
      await grid.decode();
      const temp = document.createElement("canvas");
      temp.width = grid.width;
      temp.height = grid.height;
      const copy = temp.getContext("2d");
      copy.drawImage(grid, 0, 0);
      fields = copy.getImageData(0, 0, grid.width, grid.height).data;
      trace(0);
      tools.hidden = false;
      sync();
    } catch {
      // The original relief and the app screenshot still work offline.
      tools.hidden = true;
    }
  }

  stop.addEventListener("click", () => { paused = !paused; sync(); });
  document.addEventListener("visibilitychange", sync);
  motion.addEventListener("change", () => { paused = motion.matches; sync(); });
  let started = false;
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !started) {
      started = true;
      load();
    }
    sync();
  }).observe(map);
})();
