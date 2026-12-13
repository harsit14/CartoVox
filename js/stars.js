(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const skies = {
    indigo: ["#060d20","#253e67","#6d548e"],
    violet: ["#150b2b","#442452","#aa658e"],
    green: ["#051521","#115050","#549a86"],
    black: ["#05060c","#101223","#242538"]
  };
  const history = [];
  // Every line stores its own ordered list of star indices. Shared stars form branches.
  let drawing = {seed:"Lantern", lines:[[0,1,2,3,4,5,0],[2,6,7,3]]};
  function remember() {
    if (history.length >= 100) history.shift();
    history.push({seed:drawing.seed, lines:drawing.lines.map(line=>line.slice())});
  }
  function draw(focus) {
    const {lines,seed} = drawing;
    const rand = seededRandom(seed);
    const [space,sky,cloud] = skies[$("sky").value];
    const ink = $("glow").value;
    const dash = {Dashed:"12 9",Dotted:"2 8",Solid:"none"}[$("line").value];
    const points = seed==="Lantern" ? [[379,189],[540,127],[687,214],[591,421],[434,425],[348,315],[763,321],[719,465]] : [];
    for (let n=0;n<600 && points.length<32;n++) {
      const x = Math.round(65+rand()*950), y = Math.round(60+rand()*516);
      if (points.every(([a,b])=>Math.hypot(x-a,y-b)>88)) points.push([x,y]);
    }
    const used = new Set(lines.flat());
    const stars = Array.from({length:820},() => {
      const x = Math.round(rand()*1080), y = Math.round(rand()*702);
      return `<circle cx="${x}" cy="${y}" r="${(.4+rand()**4*1.4).toFixed(1)}" opacity="${(.2+rand()*.7).toFixed(1)}"/>`;
    });
    const circles = [105,215,316,326].map(r=>`<circle r="${r}"/>`).join("");
    const paths = lines.filter(line=>line.length>1).map(line =>
      `<polyline points="${line.map(i=>points[i].join(",")).join(" ")}"/>`).join("");
    const lights = points.map(([x,y],i) => {
      const on = used.has(i);
      const last = i===lines.at(-1).at(-1);
      return `<g transform="translate(${x} ${y})" fill="${on ? ink : "#d5e7ff"}">
        <circle r="${on ? 34 : 19}" fill="url(#halo)"/>
        <path d="M0-16L2-2 14 0 2 2 0 16-2 2-14 0-2-2Z" transform="scale(${on ? 1 : .6})"/>
        <circle r="${on ? 5 : 3.5}" fill="white"/>
        ${last ? '<circle class="cursor" r="17" fill="none" stroke="'+ink+'"/>' : ""}
        <circle class="star-hit" data-star="${i}" role="button" tabindex="0" aria-label="Star ${i+1}" r="40" fill="transparent"/>
      </g>`;
    });
    $("sky-art").innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="702" viewBox="0 0 1080 702">
      <defs>
        <radialGradient id="night"><stop stop-color="${sky}"/><stop offset="1" stop-color="${space}"/></radialGradient>
        <radialGradient id="mist"><stop stop-color="${cloud}" stop-opacity=".5"/><stop offset="1" stop-color="${cloud}" stop-opacity="0"/></radialGradient>
        <radialGradient id="halo"><stop stop-color="white"/><stop offset=".2" stop-color="${ink}" stop-opacity=".4"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="1080" height="702" fill="url(#night)"/>
      <ellipse cx="540" cy="350" rx="750" ry="137" fill="url(#mist)" transform="rotate(-27 540 350)"/>
      <g fill="white">${stars.join("")}</g>
      <g fill="none" stroke="${ink}" opacity=".48">
        <rect x="16" y="16" width="1048" height="670"/>
        ${$("chart").checked ? '<g transform="translate(540 351)" stroke-dasharray="2 5">'+circles+'<path d="M-524 0H524M0-335V335"/></g>' : ""}
      </g>
      <g fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${dash}">${paths}</g>
      ${lights.join("")}
      <text x="540" y="648" font-size="40" font-family="Georgia,serif" font-style="italic" text-anchor="middle" fill="${ink}"></text>
    </svg>`;
    $("sky-art").querySelector("text").textContent = $("title").value;
    if (focus !== undefined) $("sky-art").querySelector(`[data-star="${focus}"]`).focus({preventScroll:true});
    $("undo").disabled = !history.length;
    $("next").disabled = !lines.at(-1).length;
    $("clear").disabled = !used.size;
  }
  function connect(e) {
    if (!e.target.hasAttribute("data-star")) return;
    const i = Number(e.target.dataset.star);
    const line = drawing.lines.at(-1);
    if (line.at(-1)===i) return;
    remember();
    line.push(i);
    draw(i);
  }
  $("sky-art").onclick = connect;
  $("sky-art").onkeydown = e => {
    if ([" ","Enter"].includes(e.key)) { e.preventDefault(); connect(e); }
  };
  $("scatter").onclick = () => { remember(); drawing = {seed:String(Math.random()),lines:[[]]}; draw(); };
  $("clear").onclick = () => { remember(); drawing.lines=[[]]; draw(); };
  $("next").onclick = () => { remember(); drawing.lines.push([]); draw(); };
  $("undo").onclick = () => { if (history.length) drawing=history.pop(); draw(); };
  document.querySelector(".design-controls").oninput = () => draw();
  function svg() {
    const copy = $("sky-art").firstElementChild.cloneNode(true);
    copy.querySelectorAll(".star-hit,.cursor").forEach(node=>node.remove());
    return copy.outerHTML;
  }
  $("svg").onclick = () => toolOutput.download(new Blob([svg()], {type:"image/svg+xml"}),"constellation.svg");
  $("png").onclick = () => toolOutput.rasterise(svg(),2160,1404,"constellation.png");
  draw();
  worldKit.connect("stars", async () => ({
    title:$("title").value, file:await worldKit.illustration(svg(),2160,1404)
  }));
})();
