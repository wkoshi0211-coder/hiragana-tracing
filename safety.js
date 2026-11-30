import art from "./safety-assets.js";
import {showAnswer} from "./social-feedback.js";

const phases = [
  {
    description: "左に消防署、右に交番",
    zones: [[11.4, 71, 36.8, 26], [52, 71, 37, 26]],
    names: ["消防署", "交番"],
    questions: [[0,0],[1,1],[3,0],[5,1],[4,0],[6,1],[8,0],[9,1]],
  },
  {
    description: "左に火事、中央に交通事故、右の公園にけがをした人",
    zones: [[8.5, 56, 22, 20], [37, 62, 22, 21], [77, 56, 22, 20]],
    names: ["火事の家", "交通事故の現場", "けがをした人のいる公園"],
    questions: [[3,0],[5,1],[7,2],[0,0],[1,1],[2,2]],
  },
];

const byId = id => document.getElementById(id);
const scene = byId("scene");
const targets = byId("targets");
const progress = byId("progress");
const holder = byId("card-holder");
const again = byId("again");
const status = byId("status");
const teacher = byId("teacher");

let phaseIndex = 0;
let step;
let photo, drag, guide;
let busy, advanceTimer;
let tried = false;
let answering = false;

function showPhase() {
  step = 0;
  busy = false;
  const phase = phases[phaseIndex];
  scene.src = art.scenes[phaseIndex];
  scene.alt = phase.description;
  targets.replaceChildren(...phase.zones.map(([x, y, width, height], index) => {
    const zone = document.createElement("div");
    zone.className = "safety-target";
    zone.dataset.zone = index;
    if (phaseIndex === 1) zone.classList.add("dispatch");
    zone.setAttribute("aria-label", phase.names[index]);
    Object.assign(zone.style, {left:x+"%", top:y+"%", width:width+"%", height:height+"%"});
    return zone;
  }));
  progress.replaceChildren(...phase.questions.map(() => document.createElement("i")));
  showCard();
}

function showCard() {
  const [item] = phases[phaseIndex].questions[step];
  const entry = art.cards[item];
  photo = new Image();
  photo.className = "safety-card";
  photo.alt = entry.name;
  photo.src = entry.src;
  photo.draggable = false;
  holder.replaceChildren(photo);
  if (tried || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  requestAnimationFrame(() => {
    if (tried || !photo.offsetWidth) return;
    tried = true;
    const root = byId("activity");
    const area = root.getBoundingClientRect();
    const from = photo.getBoundingClientRect();
    const to = targets.firstElementChild.getBoundingClientRect();
    guide = document.createElement("span");
    guide.className = "drag-guide";
    guide.textContent = "☝";
    guide.setAttribute("aria-hidden", "true");
    guide.style.left = from.x + from.width / 2 - area.x + "px";
    guide.style.top = from.y + from.height / 2 - area.y + "px";
    guide.style.setProperty("--dx", to.x + to.width / 2 - from.x - from.width / 2 + "px");
    guide.style.setProperty("--dy", to.y + to.height / 2 - from.y - from.height / 2 + "px");
    guide.addEventListener("animationend", () => guide?.remove(), {once:true});
    root.append(guide);
  });
}

function destination(x, y) {
  return document.elementFromPoint(x, y)?.closest(".safety-target");
}

function move(event) {
  drag.preview.style.left = event.clientX + "px";
  drag.preview.style.top = event.clientY + "px";
  const next = destination(event.clientX, event.clientY);
  if (next === drag.zone) return;
  drag.zone?.classList.remove("over");
  next?.classList.add("over");
  drag.zone = next;
}

function stop() {
  if (!drag) return;
  drag.preview.remove();
  drag.zone?.classList.remove("over");
  photo.classList.remove("held");
  drag = undefined;
}

function advance() {
  const phase = phases[phaseIndex];
  const placed = targets.querySelector(".correct");
  if (phaseIndex === 0) placed?.replaceChildren();
  placed?.classList.remove("correct");
  step++;
  if (step < phase.questions.length) {
    busy = false;
    showCard();
  } else if (phaseIndex + 1 < phases.length) {
    phaseIndex++;
    showPhase();
  } else {
    again.hidden = false;
    status.textContent = "すべての課題ができました";
  }
}

function scheduleAdvance() {
  if (busy && !answering && again.hidden && !teacher.open) {
    clearTimeout(advanceTimer);
    advanceTimer = setTimeout(advance, step + 1 === phases[phaseIndex].questions.length ? 950 : 420);
  }
}

holder.addEventListener("pointerdown", event => {
  if (busy || drag || event.target !== photo || event.button !== 0) return;
  event.preventDefault();
  tried = true;
  guide?.remove();
  const preview = photo.cloneNode();
  preview.className = "safety-drag";
  preview.alt = "";
  preview.style.width = photo.offsetWidth + "px";
  preview.style.height = photo.offsetHeight + "px";
  document.body.append(preview);
  drag = {id:event.pointerId, preview, zone:null};
  photo.classList.add("held");
  holder.setPointerCapture(event.pointerId);
  move(event);
});
holder.addEventListener("pointermove", event => {
  if (event.pointerId === drag?.id) move(event);
});
holder.addEventListener("pointerup", async event => {
  if (event.pointerId !== drag?.id) return;
  const target = destination(event.clientX, event.clientY);
  stop();
  const phase = phases[phaseIndex];
  const [, answer] = phase.questions[step];
  const correct = target && Number(target.dataset.zone) === answer;
  busy = true;
  answering = true;
  status.textContent = correct ? "せいかい" : "もういちど";
  await showAnswer(correct);
  answering = false;
  if (!correct) {
    busy = false;
    return;
  }
  holder.replaceChildren();
  target.append(photo);
  photo.className = "";

  target.classList.add("correct");
  progress.children[step].classList.add("done");
  status.textContent = phase.names[answer] + "に とどきました";
  scheduleAdvance();
});
for (const type of ["pointercancel","lostpointercapture"]) {
  holder.addEventListener(type, event => { if (event.pointerId === drag?.id) stop(); });
}
holder.addEventListener("contextmenu", event => event.preventDefault());
again.addEventListener("click", () => location.assign("town.html"));

const entry = byId("teacher-entry");
let hold;
entry.addEventListener("pointerdown", event => {
  if (answering || event.button !== 0 || teacher.open) return;
  entry.setPointerCapture(event.pointerId);
  clearTimeout(advanceTimer);
  hold = setTimeout(() => {
    stop();
    teacher.showModal();
  }, 2000);
});
for (const type of ["pointerup","pointercancel","lostpointercapture"]) {
  entry.addEventListener(type, () => {
    clearTimeout(hold);
    scheduleAdvance();
  });
}
entry.addEventListener("contextmenu", event => event.preventDefault());
byId("resume").addEventListener("click", () => teacher.close());
teacher.addEventListener("close", scheduleAdvance);
showPhase();
