// Filters and paging for guide pages. Every card is in the HTML; this only shows and hides them.
(() => {
  const list = document.querySelector("#guide-list");
  if (!list) return;
  const bar = document.querySelector("#guide-filters");
  const more = document.querySelector("#guide-more");
  const count = document.querySelector("#guide-count");
  const cards = [...list.querySelectorAll(".vc")];
  const PAGE = 24;
  const state = { kind: "", size: 0, price: false, shown: PAGE };
  if (bar) bar.hidden = false;

  function matches(card) {
    if (state.kind && card.dataset.kind !== state.kind) return false;
    if (state.size && !(Number(card.dataset.cap) >= state.size)) return false;
    if (state.price && card.dataset.price !== "1") return false;
    return true;
  }

  function render() {
    const hits = cards.filter(matches);
    cards.forEach((card) => (card.hidden = true));
    hits.slice(0, state.shown).forEach((card) => (card.hidden = false));
    const visible = Math.min(state.shown, hits.length);
    if (count) {
      count.textContent = hits.length
        ? `Showing ${visible} of ${hits.length} venue${hits.length === 1 ? "" : "s"}`
        : "No venues match those filters. Try fewer filters, or post your party and let venues come to you.";
    }
    if (more) {
      more.hidden = hits.length <= state.shown;
      more.textContent = `Show more venues (${hits.length - visible} more)`;
    }
  }

  bar?.addEventListener("click", (event) => {
    const chip = event.target.closest("button.chip");
    if (!chip) return;
    if ("kind" in chip.dataset) {
      state.kind = chip.dataset.kind;
      bar.querySelectorAll("[data-kind]").forEach((b) => {
        const on = b === chip;
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", String(on));
      });
    } else if ("size" in chip.dataset) {
      const size = Number(chip.dataset.size);
      state.size = state.size === size ? 0 : size;
      bar.querySelectorAll("[data-size]").forEach((b) => {
        const on = Number(b.dataset.size) === state.size;
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", String(on));
      });
    } else if ("price" in chip.dataset) {
      state.price = !state.price;
      chip.classList.toggle("on", state.price);
      chip.setAttribute("aria-pressed", String(state.price));
    }
    state.shown = PAGE;
    render();
    if (typeof window.pvfEvent === "function") window.pvfEvent("guide_filtered", { kind: state.kind, size: state.size, price: state.price });
  });

  more?.addEventListener("click", () => {
    state.shown += PAGE;
    render();
  });

  bar?.querySelectorAll("[data-size],[data-price]").forEach((b) => b.setAttribute("aria-pressed", "false"));
  render();
})();
