// The album reads newest first. The flipbook plays the same entries forward.
(() => {
  const film = document.getElementById("flipbook");
  const find = selector => film.querySelector(selector);
  const frames = Array.from(document.querySelectorAll(".lane-entry"), entry => ({
    id: entry.id,
    era: entry.closest(".lane-era").id,
    title: entry.querySelector("h3").lastChild.textContent.trim(),
    date: entry.querySelector("time"),
    caption: entry.querySelector(".lane-head")?.textContent || "",
    map: entry.dataset.frame,
    app: entry.querySelector(".lane-app img")?.getAttribute("src")
  })).reverse();
  if (!frames.length) return;

  // Hold a reading cue across several quick turns. Full release headlines
  // remain in the album and act as the fallback for future releases.
  const cues = {
    "v0.1.0": "Find the snowy ridge near the centre. It runs down the coast like a spine.",
    "v0.1.3": "Trace the blue rivers from that ridge into the plains to its east.",
    "v0.2.0": "Look at the app beside the map. The globe sits below the controls.",
    "v0.3.0": "The planet gains a geological history. The ridge stays put.",
    "v0.6.0": "These coastlines will hold steady for nine releases. Watch the app change.",
    "v0.7.0": "The map takes over the workspace. The globe moves to the upper right.",
    "v0.7.4": "The rivers now stay visible as you move between levels of detail.",
    "v0.8.0": "The last Atlas Studio releases put the map beside your writing.",
    "v0.8.3": "Atlas Studio becomes CartoVox. Look for the same ridge in a paler sea.",
    "v0.9.2": "One last look at the old continents. The next build redraws the world.",
    "v0.9.4": "Same seed, new simulation. A long arm of land now reaches northwest.",
    "v0.9.6": "The narrow middle of the continent connects two very different coasts.",
    "v0.9.8": "Look south of the narrow waist. A lake fills the basin.",
    "v0.9.11": "Rivers cut their valleys. Follow the channels down from the western peaks.",
    "v0.9.13": "Look back at the basin. The lake has almost disappeared.",
    "v0.9.15": "You can now tell the simulation where to raise mountains.",
    "v0.9.16": "A city builder arrives. You can also start with a disc.",
    "v0.9.17": "One last look at the dark interface before the first public release.",
    "v1.0.0": "CartoVox opens to everyone. Dark ink gives way to a paper backdrop.",
    "v1.1": "Explore the caverns below the map or play out an eruption on the surface.",
    "v1.1.2": "The same tools now reach doughnut planets and two-sided discs.",
    "v1.1.4": "Follow the mountains along the northern arm one more time.",
    "v1.1.5": "Now you can follow a continent through millions of years in Deep Time."
  };
  let cue;
  for (const frame of frames) {
    cue = cues[frame.id] || cue;
    frame.cue = cue || frame.caption;
    if (frame.id === "v1.1.5") cue = null;
  }
  const last = frames.length - 1;
  const seek = find("input[type=range]");
  const speed = find("select");
  const play = find(".film-play");
  const previous = find(".film-back");
  const next = find(".film-next");
  const controls = find(".film-controls");
  const chapters = find(".film-chapters");
  const world = find(".film-world");
  const app = find(".film-app");
  const screen = find(".film-screen");
  const swap = find(".film-swap");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const number = n => String(n).padStart(2, "0");
  let index = 0, playing = false, timer, track = "map", revision = 0;
  const cache = new Map();
  const ticks = document.createElement("span");
  ticks.className = "film-ticks";
  ticks.setAttribute("aria-hidden", "true");
  for (const [i, frame] of frames.entries()) {
    const mark = document.createElement("i");
    if (frame.map !== frames[i - 1]?.map) mark.className = "new-map";
    ticks.append(mark);
  }
  seek.before(ticks);

  // Decode only the current spread and its successor. A shared map can
  // stay pinned while the other side of the spread changes.
  function load(src) {
    if (!src) return Promise.resolve(null);
    if (!cache.has(src)) {
      const image = new Image();
      image.src = src;
      cache.set(src, image.decode().then(() => image).catch(() => null));
    }
    return cache.get(src);
  }

  function paint(host, image, alt, animate) {
    const stack = host.querySelector(".film-stack");
    const old = stack.lastElementChild;
    if (!image) {
      stack.textContent = "Capture unavailable";
      return;
    }
    if (old?.src === image.src) {
      old.alt = alt;
      return;
    }
    const page = image.cloneNode();
    page.alt = alt;
    stack.replaceChildren(...(old ? [old, page] : [page]));
    if (old && animate && !motion.matches && page.animate) {
      old.alt = "";
      // Keep the registration fixed so coastline changes are easy to spot.
      const turn = page.animate([
        {clipPath: "inset(0 100% 0 0)", opacity: .65},
        {clipPath: "inset(0 0% 0 0)", opacity: 1}
      ], {duration: 340 / Number(speed.value), easing: "ease-in-out"});
      turn.onfinish = () => old.remove();
    } else old?.remove();
  }

  function schedule() {
    clearTimeout(timer);
    if (!playing) return;
    const frame = frames[index];
    const changed = frame.map !== frames[index - 1]?.map;
    const chapter = frame.era !== frames[index - 1]?.era;
    const hold = chapter || frame.id === "v0.9.4" ? 2500 : changed || cues[frame.id] ? 1600 : 700;
    timer = setTimeout(() => show(index + 1, true), hold / Number(speed.value));
  }

  function setPlaying(on) {
    playing = on;
    const label = on ? "Pause" : index === last ? "Replay" : "Play film";
    play.querySelector("span").textContent = label;
    play.querySelector("path").setAttribute("d", on ? "M4 2h4v16H4zM12 2h4v16h-4z" : "M4 2l13 8-13 8z");
    schedule();
  }

  async function show(position, animate = false) {
    clearTimeout(timer);
    const id = ++revision;
    index = Math.min(last, Math.max(0, position));
    const frame = frames[index];
    const following = frames[index + 1];
    const label = frame.title + " · " + frame.date.textContent;
    seek.value = index + 1;
    seek.setAttribute("aria-valuetext", label);
    find("progress").value = index;
    find(".film-index").textContent = number(index + 1) + " / " + frames.length;
    previous.disabled = index === 0;
    next.disabled = index === last;
    if (!animate || index === last) setPlaying(false);
    const needed = [frame.map, frame.app, following?.map, following?.app];
    for (const src of cache.keys()) if (!needed.includes(src)) cache.delete(src);
    const [mapImage, appImage] = await Promise.all([load(frame.map), load(frame.app)]);
    if (id !== revision) return;

    const mapAlt = frame.title + " world map";
    const appAlt = frame.title + " interface";
    paint(world, mapImage, mapAlt, animate);
    paint(app, appImage, appAlt, animate);
    app.disabled = !appImage;
    if (screen.open) {
      if (!appImage) track = "map";
      swap.disabled = !appImage;
      swap.textContent = track === "map" ? "Show app" : "Show map";
      paint(screen, track === "map" ? mapImage : appImage, track === "map" ? mapAlt : appAlt, animate);
      find(".film-bar span").textContent = label;
    }
    find(".film-copy time").replaceWith(frame.date.cloneNode(true));
    find(".film-copy h2").textContent = frame.title;
    find(".film-copy p").textContent = frame.cue;
    find(".film-copy a").href = "#" + frame.id;
    for (const chapter of chapters.children) {
      if (chapter.dataset.era === frame.era) chapter.setAttribute("aria-current", "step");
      else chapter.removeAttribute("aria-current");
    }
    if (!playing) find(".film-status").textContent = label;
    if (following) {
      load(following.map);
      load(following.app);
    }
    schedule();
  }

  function toggle() {
    if (playing) {
      setPlaying(false);
      find(".film-status").textContent = seek.getAttribute("aria-valuetext");
    } else {
      if (index === last) show(0);
      setPlaying(true);
    }
  }
  play.addEventListener("click", toggle);
  previous.addEventListener("click", () => show(index - 1));
  next.addEventListener("click", () => show(index + 1));
  seek.addEventListener("input", () => show(Number(seek.value) - 1));
  speed.addEventListener("change", schedule);
  for (const button of chapters.children) {
    button.addEventListener("click", () => show(frames.findIndex(f => f.era === button.dataset.era)));
  }

  function enlarge(which) {
    track = which;
    screen.append(controls);
    screen.showModal();
    show(index, playing);
  }
  world.addEventListener("click", () => enlarge("map"));
  app.addEventListener("click", () => enlarge("app"));
  swap.addEventListener("click", () => {
    track = track === "map" ? "app" : "map";
    show(index, playing);
  });
  find(".film-close").addEventListener("click", () => screen.close());
  screen.addEventListener("close", () => {
    chapters.before(controls);
    screen.querySelector(".film-stack").replaceChildren();
  });
  film.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.matches("input,select")) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    show(index + (event.key === "ArrowLeft" ? -1 : 1));
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) setPlaying(false);
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(entries => {
      if (!entries[0].isIntersecting && !screen.open) setPlaying(false);
    }).observe(film);
  }
  film.hidden = false;
  show(0);
})();
