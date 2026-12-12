// Deep links select an audience and leave the complete feature catalogue below.
(() => {
  const paths = document.querySelector(".paths");
  const choices = [...paths.querySelectorAll("nav a")];
  const views = choices.map(a => document.querySelector(a.hash));
  function choose(index) {
    views[index].querySelector("img").loading = "eager";
    views.forEach((view, i) => {
      view.hidden = i !== index;
      if (i === index) choices[i].setAttribute("aria-current", "true");
      else choices[i].removeAttribute("aria-current");
    });
  }
  function restore() {
    const index = choices.findIndex(link => link.hash === location.hash);
    if (index >= 0 || !location.hash) choose(Math.max(0, index));
  }
  choices.forEach((link, index) => link.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    choose(index);
  }));
  choose(0);
  restore();
  window.addEventListener("hashchange", restore);
})();
