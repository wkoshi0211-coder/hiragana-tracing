const shops = [
  ["ケーキ屋さん", "#c65071", ["いちごショート", "チョコケーキ", "ブルーベリータルト", "カップケーキ", "ロールケーキ"]],
  ["花屋さん", "#338162", ["チューリップ", "ひまわり", "バラ", "あじさい", "デイジー"]],
  ["ぬいぐるみ屋さん", "#a46a50", ["くま", "うさぎ", "あひる", "ぞう", "パンダ"]],
  ["おもちゃ屋さん", "#5e69b0", ["ミニカー", "ボール", "こま", "積み木", "木琴"]],
  ["おにぎり屋さん", "#b16d2e", ["梅", "鮭", "焼きおにぎり", "わかめ", "ゆかり"]],
];

const start = 0.22;
const stops = [0.41, 0.64, 0.86];
const fanDuration = 1.35;
const rollingResistance = 0.36;
const speeds = stops.map(stop => {
  const term = rollingResistance * fanDuration / 2;
  return Math.sqrt(term ** 2 + 2 * rollingResistance * (stop - start)) - term;
});
const rotorRates = [0.72, 1.55, 2.8];

const byId = id => document.getElementById(id);
const course = document.querySelector(".course");
const shelfPanel = document.querySelector(".wind-shelf");
const buttons = [...document.querySelectorAll(".wind-controls button")];
const wheels = [...document.querySelectorAll(".wheel")];
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const rotor = byId("rotor").animate([{transform: "rotate(0deg)"}, {transform: "rotate(360deg)"}],
  {duration: 1800, iterations: Infinity});
rotor.pause();

let shop = 0;
let item = 0;
let goal;
let previousGoal = -1;
let busy = false;

function product(element, column, label) {
  element.style.setProperty("--product-x", column * 25 + "%");
  element.style.setProperty("--product-y", shop * 25 + "%");
  element.setAttribute("role", "img");
  element.setAttribute("aria-label", label);
}

function setPosition(position) {
  byId("car").style.left = position * 100 + "%";
  byId("air").style.setProperty("--sail-x", (position * 100 - 5) + "%");
  const rotation = "rotate(" + ((position - start) * 3900) + "deg)";
  wheels.forEach(wheel => { wheel.style.transform = rotation; });
}

function resetCar() {
  setPosition(start);
  byId("cargo").hidden = false;
  byId("delivered").hidden = true;
  delete course.dataset.result;
  byId("wind-status").textContent = "";
}

function newShop() {
  const [name, color] = shops[shop];
  byId("shop-name").textContent = name;
  byId("shop").setAttribute("aria-label", name);
  byId("shop").style.setProperty("--shop-color", color);
  product(byId("shop-sign"), 0, name + "の看板");
  shelfPanel.classList.remove("complete");
  byId("wind-shelf").replaceChildren(...Array.from({length: 5}, () => {
    const slot = document.createElement("div");
    slot.className = "shelf-slot";
    return slot;
  }));
}

function enableControls(enabled) {
  busy = !enabled;
  buttons.forEach(button => {
    button.setAttribute("aria-disabled", String(!enabled));
    if (enabled) button.setAttribute("aria-pressed", "false");
  });
}

function newQuestion() {
  const choices = [0, 1, 2].filter(level => level !== previousGoal);
  goal = previousGoal < 0 ? 0 : choices[Math.floor(Math.random() * choices.length)];
  previousGoal = goal;
  const position = stops[goal] * 100 + "%";
  byId("parking").style.left = position;
  byId("shop").style.left = position;
  product(byId("cargo"), item, shops[shop][2][item]);
  resetCar();
  enableControls(true);
}

function finish(position) {
  if (Math.abs(position - stops[goal]) > 0.045) {
    byId("wind-status").textContent = "もういちど";
    setTimeout(() => {
      resetCar();
      enableControls(true);
    }, 850);
    return;
  }

  course.dataset.result = "correct";
  byId("cargo").hidden = true;
  const name = shops[shop][2][item];
  const card = document.createElement("span");
  card.className = "product";
  product(card, item, name);
  const slot = byId("wind-shelf").children[item];
  slot.append(card);
  slot.classList.add("filled");
  product(byId("delivered"), item, name);
  byId("delivered").hidden = false;
  byId("wind-status").textContent = "とどいた！";
  item++;
  const complete = item === 5;
  if (complete) shelfPanel.classList.add("complete");
  setTimeout(() => {
    if (complete) {
      item = 0;
      shop = (shop + 1) % shops.length;
      newShop();
    }
    newQuestion();
  }, complete ? 1550 : 900);
}

function drive(level) {
  if (busy) return;
  enableControls(false);
  buttons[level].setAttribute("aria-pressed", "true");
  const air = byId("air");
  air.dataset.level = String(level);
  air.style.setProperty("--gust", [1400, 850, 520][level] + "ms");
  rotor.updatePlaybackRate(rotorRates[level]);
  if (!motion.matches) rotor.play();

  const topSpeed = speeds[level];
  const acceleration = topSpeed / fanDuration;
  const coastDuration = topSpeed / rollingResistance;
  const endTime = fanDuration + coastDuration;
  let startedAt;
  function frame(now) {
    startedAt ??= now;
    const elapsed = Math.min((now - startedAt) / 1000, endTime);
    const powered = Math.min(elapsed, fanDuration);
    const coast = Math.max(0, elapsed - fanDuration);
    const position = start + acceleration * powered ** 2 / 2
      + topSpeed * coast - rollingResistance * coast ** 2 / 2;
    if (!motion.matches || elapsed === endTime) setPosition(position);
    if (elapsed >= fanDuration && air.hasAttribute("data-level")) {
      rotor.pause();
      delete air.dataset.level;
    }
    if (elapsed < endTime) requestAnimationFrame(frame);
    else finish(position);
  }
  requestAnimationFrame(frame);
}

buttons.forEach((button, level) => button.addEventListener("click", () => drive(level)));
motion.addEventListener("change", () => {
  if (motion.matches) rotor.pause();
  else if (byId("air").hasAttribute("data-level")) rotor.play();
});

const teacher = byId("teacher");
const entry = byId("teacher-entry");
let hold;
let pointer;
function clearHold() {
  clearTimeout(hold);
  pointer = undefined;
}
entry.addEventListener("pointerdown", event => {
  if (pointer !== undefined || event.button !== 0) return;
  pointer = event.pointerId;
  entry.setPointerCapture(pointer);
  hold = setTimeout(() => {
    clearHold();
    teacher.showModal();
  }, 2000);
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  entry.addEventListener(type, event => {
    if (event.pointerId === pointer) clearHold();
  });
}
entry.addEventListener("contextmenu", event => event.preventDefault());
byId("resume").addEventListener("click", () => teacher.close());

newShop();
newQuestion();
