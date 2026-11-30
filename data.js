import themes from "./data-assets.js";

const byId = id => document.getElementById(id);
const chart = byId("chart");
const tray = byId("data-tray");
const status = byId("data-status");
const teacher = byId("teacher");
const entry = byId("teacher-entry");
let themeIndex = -1;
let columns, stacks, counts, placed, remaining, drag, hint;
let locked = false;
let demonstrated = false;
let advanceTimer;

function picture(item) {
  const img = new Image();
  img.src = item.src;
  img.alt = item.name;
  img.draggable = false;
  return img;
}

function quantities() {
  let values, max;
  do {
    values = Array.from({length: 4}, () => 1 + Math.floor(Math.random() * 9));
    max = Math.max(...values);
  } while (values.filter(value => value === max).length !== 1);
  return values;
}

function shuffle(values) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

function startRound() {
  locked = false;
  themeIndex = (themeIndex + 1) % themes.length;
  const items = themes[themeIndex];
  counts = quantities();
  placed = [0, 0, 0, 0];
  remaining = counts.reduce((a, b) => a + b, 0);
  stacks = [];
  columns = items.map((item, kind) => {
    const column = document.createElement("div");
    column.className = "data-column";
    column.dataset.column = kind;
    column.setAttribute("aria-label", item.name + "の列");
    const stack = document.createElement("div");
    stack.className = "data-stack";
    const slots = Array.from({length: 9}, () => {
      const slot = document.createElement("div");
      slot.className = "data-slot";
      return slot;
    });
    stack.append(...slots);
    stacks.push(slots);
    const label = document.createElement("div");
    label.className = "data-kind";
    label.append(picture(item));
    column.append(stack, label);
    return column;
  });
  chart.replaceChildren(...columns);
  const pieces = shuffle(counts.flatMap((count, kind) => Array(count).fill(kind)));
  tray.replaceChildren(...pieces.map(kind => {
    const piece = document.createElement("div");
    piece.className = "data-piece";
    piece.dataset.kind = kind;
    piece.append(picture(items[kind]));
    return piece;
  }));
  status.textContent = "";
  if (!demonstrated && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    requestAnimationFrame(() => {
      const first = tray.firstElementChild;
      if (demonstrated || drag || !first.offsetWidth) return;
      demonstrated = true;
      const from = first.getBoundingClientRect();
      const to = stacks[Number(first.dataset.kind)][0].getBoundingClientRect();
      const area = byId("activity").getBoundingClientRect();
      hint = document.createElement("span");
      hint.className = "drag-guide";
      hint.textContent = "☝";
      hint.setAttribute("aria-hidden", "true");
      hint.style.left = from.x + from.width / 2 - area.x + "px";
      hint.style.top = from.y + from.height / 2 - area.y + "px";
      hint.style.setProperty("--dx", to.x + to.width / 2 - from.x - from.width / 2 + "px");
      hint.style.setProperty("--dy", to.y + to.height / 2 - from.y - from.height / 2 + "px");
      const marker = hint;
      marker.addEventListener("animationend", () => marker.remove(), {once: true});
      byId("activity").append(marker);
    });
  }
}

function hit(event) {
  return document.elementFromPoint(event.clientX, event.clientY)?.closest(".data-column");
}

function move(event) {
  drag.ghost.style.left = event.clientX + "px";
  drag.ghost.style.top = event.clientY + "px";
  const column = hit(event);
  if (column !== drag.column) {
    drag.column?.classList.remove("over");
    column?.classList.add("over");
    drag.column = column;
  }
}

function clearDrag() {
  if (!drag) return;
  drag.ghost.remove();
  drag.column?.classList.remove("over");
  drag.piece.classList.remove("held");
  drag = undefined;
}

function scheduleNext() {
  if (!locked || teacher.open) return;
  clearTimeout(advanceTimer);
  advanceTimer = setTimeout(startRound, 2200);
}

tray.addEventListener("pointerdown", event => {
  const piece = event.target.closest(".data-piece");
  if (locked || drag || teacher.open || event.button !== 0 || !piece || piece.classList.contains("placed")) return;
  event.preventDefault();
  demonstrated = true;
  hint?.remove();
  const ghost = piece.firstElementChild.cloneNode();
  ghost.className = "data-ghost";
  ghost.alt = "";
  ghost.style.width = Math.max(48, piece.offsetWidth) + "px";
  ghost.style.height = Math.max(42, piece.offsetHeight) + "px";
  document.body.append(ghost);
  piece.classList.add("held");
  drag = {piece, ghost, id: event.pointerId};
  tray.setPointerCapture(event.pointerId);
  move(event);
});
tray.addEventListener("pointermove", event => {
  if (event.pointerId === drag?.id) move(event);
});
tray.addEventListener("pointerup", event => {
  if (event.pointerId !== drag?.id) return;
  const {piece} = drag;
  const column = hit(event);
  clearDrag();
  if (!column) return;
  const kind = Number(piece.dataset.kind);
  if (Number(column.dataset.column) !== kind) {
    column.classList.add("wrong");
    setTimeout(() => column.classList.remove("wrong"), 280);
    return;
  }
  stacks[kind][placed[kind]++].append(piece.firstElementChild);
  piece.classList.add("placed");
  remaining--;
  if (remaining !== 0) return;
  locked = true;
  const winner = counts.indexOf(Math.max(...counts));
  columns[winner].classList.add("winner");
  status.textContent = themes[themeIndex][winner].name + "が いちばん おおい";
  scheduleNext();
});
for (const type of ["pointercancel", "lostpointercapture"]) {
  tray.addEventListener(type, event => { if (event.pointerId === drag?.id) clearDrag(); });
}
tray.addEventListener("contextmenu", event => event.preventDefault());
let hold;
entry.addEventListener("pointerdown", event => {
  if (event.button !== 0 || teacher.open) return;
  clearTimeout(advanceTimer);
  entry.setPointerCapture(event.pointerId);
  hold = setTimeout(() => {
    clearDrag();
    teacher.showModal();
  }, 2000);
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  entry.addEventListener(type, () => {
    clearTimeout(hold);
    scheduleNext();
  });
}
entry.addEventListener("contextmenu", event => event.preventDefault());
byId("resume").addEventListener("click", () => teacher.close());
teacher.addEventListener("close", scheduleNext);
startRound();
