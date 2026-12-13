(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const legs = $("legs");
  const scale = () => $("unit").value === "mi" ? 1.609344 : 1;
  const format = n => Number(n.toFixed(4)).toString();
  let itinerary;
  // Store distances and speed in km to avoid rounding drift on unit changes.
  const km = new WeakMap();
  function setKm(input, value) {
    // Convert the limits too, so a valid entry stays valid in miles.
    input.dataset.kmMax ||= input.max;
    input.min = format(0.01 / scale());
    input.max = format(Number(input.dataset.kmMax) / scale());
    km.set(input, value);
    if (Number.isFinite(value)) input.value = format(value / scale());
  }
  function addLeg(name, distance, factor) {
    const row = $("leg").content.firstElementChild.cloneNode(true);
    row.querySelector("input").value = name;
    row.querySelector("input").setAttribute("list","kit-destinations");
    setKm(row.querySelector("input[type=number]"), distance);
    row.querySelector("select").value = factor;
    row.querySelector("button").onclick = () => {
      const next = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      update();
      next.querySelector("input").focus();
    };
    legs.append(row);
    return row;
  }
  function duration(minutes) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return [hours && hours + " h", mins && mins + " min"].filter(Boolean).join(" ") || "0 min";
  }
  function update() {
    toolOutput.announce("");
    document.querySelectorAll(".unit").forEach(el => el.textContent = $("unit").value);
    const rows = [...legs.children];
    const invalid = document.querySelector(".journey-bench input:invalid");
    $("save-route").disabled = $("copy-route").disabled = Boolean(invalid);
    const departure = $("depart").valueAsNumber / 60000;
    $("add").disabled = rows.length >= 20;
    const dayMinutes = Number($("hours").value) * 60;
    const rest = Number($("rest").value);
    let distance = 0;
    let elapsed = 0;
    let arrival, rests;
    itinerary = [];
    rows.forEach((row, i) => {
      const label = "Stop " + (i+1);
      row.querySelector("legend").textContent = label;
      const remove = row.querySelector("button");
      remove.setAttribute("aria-label", "Remove stop " + (i+1));
      remove.disabled = rows.length === 1;
      const note = row.querySelector("p");
      note.textContent = "";
      if (invalid) return;
      const dest = row.querySelector("input").value.trim() || label;
      const length = row.querySelector("input[type=number]");
      const terrain = row.querySelector("select");
      distance += km.get(length);
      elapsed += km.get(length) * 60 / (km.get($("speed")) * Number(terrain.value) * Number($("conditions").value));
      // A leg ending exactly at sunset arrives that day, before any rest.
      const minutes = Math.max(1, Math.round(elapsed));
      const nights = Math.floor((minutes - 1) / dayMinutes);
      rests = rest ? Math.floor(nights / rest) : 0;
      const intoDay = minutes - nights * dayMinutes;
      const clock = departure + intoDay;
      const time = [Math.floor(clock / 60) % 24, clock % 60].map(n => String(n).padStart(2, "0")).join(":");
      const day = nights + rests + 1 + Math.floor(clock / 1440);
      arrival = "Day " + day + " · " + time;
      const journey = duration(intoDay) + " since departure";
      note.textContent = arrival + " · " + journey;
      itinerary.push(dest + " · " + length.value + " " + $("unit").value + " · " + terrain.selectedOptions[0].text + " · " + arrival);
    });
    $("arrival").textContent = invalid ? "Check the route" : arrival;
    $("totals").textContent = invalid ? invalid.closest("label").textContent.trim() + " — " + invalid.validationMessage :
      format(distance / scale()) + " " + $("unit").value + " · " + duration(Math.max(1, Math.round(elapsed))) +
      " moving · " + rests + (rests === 1 ? " rest day" : " rest days");
  }
  $("add").onclick = () => {
    const row = addLeg("", 20 * scale(), "1");
    update();
    row.querySelector("input").focus();
  };
  document.querySelector(".journey-bench").oninput = ({ target }) => {
    if (target === $("unit")) {
      document.querySelectorAll("#speed, .leg input[type=number]").forEach(el => {
        setKm(el, km.get(el));
      });
    } else if (target === $("mode")) {
      if (target.value !== "custom") setKm($("speed"), Number(target.value));
    } else if (km.has(target)) {
      if (target === $("speed")) $("mode").value = "custom";
      km.set(target, target.valueAsNumber * scale());
    }
    update();
  };
  const summary = () => [
    $("totals").textContent,
    $("speed").value + " " + $("unit").value + "/h · " + $("hours").value + " h per day",
    "Leave at " + $("depart").value + " · " + $("conditions").selectedOptions[0].text,
    ...itinerary
  ].join("\n");
  $("copy-route").onclick = () => toolOutput.copy(summary());
  $("save-route").onclick = () => toolOutput.download(new Blob([summary()], {type:"text/plain;charset=utf-8"}), "itinerary.txt");
  setKm($("speed"), 4);
  addLeg("Thornmere", 60, "1.25");
  addLeg("High Pass", 24, "0.5");
  update();
  worldKit.connect("travel", () => {
    if ($("save-route").disabled) throw new Error("Check the route first.");
    return {title:itinerary.at(-1).split(" · ")[0],file:new Blob([summary()],{type:"text/plain"})};
  });
  const destinations = document.createElement("datalist");
  destinations.id = "kit-destinations";
  legs.after(destinations);
  worldKit.names().then(names => {
    for (const name of names) destinations.append(new Option(name,name));
  }).catch(() => {});
})();
