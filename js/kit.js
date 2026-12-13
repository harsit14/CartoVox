// The seven workbenches share one local collection. Read-only visits never save a project.
const worldKit = (() => {
  const $ = selector => document.querySelector(selector);
  const kinds = {islands:"Island", flags:"Flag", names:"Names", travel:"Journey",
    stars:"Constellation", tokens:"Token", calendar:"Calendar"};
  const status = $("#kit-status");
  const say = message => { if (status) status.textContent = message; };
  const limit = 64 * 1024 * 1024;
  const size = row => (row.file.size ?? row.file.byteLength) + (row.height?.size ?? row.height?.byteLength ?? 0);
  const problem = "Local storage is unavailable. Allow site data or download individual files.";
  let database;
  const open = () => database ||= new Promise((resolve,reject) => {
    const request = indexedDB.open("cartovox-kit",1);
    request.onupgradeneeded = () => request.result.createObjectStore("pieces",{keyPath:"id",autoIncrement:true});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  async function transaction(mode,action) {
    const connection = await open();
    return new Promise((resolve,reject) => {
      const tx = connection.transaction("pieces",mode);
      const store = tx.objectStore("pieces");
      const query = store.getAll();
      let result;
      query.onsuccess = () => {
        try { result = action(store,query.result); }
        catch (error) { reject(error); tx.abort(); }
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(new Error(problem));
    });
  }
  // Private WebKit stores reject Blob objects in IndexedDB. Persist the
  // exact bytes and rebuild the file objects only when needed.
  async function add(rows) {
    const records = await Promise.all(rows.map(async row => ({
      ...row, file:await row.file.arrayBuffer(), height:await row.height?.arrayBuffer()
    })));
    return transaction("readwrite",(store,all) => {
      const combined = all.concat(rows);
      if (combined.length > 40 || combined.reduce((n,r) => n+size(r),0)>limit) {
        throw new Error("This kit holds 40 pieces or 64 MB. Export a backup and remove a few pieces first.");
      }
      if (combined.some(r => r.file.byteLength > (["calendar","travel","names"].includes(r.type) ? 256*1024 : 8*1024*1024))) {
        throw new Error("This piece is too large to pack. Download it separately.");
      }
      for (const record of records) store.add(record);
    });
  }
  const list = () => transaction("readonly",(_,rows) => rows.map(row => ({
    ...row, file:new Blob([row.file], {type:row.type==="calendar" ? "application/json" :
      ["names","travel"].includes(row.type) ? "text/plain" : "image/png"}),
    height:row.height && new Blob([row.height], {type:"image/png"})
  })));
  const subscribers = [];
  async function refresh() {
    try {
      const rows = subscribers.length ? await list() : null;
      const count = rows ? rows.length : await new Promise((resolve,reject) => {
        open().then(db => {
          const query = db.transaction("pieces").objectStore("pieces").count();
          query.onsuccess = () => resolve(query.result);
          query.onerror = () => reject(query.error);
        }).catch(reject);
      });
      document.querySelectorAll("[data-kit-count]").forEach(el => el.textContent = count);
      for (const render of subscribers) render(rows);
    } catch { say(problem); }
  }
  function observe(render) { subscribers.push(render); }
  window.addEventListener("pageshow",refresh);
  document.addEventListener("visibilitychange",() => { if (!document.hidden) refresh(); });

  function connect(type,make) {
    const save = $("#kit-save");
    save.onclick = async () => {
      save.disabled = true;
      say("Packing your " + kinds[type].toLowerCase() + "…");
      try {
        const item = await make();
        item.title = item.title.trim().slice(0,90) || kinds[type];
        await add([{type,...item}]);
        await refresh();
        say("Saved “" + item.title + "” in this browser.");
      } catch (error) { say(error.name === "Error" && error.message || problem); }
      finally { save.disabled = false; }
    };
  }
  function bitmap(canvas) {
    return new Promise((resolve,reject) => canvas.toBlob(blob =>
      blob ? resolve(blob) : reject(new Error("The picture could not be saved."))));
  }
  async function illustration(svg,w,h) {
    const image = new Image();
    image.src = "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d").drawImage(image,0,0,w,h);
    return bitmap(canvas);
  }
  function picture(image,file) {
    const reader = new FileReader();
    reader.onload = () => image.src = reader.result;
    reader.readAsDataURL(file);
  }
  async function names() {
    const rows = (await list()).filter(row => row.type==="names").reverse();
    const lists = await Promise.all(rows.map(row => row.file.text()));
    return [...new Set(lists.flatMap(t => t.split("\n")).filter(Boolean))];
  }
  async function remove(id) {
    await transaction("readwrite",store => { store.delete(id); });
    await refresh();
  }
  return {connect, observe, refresh, add, list, remove, size, limit, kinds, say, bitmap, illustration, picture, names};
})();
