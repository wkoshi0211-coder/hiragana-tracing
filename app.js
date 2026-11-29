const $ = (id) => document.getElementById(id);
const svgNS = "http://www.w3.org/2000/svg";
const theme = $("theme");
const paused = $("paused");
const teacher = $("teacher");
const teacherEntry = $("teacher-entry");
const writing = $("writing");

async function loadData(file) {
  const response = await fetch("assets/" + file);
  if (!response.ok) throw new Error(file);
  return response.json();
}

const [groups, strokes] = await Promise.all([
  loadData("cards.json"), loadData("strokes.json"),
]).catch(() => {
  $("lesson").textContent = "教材を読み込めませんでした。画面を開き直してください。";
  throw new Error("教材の読み込みに失敗しました");
});

function svg(tag, attributes) {
  const item = document.createElementNS(svgNS, tag);
  for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
  return item;
}

function shuffle(cards) {
  const result = [...cards];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

const initialGroup = groups.findIndex((group) => group.key === "flowers");
for (const [index, group] of groups.entries()) {
  theme.add(new Option(group.label, index));
}
let groupIndex = initialGroup;
let deck, cardIndex, characterIndex, strokeIndex, letters, pads, slots;
let current = null;
let drawing = null;
let completedShelf;

function cancelDrawing() {
  if (!drawing) return;
  const attempt = drawing;
  drawing = null;
  attempt.ink.remove();
  if (attempt.pad.hasPointerCapture(attempt.pointer)) {
    attempt.pad.releasePointerCapture(attempt.pointer);
  }
}

function loadShelf(index) {
  cancelDrawing();
  completedShelf?.remove();
  completedShelf = null;
  groupIndex = index;
  theme.value = index;
  const group = groups[index];
  deck = shuffle(group.cards);
  cardIndex = 0;
  $("shelf-name").textContent = group.label + "の たな";
  slots = [];
  const rows = Array.from({ length: 2 }, () => {
    const row = document.createElement("div");
    row.className = "row";
    for (let i = 0; i < 5; i++) {
      const slot = document.createElement("div");
      slot.className = "slot";
      slots.push(slot);
      row.append(slot);
    }
    return row;
  });
  $("shelves").replaceChildren(...rows);
  showCard();
}

function makePad(char) {
  const pad = svg("svg", { viewBox: "0 0 109 109", class: "pad", role: "img", "aria-label": char });
  pad.append(
    svg("path", { d: "M54.5 7V102 M7 54.5H102", class: "guide" }),
  );
  const paths = strokes[char].map((d) => svg("path", { d, class: "model" }));
  const ink = svg("g", {});
  const start = svg("circle", { r: 3.7, class: "start", visibility: "hidden" });
  const small = "ゃゅょっぁぃぅぇぉ".includes(char);
  const verticalMark = char === "ー";
  const transform = small ? "translate(6 11) scale(.84)" :
    verticalMark ? "rotate(90 54.5 54.5)" : "";
  const scale = transform ? svg("g", { transform }) : null;
  if (scale) {
    scale.append(...paths);
    pad.append(scale);
  } else {
    pad.append(...paths);
  }
  pad.append(ink, start);
  pad.addEventListener("pointerdown", begin);
  pad.addEventListener("pointermove", move);
  pad.addEventListener("pointerup", end);
  pad.addEventListener("pointercancel", cancelPointer);
  pad.addEventListener("lostpointercapture", cancelPointer);
  return { pad, paths, ink, start, small, verticalMark, voiced: char.normalize("NFD").endsWith("\u3099") };
}

function showCard() {
  const card = deck[cardIndex];
  letters = [...card.word];
  characterIndex = 0;
  strokeIndex = 0;
  $("picture").src = card.image;
  $("picture").alt = card.word;
  const longWord = letters.length > 2;
  writing.parentElement.classList.toggle("long-word", longWord);
  writing.style.setProperty("--other-letters", letters.length - 1);
  pads = letters.map(makePad);
  writing.replaceChildren(...pads.map(({ pad }) => pad));
  cue();
}

function cue() {
  current = pads[characterIndex];
  for (const pad of pads) {
    pad.pad.classList.toggle("active", pad === current);
    pad.start.setAttribute("visibility", pad === current ? "visible" : "hidden");
  }
  const path = current.paths[strokeIndex];
  const steps = Math.max(4, Math.min(24, Math.ceil(path.getTotalLength() / 4)));
  const length = path.getTotalLength();
  current.points = Array.from({ length: steps }, (_, i) => {
    const point = path.getPointAtLength(length * i / (steps - 1));
    if (current.small) return { x: 6 + .84 * point.x, y: 11 + .84 * point.y };
    if (current.verticalMark) return { x: 109 - point.y, y: point.x };
    return point;
  });
  resetCue(false);
}

function resetCue(retry) {
  const point = current.points[0];
  current.start.setAttribute("cx", point.x);
  current.start.setAttribute("cy", point.y);
  for (const [index, path] of current.paths.entries()) {
    path.classList.toggle("retry", retry && index === strokeIndex);
  }
}

function coordinate(pad, event) {
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(pad.getScreenCTM().inverse());
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function begin(event) {
  const touch = event.pointerType === "touch";
  if (touch && (!$("touch-writing").checked || !event.isPrimary)) return;
  if (event.button !== 0 || paused.open || teacher.open ||
      (drawing && !(drawing.touch && event.pointerType === "pen")) ||
      event.currentTarget !== current?.pad) return;
  const pad = current.pad;
  const point = coordinate(pad, event);
  cancelDrawing();
  event.preventDefault();
  const ink = svg("path", { class: "ink", d: "M " + point.x + " " + point.y + " h .01" });
  current.ink.append(ink);
  drawing = { pointer: event.pointerId, pad, ink, first: point, last: point, touch,
    index: distance(point, current.points[0]) <= 24 ? 0 : -1 };
  pad.setPointerCapture(event.pointerId);
}

function record(point) {
  const attempt = drawing;
  const { points } = current;
  const origin = attempt.last;
  const pieces = Math.max(1, Math.ceil(distance(origin, point) / 2));
  for (let i = 1; i <= pieces; i++) {
    const sample = { x: origin.x + (point.x - origin.x) * i / pieces,
      y: origin.y + (point.y - origin.y) * i / pieces };
    if (distance(sample, points[attempt.index + 1] ?? points[attempt.index]) <= (attempt.index < 0 ? 24 : 14)) {
      if (attempt.index < points.length - 1) attempt.index++;
    }
  }
  attempt.ink.setAttribute("d", attempt.ink.getAttribute("d") + " L " + point.x + " " + point.y);
  attempt.last = point;
}

function move(event) {
  if (drawing?.pointer !== event.pointerId) return;
  const samples = event.getCoalescedEvents?.();
  for (const sample of samples ?? []) {
    record(coordinate(drawing.pad, sample));
  }
  const point = coordinate(drawing.pad, event);
  if (distance(drawing.last, point) > 0) record(point);
}

function end(event) {
  if (drawing?.pointer !== event.pointerId) return;
  move(event);
  const attempt = drawing;
  drawing = null;
  const points = current.points;
  const moved = distance(attempt.last, points[0]);
  const shortStroke = points.length <= 5;
  const dakuten = current.voiced && strokeIndex >= current.paths.length - 2;
  // Voicing marks can be drawn as separate short flicks or taps.
  const nearDakuten = dakuten && distance(attempt.first, attempt.last) <= 10 && points.some((point) =>
    distance(attempt.first, point) <= 12 && distance(attempt.last, point) <= 16);
  if (nearDakuten || (attempt.index >= points.length - 2 &&
      distance(attempt.last, points.at(-1)) <= 22 &&
      (!shortStroke || moved > 2))) {
    advanceStroke();
    return;
  }
  attempt.ink.remove();
  resetCue(true);
}

function cancelPointer(event) {
  if (drawing?.pointer !== event.pointerId || event.currentTarget !== drawing.pad) return;
  if (event.type === "lostpointercapture" && drawing.pad.hasPointerCapture(event.pointerId)) return;
  cancelDrawing();
  resetCue(true);
}

function advanceStroke() {
  strokeIndex++;
  if (strokeIndex < current.paths.length) {
    cue();
    return;
  }
  current.pad.classList.remove("active");
  current.pad.classList.add("done");
  current.start.setAttribute("visibility", "hidden");
  characterIndex++;
  strokeIndex = 0;
  if (characterIndex === letters.length) {
    finishCard();
    return;
  }
  cue();
}

function finishCard() {
  current = null;
  const card = deck[cardIndex];
  const picture = new Image();
  picture.src = card.image;
  picture.alt = "";
  const caption = document.createElement("span");
  caption.textContent = card.word;
  slots[cardIndex].append(picture, caption);
  slots[cardIndex].classList.add("filled");
  cardIndex++;
  if (cardIndex === deck.length) {
    const celebration = document.createElement("div");
    celebration.className = "shelf completed-shelf";
    celebration.setAttribute("aria-hidden", "true");
    const title = document.createElement("h2");
    title.textContent = $("shelf-name").textContent;
    const rows = $("shelves").cloneNode(true);
    rows.removeAttribute("id");
    const message = document.createElement("p");
    message.textContent = "できあがり！";
    celebration.append(title, rows, message);
    loadShelf((groupIndex + 1) % groups.length);
    completedShelf = celebration;
    $("shelf").append(celebration);
    celebration.addEventListener("animationend", (event) => {
      if (event.target === celebration) celebration.remove();
    });
  } else {
    showCard();
  }
}

let holdTimer;
let holdPointer;
function clearHold() {
  clearTimeout(holdTimer);
  holdPointer = null;
}
teacherEntry.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || holdPointer != null) return;
  holdPointer = event.pointerId;
  teacherEntry.setPointerCapture(holdPointer);
  holdTimer = setTimeout(() => {
    clearHold();
    cancelDrawing();
    theme.value = groupIndex;
    teacher.showModal();
  }, 2000);
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  teacherEntry.addEventListener(type, (event) => {
    if (event.pointerId === holdPointer) clearHold();
  });
}
teacherEntry.addEventListener("contextmenu", (event) => event.preventDefault());
$("teacher-back").addEventListener("click", () => teacher.close());
$("apply-theme").addEventListener("click", () => {
  const next = Number(theme.value);
  if (next !== groupIndex) loadShelf(next);
  teacher.close();
});
$("pause").addEventListener("click", () => {
  cancelDrawing();
  paused.showModal();
  teacher.close();
});
$("resume").addEventListener("click", () => paused.close());
$("restart").addEventListener("click", () => {
  loadShelf(groupIndex);
  paused.close();
});

loadShelf(groupIndex);



