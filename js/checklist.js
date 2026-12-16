// Keep the HTML catalogue readable and searchable even without scripting.
(() => {
  const filters = document.querySelector(".feature-filters");
  const input = filters.querySelector("input");
  const select = filters.querySelector("select");
  const categories = filters.querySelector(".category-list");
  const status = document.querySelector(".result-status");
  const groups = [...document.querySelectorAll(".feature-group")];
  const names = groups.map(group => group.querySelector("h3").textContent);
  const items = groups.map((group, i) => [...group.querySelectorAll("li")].map(row => ({
    row,
    text: [names[i], row.querySelector("strong").textContent, row.querySelector("a > span").textContent].join(" ").toLowerCase()
  })));
  const all = groups.length;
  let active = 0;

  function render() {
    const query = input.value.trim().toLowerCase();
    const terms = query.split(/\s+/);
    let count = 0;
    groups.forEach((group, i) => {
      let matches = 0;
      for (const {row, text} of items[i]) {
        row.hidden = !terms.every(term => text.includes(term));
        if (!row.hidden) matches++;
      }
      group.hidden = query ? !matches : active !== all && active !== i;
      if (!group.hidden) count += matches;
    });
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(!query && active === i)));
    select.selectedIndex = query ? all : active;
    status.hidden = !query;
    status.querySelector("span").textContent = count ? count + (count === 1 ? " match" : " matches") : "No matches. Try maps, calendars or export.";
  }

  function choose(index) {
    active = index;
    input.value = "";
    render();
    revealResults();
  }

  function revealResults() {
    // An expanded list may have been scrolled past its first rows.
    const body = filters.parentElement;
    if (body.getBoundingClientRect().top < filters.getBoundingClientRect().top) {
      body.scrollIntoView({block: "start", behavior: "instant"});
    }
  }

  const buttons = [...names, "All categories"].map((name, i) => {
    select.add(new Option(name));
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.addEventListener("click", () => choose(i));
    categories.append(button);
    return button;
  });
  select.addEventListener("change", () => choose(select.selectedIndex));
  input.addEventListener("input", () => {
    render();
    revealResults();
  });
  status.querySelector("button").addEventListener("click", () => {
    choose(active);
    input.focus();
  });
  render();
  filters.hidden = false;
})();

// Narrow displays keep the row labels and CartoVox beside one chosen app.
(() => {
  const picker = document.querySelector(".rival-switch");
  const select = picker.querySelector("select");
  const table = document.querySelector(".compare table");
  const headers = [...table.tHead.rows[0].cells];
  headers.slice(2).forEach(cell => select.add(new Option(cell.textContent)));
  const narrow = matchMedia("(max-width: 950px)");
  function updateColumns() {
    picker.hidden = !narrow.matches;
    for (const row of table.rows) {
      if (row.classList.contains("plan-heading")) {
        row.cells[0].colSpan = narrow.matches ? 3 : headers.length;
      } else {
        [...row.cells].slice(2).forEach((cell, i) => {
          cell.hidden = narrow.matches && i !== select.selectedIndex;
        });
      }
    }
  }
  select.addEventListener("change", updateColumns);
  narrow.addEventListener("change", updateColumns);
  updateColumns();
})();
