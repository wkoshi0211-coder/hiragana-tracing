import groups from "./science-assets.js";

if (new URLSearchParams(location.search).get("task") === "living") startActivity();

function startActivity() {
  const $ = (id) => document.getElementById(id);
  const stage = $("stage");
  const sample = $("sample");
  const choices = $("choices");
  const target = $("target");
  const shelf = $("shelf");
  const shelfRows = $("shelf-rows");
  const teacher = $("teacher");
  const entry = $("teacher-entry");
  const titles = ["むしの たな", "はなの たな"];

  $("science-menu").hidden = true;
  $("activity").hidden = false;
  document.title = "生き物の写真合わせ｜理科";

  let kind = 0;
  let deck, index, slots, overlay, drag, hold, holdPointer, guideOption;

  function node(tag, className) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    return el;
  }

  function picture(species, photo, description) {
    const img = node("img");
    img.src = species.photos[photo];
    img.alt = description + species.name;
    img.draggable = false;
    return img;
  }

  function shuffle(items) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function rebuildShelf() {
    const group = groups[kind];
    deck = shuffle(group);
    index = 0;
    slots = [];
    $("shelf-title").textContent = titles[kind];
    shelfRows.replaceChildren(...Array.from({ length: 2 }, () => {
      const row = node("div", "shelf-row");
      for (let i = 0; i < 5; i++) {
        const slot = node("div", "shelf-slot");
        row.append(slot);
        slots.push(slot);
      }
      return row;
    }));
  }

  function showQuestion() {
    const species = deck[index];
    const first = Math.random() < .5 ? 0 : 1;
    const second = index % 3 === 0 ? first : 1 - first;
    const alternatives = shuffle(groups[kind].filter((entry) => entry !== species)).slice(0, 2);
    const options = shuffle([
      { species, photo: second, match: true },
      ...alternatives.map((entry) => ({ species: entry, photo: Math.random() < .5 ? 0 : 1, match: false })),
    ]);
    sample.replaceChildren(picture(species, first, "見本 "));
    choices.replaceChildren(...options.map((option) => {
      const tile = node("div", "science-option");
      tile.dataset.token = "";
      tile.dataset.match = String(option.match);
      tile.append(picture(option.species, option.photo, ""));
      if (option.match) guideOption = tile;
      return tile;
    }));
  }

  function finishQuestion(tile) {
    const slot = slots[index++];
    slot.append(tile.firstElementChild.cloneNode(true));
    slot.classList.add("filled");
    if (index === slots.length) {
      overlay?.remove();
      const completed = node("div", "shelf-overlay");
      const title = node("h2");
      title.textContent = titles[kind];
      const rows = shelfRows.cloneNode(true);
      rows.removeAttribute("id");
      const message = node("p");
      message.textContent = "できあがり！";
      completed.append(title, rows, message);
      completed.setAttribute("aria-hidden", "true");
      shelf.append(completed);
      overlay = completed;
      completed.addEventListener("animationend", (event) => {
        if (event.target !== completed) return;
        completed.remove();
        if (overlay === completed) overlay = null;
      });
      kind = (kind + 1) % groups.length;
      rebuildShelf();
    }
    showQuestion();
  }

  function overTarget(x, y) {
    const hit = document.elementFromPoint(x, y);
    return hit === target || target.contains(hit);
  }

  function move(event) {
    if (drag?.pointer !== event.pointerId) return;
    drag.ghost.style.left = event.clientX + "px";
    drag.ghost.style.top = event.clientY + "px";
    target.classList.toggle("over", overTarget(event.clientX, event.clientY));
  }

  function stopDrag() {
    if (!drag) return;
    const attempt = drag;
    drag = null;
    attempt.ghost.remove();
    attempt.tile.classList.remove("dragging");
    target.classList.remove("over");
    if (stage.hasPointerCapture(attempt.pointer)) stage.releasePointerCapture(attempt.pointer);
    return attempt.tile;
  }

  stage.addEventListener("pointerdown", (event) => {
    const tile = event.target.closest(".science-option");
    if (!tile || drag || teacher.open || event.button !== 0) return;
    event.preventDefault();
    stage.querySelector(".photo-hint")?.remove();
    const ghost = tile.cloneNode(true);
    ghost.removeAttribute("data-token");
    ghost.setAttribute("aria-hidden", "true");
    ghost.classList.add("drag-image");
    const bounds = tile.getBoundingClientRect();
    ghost.style.width = bounds.width + "px";
    ghost.style.height = bounds.height + "px";
    document.body.append(ghost);
    drag = { pointer: event.pointerId, tile, ghost };
    tile.classList.add("dragging");
    stage.setPointerCapture(event.pointerId);
    move(event);
  });
  stage.addEventListener("pointermove", move);
  stage.addEventListener("pointerup", (event) => {
    if (drag?.pointer !== event.pointerId) return;
    const inTarget = overTarget(event.clientX, event.clientY);
    const tile = stopDrag();
    if (!inTarget) return;
    if (tile.dataset.match === "true") {
      finishQuestion(tile);
    } else {
      tile.classList.add("returning");
      tile.addEventListener("animationend", () => tile.classList.remove("returning"), { once: true });
    }
  });
  stage.addEventListener("pointercancel", (event) => {
    if (drag?.pointer === event.pointerId) stopDrag();
  });
  stage.addEventListener("lostpointercapture", (event) => {
    if (drag?.pointer === event.pointerId && !stage.hasPointerCapture(event.pointerId)) stopDrag();
  });

  function clearHold() {
    clearTimeout(hold);
    holdPointer = null;
  }
  entry.addEventListener("pointerdown", (event) => {
    if (holdPointer != null || event.button !== 0) return;
    holdPointer = event.pointerId;
    entry.setPointerCapture(holdPointer);
    hold = setTimeout(() => {
      clearHold();
      stopDrag();
      teacher.showModal();
    }, 2000);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    entry.addEventListener(type, (event) => { if (event.pointerId === holdPointer) clearHold(); });
  }
  entry.addEventListener("contextmenu", (event) => event.preventDefault());
  $("resume").addEventListener("click", () => teacher.close());

  rebuildShelf();
  showQuestion();
  requestAnimationFrame(() => {
    if (!stage.clientWidth || drag) return;
    const stageBox = stage.getBoundingClientRect();
    const from = guideOption.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const x = from.x + from.width / 2, y = from.y + from.height / 2;
    const hint = node("span", "photo-hint");
    hint.textContent = "☝";
    hint.setAttribute("aria-hidden", "true");
    hint.style.left = x - stageBox.x + "px";
    hint.style.top = y - stageBox.y + "px";
    hint.style.setProperty("--dx", to.x + to.width / 2 - x + "px");
    hint.style.setProperty("--dy", to.y + to.height / 2 - y + "px");
    stage.append(hint);
    hint.addEventListener("animationend", () => hint.remove());
  });
}

