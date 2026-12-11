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

  let selected = layers[0];
  let pending;
  async function showLayer(button) {
    const season = view.dataset.season;
    const seasonal = season && button.dataset[season];
    const image = new Image();
    pending = image;
    image.src = seasonal || button.dataset.map;
    status.className = "map-status sr-only";
    status.textContent = "Loading " + button.textContent;
    try {
      await image.decode();
    } catch {
      if (pending !== image) return;
      // Never show the last season's terrain under a new ash cloud.
      if (seasonal) {
        image.src = button.dataset.map;
      } else {
        status.className = "map-status";
        status.textContent = "Couldn’t load this layer. Try again.";
        selected = view.querySelector('[data-map][aria-pressed="true"]');
        return;
      }
    }
    if (pending !== image) return;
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
      other.src = button.dataset[season === "winter" ? "summer" : "winter"];
    }
  }
  for (const button of layers) {
    button.addEventListener("click", () => {
      selected = button;
      showLayer(button);
    });
  }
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

  // Keep the selected workspace in view even from the bottom of the hero.
  const tour = document.querySelector("#uses");
  const tabs = tour.querySelector('[role="tablist"]');
  if ("IntersectionObserver" in window) {
    const reveal = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < 0.02) return;
      tabs.classList.add("revealed");
      reveal.disconnect();
    }, { threshold: 0.02 });
    reveal.observe(tabs);
  }
  tabs.addEventListener("click", (event) => {
    if (event.target.closest('[role="tab"]')) tour.scrollIntoView({ block: "start" });
  });
})();
