/* A different map for each studio workspace. The screenshots remain direct
   links when scripting or the native dialog is unavailable. */
(() => {
  const tour = document.querySelector("#uses");
  const original = [
    "At dawn we left Selathilion with thirteen names on the manifest.",
    "Halfway across the gulf, the cook set a fourteenth place.",
    "At Duinidor, fourteen of us stepped ashore. Nobody asked who I was."
  ];
  // The story is authored for the website. Only the port readings come from the replay.
  const branches = [
    {
      chronicle: "The healer took a single vial of seawater. When the ship passed the breakwater, the water inside began to rise.",
      log: ["The healer made us write our names on our wrists in ink.", "At midnight the sea climbed the hull without a wave. My name washed off.", "In Duinidor, the innkeeper greeted every one of us by name. He called me by my brother’s."],
      prompts: ["The healer is missing. Find the vial in the inn.", "A name appears in the steam above the fire. Whose is it?", "Someone below asks for your brother. Do you answer?"]
    },
    {
      chronicle: "The mapmaker boarded with a blank chart. Before the sails filled, a coastline had appeared in the folds.",
      log: ["The mapmaker drew a door where our charts showed open sea.", "At the stroke of noon, the door opened. Our ship passed through.", "The same door stood in a tavern in Duinidor. The mapmaker refused to cross it twice."],
      prompts: ["A wet trail leads from the door. Follow it through the inn.", "The soaked map is drying beside the fire. A cellar appears in the ink.", "The marked door lies under the floorboards. Who opens it?"]
    }
  ];
  const fate = document.querySelector("#fallout");
  const decisions = fate.querySelectorAll(".fate-options button");
  const record = fate.querySelector(".chronicle");
  const printButton = record.querySelector(".print-log");
  const page = document.querySelector("#adventure");
  printButton.hidden = !window.print;
  printButton.onclick = async () => {
    if (!branch) return;
    page.querySelector(".print-reading").textContent = fate.querySelector(".spread-copy .eyebrow").textContent + " · " + fate.querySelector(".fate-reading span").textContent;
    page.querySelector(".print-intro").textContent = fate.querySelector(".fate-question").textContent + " " + branch.chronicle;
    const lists = page.querySelectorAll("ol");
    [branch.log, branch.prompts].forEach((entries, i) => {
      const panel = i ? "#use-play" : "#use-write";
      const labels = tour.querySelectorAll(panel + " .layers button");
      lists[i].replaceChildren(...entries.map((entry, j) => {
        const item = document.createElement("li");
        const label = document.createElement("b");
        label.textContent = labels[j].textContent;
        item.append(label, entry);
        return item;
      }));
    });
    const map = page.querySelector("img");
    map.loading = "eager";
    try {
      await map.decode();
    } catch {
      map.closest(".print-map").hidden = true;
    }
    document.body.classList.add("printing");
    window.print();
  };
  window.addEventListener("afterprint", () => document.body.classList.remove("printing"));
  const log = tour.querySelector("#use-write blockquote");
  const prompt = tour.querySelector("#use-play blockquote");
  let branch;
  function updateStory() {
    const step = log.closest(".tour").dataset.step;
    log.textContent = "“" + (branch ? branch.log : original)[step] + "”";
    prompt.hidden = !branch;
    prompt.textContent = branch ? branch.prompts[prompt.closest(".tour").dataset.step] : "";
  }
  function decide(index) {
    branch = branches[index];
    record.hidden = !branch;
    record.querySelector("blockquote").textContent = branch?.chronicle || "";
    decisions.forEach((button, i) => button.setAttribute("aria-pressed", String(index === i)));
    for (const panel of tour.querySelectorAll("#use-write, #use-play")) {
      panel.querySelector(".layers button").click();
    }
    updateStory();
  }
  decisions.forEach((choice, i) => choice.onclick = () => decide(i));
  document.querySelector(".atlas-view").addEventListener("cataclysmchange", () => decide(-1));

  // Anchor links keep the whole tour available to scrolling and keyboard users.
  const rail = document.querySelector(".workspace-rail");
  const links = [...rail.querySelectorAll("a")];
  const panels = links.map(link => document.querySelector(link.hash));
  let active = -1;
  function trackChapter() {
    const line = rail.getBoundingClientRect().bottom + Math.max(0, (innerHeight - rail.offsetHeight - 77) * .43);
    let current = 0;
    while (current + 1 < panels.length && panels[current + 1].getBoundingClientRect().top <= line) current++;
    if (current === active) return;
    active = current;
    links.forEach((link, i) => {
      if (current === i) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }
  window.addEventListener("scroll", trackChapter, {passive: true});
  window.addEventListener("resize", trackChapter);
  trackChapter();
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("revealed");
      reveal.unobserve(entry.target);
    }
  });
  reveal.observe(rail.querySelector(".workspaces"));
  panels.forEach(panel => reveal.observe(panel));

  // Native lazy loading can fetch several full-screen maps on the first paint.
  // Warm just the approaching chapter, including its alternate view.
  function prepare(panel) {
    for (const template of panel.querySelectorAll(".sheet template")) {
      template.replaceWith(template.content);
    }
  }
  const warm = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      prepare(entry.target);
      warm.unobserve(entry.target);
    }
  }, {rootMargin: "580px 0px"});
  panels.forEach((panel, i) => {
    warm.observe(panel);
    links[i].addEventListener("click", () => prepare(panel));
  });

  for (const panel of panels) {
    const tools = panel.querySelector(".chart-tools");
    const choices = tools.querySelectorAll(".layers button");
    tools.hidden = false;
    choices.forEach((choice, index) => {
      choice.addEventListener("click", () => {
        if (index === Number(panel.dataset.step)) return;
        panel.dataset.step = index;
        for (const button of choices) button.setAttribute("aria-pressed", String(button === choice));
        if (panel.querySelector("blockquote")) updateStory();
        if (panel.id === "use-simulate") trace(index);
      });
    });
  }

  const dialog = document.querySelector("#app-view");
  if (dialog.showModal) {
    for (const link of document.querySelectorAll(".screen, .desk-photo a")) {
      link.addEventListener("click", event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const image = dialog.querySelector("img");
        image.alt = link.dataset.alt;
        image.src = dialog.querySelector("a").href = link.href;
        dialog.querySelector("span").textContent = "CartoVox · " + (link.dataset.name || link.closest(".tour").id.slice(4));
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
