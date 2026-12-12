/* Shared full-size viewer for the community maps and illustrated instructions. */
(() => {
  "use strict";
  const viewer = document.querySelector("#viewer");
  const scroll = viewer.querySelector(".viewer-scroll");
  const zoom = viewer.querySelector(".picture");
  const caption = viewer.querySelector("span");
  let move, current;

  function show(picture, { src, alt, rect }) {
    const img = picture.querySelector("img");
    if (img.src !== src) img.src = src;
    img.alt = alt;
    if (!rect) return;
    let frame = picture.querySelector(".highlight");
    if (!frame) {
      frame = document.createElement("span");
      frame.className = "highlight";
      picture.append(frame);
    }
    const [left, top, width, height] = rect.map(v => v + "%");
    Object.assign(frame.style, { left, top, width, height });
  }

  function magnify(on) {
    zoom.setAttribute("aria-pressed", String(on));
    const [x, y, w, h] = current.rect || [0, 0, 100, 100];
    scroll.scrollLeft = zoom.offsetWidth * (x + w / 2) / 100 - scroll.clientWidth / 2;
    scroll.scrollTop = zoom.offsetHeight * (y + h / 2) / 100 - scroll.clientHeight / 2;
  }

  function open(images, start, onChange) {
    let index = start;
    move = delta => {
      index = (index + delta + images.length) % images.length;
      current = images[index];
      if (delta && onChange) onChange(index);
      caption.textContent = current.label;
      show(zoom, current);
      const position = () => magnify(Boolean(current.rect && window.innerWidth < 800));
      const img = zoom.querySelector("img");
      img.onload = position;
      if (img.complete) position();
    };
    viewer.showModal();
    move(0);
  }
  zoom.onclick = () => magnify(zoom.getAttribute("aria-pressed") !== "true");
  viewer.querySelector("[data-close]").onclick = () => viewer.close();
  viewer.querySelector("[data-back]").onclick = () => move(-1);
  viewer.querySelector("[data-forward]").onclick = () => move(1);
  viewer.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft") move(-1);
    if (event.key === "ArrowRight") move(1);
  });
  viewer.onclick = e => { if (e.target === viewer) viewer.close(); };

  // Original file links remain available in the credits and without scripting.
  const maps = [...document.querySelectorAll(".community-world-gallery figure > a")];
  const images = maps.map(link => {
    const img = link.querySelector("img");
    const article = link.closest("article");
    const name = article.querySelector("h3").textContent.replace(/\.$/, "");
    const label = name + " · " + link.parentNode.querySelector("b").textContent;
    return { src: img.src, alt: img.alt, label };
  });
  function enhance(link, action) {
    link.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      action();
    });
  }
  maps.forEach((link, i) => {
    link.setAttribute("aria-label", "Enlarge " + images[i].alt);
    enhance(link, () => open(images, i));
  });
  const picks = [...document.querySelectorAll(".exhibit-picks a")];
  if (picks.length) {
    const full = document.querySelector(".exhibit-credit .btn-ghost");
    const art = document.querySelector(".exhibit-art");
    enhance(full, () => open(images, images.findIndex(image => image.src === art.src)));
    picks.forEach(pick => enhance(pick, () => {
      const image = images.find(item => item.src === new URL(pick.dataset.map, document.baseURI).href);
      picks.forEach(other => other.removeAttribute("aria-current"));
      pick.setAttribute("aria-current", "true");
      art.src = full.href = image.src;
      art.alt = image.alt;
      document.querySelector(".exhibit-credit h1").textContent = pick.dataset.title;
      document.querySelector(".byline").textContent = pick.dataset.credit;
      document.querySelector(".exhibit-credit .btn-gold").href = pick.hash;
    }));
  }

  const walks = document.querySelectorAll(".walk");
  if (!walks.length) return;
  const topics = [...document.querySelectorAll(".walk-nav a")];
  const nav = document.querySelector(".walk-nav");
  let marked = -1;
  function markTopic() {
    const edge = nav.getBoundingClientRect().bottom + 10;
    let index = 0;
    while (index + 1 < walks.length && walks[index + 1].getBoundingClientRect().top <= edge) index++;
    if (index === marked) return;
    marked = index;
    topics.forEach((link, i) => {
      if (i === index) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }
  window.addEventListener("scroll", markTopic, { passive: true });
  markTopic();
  walks.forEach(walk => {
    const links = [...walk.querySelectorAll("[data-focus]")];
    const picture = walk.querySelector(".picture");
    const steps = links.map((link, i) => ({
      src: link.href,
      alt: link.querySelector("span").textContent,
      label: (i + 1) + " / " + links.length + " · " + link.querySelector("strong").textContent,
      rect: link.dataset.focus.split(",").map(Number)
    }));
    let index = 0;
    const select = i => {
      index = (i + steps.length) % steps.length;
      const step = steps[index];
      links.forEach(link => link.removeAttribute("aria-current"));
      links[index].setAttribute("aria-current", "step");
      picture.href = step.src;
      show(picture, step);
      walk.querySelector("figcaption span").textContent = step.label;
    };
    links.forEach((link, i) => enhance(link, () => select(i)));
    walk.querySelector("[data-back]").onclick = () => select(index - 1);
    walk.querySelector("[data-forward]").onclick = () => select(index + 1);
    enhance(picture, () => open(steps, index, select));
    select(0);
  });
})();
