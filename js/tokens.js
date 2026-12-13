(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const canvas = $("token");
  const ctx = canvas.getContext("2d");
  const metals = {
    Gold: ["#60340c","#d69836","#fff1b5"],
    Silver: ["#2e4257","#8ba8b9","#f4fafc"],
    Copper: ["#5c231c","#cc6943","#ffd5ac"],
    Jade: ["#10382f","#499478","#c3fbd9"]
  };
  let portrait;
  function draw() {
    const frame = $("frame").value;
    const [shade, mid, light] = metals[$("metal").value];
    const metal = ctx.createLinearGradient(-280,-400,280,400);
    [mid,light,mid,shade,mid,light,mid].forEach((c,i) => metal.addColorStop(i/6,c));
    ctx.clearRect(0,0,1024,1024);
    ctx.save();
    ctx.translate(512,512);
    function disc(radius, fill) {
      ctx.beginPath();
      ctx.arc(0,0,radius,0,Math.PI*2);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (frame !== "None") {
      disc(508,shade);
      disc(501,metal);
      disc(488,shade);
      disc(480,metal);
      disc(470,"#101820");
      const count = {Sunburst:96, Compass:16, Beaded:64, Plain:0}[frame];
      for (let i=0;i<count;i++) {
        ctx.save();
        ctx.rotate(i*Math.PI*2/count);
        ctx.translate(0,-443);
        if (frame === "Beaded") disc(12, i%2 ? mid : light);
        else {
          const width = frame === "Compass" ? 24 : 6;
          const size = i%2 ? 12 : 23;
          ctx.beginPath();
          ctx.moveTo(0,-size);
          ctx.lineTo(width,0);
          ctx.lineTo(0,size);
          ctx.lineTo(-width,0);
          ctx.closePath();
          ctx.fillStyle = i%2 ? mid : light;
          ctx.fill();
        }
        ctx.restore();
      }
      disc(414,metal);
      disc(400,shade);
    }
    const radius = frame === "None" ? 510 : 394;
    disc(radius,$("ground").value);
    ctx.clip();
    if (portrait) {
      const factor = radius * 2 / Math.min(portrait.width,portrait.height) * $("zoom").value/100;
      const w = portrait.width * factor, h = portrait.height * factor;
      const offset = (size, el) => -size/2 + (size/2 - radius) * $(el).value/100;
      ctx.drawImage(portrait,offset(w,"panX"),offset(h,"panY"),w,h);
    } else {
      const glow = ctx.createRadialGradient(-70,-120,0,0,0,radius);
      glow.addColorStop(0,"#ffffff24");
      glow.addColorStop(1,"#00000088");
      disc(radius,glow);
      ctx.font = "440px Almendra, Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowBlur = 18;
      ctx.shadowColor = "black";
      ctx.fillStyle = light;
      ctx.fillText($("letters").value.toUpperCase(),0,20,radius*1.7);
    }
    ctx.restore();
  }
  function setPortrait(image) {
    portrait = image;
    $("letters").disabled = Boolean(image);
    $("crop").hidden = !image;
    $("zoom").value = 100;
    $("panX").value = $("panY").value = 0;
    toolOutput.announce("");
    draw();
  }
  let request = 0;
  $("portrait").onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    const id = ++request;
    e.target.value = "";
    if (!["image/jpeg","image/png","image/webp"].includes(file.type)) {
      toolOutput.announce("Choose a JPEG, PNG or WebP picture.");
      return;
    }
    const image = new Image();
    const reader = new FileReader();
    reader.onload = async () => {
      image.src = reader.result;
      try {
        await image.decode();
        if (id === request) setPortrait(image);
      } catch {
        if (id === request) toolOutput.announce("This picture could not be opened.");
      }
    };
    reader.onerror = () => toolOutput.announce("This picture could not be read.");
    reader.readAsDataURL(file);
  };
  $("clear").onclick = () => { request++; setPortrait(null); };
  document.querySelector(".tokens-bench").oninput = draw;
  $("png").onclick = () => saveCanvas(canvas, "token.png");
  draw();
  document.fonts.ready.then(draw);
  worldKit.connect("tokens", async () => ({
    title:portrait ? $("frame").value : $("letters").value, file:await worldKit.bitmap(canvas)
  }));
  const art = $("kit-art").querySelector("select");
  worldKit.observe(rows => {
    const pictures = rows.filter(row => ["flags","islands","stars"].includes(row.type));
    $("kit-art").hidden = !pictures.length;
    const selected = art.value;
    art.replaceChildren(new Option("Choose artwork…",""));
    for (const row of pictures) art.add(new Option(row.title,row.id));
    art.value = selected || "";
    art.onchange = () => {
      const row = pictures.find(row => String(row.id)===art.value);
      if (!row) return;
      const id = ++request;
      const image = new Image();
      image.onload = () => { if (id===request) setPortrait(image); };
      worldKit.picture(image,row.file);
      art.value = "";
    };
  });
})();
