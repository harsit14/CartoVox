(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const fields = {
    chevron: "M0 0L377 400 0 800ZM1200 0L823 400 1200 800Z",
    bars: "M0 0H1200V172H0ZM0 628H1200V800H0Z",
    pale: "M0 0H300V800H0ZM900 0H1200V800H900Z",
    quartered: "M0 0H600V400H0ZM600 400H1200V800H600Z",
    cross: "M0 0H140L600 307 1060 0H1200V93L740 400 1200 707V800H1060L600 493 140 800H0V707L460 400 0 93Z",
    frame: "M0 0H1200V800H0ZM55 55H1145V745H55Z",
    diagonal: "M0 0H210L1200 660V800H990L0 140Z",
    diamond: "M600 0L1200 400 600 800 0 400Z",
    stripes: "M0 160H1200V320H0ZM0 480H1200V640H0Z",
    solid: ""
  };
  const rays = Array.from({length: 16}, (_, i) =>
    `<path transform="rotate(${i * 22.5})" d="M-12-124L0-${i % 2 ? 167 : 205} 12-124Z"/>`).join("");
  const emblems = {
    sun: rays + '<circle r="107"/><circle r="89" stroke="var(--field)" stroke-width="6"/>',
    moon: '<path d="M52-167A175 175 0 1 0 146 99A148 148 0 0 1 52-167"/><path d="M83-124L99-65 155-46 99-31 83 34 67-31 11-46 67-65Z"/>',
    star: '<path d="M0-210L31-74 117-117 74-31 210 0 74 31 117 117 31 74 0 210-31 74-117 117-74 31-210 0-74-31-117-117-31-74ZM0-77L-39 0 0 77 39 0Z"/>',
    tree: '<path d="M0-200L106-48 51-71 142 40 68 18 168 134 23 100 23 183H-23V100L-168 134-68 18-142 40-51-71-106-48Z"/>',
    peaks: '<path d="M-218 117L-122-43-97-3-167 117ZM218 117L122-43 97-3 167 117ZM-145 117L0-147 145 117ZM0-82L-45 7-11-9 10 13 52 19Z"/>',
    crown: '<path d="M-183-93L-79-20 0-128 79-20 183-93 139 72H-139ZM-136 90H136V123H-136Z"/><circle cy="-162" r="20"/><circle cx="-190" cy="-127" r="19"/><circle cx="190" cy="-127" r="19"/>',
    lotus: '<path d="M0 100Q-115-10 0-192Q115-10 0 100ZM-22 127Q-180 126-202-74Q-94-50-22 127ZM22 127Q180 126 202-74Q94-50 22 127ZM-134 148Q0 108 134 148Q0 194-134 148Z"/>',
    tower: '<path d="M-120-162H-68V-110H-25V-162H25V-110H68V-162H120V-50H-120ZM-90-32H90L122 162H42V90A42 42 0 0 0-42 90V162H-122Z"/>',
    wave: [-92,0,92].map(y => `<path transform="translate(0 ${y})" d="M-190 0Q-95-86 0 0T190 0V48Q95 134 0 48T-190 48Z"/>`).join(""),
    none: ""
  };
  const cuts = {
    plain: "M0 0H1200V800H0Z",
    fork: "M0 0H1200L940 400 1200 800H0Z",
    point: "M0 0H940L1200 400 940 800H0Z",
    shield: "M210 0H990V292Q990 662 600 800Q210 662 210 292Z"
  };
  const palettes = {
    Ember: ["#8f262c","#311626","#ffe09c"],
    Ocean: ["#133552","#247c86","#fff1c5"],
    Grove: ["#164636","#0b282a","#f9c971"],
    Dawn: ["#ecd4a8","#b95839","#572139"],
    Dusk: ["#332451","#623952","#ffba73"],
    Frost: ["#182638","#647b98","#f0f7fa"]
  };
  function apply(colours) {
    [$("base").value, $("pattern").value, $("ink").value] = colours;
    draw();
  }
  for (const [name, colours] of Object.entries(palettes)) {
    const b = document.createElement("button");
    b.type = "button";
    b.title = name;
    b.setAttribute("aria-label", name + " palette");
    b.innerHTML = '<svg viewBox="0 0 30 20" aria-hidden="true">' + colours.map((c, i) =>
      `<rect x="${i*10}" width="10" height="20" fill="${c}"/>`).join("") + '</svg>';
    b.onclick = () => apply(colours);
    document.querySelector(".palettes").append(b);
  }
  function draw() {
    const field = $("layout").value;
    const symbol = $("symbol").value;
    const base = $("base").value;
    $("pattern").disabled = field === "solid";
    $("ink").disabled = symbol === "none";
    $("emblem-size").disabled = symbol === "none";
    const disk = ["cross","quartered","diagonal","diamond","stripes"].includes(field) && symbol !== "none";
    const cut = $("cut").value;
    const y = cut === "shield" ? 335 : 400;
    // Keep the same standalone SVG for the preview and both exports.
    $("flag-art").innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800" role="img" aria-label="Flag preview" fill-rule="evenodd">
      <defs><clipPath id="cutout"><path d="${cuts[cut]}"/></clipPath></defs>
      <g clip-path="url(#cutout)">
      <rect width="1200" height="800" fill="${base}"/>
      <path d="${fields[field]}" fill="${$("pattern").value}"/>
      <g transform="translate(600 ${y}) scale(${$("emblem-size").value / 100})" fill="${$("ink").value}">
        ${disk ? '<circle r="240" fill="'+base+'"/>' : ""}
        ${emblems[symbol].replace("var(--field)",base)}
      </g></g></svg>`;
    toolOutput.announce(symbol !== "none" && base === $("ink").value ? "Choose a different emblem colour to make it visible." : "");
  }
  document.querySelectorAll(".flag-bench input, .flag-bench select").forEach(el => el.oninput = draw);
  $("shuffle").onclick = () => {
    $("cut").selectedIndex = Math.floor(Math.random() * $("cut").length);
    for (const id of ["layout","symbol"]) {
      const select = $(id);
      select.selectedIndex = Math.floor(Math.random() * (select.length - 1));
    }
    const choices = Object.values(palettes);
    apply(choices[Math.floor(Math.random() * choices.length)]);
  };
  const svg = () => $("flag-art").firstElementChild.outerHTML;
  $("svg").onclick = () => toolOutput.download(new Blob([svg()], {type:"image/svg+xml"}), "flag.svg");
  $("png").onclick = () => toolOutput.rasterise(svg(),3600,2400,"flag.png");
  apply(palettes.Ember);
  worldKit.connect("flags", async () => ({
    title:$("symbol").selectedOptions[0].text + " · " + $("layout").selectedOptions[0].text,
    file:await worldKit.illustration(svg(),1800,1200)
  }));
})();
