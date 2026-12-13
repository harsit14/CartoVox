// Portable kit v1. ZIP method 0 keeps PNGs intact. Only read our own
// sequential entries, never unpack user-provided paths to disk.
(() => {
  "use strict";
  const {crc,text,download} = atlasBinary;
  const {kinds,limit,size,say} = worldKit;
  const $ = id => document.getElementById(id);
  const mime = {json:"application/json",txt:"text/plain",png:"image/png"};
  const ext = type => type==="calendar" ? "json" : ["names","travel"].includes(type) ? "txt" : "png";
  const stem = (row,i) => String(i+1).padStart(2,"0")+"-"+row.type;
  const filename = (row,i) => stem(row,i)+"."+ext(row.type);
  const heightName = (row,i) => stem(row,i)+"-heightmap.png";
  const short = n => Uint8Array.of(n,n>>>8);
  const long = n => Uint8Array.of(n,n>>>8,n>>>16,n>>>24);
  async function archive(entries) {
    const local = [], directory = [];
    let offset = 0;
    for (const [path,file] of entries) {
      const name = text(path);
      const hash = crc(new Uint8Array(await file.arrayBuffer()));
      const common = [short(20),short(0),short(0),short(0),short(33),long(hash),
        long(file.size),long(file.size),short(name.length),short(0)];
      const entry = new Blob([long(0x04034b50),...common,name,file]);
      local.push(entry);
      directory.push(long(0x02014b50),short(20),...common,short(0),short(0),short(0),long(0),long(offset),name);
      offset += entry.size;
    }
    const index = new Blob(directory);
    return new Blob([...local,index,long(0x06054b50),long(0),short(entries.length),short(entries.length),
      long(index.size),long(offset),short(0)],{type:"application/zip"});
  }

  async function pack(rows) {
    const pieces = rows.map(({title,type,settingsHash}) => ({title,type,settingsHash}));
    const files = [];
    // Each Compendium review accepts 16 MiB of image attachments and
    // 512 KiB of Markdown. Split large collections at a piece boundary.
    const books = [];
    let book = ["# Worldbook"], images = 0, notes = 0;
    function finish() {
      const path = books.length ? "Worldbook-"+(books.length+1)+".md" : "Worldbook.md";
      books.push([path,new Blob([book.join("\n\n")])]);
      book = ["# Worldbook "+(books.length+1)];
      images = notes = 0;
    }
    for (const [i,row] of rows.entries()) {
      const name = filename(row,i);
      files.push([name,row.file]);
      if (row.height) files.push([heightName(row,i),row.height]);
      const section = ["## "+kinds[row.type]+" · "+row.title];
      if (row.type==="calendar") {
        const cal = JSON.parse(await row.file.text());
        section.push(cal.months.map(m => m.name+" ("+m.days+")").join(" · "),
          cal.week.join(" · "), ...cal.moons.map(m => m.name+" · "+m.period+" days"),
          ...cal.events.map(e => e.name+" — "+cal.months[e.month].name+" "+e.day));
      } else if (ext(row.type)==="txt") section.push(await row.file.text());
      else section.push("![["+name+"]]");
      const note = section.join("\n\n");
      const length = text(note).length + 2;
      const bytes = ext(row.type)==="png" ? row.file.size : 0;
      if (notes+length > 500*1024 || images+bytes > 16*1024*1024) finish();
      book.push(note);
      notes += length;
      images += bytes;
    }
    finish();
    files.unshift(["kit.json",new Blob([JSON.stringify({version:1,pieces,books:books.length})])]);
    const guide = books.map(([name,book]) => book.text().then(content =>
      [name,...Array.from(content.matchAll(/!\[\[(\d+-[a-z]+\.png)\]\]/g),m => m[1])].join(" + ")));
    files.push(...books,
      ["Readme.txt",new Blob([
        "CartoVox Worldbuilding Kit\nhttps://cartovox.org/#download\n\n",
        ...Array.from($("continue").querySelectorAll("li"),(li,i) => (i+1)+". "+li.textContent+"\n\n"),
        "Select these files together for each import\n",(await Promise.all(guide)).join("\n"),
        "\n\nRestore your original ZIP at https://cartovox.org/free-tools/kit/",
        "\nEdit calendar files at https://cartovox.org/calendar-maker/"
      ])]);
    download(await archive(files),"CartoVox-kit.zip");
  }
  async function unpack(file) {
    if (file.size>limit*2+1024*1024) throw new Error();
    const raw = await file.arrayBuffer();
    const view = new DataView(raw);
    const u16 = i => view.getUint16(i,true), u32 = i => view.getUint32(i,true);
    const end = raw.byteLength-22;
    if (u32(end)!==0x06054b50 || u32(end+16)+u32(end+12)!==end) throw new Error();
    let pos = 0;
    const decode = new TextDecoder("utf-8",{fatal:true});
    function read(path,cap) {
      if (u32(pos)!==0x04034b50 || u16(pos+6) || u16(pos+8) || u16(pos+28)) throw new Error();
      const length = u32(pos+18), n = u16(pos+26), start = pos+30+n;
      if (length>cap || decode.decode(new Uint8Array(raw,pos+30,n))!==path) throw new Error();
      const bytes = new Uint8Array(raw,start,length);
      if (crc(bytes)!==u32(pos+14)) throw new Error();
      pos = start+length;
      return bytes;
    }
    const meta = JSON.parse(decode.decode(read("kit.json",256*1024)));
    if (meta.version!==1 || !Array.isArray(meta.pieces) || !meta.pieces.length || meta.pieces.length>40) throw new Error();
    function picture(name,w,h) {
      const bytes = read(name,8*1024*1024);
      const header = new DataView(raw,bytes.byteOffset,bytes.length);
      if (header.getUint32(0)!==0x89504e47 || header.getUint32(4)!==0x0d0a1a0a ||
          header.getUint32(16)!==w || header.getUint32(20)!==h) throw new Error();
      return new Blob([bytes],{type:mime.png});
    }
    const dimensions = {islands:[1080,702],tokens:[1024,1024],stars:[2160,1404],flags:[1800,1200]};
    const rows = meta.pieces.map(({title,type,settingsHash},i) => {
      if (typeof title!=="string" || title.length>90 || typeof type!=="string" || !Object.hasOwn(kinds,type)) throw new Error();
      const row = {title,type}, name = filename(row,i);
      if (ext(type)==="png") row.file = picture(name,...dimensions[type]);
      else {
        const bytes = read(name,256*1024);
        const contents = decode.decode(bytes);
        if (type==="calendar") {
          const cal = JSON.parse(contents);
          if (!Array.isArray(cal.months) || !Array.isArray(cal.week) || !Array.isArray(cal.events) ||
              !Array.isArray(cal.moons) || !cal.events.every(e => cal.months[e.month]) ||
              !cal.months.every(m => typeof m.name==="string")) throw new Error();
          row.file = new Blob([CalendarCore.toJSON(CalendarCore.normalise(cal))],{type:mime.json});
          return row;
        }
        row.file = new Blob([bytes],{type:mime[ext(type)]});
      }
      if (type==="islands") {
        if (typeof settingsHash!=="string" || settingsHash.length>4096) throw new Error();
        row.settingsHash = settingsHash;
        row.height = picture(heightName(row,i),1404,702);
      }
      return row;
    });
    if (!Number.isInteger(meta.books) || meta.books<1 || meta.books>rows.length) throw new Error();
    read("Worldbook.md",512*1024);
    for (let i=2; i<=meta.books; i++) {
      read("Worldbook-"+i+".md",512*1024);
    }
    read("Readme.txt",8192);
    if (pos!==u32(end+16)) throw new Error();
    return rows;
  }
  function element(tag,label) {
    const el = document.createElement(tag);
    el.textContent = label;
    return el;
  }
  function card(row,i) {
    const panel = document.createElement("article");
    const art = ext(row.type)==="png";
    if (art) {
      const image = new Image();
      image.alt = "";
      worldKit.picture(image,row.file);
      panel.append(image);
    } else {
      const preview = element("pre","");
      row.file.text().then(t => preview.textContent = row.type==="calendar" ?
        JSON.parse(t).months.map(m => m.name).join("  ·  ") : t);
      panel.append(preview);
    }
    const actions = document.createElement("div");
    function button(label,fn) {
      const b = element("button",label);
      b.onclick = fn;
      actions.append(b);
    }
    button("Save "+ext(row.type).toUpperCase(),() => download(row.file,filename(row,i)));
    if (row.height) {
      button("Heightmap",() => download(row.height,heightName(row,i)));
    }
    if (row.height || row.type==="calendar") {
      const edit = element("a","Reopen");
      edit.href = row.height ? "/free-tools/islands/#"+row.settingsHash : "/calendar-maker/#kit="+row.id;
      actions.append(edit);
    }
    button("Remove",async () => {
      if (!confirm("Remove “"+row.title+"” from this browser?")) return;
      try {
        await worldKit.remove(row.id);
        say("Removed “"+row.title+"”.");
      } catch { say("Could not remove this piece."); }
    });
    panel.append(element("small",kinds[row.type]),element("h3",row.title),actions);
    return panel;
  }
  let signature;
  worldKit.observe(rows => {
    const ids = rows.map(row=>row.id).join();
    if (signature===ids) return;
    signature = ids;
    $("kit-grid").replaceChildren(...rows.map(card).reverse());
    $("kit-empty").hidden = !!rows.length;
    $("pack").disabled = !rows.length;
    const bytes = rows.reduce((n,r)=>n+size(r),0);
    const label = bytes<1048576 ? Math.ceil(bytes/1024)+" KB" : (bytes/1048576).toFixed(1)+" MB";
    $("pack").textContent = rows.length ? "Download kit · "+label+" ZIP" : "Download kit · ZIP";
  });
  $("pack").onclick = async () => {
    $("pack").disabled = true;
    say("Gathering files…");
    try { await pack(await worldKit.list()); say("Kit ready. Unzip the files to use them on desktop."); }
    catch { say("Couldn't create the kit. Try downloading the individual files."); }
    finally { $("pack").disabled = false; }
  };
  $("restore").onclick = () => $("archive").click();
  $("archive").onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    let rows;
    try { rows = await unpack(file); }
    catch { say("Couldn’t read this kit. Choose the original ZIP from Download kit."); return; }
    try {
      await worldKit.add(rows);
      await worldKit.refresh();
      say("Added "+rows.length+" from your kit.");
    } catch (error) { say(error.message); }
  };
})();
