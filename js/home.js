/* A single Orelan map moves into the detail dialog, keeping its selected layer. */
(() => {
  const view = document.querySelector(".atlas-view");
  const home = view.parentElement;
  const dialog = document.querySelector("#atlas");
  const expand = view.querySelector(".enlarge");
  const terrain = view.querySelector("#terrain");
  const layers = view.querySelectorAll("[data-map]");
  const status = view.querySelector(".map-status");
  view.querySelector(".map-tools").hidden = false;

  const compact = matchMedia("(max-width: 600px)");
  let selected = layers[0];
  let pending;
  async function showLayer(button) {
    const season = view.dataset.season;
    const asset = key => button.dataset[compact.matches ? key + "Small" : key];
    const seasonal = season && asset(season);
    const image = new Image();
    pending = image;
    image.src = seasonal || asset("map");
    status.className = "map-status sr-only";
    status.textContent = "Loading " + button.textContent;
    try {
      await image.decode();
    } catch {
      if (pending !== image) return;
      // Never show the last season's terrain under a new ash cloud.
      if (seasonal) {
        image.src = asset("map");
      } else {
        status.className = "map-status";
        status.textContent = "Couldn’t load this layer. Try again.";
        selected = view.querySelector('[data-map][aria-pressed="true"]');
        return;
      }
    }
    if (pending !== image) return;
    terrain.removeAttribute("srcset");
    terrain.src = image.src;
    terrain.alt = seasonal && image.getAttribute("src") === seasonal
      ? button.textContent + " in Orelan’s " + season
      : button.dataset.description;
    status.textContent = terrain.alt;
    for (const layer of layers) layer.setAttribute("aria-pressed", String(button === layer));
    // Warm the matching comparison only after the visitor starts the event.
    if (seasonal) {
      const other = new Image();
      other.fetchPriority = "low";
      other.src = asset(season === "winter" ? "summer" : "winter");
    }
  }
  for (const button of layers) {
    button.addEventListener("click", () => {
      selected = button;
      showLayer(button);
    });
  }
  compact.addEventListener("change", () => showLayer(selected));
  view.addEventListener("seasonchange", () => showLayer(selected));
  expand.addEventListener("click", () => {
    dialog.append(view);
    dialog.showModal();
    view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
  });
  dialog.querySelector("button").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    home.append(view);
    expand.focus({ preventScroll: true });
  });

  for (const file of document.querySelectorAll("#checksums dt")) {
    const hash = file.nextElementSibling.querySelector("code");
    const button = document.createElement("button");
    const label = "Copy SHA-256 for " + file.textContent;
    button.className = "copy";
    button.type = "button";
    button.textContent = "Copy";
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-live", "polite");
    let reset;
    button.addEventListener("click", async () => {
      clearTimeout(reset);
      try {
        await navigator.clipboard.writeText(hash.textContent);
        button.textContent = "Copied";
      } catch {
        const range = document.createRange();
        range.selectNodeContents(hash);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = "Selected";
      }
      button.setAttribute("aria-label", button.textContent);
      reset = setTimeout(() => {
        button.textContent = "Copy";
        button.setAttribute("aria-label", label);
      }, 2000);
    });
    file.append(button);
  }

  // Share the stable page link, never a device-specific installer.
  const handoff = document.querySelector(".handoff");
  const url = handoff.querySelector("a.handoff-url");
  const share = handoff.querySelector("#share-link");
  const copy = handoff.querySelector("#copy-link");
  const statusLine = handoff.querySelector("[role=status]");
  share.hidden = !navigator.share;
  copy.hidden = false;
  url.hidden = true;
  function revealLink() {
    url.hidden = false;
    statusLine.textContent = "Select the link to copy it.";
  }
  share.onclick = async () => {
    try {
      await navigator.share({ title: "CartoVox desktop app", url: url.href });
    } catch (error) {
      if (error.name !== "AbortError") revealLink();
    }
  };
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(url.href);
      statusLine.textContent = "Download link copied.";
    } catch {
      revealLink();
    }
  };

  // Reuse the release checksums printed on this page. No upload or storage.
  const checker = document.querySelector(".file-check");
  const input = checker.querySelector("input");
  const output = checker.querySelector("[role=status]");
  if (window.crypto?.subtle && Blob.prototype.arrayBuffer) checker.hidden = false;
  input.onchange = async () => {
    const file = input.files[0];
    output.textContent = "";
    if (!file) return;
    if (!file.size || file.size > 450 * 1024 * 1024) {
      output.textContent = "This size does not match any installer in this release.";
      return;
    }
    input.disabled = true;
    output.textContent = "Calculating SHA-256…";
    try {
      const bytes = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const digest = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
      const match = [...document.querySelectorAll("#checksums dd code")].find(code => code.textContent === digest);
      output.textContent = match
        ? "Checksum matches " + match.closest("dd").previousElementSibling.firstChild.textContent
        : "No match for this release. Do not open this file. Check the version and download source.";
    } catch {
      output.textContent = "Couldn’t read this file. Compare its SHA-256 manually below.";
    } finally {
      input.disabled = false;
    }
  };
})();

// Keep the artwork and its creator's words on the same slide. Reading,
// keyboard focus and manual navigation take priority over automatic changes.
(() => {
  const section = document.getElementById("featured");
  const controls = section.querySelector(".spotlight-controls");
  const [prev,next,pause] = controls.querySelectorAll("button");
  const stories = section.querySelector(".spotlight-stories");
  const slides = [...stories.children], maps = section.querySelectorAll(".spread-map");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let index = 0, timer, visible = false, paused = motion.matches;
  function schedule() {
    clearTimeout(timer);
    pause.textContent = paused ? "▷" : "Ⅱ";
    pause.setAttribute("aria-label",paused ? "Start rotation" : "Pause rotation");
    stories.setAttribute("aria-live",paused ? "polite" : "off");
    if (!paused && visible && !document.hidden && !section.querySelector(".spread-copy:hover")) {
      timer = setTimeout(() => show(1),10000);
    }
  }
  function show(direction) {
    index = (index+direction+slides.length)%slides.length;
    slides.forEach((slide,i) => {
      slide.inert = i!==index;
      for (const el of [slide,maps[i]]) el.setAttribute("aria-hidden",String(i!==index));
    });
    controls.querySelector("span").textContent = "0"+(index+1)+" / 0"+slides.length;
    schedule();
  }
  prev.onclick = () => { paused = true; show(-1); };
  next.onclick = () => { paused = true; show(1); };
  pause.onclick = () => { paused = !paused; schedule(); };
  section.addEventListener("focusin",e => {
    if (e.target!==pause) { paused = true; schedule(); }
  });
  const copy = section.querySelector(".spread-copy");
  copy.addEventListener("mouseenter",() => clearTimeout(timer));
  copy.addEventListener("mouseleave",schedule);
  motion.addEventListener("change",() => { paused = motion.matches; schedule(); });
  document.addEventListener("visibilitychange",schedule);
  new IntersectionObserver(([entry]) => { visible = entry.intersectionRatio>=.3; schedule(); },
    {threshold:.3}).observe(section);
  controls.hidden = false;
  schedule();
})();
