(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const canvas = $("island");
  const controls = ["title","seed","shape","style","sea","detail","marks"].map($);
  // Seeded value noise. A repeating lattice is much cheaper than hashing each pixel.
  function field(seed) {
    const random = seededRandom(seed);
    const values = Float32Array.from({length:65536}, () => random()*2-1);
    return (x,y) => {
      const i = Math.floor(x), j = Math.floor(y);
      let a = x-i, b = y-j;
      a *= a*(3-2*a);
      b *= b*(3-2*b);
      const l = i&255, r = (i+1)&255, t = (j&255)*256, u = ((j+1)&255)*256;
      return (values[t+l]*(1-a)+values[t+r]*a)*(1-b)+(values[u+l]*(1-a)+values[u+r]*a)*b;
    };
  }
  const palettes = {
    atlas: ["#0a2943","#175274","#3b908f","#b5dcbb","#f6d99a","#82ac70","#477f52","#87795d","#d1c4aa","#fcf6e1"],
    ice: ["#071e34","#173e5f","#357991","#a9dddf","#d0eafb","#90bdc6","#7197ae","#bed3e2","#eef3fa","#ffffff"],
    sand: ["#112e3a","#225969","#438b87","#b8d7ad","#f6e5af","#e9b76e","#bb7243","#96503a","#e5ab76","#ffe4b1"],
    ink: ["#628587","#81a5a1","#9bbdb1","#c4d0b1","#875935","#efddab","#ecd098","#c19a69","#84603f","#f6eacf"]
  };
  // Elevation bands are denser at the coast to separate shoals from beaches.
  const stops = [-1.2,-.44,-.13,-.018,0,.07,.24,.43,.61,.8];
  function colourTable(style) {
    const colours = palettes[style].map(c => c.match(/\w\w/g).map(n => parseInt(n,16)));
    const table = new Uint8Array(3001*3);
    let k = 0;
    for (let i=0;i<=3000;i++) {
      const z = (i-1500)/1000;
      while (k<stops.length-2 && z>stops[k+1]) k++;
      const a = Math.min(1, Math.max(0,(z-stops[k])/(stops[k+1]-stops[k])));
      for (let c=0;c<3;c++) table[i*3+c] = colours[k][c]*(1-a)+colours[k+1][c]*a;
    }
    return table;
  }
  function terrain(w,h) {
    const seed = $("seed").value;
    const noise = field(seed);
    const shape = $("shape").value;
    const detail = Number($("detail").value)/10;
    const sea = Number($("sea").value)/100;
    const map = new Float32Array(w*h);
    for (let j=0;j<h;j++) {
      for (let i=0;i<w;i++) {
        const u = i/w*2-1, v = j/h*2-1;
        const x = u*1.54, y = v;
        const r = Math.hypot(u,v);
        let base = .58-r;
        if (shape === "ring") base = .32-1.52*Math.abs(r-.52);
        if (shape === "chain") base = .18-.6*r+.18*Math.cos(11*u+6*v);
        if (shape === "ridge") base = .68-Math.abs(v+.26*Math.sin(4*u))*1.65-u*u;
        let value = .32*noise(2*x,2*y)+.22*noise(4*x+20,4*y);
        for (let f=8, amplitude=.2*detail; f<=512; f*=2,amplitude*=.61) {
          value += amplitude*noise(x*f,y*f);
        }
        // Sink the perimeter so every coastline fits the sheet.
        const rim = Math.max(Math.abs(u),Math.abs(v));
        map[j*w+i] = base+value-sea-Math.max(0,rim-.77)*4;
      }
    }
    return map;
  }
  let cached;
  function render(target) {
    const ctx = target.getContext("2d");
    const w = target.width, h = target.height;
    const style = $("style").value;
    const key = [w,$("seed").value,$("shape").value,$("sea").value,$("detail").value].join("|");
    if (cached?.key !== key) cached = { key, map: terrain(w,h) };
    const z = cached.map;
    const colour = colourTable(style);
    const random = seededRandom($("seed").value+"grain");
    const image = ctx.createImageData(w,h);
    const pixels = image.data;
    for (let i=0;i<z.length;i++) {
      const height = z[i];
      const index = Math.min(3000, Math.max(0,Math.round(height*1000)+1500))*3;
      const slope = ((z[i+1]??height)-(z[i-1]??height)+(z[i+w]??height)-(z[i-w]??height))*w;
      let shadow = Math.tanh(slope*.019)*(height<0 ? 11 : 54);
      if (style === "ink") shadow *= .48;
      if (height>0 && style === "ink" && height%.075<.007) shadow -= 27;
      if (height<0 && height>-.2 && -height%.06<.007) shadow += 16;
      shadow += (random()-.5)*(style==="ink" ? 21 : 11);
      for (let c=0;c<3;c++) pixels[4*i+c]=colour[index+c]+shadow;
      pixels[4*i+3]=255;
    }
    ctx.putImageData(image,0,0);
    ctx.save();
    ctx.scale(w/1080,w/1080);
    const dark = style === "ink";
    ctx.fillStyle = ctx.strokeStyle = dark ? "#352715" : "#fff1c7";
    ctx.lineWidth=1.5;
    ctx.strokeRect(14,14,1052,674);
    ctx.strokeRect(19,19,1042,664);
    ctx.textAlign = "center";
    ctx.font = "40px Almendra, Georgia, serif";
    ctx.shadowColor = dark ? "#f5eac4" : "#06111e";
    ctx.shadowBlur = 6;
    ctx.fillText($("title").value,540,668,880);
    if ($("marks").checked) {
      ctx.font = "20px Georgia, serif";
      ctx.fillText("N",91,59);
      ctx.beginPath(); ctx.arc(91,111,29,0,Math.PI*2); ctx.stroke();
      ctx.fill(new Path2D("M91 64L98 104 128 111 98 118 91 156 84 118 54 111 84 104Z"));
      towns(ctx,z,w,h);
    }
    ctx.restore();
  }
  function towns(ctx,map,w,h) {
    const rand = seededRandom($("seed").value+"towns");
    const points = [];
    const names = customNames.length ? customNames : ["Haven","Bellrock","Sorel","Cairn","Aster","Vell"];
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.lineWidth = 4;
    ctx.font = "bold 19px Georgia, serif";
    for (let i=0;i<700 && points.length<names.length;i++) {
      const x = 115+rand()*850, y = 115+rand()*455;
      const z = map[Math.floor(y*h/702)*w+Math.floor(x*w/1080)];
      if (z<.012 || z>.19 || points.some(p => Math.hypot(p.x-x,p.y-y)<140)) continue;
      ctx.strokeStyle = "#13212a";
      ctx.fillStyle = "#ffedbe";
      ctx.beginPath(); ctx.arc(x,y,5,0,Math.PI*2); ctx.stroke(); ctx.fill();
      ctx.strokeText(names[points.length],x,y-14,160);
      ctx.fillText(names[points.length],x,y-14,160);
      points.push({x,y});
    }
  }
  function settings() {
    const params = new URLSearchParams();
    for (const el of controls) params.set(el.id,el.type==="checkbox" ? Number(el.checked) : el.value);
    for (const name of customNames) params.append("town",name);
    return params.toString();
  }
  const saved = new URLSearchParams(location.hash.slice(1));
  let customNames = saved.getAll("town").slice(0,6).map(name => name.slice(0,36));
  for (const el of controls) {
    const value = saved.get(el.id);
    if (value===null) continue;
    if (el.type==="checkbox") el.checked = value==="1";
    else if (el.options) {
      if ([...el.options].some(option=>option.value===value)) el.value=value;
    } else el.value=value.slice(0,el.maxLength>0 ? el.maxLength : 8);
  }
  let timer;
  function update() {
    clearTimeout(timer);
    timer = setTimeout(() => render(canvas),80);
    toolOutput.announce("");
    history.replaceState(null,"","#"+settings());
  }
  document.querySelector(".islands-bench").oninput = update;
  $("random").onclick = () => { $("seed").value = Math.random().toString(36).slice(2,10); update(); };
  $("share").onclick = () => toolOutput.copy(location.href.split("#")[0]+"#"+settings());
  $("png").onclick = async () => {
    toolOutput.announce("Rendering the map…");
    await new Promise(resolve=>setTimeout(resolve,40));
    const out = document.createElement("canvas");
    out.width = 2400; out.height = 1560;
    render(out);
    saveCanvas(out,"island.png");
    toolOutput.announce("");
  };
  document.fonts.ready.then(() => render(canvas));
  worldKit.names().then(names => {
    if (!names.length && !customNames.length) return;
    const use = $("kit-towns");
    use.hidden = false;
    function label() {
      use.textContent = customNames.length ? "Restore original towns" : "Use names from my kit";
      use.hidden = !(names.length || customNames.length);
    }
    label();
    use.onclick = () => {
      customNames = customNames.length ? [] : names.slice(0,6).map(name => name.slice(0,36));
      $("marks").checked = true;
      label();
      update();
    };
  }).catch(() => {});

  // The desktop workshop reads signed metres from this scale. Pad the
  // 1080×702 artwork with ocean to fit a 2:1 world without stretching it.
  async function heightmap() {
    const {header, chunk, text, compress, png} = atlasBinary;
    const width=1404, height=702, sea=32768, stride=1+width*2;
    const bytes = new Uint8Array(stride*height);
    const data = new DataView(bytes.buffer);
    const z = terrain(1080,height);
    for (let y=0;y<height;y++) {
      for (let i=0;i<width;i++) {
        const x = i-162;
        const level = x<0 || x>=1080 ? -1 : z[y*1080+x];
        const grey = Math.round(level*20000);
        const value = level>0 ? Math.max(1,grey) : Math.min(-1,grey);
        data.setUint16(y*stride+1+i*2,Math.min(65535,Math.max(0,sea+value)));
      }
    }
    const scale = {width,height,bits:16,low_m:-8192,high_m:8191.75,metres_per_step:.25,
      sea_level_grey:sea,projection:"equirectangular"};
    return png([...header(width,height,16,0),
      chunk("tEXt",text("cartovox:heightmap\0"+JSON.stringify(scale))),
      chunk("IDAT",await compress(bytes))]);
  }
  $("heightmap").onclick = async () => {
    try {
      toolOutput.announce("Building elevation data…");
      toolOutput.download(await heightmap(),"island-heightmap.png");
      toolOutput.announce("In CartoVox, open Create → Brief → Import a map and check the coastline.");
    } catch { toolOutput.announce("Couldn’t encode the heightmap. Try an updated browser."); }
  };
  worldKit.connect("islands", async () => {
    render(canvas);
    const title = $("title").value, settingsHash = settings();
    const [file,height] = await Promise.all([worldKit.bitmap(canvas),heightmap()]);
    return {title,file,height,settingsHash};
  });
})();
