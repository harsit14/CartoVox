/* Replay CartoVox Cataclysm Lab fields on Orelan. Fire, sky trails, fault
   lines and wave crests illustrate the events. Port readings use native cells. */
(() => {
  const find = selector => document.querySelector(selector);
  const hero = find(".horizon");
  const view = find(".atlas-view");
  const reading = find("#port-reading");
  const ash = find("#ash");
  const cloud = ash.getContext("2d");
  const fire = find("#fire").getContext("2d");
  if (!cloud || !fire) return;

  const vent = find(".vent");
  const action = find(".ignite");
  const volcanoIcon = action.querySelector("path").getAttribute("d");
  const play = find("#play");
  const time = find("#time");
  const status = find("#event-status");
  const intro = find(".pitch").textContent;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const tau = 2 * Math.PI;
  const { sin, cos, random } = Math;
  const choices = find(".disasters");
  const buttons = [...choices.querySelectorAll("button")];
  const measurement = find("#measurement");
  const ashLabel = [...measurement.childNodes];
  let fields, port, events, facts;
  let event = null, season = null, playing, visible = true, clock = 0, position = 0;
  let previous, request, waiting = false;

  function halo(ctx, x, y, radius, colors) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    colors.forEach((color, i) => light.addColorStop(i / (colors.length - 1), color));
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  // Cache the branching veins in the mountain. All lengths in map units.
  const rock = document.createElement("canvas");
  rock.width = rock.height = 900;
  const stone = rock.getContext("2d");
  stone.setTransform(3, 0, 0, 3, 450, 450);
  fire.setTransform(3, 0, 0, 3, 450, 450);
  halo(stone, 0, 0, 92, ["#1a0908", "#221416f0", "#2e141582", "#25181700"]);
  const faults = new Path2D();
  function crack(x, y, angle, length) {
    faults.moveTo(x, y);
    for (let step = 0; step < length; step++) {
      const a = angle + (random() - .5) * 2.95;
      const size = .5 + random() * 1.65;
      x += cos(a) * size;
      y += sin(a) * size;
      angle += (random() - .5) * .7;
      faults.lineTo(x, y);
      if (step > 3 && random() < .07 && length > 16) {
        crack(x, y, angle + (random() < .5 ? -1 : 1), 5 + random() * 10);
        faults.moveTo(x, y);
      }
    }
  }
  for (let n = 0; n < 31; n++) crack(0, 0, tau * n / 31, 9 + random() * 47);
  stone.lineJoin = "round";
  for (const [width, color] of [[6,"#31070040"], [3,"#b72c0c55"], [1.4,"#ff4d1490"], [.46,"#ffcb65"]]) {
    stone.strokeStyle = color;
    stone.lineWidth = width;
    stone.stroke(faults);
  }
  halo(stone, 0, 0, 48, ["#fff9bd", "#ff5b07ee", "#ff430070", "#ff36001f", "#ff5c0000"]);
  const sparks = Array.from({ length: 470 }, () => ({
    a: random() * tau, t: random(), speed: random() * .35 + .18,
    length: 21 + random() ** 2 * 110, size: .3 + random() ** 3 * 1.2
  }));

  function drawFire(fire,position,clock) {
    const burst = season ? Math.max(0, 1 - position / 36) : 0;
    const power = season ? .32 + .68 * burst : 1;
    fire.clearRect(-150, -150, 300, 300);
    fire.globalAlpha = power;
    fire.drawImage(rock, -150, -150, 300, 300);
    fire.globalCompositeOperation = "lighter";
    const pulse = 1 + .09 * sin(clock * 3) + .05 * cos(clock * 7);
    halo(fire, 0, 0, (18 + 57 * burst) * pulse, ["#fff", "#ffd453", "#ff4500a0", "#ff580000"]);
    halo(fire, 0, 0, 85 * pulse, ["#ff5100a0", "#ff410032", "#ff350000"]);
    for (let i = 0; i < 180 + burst * 290; i++) {
      const spark = sparks[i];
      const t = (spark.t + clock * spark.speed) % 1;
      const r = (8 + spark.length * t) * (burst ? 1 : .8);
      const x = cos(spark.a) * r + 4 * sin(spark.a * 6 + t * 7);
      const y = sin(spark.a) * r - 22 * t * t;
      fire.globalAlpha = power * (1 - t * t);
      fire.fillStyle = i % 3 ? "#ff892e" : "#ffea87";
      fire.fillRect(x, y, spark.size, spark.size * 1.5);
    }
    if (burst) {
      fire.beginPath();
      fire.arc(0, 0, 135 * (1 - burst ** 2), 0, tau);
      fire.globalAlpha = burst * .8;
      fire.lineWidth = .5 + 2 * burst ** 5;
      fire.strokeStyle = "#ffdc8b";
      fire.stroke();
    }
    fire.globalCompositeOperation = "source-over";
    fire.globalAlpha = 1;
  }

  // Decode the 24 density grids once. Warp the sampling by a few pixels
  // with multi-scale noise to soften the edges of the 3-unit solve cells.
  const frame = cloud.createImageData(600, 400);
  const grain = new Float32Array(600 * 400);
  function texture() {
    for (const size of [32, 16, 8, 4, 2, 1]) {
      const stride = Math.ceil(600 / size) + 1;
      const noise = Float32Array.from({length: stride * (Math.ceil(400 / size) + 1)}, () => random() - .5);
      for (let y = 0; y < 400; y++) {
        const fy = y % size / size;
        for (let x = 0; x < 600; x++) {
          const fx = x % size / size;
          const j = Math.floor(y / size) * stride + Math.floor(x / size);
          grain[y * 600 + x] += ((1 - fy) * (noise[j] * (1 - fx) + noise[j + 1] * fx)
            + fy * (noise[j + stride] * (1 - fx) + noise[j + stride + 1] * fx)) * size ** .3;
        }
      }
    }
  }

  function drawAsh(cloud,position) {
    const sample = position / 240 * 23;
    const index = Math.min(22, Math.floor(sample));
    const mix = sample - index;
    if (cloud.canvas === ash) {
      const local = port[season];
      const depth = Math.round(local.depth[index] * (1 - mix) + local.depth[index + 1] * mix);
      const report = local.temperature + "°C · " + (depth ? depth + " mm ash" : "No ash");
      if (report !== reading.textContent) reading.textContent = report;
      const total = Math.round(position);
      const label = Math.floor(total / 24) + "d " + total % 24 + "h";
      find("#day").textContent = label;
      find("#depth").textContent = depth + " mm";
      time.value = total;
      time.setAttribute("aria-valuetext", label + ", " + local.temperature + "°C and " + depth + " millimetres of ash at Selathilion");
    }
    const stride = 200 * 134 * 4;
    const start = (index + (season === "summer" ? 24 : 0)) * stride;
    const pixels = frame.data;
    for (let y = 0; y < 400; y++) {
      for (let x = 0; x < 600; x++) {
        const i = y * 600 + x;
        const n = grain[i];
        const row = Math.min(133, Math.max(0, Math.floor((y + n * 2) / 3)));
        const col = Math.min(199, Math.max(0, Math.floor((x + grain[(i + 1521) % grain.length] * 2) / 3)));
        const j = start + (row * 200 + col) * 4;
        const air = fields[j] * (1 - mix) + fields[j + stride] * mix;
        const dust = fields[j + 1] * (1 - mix) + fields[j + stride + 1] * mix;
        const opacity = Math.min(1, air / 110 + dust / 180);
        const light = 57 + n * 26 + air * .5;
        const heat = Math.min(1, (air + dust) / 300);
        pixels[i * 4] = light + 24 * heat;
        pixels[i * 4 + 1] = light + 5 + 6 * heat;
        pixels[i * 4 + 2] = light + 15 - 24 * heat;
        pixels[i * 4 + 3] = opacity * (228 + 20 * n);
      }
    }
    cloud.putImageData(frame, 0, 0);
  }

  // A separate channel for each front. Zero means the event never reached
  // this map cell. The field controls arrival, not the decorative particles.
  function drawFront(cloud,progress) {
    const impact = event === "impact";
    const quake = event === "quake";
    const channel = impact ? 0 : quake ? 1 : 2;
    const pixels = frame.data;
    pixels.fill(0);
    const now = progress * 254;
    for (let i = 0; i < grain.length; i++) {
      const j = i * 4;
      const value = events[j + channel];
      if (!value || now < value - 1 || !progress) continue;
      const age = now - value + 1;
      const n = grain[i];
      if (impact) {
        // The deposit thins with distance. Leave a hot inner rim and a
        // diminishing band of incandescent debris at the leading edge.
        const heat = Math.max(0, 1 - age / 15) ** 2;
        const core = Math.max(0, 1 - value / 93);
        pixels[j] = 88 + n * 28 + 173 * heat + 85 * core;
        pixels[j+1] = 55 + n * 25 + 124 * heat;
        pixels[j+2] = 52 + n * 22 + 39 * heat;
        pixels[j+3] = Math.max(0, 215 - value * 1.08) * (1 + n * .12 + heat);
      } else {
        const foam = quake ? Math.max(0, 1 - age / 14) : Math.max(0, 1 - age / 11);
        const wave = quake ? 25 * cos(age * .24) - 25 : -Math.min(68, age * .42);
        pixels[j] = 12 + 210 * foam + n * 6;
        pixels[j+1] = (quake ? 153 : 173) + wave + 95 * foam + n * 11;
        pixels[j+2] = 211 + wave * .7 + 64 * foam + n * 12;
        pixels[j+3] = (quake ? 134 : 226) + foam * 119;
      }
    }
    cloud.putImageData(frame, 0, 0);
  }

  // Cache a shaded bowl with a fractured rim and radial debris. Its footprint
  // is enlarged for legibility, like the volcano symbol on this map.
  let crater;
  function craterArt() {
    if (crater) return crater;
    crater = document.createElement("canvas");
    crater.width = crater.height = 432;
    const ctx = crater.getContext("2d");
    const art = ctx.createImageData(432,432);
    const heights = new Float32Array(432*432);
    const rays = new Float32Array(512);
    for (let i=0; i<512; i++) rays[i] = random() ** 4;
    for (let y=0; y<432; y++) {
      for (let x=0; x<432; x++) {
        const i = y*432+x;
        const dx = x-216, dy = y-216;
        const a = Math.atan2(dy,dx);
        const noise = grain[i] * .06 + grain[(y>>2)*600+(x>>2)] * .12;
        const r = Math.hypot(dx,dy)/60 * (1 + .046*sin(5*a) + .04*cos(9*a) + noise*.35);
        const ray = rays[Math.floor(512*(1+a/tau) + noise*6) % 512];
        const ridge = Math.exp(-Math.abs(r-1)*5);
        const rock = (noise + (random()-.5)*.07 + ray*.14) * Math.min(1,r);
        const height = ridge*.85 + rock - Math.max(0,1-r*r)*.73 + .34*Math.exp(-r*r*18);
        heights[i] = height;
        const light = i>432 ? Math.tanh((height*2-heights[i-1]-heights[i-432])*6) : 0;
        const hot = ridge * (1+noise*3) + Math.exp(-r*r*6)*.61;
        const tone = 53 + 39*light + rock*94;
        art.data[4*i] = tone + 183*hot;
        art.data[4*i+1] = tone*.67 + 78*hot*hot;
        art.data[4*i+2] = tone*.58 + 27*hot*hot;
        art.data[4*i+3] = 255*Math.min(1,Math.max(0,(2.2+ray+noise-r)/1.15));
      }
    }
    ctx.putImageData(art,0,0);
    return crater;
  }

  function drawImpact(fire,t) {
    if (t < 0) {
      // Approach along the diagonal before the simulation clock starts.
      fire.save();
      fire.translate(-t * 136, t * 138);
      fire.rotate(-.79);
      fire.globalCompositeOperation = "lighter";
      const tail = fire.createLinearGradient(0, 0, 140, 0);
      tail.addColorStop(0, "#fffbc4");
      tail.addColorStop(.2, "#ff772bcd");
      tail.addColorStop(1, "#ff540000");
      fire.fillStyle = tail;
      for (const s of sparks.slice(0,90)) {
        fire.globalAlpha = s.size * .54;
        fire.beginPath();
        fire.moveTo(0, -5);
        fire.lineTo(43 + s.length, 15 * sin(s.a));
        fire.lineTo(0, 5);
        fire.fill();
      }
      fire.globalAlpha = 1;
      halo(fire,0,0,42,["#fff", "#ffd263", "#ff39004f", "#ff3c0000"]);
      fire.restore();
      return;
    }
    const burst = Math.max(0,1-t*5);
    halo(fire,0,0,94,["#1c0e0c", "#381514df", "#431d1755", "#1b0d0900"]);
    fire.save();
    fire.drawImage(craterArt(),-72,-72,144,144);
    fire.globalCompositeOperation = "lighter";
    for (const s of sparks) {
      const u = Math.min(1, t * (4 + s.speed * 10));
      const r = 14 + u * s.length;
      fire.globalAlpha = (.18 + .82 * (1-u)) * s.t;
      fire.fillStyle = s.size > .8 ? "#fff6b1" : "#ff7632";
      fire.fillRect(cos(s.a)*r,sin(s.a)*r-27*u*(1-u),s.size,s.size);
    }
    if (burst) {
      fire.globalAlpha = burst;
      halo(fire,0,0,122,["#fff","#fff5bf","#ff6a17cf","#ff6a1700"]);
      fire.beginPath();
      fire.arc(0,0,145*(1-burst),0,tau);
      fire.lineWidth = 1 + burst * 5;
      fire.strokeStyle = "#ffe6bb";
      fire.stroke();
    }
    fire.restore();
  }

  function drawQuake(fire,t) {
    fire.save();
    fire.translate(78,69); // Gulf epicentre (438,242) on the Orelan crop.
    halo(fire,0,0,52,["#abebffc9","#42b6fd63","#0764b000"]);
    // Seismic pulses, distinct from the simulated wave in the water.
    for (let i = 0; i < 5; i++) {
      const u = t * 2.1 - i * .17;
      if (u <= 0 || u >= 1) continue;
      fire.beginPath();
      fire.arc(0,0,u*79,0,tau);
      fire.lineWidth = 2-u*1.6;
      fire.strokeStyle = "#d6ffff";
      fire.globalAlpha = 1-u;
      fire.stroke();
    }
    fire.globalAlpha = 1;
    fire.rotate((facts.quake.strike-90)*tau/360);
    const fault = new Path2D("M-32 2l8-3 3 2 5-3 4 2 4-4 4 6 5-4 4 3 7-3 4 3 4-2 9 1M-12 0l-4 6-7 2M12-2l6-7 5-2");
    fire.lineJoin = "round";
    for (const [width, color] of [[8,"#07192771"],[4,"#081421"],[1.5,"#ffe4a0"]]) {
      fire.strokeStyle = color;
      fire.lineWidth = width;
      fire.stroke(fault);
    }
    halo(fire,0,0,12,["#fff","#ffe08a","#ffab2b00"]);
    fire.strokeStyle = "#ffeaac";
    fire.lineWidth = .65;
    for (const radius of [15,19]) {
      fire.beginPath();
      fire.arc(0,0,radius,0,tau);
      fire.stroke();
    }
    fire.restore();
  }

  const scenarios = {
    impact: {
      label: "Asteroid", title: ["The sky", "fell first."], unit: "Seconds since impact",
      pitch: "An asteroid hits the Silverpeaks. When will the debris reach the port?",
      outcome: "A stone from the sky splits open on the quay. Inside is a chart of the gulf, dated tomorrow."
    },
    quake: {
      label: "Earthquake", title: ["The gulf", "draws back."], unit: "Minutes since earthquake",
      pitch: "A magnitude 9.5 quake splits the seabed. Follow the wave to Selathilion.",
      outcome: "The wave leaves a ship on the rooftops. Its crew swear they sailed from a city beneath the gulf."
    },
    flood: {
      label: "Rising sea", title: ["The sea", "takes over."], unit: "Sea level rise in metres",
      pitch: "Raise the sea one metre at a time. Which peaks become islands?",
      outcome: "The harbour lies below the waves. At dusk, lights still come on in every submerged window."
    }
  };

  function stamp(value, unit) {
    if (unit === "flood") return "+" + value + " m";
    const parts = unit === "impact" ? ["m", "s"] : ["h", "m"];
    return Math.floor(value / 60) + parts[0] + " " + value % 60 + parts[1];
  }

  function paint(cloud,fire,position,clock) {
    if (season) {
      drawAsh(cloud,position);
      drawFire(fire,position,clock);
    } else {
      const progress = position / facts[event].end;
      fire.clearRect(-150,-150,300,300);
      drawFront(cloud,progress);
      if (event === "impact") drawImpact(fire,position < 0 ? position/180 : progress);
      if (event === "quake") drawQuake(fire,progress);
    }
  }

  function draw() {
    if (!event) return drawFire(fire,position,clock);
    paint(cloud,fire,position,clock);
    if (season) return;
    const data = facts[event];
    const value = Math.max(0, Math.round(position));
    const reached = value >= data.arrival;
    const label = stamp(value, event);
    let report, detail;
    if (event === "impact") {
      report = reached ? data.depth + " cm debris" : "Sky clear";
      detail = position < 0 ? "Asteroid inbound" : "Crater · " + data.crater + " km";
    } else if (event === "quake") {
      report = reached ? data.runup + " m run-up" : "Wave approaching";
      detail = reached ? "Wave at the port" : "Wave in " + stamp(data.arrival-value,event);
    } else {
      report = reached ? "Submerged" : "Above water";
      detail = data.lost[value] + "% of land submerged";
    }
    reading.textContent = report;
    find("#day").textContent = label;
    measurement.textContent = detail;
    time.value = value;
    time.setAttribute("aria-valuetext", label + ", " + detail + ". Selathilion: " + report);
  }

  function playback(run) {
    playing = run;
    const label = run ? "Pause" : position === Number(time.max) ? "Replay" : "Play";
    play.title = label + " " + (scenarios[event]?.label.toLowerCase() || "eruption");
    play.setAttribute("aria-label", play.title);
    play.querySelector("path").setAttribute("d", run ? "M8 5v14M16 5v14" : "M6 4v16l13-8Z");
    if (run) previous = performance.now();
    schedule();
  }

  function schedule() {
    const idle = !motion.matches && !event && clock < 5 && !vent.hidden;
    if (visible && !document.hidden && !find("#atlas").open && !request && (playing || idle)) {
      request = requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    request = null;
    const elapsed = Math.min(.1, (now - previous) / 1000 || 0);
    if (!previous || elapsed >= 1 / 30) {
      previous = now;
      clock += elapsed;
      if (playing) {
        const end = Number(time.max);
        position = Math.min(end, position + elapsed * end / 8);
        draw();
        if (position === end) {
          playback(false);
          status.textContent = time.getAttribute("aria-valuetext");
        }
      } else if (!event && !vent.hidden) drawFire(fire,position,clock);
    }
    schedule();
  }

  function story(scenario) {
    const fallout = find("#fallout");
    fallout.hidden = !event;
    if (!event) return;
    const summer = season === "summer";
    let result, question, when;
    if (scenario) {
      const data = facts[event];
      when = stamp(data.end, event);
      result = event === "impact" ? data.depth + " cm of debris"
        : event === "quake" ? data.runup + " m run-up" : "Port submerged";
      result = scenario.label + " · " + result;
      question = scenario.outcome;
      delete fallout.dataset.season;
    } else {
      fallout.dataset.season = season;
      when = "Day 10";
      result = (summer ? "Summer" : "Winter") + " · " + Math.round(port[season].depth.at(-1)) + " mm of ash";
      question = summer
        ? "The docks are clear. A beacon burns across the gulf where no island should be."
        : "Ash buries the quay. Across the gulf, a distress bell rings from a vanished island.";
    }
    fallout.querySelector(".spread-copy .eyebrow").textContent = "Selathilion · " + when;
    fallout.querySelector(".fate-reading span").textContent = result;
    fallout.querySelector(".fate-question").textContent = question + " The last ship has room for one passenger. Who boards?";
  }

  const startPosition = () => event === "impact" ? -180 : 0;
  function scene(next, nextSeason = null, challenged = false) {
    waiting = false;
    const comparing = !!season && !!nextSeason;
    const oldSeason = season;
    season = nextSeason;
    event = next;
    const scenario = scenarios[event];
    const summer = season === "summer";
    const running = !!event;
    time.max = scenario ? facts[event].end : 240;
    time.setAttribute("aria-label", scenario?.unit || "Hours since eruption");
    const reset = find("#reset");
    reset.title = "Reset " + (scenario?.label.toLowerCase() || "volcano");
    reset.setAttribute("aria-label",reset.title);
    if (!comparing) {
      clock = 0;
      position = running && motion.matches ? Number(time.max) : startPosition();
    }
    if (season) view.dataset.season = season;
    else delete view.dataset.season;
    if (season !== oldSeason) view.dispatchEvent(new Event("seasonchange"));
    if (running) {
      hero.dataset.event = view.dataset.event = event;
    } else {
      delete hero.dataset.event;
      delete view.dataset.event;
    }
    view.dispatchEvent(new Event("cataclysmchange"));
    hero.classList.toggle("running",running);
    vent.hidden = running || action.hidden;
    find("#timeline").hidden = !running;
    find(".systems").hidden = running;
    find("#aftermath").hidden = !running;
    find(".replay-actions").hidden = !running;
    if (typeof setupReplay!=="function") {
      for (const button of document.querySelectorAll("[data-share-replay]")) button.hidden = true;
    }
    find("#aftermath").textContent = running && challenged ? "Your challenge · Choose a passenger ↓" : "Decide the fate of the port ↓";
    find(".fate-note").textContent = challenged
      ? "Your friend has left this choice to you. Read your ship’s log or pass the challenge on."
      : defaultNote;
    if (running) incoming = null;
    find(".scroll-cue").href = running ? "#fallout" : "#studio";
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.event === event));
    story(scenario);
    find("#chapter").textContent = running ? "Cataclysm Lab · " + (season || scenario.label) : "Free worldbuilding studio";
    const title = scenario?.title || (!season ? ["Build a world.", "Then break it."]
      : summer ? ["The port", "is spared."] : ["The day it", "rained ash."]);
    find("#intro-title span").textContent = title[0];
    find("#intro-title em").textContent = title[1];
    find(".pitch").textContent = scenario?.pitch || (!season ? intro : summer
      ? "Summer winds push the ash west. None settles on the docks of Selathilion."
      : "Winter winds carry ash to Selathilion. Would the port be safe in summer?");
    action.querySelector("span").textContent = !season ? "Wake the volcano" : summer ? "See winter" : "See summer";
    action.querySelector("path").setAttribute("d", !season ? volcanoIcon : summer
      ? "M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4M17 5l-1 4 4 1M4 14l4 1-1 4M17 19l-1-4 4-1"
      : "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2");
    if (season) measurement.replaceChildren(...ashLabel);
    if (!running) {
      reading.textContent = "";
      cloud.clearRect(0,0,600,400);
    }
    if (running || !vent.hidden) draw();
    else fire.clearRect(-150,-150,300,300);
    playback(comparing ? playing : running && !motion.matches);
    if (running) status.textContent = find(".pitch").textContent + " " + time.getAttribute("aria-valuetext");
  }

  function activate() {
    if (!fields) {
      waiting = true;
      action.querySelector("span").textContent = "Loading eruption…";
      status.textContent = "Loading the Cataclysm Lab replay.";
      return;
    }
    scene("eruption", season === "winter" ? "summer" : "winter");
    action.focus({preventScroll:true});
  }
  action.addEventListener("click", activate);
  vent.addEventListener("click", activate);
  for (const button of buttons) button.onclick = () => scene(button.dataset.event);
  find("#reset").onclick = () => {
    const trigger = buttons.find(b => b.dataset.event === event) || action;
    scene(null);
    status.textContent = "Map reset.";
    trigger.focus({preventScroll:true});
  };
  time.oninput = () => {
    position = Number(time.value);
    playback(false);
    draw();
  };
  play.onclick = () => {
    if (position === Number(time.max)) {
      position = startPosition();
      draw();
    }
    playback(!playing);
  };

  document.addEventListener("visibilitychange", schedule);
  find("#atlas").addEventListener("close", schedule);
  motion.addEventListener("change", () => {
    if (motion.matches) playback(false);
    schedule();
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }).observe(hero);

  async function load(textureURL, dataURL) {
    const sheet = new Image();
    sheet.src = textureURL;
    const [, readings] = await Promise.all([sheet.decode(), fetch(dataURL).then(response => response.json())]);
    const grid = document.createElement("canvas");
    grid.width = sheet.width;
    grid.height = sheet.height;
    const ctx = grid.getContext("2d");
    ctx.drawImage(sheet,0,0);
    return [ctx.getImageData(0,0,grid.width,grid.height).data, readings];
  }

  const query = new URLSearchParams(location.search);
  let incoming = query.get("replay");
  const defaultNote = find(".fate-note").textContent;
  function openReplay(volcano) {
    if (!incoming || waiting || event) return;
    const seasonal = ["winter","summer"].includes(incoming);
    if (seasonal !== volcano || (!seasonal && !Object.hasOwn(scenarios,incoming))) return;
    const layer = Number(query.get("layer"));
    if (layer === 1 || layer === 2) view.querySelectorAll("[data-map]")[layer].click();
    const challenged = query.get("challenge")==="1";
    scene(seasonal ? "eruption" : incoming,seasonal ? incoming : null,challenged);
    if (challenged) find("#chapter").textContent = "A friend challenged you · " + (season || scenarios[event].label);
  }
  if (typeof setupReplay==="function") setupReplay(() => ({
    key:season || event, season, start:startPosition(), end:Number(time.max),
    label:season ? (season === "winter" ? "Winter eruption" : "Summer eruption") : scenarios[event].label,
    report:find(".fate-reading span").textContent, paint
  }));

  // Keep the original volcano and the other events independent on slow links.
  action.hidden = false;
  scene(null);
  load(ash.dataset.events,ash.dataset.facts).then(([data,readings]) => {
    events = data;
    facts = readings;
    choices.hidden = false;
    if (!fields) texture();
    openReplay(false);
    if (!event) find("#intro-title em").textContent = "Then break it.";
  }).catch(() => { choices.hidden = true; });
  load(ash.dataset.fields,ash.dataset.port).then(([data,readings]) => {
    fields = data;
    port = readings;
    if (!events) texture();
    if (waiting) activate();
    else openReplay(true);
  }).catch(() => {
    action.hidden = vent.hidden = true;
    if (!event) fire.clearRect(-150,-150,300,300);
    if (choices.hidden && !event) find("#intro-title em").textContent = "Tell its story.";
    if (waiting) status.textContent = "The eruption couldn’t load.";
  });
})();
