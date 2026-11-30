import places from "./town-assets.js";
import {showAnswer} from "./social-feedback.js";

const byId = id => document.getElementById(id);
const map = byId("map");
const tray = byId("tray");
const progress = byId("progress");
let nextActivity;
const status = byId("status");
const teacher = byId("teacher");
const cards = places.map((place, index) => {
  const card = document.createElement("div");
  card.className = "town-place";
  card.dataset.place = index;
  card.style.left = place.x + "%";
  card.style.top = place.y + "%";
  const image = new Image();
  image.src = place.art;
  image.alt = "";
  const name = document.createElement("span");
  name.textContent = place.name;
  card.append(image, name);
  map.append(card);
  return card;
});
const dots = places.map(() => {
  const dot = document.createElement("i");
  progress.append(dot);
  return dot;
});

let deck, step, photo, drag, guide;
let demonstrated = false;
let answering = false;

function start() {
  deck = places.map((_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  step = 0;
  cards.forEach((card, index) => {
    card.classList.remove("matched", "retry", "over");
    card.firstElementChild.src = places[index].art;
  });
  dots.forEach(dot => dot.classList.remove("filled"));

  showPhoto();
}

function showPhoto() {
  const target = deck[step];
  if (target === undefined) {
    tray.replaceChildren();
    scheduleNextActivity();
    status.textContent = "６か所の写真がそろいました";
    return;
  }
  photo = new Image();
  photo.className = "photo-card";
  photo.alt = places[target].name + "の写真";
  photo.src = places[target].photo;
  photo.draggable = false;
  tray.replaceChildren(photo);
  if (!demonstrated && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    requestAnimationFrame(() => {
      if (drag || demonstrated || !photo.offsetWidth) return;
      demonstrated = true;
      const from = photo.getBoundingClientRect();
      const to = cards[target].getBoundingClientRect();
      const area = byId("activity").getBoundingClientRect();
      guide = document.createElement("span");
      guide.className = "drag-guide";
      guide.setAttribute("aria-hidden", "true");
      guide.textContent = "☝";
      guide.style.left = from.x + from.width / 2 - area.x + "px";
      guide.style.top = from.y + from.height / 2 - area.y + "px";
      guide.style.setProperty("--dx", to.x + to.width / 2 - from.x - from.width / 2 + "px");
      guide.style.setProperty("--dy", to.y + to.height / 2 - from.y - from.height / 2 + "px");
      const hint = guide;
      hint.addEventListener("animationend", () => hint.remove(), {once: true});
      byId("activity").append(hint);
    });
  }
}

function hovered(x, y) {
  const card = document.elementFromPoint(x, y)?.closest(".town-place");
  return card && !card.classList.contains("matched") ? card : null;
}

function move(event) {
  const {clientX: x, clientY: y} = event;
  drag.preview.style.left = x + "px";
  drag.preview.style.top = y + "px";
  const candidate = hovered(x, y);
  if (candidate === drag.target) return;
  drag.target?.classList.remove("over");
  candidate?.classList.add("over");
  drag.target = candidate;
}

function stop() {
  if (!drag) return;
  drag.preview.remove();
  drag.target?.classList.remove("over");
  photo.classList.remove("grabbed");
  drag = undefined;
}

tray.addEventListener("pointerdown", event => {
  if (answering || drag || event.target !== photo || event.button !== 0) return;
  event.preventDefault();
  demonstrated = true;
  guide?.remove();
  const preview = photo.cloneNode();
  preview.className = "photo-drag";
  preview.alt = "";
  preview.style.width = photo.offsetWidth + "px";
  document.body.append(preview);
  drag = {pointer: event.pointerId, preview, target: null};
  photo.classList.add("grabbed");
  tray.setPointerCapture(event.pointerId);
  move(event);
});
tray.addEventListener("pointermove", event => {
  if (event.pointerId === drag?.pointer) move(event);
});
tray.addEventListener("pointerup", async event => {
  if (event.pointerId !== drag?.pointer) return;
  const destination = hovered(event.clientX, event.clientY);
  stop();
  const i = destination ? Number(destination.dataset.place) : -1;

  const correct = i === deck[step];
  answering = true;
  status.textContent = correct ? "せいかい" : "もういちど";
  await showAnswer(correct);
  answering = false;
  if (!correct) return;
  destination.firstElementChild.src = places[i].photo;
  destination.classList.add("matched");
  dots[step].classList.add("filled");
  status.textContent = places[i].name + "に写真を置きました";
  step++;
  showPhoto();
});
for (const type of ["pointercancel", "lostpointercapture"]) {
  tray.addEventListener(type, event => {
    if (event.pointerId === drag?.pointer) stop();
  });
}
tray.addEventListener("contextmenu", event => event.preventDefault());


function scheduleNextActivity() {
  if (step !== deck.length || teacher.open) return;
  clearTimeout(nextActivity);
  nextActivity = setTimeout(() => location.assign("safety.html"), 1500);
}

const entry = byId("teacher-entry");
let hold;
entry.addEventListener("pointerdown", event => {
  if (answering || event.button !== 0 || teacher.open) return;
  entry.setPointerCapture(event.pointerId);
  clearTimeout(nextActivity);
  hold = setTimeout(() => {
    stop();
    teacher.showModal();
  }, 2000);
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  entry.addEventListener(type, () => { clearTimeout(hold); scheduleNextActivity(); });
}
entry.addEventListener("contextmenu", event => event.preventDefault());
byId("resume").addEventListener("click", () => teacher.close());
teacher.addEventListener("close", scheduleNextActivity);
start();
