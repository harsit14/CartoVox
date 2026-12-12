/* Interactive replay of two CartoVox Cataclysm Lab runs. The clouds and
   readings use the exported simulation. Fire and embers are illustration. */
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
  let fields, port, season = null, playing, visible = true, clock = 0, hours = 0;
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

  function drawFire() {
    const burst = season ? Math.max(0, 1 - hours / 36) : 0;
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

  function drawAsh() {
    const position = hours / 240 * 23;
    const index = Math.min(22, Math.floor(position));
    const mix = position - index;
    const local = port[season];
    const depth = Math.round(local.depth[index] * (1 - mix) + local.depth[index + 1] * mix);
    const report = local.temperature + "°C · " + (depth ? depth + " mm ash" : "No ash");
    if (report !== reading.textContent) reading.textContent = report;
    const total = Math.round(hours);
    const label = Math.floor(total / 24) + "d " + total % 24 + "h";
    find("#day").textContent = label;
    find("#depth").textContent = depth + " mm";
    time.value = total;
    time.setAttribute("aria-valuetext", label + ", " + local.temperature + "°C and " + depth + " millimetres of ash at Selathilion");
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

  function playback(run) {
    playing = run;
    const label = run ? "Pause" : hours === 240 ? "Replay" : "Play";
    play.title = label + " eruption";
    play.setAttribute("aria-label", play.title);
    play.querySelector("path").setAttribute("d", run ? "M8 5v14M16 5v14" : "M6 4v16l13-8Z");
    if (run) {
      previous = performance.now();
      schedule();
    }
  }

  function schedule() {
    if (visible && !document.hidden && !find("#atlas").open && !request && (playing || (!motion.matches && !season && clock < 5))) {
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
        hours = Math.min(240, hours + elapsed * 30);
        drawAsh();
        if (hours === 240) {
          playback(false);
          status.textContent = "After ten days, " + find("#depth").textContent + " of ash at Selathilion.";
        }
      }
      drawFire();
    }
    schedule();
  }

  function scene(next) {
    // Compare the exact same hour, including when paused or at day ten.
    const comparing = !!season && !!next;
    if (!comparing) {
      clock = 0;
      hours = next && motion.matches ? 240 : 0;
    }
    if (next !== season) {
      if (next) view.dataset.season = next;
      else delete view.dataset.season;
      view.dispatchEvent(new Event("seasonchange"));
    }
    season = next;
    const summer = season === "summer";
    hero.classList.toggle("running", !!season);
    vent.hidden = !!season;
    action.hidden = false;
    find("#timeline").hidden = !season;
    find(".systems").hidden = !!season;
    find("#aftermath").hidden = !season;
    find(".scroll-cue").href = season ? "#fallout" : "#studio";
    const fallout = find("#fallout");
    fallout.hidden = !season;
    if (season) {
      const finalDepth = Math.round(port[season].depth.at(-1));
      fallout.dataset.season = season;
      fallout.querySelector(".fate-reading span").textContent = (summer ? "Summer" : "Winter") + " · " + finalDepth + " mm of ash";
      fallout.querySelector(".fate-question").textContent = summer
        ? "The docks are clear. A beacon burns across the gulf where no island should be. The last ship has room for one passenger. Who boards?"
        : "Ash buries the quay. Across the gulf, a distress bell rings from a vanished island. The last ship has room for one passenger. Who boards?";
    }
    find("#chapter").textContent = season ? "Cataclysm Lab · " + season : "Free worldbuilding studio";
    find("#intro-title span").textContent = !season ? "Build a world." : summer ? "The port" : "The day it";
    find("#intro-title em").textContent = !season ? "Then break it." : summer ? "is spared." : "rained ash.";
    find(".pitch").textContent = !season ? intro : summer
      ? "Summer winds push the ash west. None settles on the docks of Selathilion."
      : "Winter winds carry ash to Selathilion. Would the port be safe in summer?";
    action.querySelector("span").textContent = !season ? "Wake the volcano" : summer ? "See winter" : "See summer";
    action.querySelector("path").setAttribute("d", !season ? volcanoIcon : summer
      ? "M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4M17 5l-1 4 4 1M4 14l4 1-1 4M17 19l-1-4 4-1"
      : "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2");
    if (season) drawAsh();
    else {
      reading.textContent = "";
      cloud.clearRect(0, 0, 600, 400);
    }
    drawFire();
    playback(comparing ? playing : !!season && !motion.matches);
    schedule();
    if (season) status.textContent = find(".pitch").textContent + " " + time.getAttribute("aria-valuetext");
  }

  function activate() {
    if (!fields) {
      waiting = true;
      action.querySelector("span").textContent = "Loading eruption…";
      status.textContent = "Loading the Cataclysm Lab replay.";
      return;
    }
    scene(season === "winter" ? "summer" : "winter");
    action.focus({ preventScroll: true });
  }
  action.addEventListener("click", activate);
  vent.addEventListener("click", activate);
  find("#reset").addEventListener("click", () => {
    scene(null);
    status.textContent = "Eruption reset.";
    action.focus({ preventScroll: true });
  });
  time.addEventListener("input", () => {
    hours = Number(time.value);
    playback(false);
    drawAsh();
    drawFire();
  });
  play.addEventListener("click", () => {
    if (hours === 240) {
      hours = 0;
      drawAsh();
      drawFire();
    }
    playback(!playing);
  });
  // Reserve both calls to action while the density grids are in flight.
  scene(null);
  const sheet = new Image();
  sheet.src = ash.dataset.fields;
  Promise.all([sheet.decode(), fetch(ash.dataset.port).then(response => response.json())])
    .then(([, readings]) => {
      const grid = document.createElement("canvas");
      grid.width = sheet.width;
      grid.height = sheet.height;
      const ctx = grid.getContext("2d");
      ctx.drawImage(sheet, 0, 0);
      fields = ctx.getImageData(0, 0, grid.width, grid.height).data;
      port = readings;
      texture();
      if (waiting) scene("winter");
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
    })
    .catch(() => {
      // Leave the original static map and studio tour usable if assets fail.
      action.hidden = vent.hidden = true;
      fire.clearRect(-150, -150, 300, 300);
      if (request) cancelAnimationFrame(request);
      find("#intro-title em").textContent = "Tell its story.";
      if (waiting) {
        status.className = "systems";
        status.textContent = "The eruption couldn’t load. Explore the studio below.";
      }
    });
})();
