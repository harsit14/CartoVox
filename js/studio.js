// Each pin is positioned on its original, uncropped 16:10 product screenshot.
(() => {
  const desk = document.querySelector(".desk");
  const tabs = [...desk.querySelectorAll(".desk-switch button")];
  const photo = desk.querySelector(".desk-photo");
  const full = photo.querySelector("a");
  const image = full.querySelector("img");
  const captions = desk.querySelector(".desk-caption");
  const screens = [...document.querySelectorAll(".tour .screen")];
  const points = [
    [
      [21, 13, "Map layers", "Follow rivers, rainfall or royal borders across the same terrain."],
      [46, 59, "Read the land", "Select a place to see its rock, soil, climate and rulers."],
      [87, 28, "Planet", "Check the length of the day and the shape of the orbit."]
    ], [
      [13, 60, "Plates", "Give terrain and political boundaries different treatments."],
      [49, 50, "Illustrated atlas", "Change the lettering, frame and symbols on the plate."],
      [77, 10, "Export", "Save an atlas plate as a vector map or print it as a poster."]
    ], [
      [16, 36, "Settlement", "Start with a town from the world map or build a city from scratch."],
      [53, 51, "City plan", "Follow the river through neighbourhoods and across bridges."],
      [83, 46, "Inspector", "Pick a building to see its details and plan the rooms inside."]
    ], [
      [14, 26, "Chapters", "Organise the manuscript by book, chapter and scene."],
      [50, 47, "Manuscript", "Link a place in your prose to the spot on your map."],
      [84, 61, "Insights", "Check the rhythm of a chapter with the sentence length chart."]
    ], [
      [22, 53, "Fog of war", "Reveal the ship one room at a time as the party explores."],
      [48, 54, "Party", "Move tokens across the deck and track whose turn comes next."],
      [75, 10, "Player window", "Share the scene while keeping your notes out of sight."]
    ]
  ];
  let current = 0, pin = 0;
  const buttons = points[0].map((_, index) => {
    const marker = document.createElement("button");
    marker.type = "button";
    marker.textContent = index + 1;
    marker.onclick = () => selectPin(index);
    photo.append(marker);
    return marker;
  });
  function selectPin(index) {
    pin = index;
    buttons.forEach((marker, i) => marker.setAttribute("aria-pressed", String(pin === i)));
    const [, , title, text] = points[current][index];
    captions.querySelector("b").textContent = title;
    captions.querySelector("span").textContent = text;
  }
  function selectScreen(index) {
    current = index;
    const link = screens[index];
    tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", String(index === i)));
    full.href = link.href;
    full.dataset.name = tabs[index].textContent;
    full.dataset.alt = image.alt = link.dataset.alt;
    if (index || image.src !== link.href) {
      image.removeAttribute("srcset");
      image.src = link.href;
    }
    points[index].forEach(([x, y, label], i) => {
      buttons[i].style.left = x + "%";
      buttons[i].style.top = y + "%";
      buttons[i].setAttribute("aria-label", label);
    });
    selectPin(0);
  }
  tabs.forEach((button, index) => button.onclick = () => selectScreen(index));
  captions.querySelector("button").onclick = () => selectPin((pin + 1) % buttons.length);
  captions.querySelector("button:last-child").onclick = () => full.click();
  desk.querySelector(".desk-switch").hidden = captions.hidden = false;
  selectScreen(0);
})();
