(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  // Each sound set supplies opening syllables, stems and subject-specific endings.
  const sounds = {
    flow: {
      start: "Ae Va La E Il O Ca Mi Li Ve Fa El Sa Lo",
      stems: "lar vel na ri ren val sel ra lan li ver lon lis mir",
      Town: "ion ith ale en ora is ar ella on iel os",
      Person: "a ian ia ys in el ena io an eth as",
      Kingdom: "ia oria esse ara ien aris anor ithia os ea",
      River: "ine aen elis ava inna ia eth is sa a"
    },
    stone: {
      start: "Dur Ka Vro Dra Kor Skar Gre Bal Ta Gor Ha Dor",
      stems: "gar dun kar gra dar rok dro kal gen var kin gor dal zan",
      Town: "hold heim tor gard an ak hall burg um ek",
      Person: "ik a in uth i or un ak ra is",
      Kingdom: "ath ad ar ond an mark ia um os ak",
      River: "ak en da run ar a es ik orn an"
    },
    wind: {
      start: "Thae Se I Sha Ha Sy Fi Sio He A Sui Thi",
      stems: "sha thel hi sil tha sen shen fa thir ssa saf hau shi hes",
      Town: "wick en mere eth vale haven in es as end",
      Person: "ah en i ael ie ia as ir yn ai",
      Kingdom: "is an ae inor os en ea ara ai ath",
      River: "a il en ish is ai ath i sh an"
    },
    tide: {
      start: "Ao Na Lua Ko Om U Ma Pa To O Ru Io",
      stems: "lo nui mo lan koa no ma nohi ta ru nei ka lu po",
      Town: "ai loa a o uma iki ulu ano e roa",
      Person: "a io e u o ia ei oa i ani",
      Kingdom: "ana oa ua ari ulu ai loa eia ara umi",
      River: "oa au ia aka ena i a u oli e"
    }
  };
  const placeWords = {
    Island: ["Isle", "Cay", "Atoll", "Haven"],
    Mountain: ["Peak", "Crown", "Crag", "Spire"],
    Forest: ["Wood", "Grove", "Wilds", "Weald"],
    Fortress: ["Keep", "Hold", "Citadel", "Watch"],
    House: ["House"]
  };
  const kept = new Set();
  const pick = words => words[Math.floor(Math.random() * words.length)];
  let batch;
  function join(first, end) {
    if (first.toLowerCase().endsWith(end[0])) return first + end.slice(1);
    return first + end;
  }
  function chip(name) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = name;
    b.setAttribute("aria-pressed", String(kept.has(name)));
    b.setAttribute("aria-label", "Star " + name);
    b.addEventListener("click", () => {
      const index = [...$("kept").children].indexOf(b);
      if (kept.has(name)) kept.delete(name);
      else kept.add(name);
      for (const item of $("batch").children) {
        item.setAttribute("aria-pressed", String(kept.has(item.textContent)));
      }
      $("picks").hidden = !kept.size;
      $("kept").replaceChildren(...Array.from(kept, chip));
      if (index >= 0) ($("kept").children[index] || $("kept").lastChild || $("roll")).focus();
      toolOutput.announce(kept.size + " starred");
    });
    return b;
  }
  function generate() {
    const style = sounds[$("sound").value];
    const start = style.start.split(" ");
    const root = $("root").value.trim();
    const subject = $("subject").value;
    const size = Number($("count").value);
    const length = $("length").value;
    const endings = (style[subject] || style.Town).split(" ");
    const stems = style.stems.split(" ");
    const results = new Set();
    // Draw from a finite set of stem/ending pairs, even with a shared root.
    const pairs = stems.flatMap(stem => endings.map(end => [stem, end]));
    while (pairs.length && results.size < size) {
      const [stem, end] = pairs.splice(Math.floor(Math.random() * pairs.length), 1)[0];
      let first = root || pick(start);
      if (length === "long") first = join(first, pick(stems));
      const base = length === "short" && !root ? first : join(first, stem);
      let name = join(base, end);
      if (length === "short" && root) name = join(root, stem + end[0]);
      if (subject === "House") name = "House " + name;
      else if (placeWords[subject]) name += " " + pick(placeWords[subject]);
      results.add(name);
    }
    batch = [...results];
    $("batch").replaceChildren(...batch.map(chip));
    toolOutput.announce(batch.length + " names generated.");
  }
  $("roll").onclick = generate;
  document.querySelectorAll(".name-bench select").forEach(select => select.onchange = generate);
  $("root").onkeydown = e => { if (e.key === "Enter") generate(); };
  $("copy-batch").onclick = () => toolOutput.copy(batch.join("\n"));
  $("copy-list").onclick = () => toolOutput.copy([...kept].join("\n"));
  $("save-list").onclick = () => toolOutput.download(new Blob([[...kept].join("\n")], { type: "text/plain;charset=utf-8" }), "names.txt");
  generate();
  worldKit.connect("names", () => {
    const names = kept.size ? [...kept] : batch;
    if (!names.length) throw new Error("Generate a few names first.");
    return {title:names.slice(0,3).join(", "),file:new Blob([names.join("\n")],{type:"text/plain"})};
  });
})();
