// Reuse the lab's simulation fields on separate canvases. Export never
// scrubs the player's timeline or records the visitor's screen.
function setupReplay(current) {
  const {header,chunk,uint,compress,png,download} = atlasBinary;
  const $ = id => document.getElementById(id);
  const dialog = $("replay-dialog");
  const message = $("replay-message");
  const still = $("save-print"), film = $("save-film");
  const poster = $("replay-print");
  let active;
  function context(width,height) {
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    return canvas.getContext("2d");
  }
  function renderer(scene,image) {
    const cloud = context(600,400), fire = context(900,900);
    fire.setTransform(3,0,0,3,450,450);
    return (ctx,ratio) => {
      ctx.drawImage(image,0,0,600,400);
      if (ratio!==null) {
        const pos = scene.start + (scene.end-scene.start)*ratio;
        scene.paint(cloud,fire,pos,8*ratio);
        ctx.drawImage(cloud.canvas,0,0);
        ctx.drawImage(fire.canvas,210,23,300,300);
      }
      ctx.beginPath();
      ctx.arc(407,226,5,0,Math.PI*2);
      ctx.strokeStyle = "#08131e";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "#ffda89";
      ctx.fill();
      ctx.font = "bold 14px Georgia, serif";
      ctx.strokeText("Selathilion",418,231);
      ctx.fillText("Selathilion",418,231);
    };
  }
  function print(scene) {
    const ctx = poster.getContext("2d");
    ctx.fillStyle = "#091620";
    ctx.fillRect(0,0,1800,772);
    ctx.fillStyle = "#ffda89";
    ctx.font = "44px Almendra, Georgia, serif";
    ctx.fillText("Orelan  /  "+scene.label,30,60);
    ctx.font = "28px Archivo, sans-serif";
    ctx.fillText("CartoVox  ·  cartovox.org",1420,56,350);
    for (const i of [0,1]) {
      ctx.save();
      ctx.translate(26+i*880,90);
      ctx.scale(1.44,1.44);
      scene.render(ctx,i ? 1 : null);
      ctx.restore();
    }
    ctx.fillStyle = "#fff3da";
    ctx.font = "34px Archivo, sans-serif";
    ctx.fillText("Before",30,730);
    ctx.fillText("After  /  "+scene.report,910,730,850);
  }

  // Unchanged pixels in later APNG frames are transparent. Blend over
  // the previous frame, keeping the first frame readable as a still PNG.
  async function animate(scene) {
    const w=480, h=320, count=48;
    const ctx = context(w,h);
    ctx.scale(w/600,h/400);
    const parts = [...header(w,h,8,6),chunk("acTL",uint(count),uint(0))];
    const bytes = new Uint8Array((w*4+1)*h);
    let previous;
    let seq = 0;
    for (let i=0;i<count;i++) {
      if (scene!==active || !dialog.open) return;
      message.textContent = "Drawing frame "+(i+1)+" of "+count+"…";
      scene.render(ctx,i/(count-1));
      ctx.fillStyle = "#061523dc";
      ctx.fillRect(0,363,600,37);
      ctx.fillStyle = "#ffdc97";
      ctx.font = "bold 17px Georgia, serif";
      ctx.fillText("Orelan  /  "+scene.label,14,387);
      ctx.fillText("cartovox.org",480,387);
      const pixels = new Uint32Array(ctx.getImageData(0,0,w,h).data.buffer);
      const delta = pixels.slice();
      if (previous) {
        for (let p=0;p<pixels.length;p++) {
          if (pixels[p]===previous[p]) delta[p] = 0;
        }
      }
      previous = pixels;
      const rgba = new Uint8Array(delta.buffer);
      for (let y=0;y<h;y++) {
        bytes.set(rgba.subarray(y*w*4,(y+1)*w*4),1+y*(w*4+1));
      }
      const data = await compress(bytes);
      const delay = i===count-1 ? 130 : 12;
      parts.push(chunk("fcTL",uint(seq++),uint(w),uint(h),uint(0),uint(0),Uint8Array.of(0,delay,0,100,0,i ? 1 : 0)));
      parts.push(i ? chunk("fdAT",uint(seq++),data) : chunk("IDAT",data));
    }
    if (scene===active && dialog.open) {
      download(png(parts),"Orelan-"+scene.key+"-animated.png");
      message.textContent = "Animated PNG ready. Open it in a browser to watch the replay.";
    }
  }
  async function copy(challenge) {
    const url = new URL("/",location.origin);
    url.searchParams.set("replay",active.key);
    if (active.layer) url.searchParams.set("layer",active.layer);
    if (challenge) url.searchParams.set("challenge","1");
    try {
      await navigator.clipboard.writeText(url.href);
      message.textContent = challenge ? "Challenge link copied." : "Replay link copied.";
    } catch {
      const input = document.createElement("input");
      input.readOnly = true;
      input.value = url.href;
      input.setAttribute("aria-label",challenge ? "Challenge link" : "Replay link");
      message.replaceChildren("Copy this link",input);
      input.select();
    }
  }
  $("copy-replay").onclick = () => copy(false);
  $("challenge").onclick = () => copy(true);
  dialog.querySelector(".close-replay").onclick = () => dialog.close();
  dialog.onclose = () => { active = null; };
  still.onclick = () => {
    const key = active.key;
    poster.toBlob(blob => {
      if (blob) download(blob,"Orelan-"+key+".png");
      else message.textContent = "Couldn’t save the picture. Try the replay link.";
    });
  };
  film.onclick = async () => {
    const scene = active;
    film.disabled = true;
    try { await animate(scene); }
    catch { if (active===scene) message.textContent = "Couldn’t encode the animation. Try the still image."; }
    finally { if (active===scene) film.disabled = false; }
  };
  async function open() {
    const scene = active = current();
    const layers = [...document.querySelectorAll(".layers [data-map]")];
    scene.layer = Math.max(0,layers.findIndex(b => b.getAttribute("aria-pressed")==="true"));
    const data = layers[scene.layer].dataset;
    $("replay-summary").textContent = "Selathilion · "+scene.report;
    message.textContent = "";
    poster.hidden = true;
    still.disabled = film.disabled = true;
    dialog.showModal();
    const image = new Image();
    image.src = data[scene.season] || data.map;
    try {
      await image.decode();
      if (scene!==active) return;
      scene.render = renderer(scene,image);
      print(scene);
      poster.hidden = false;
      still.disabled = false;
      film.disabled = !window.CompressionStream;
      if (film.disabled) message.textContent = "Animated export needs a browser with compression support.";
    } catch { message.textContent = "The map couldn’t load. You can still share a link."; }
  }
  for (const button of document.querySelectorAll("[data-share-replay]")) button.onclick = open;
}
