const $ = (id) => document.getElementById(id);
const svgNS = "http://www.w3.org/2000/svg";
const theme = $("theme");
const paused = $("paused");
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
let pending = null;
let timer = 0;

function cancelDrawing() {
  if (!drawing) return;
  const attempt = drawing;
  drawing = null;
  attempt.ink.remove();
  if (attempt.pad.hasPointerCapture(attempt.pointer)) {
    attempt.pad.releasePointerCapture(attempt.pointer);
  }
}

function schedule(delay, action) {
  pending = { delay, action };
  arm();
}

function arm() {
  if (!pending || paused.open) return;
  timer = setTimeout(() => {
    const { action } = pending;
    pending = null;
    timer = 0;
    action();
  }, pending.delay);
}

function loadShelf(index) {
  cancelDrawing();
  clearTimeout(timer);
  pending = null;
  groupIndex = index;
  theme.value = index;
  const group = groups[index];
  deck = shuffle(group.cards);
  cardIndex = 0;
  $("shelf-name").textContent = group.label + "の たな";
  $("complete").hidden = true;
  $("shelf").classList.remove("ready");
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
  const scale = small ? svg("g", { transform: "translate(6 11) scale(.84)" }) : null;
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
  return { pad, paths, ink, start };
}

function showCard() {
  const card = deck[cardIndex];
  letters = [...card.word];
  characterIndex = 0;
  strokeIndex = 0;
  $("picture").src = card.image;
  $("picture").alt = card.word;
  $("word").hidden = letters.length <= 2;
  writing.classList.toggle("single", letters.length > 2);
  pads = letters.length > 2 ? [makePad(letters[0])] : letters.map(makePad);
  writing.replaceChildren(...pads.map(({ pad }) => pad));
  cue();
}

function cue() {
  if (letters.length > 2) {
    $("word").replaceChildren(...letters.map((letter, index) => {
      const span = document.createElement(index === characterIndex ? "mark" : "span");
      span.textContent = letter;
      return span;
    }));
  }
  current = pads[letters.length > 2 ? 0 : characterIndex];
  for (const pad of pads) {
    pad.pad.classList.toggle("active", pad === current);
    pad.start.setAttribute("visibility", pad === current ? "visible" : "hidden");
  }
  const path = current.paths[strokeIndex];
  const steps = Math.max(4, Math.min(24, Math.ceil(path.getTotalLength() / 4)));
  const transform = current.pad.getScreenCTM().inverse().multiply(path.getScreenCTM());
  current.points = Array.from({ length: steps }, (_, i) =>
    path.getPointAtLength(path.getTotalLength() * i / (steps - 1)).matrixTransform(transform));
  cuePoint(current.points[0]);
  current.checkpoint = 0;
}

function cuePoint(point) {
  current.start.setAttribute("cx", point.x);
  current.start.setAttribute("cy", point.y);
}

function coordinate(pad, event) {
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(pad.getScreenCTM().inverse());
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function begin(event) {
  if ((event.pointerType !== "pen" && event.pointerType !== "mouse") ||
      event.button !== 0 || pending || paused.open || drawing ||
      event.currentTarget !== current?.pad) return;
  const pad = current.pad;
  const point = coordinate(pad, event);
  if (distance(point, current.points[current.checkpoint]) > 16) return;
  event.preventDefault();
  const ink = svg("path", { class: "ink", d: "M " + point.x + " " + point.y });
  current.ink.append(ink);
  drawing = { pointer: event.pointerId, pad, ink, last: point, index: current.checkpoint };
  pad.setPointerCapture(event.pointerId);
}

function record(point) {
  const attempt = drawing;
  const { points } = current;
  const origin = attempt.last;
  const pieces = Math.max(1, Math.ceil(distance(origin, point) / 3));
  for (let i = 1; i <= pieces; i++) {
    const sample = { x: origin.x + (point.x - origin.x) * i / pieces,
      y: origin.y + (point.y - origin.y) * i / pieces };
    if (distance(sample, points[attempt.index + 1] ?? points[attempt.index]) <= 11) {
      if (attempt.index < points.length - 1) attempt.index++;
    }
  }
  attempt.ink.setAttribute("d", attempt.ink.getAttribute("d") + " L " + point.x + " " + point.y);
  attempt.last = point;
}

function move(event) {
  if (drawing?.pointer !== event.pointerId) return;
  for (const sample of event.getCoalescedEvents?.().length ? event.getCoalescedEvents() : [event]) {
    record(coordinate(drawing.pad, sample));
  }
}

function end(event) {
  if (drawing?.pointer !== event.pointerId) return;
  move(event);
  const attempt = drawing;
  drawing = null;
  const points = current.points;
  const moved = distance(attempt.last, points[0]);
  const shortStroke = points.length <= 5;
  if (attempt.index >= points.length - 2 &&
      distance(attempt.last, points.at(-1)) <= 13 &&
      (shortStroke ? moved > 2 : true)) {
    advanceStroke();
    return;
  }
  if (attempt.index > current.checkpoint + 1) {
    current.checkpoint = attempt.index;
    cuePoint(points[attempt.index]);
  } else {
    attempt.ink.remove();
  }
}

function cancelPointer(event) {
  if (drawing?.pointer === event.pointerId) cancelDrawing();
}

function advanceStroke() {
  strokeIndex++;
  if (strokeIndex < current.paths.length) {
    cue();
    return;
  }
  current.pad.classList.remove("active");
  current.start.setAttribute("visibility", "hidden");
  characterIndex++;
  strokeIndex = 0;
  if (characterIndex === letters.length) {
    finishCard();
    return;
  }
  if (letters.length > 2) {
    schedule(150, () => {
      pads = [makePad(letters[characterIndex])];
      writing.replaceChildren(pads[0].pad);
      cue();
    });
  } else {
    cue();
  }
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
    $("shelf").classList.add("ready");
    $("complete").hidden = false;
    schedule(1500, () => loadShelf((groupIndex + 1) % groups.length));
  } else {
    schedule(330, showCard);
  }
}

theme.addEventListener("change", () => loadShelf(Number(theme.value)));
$("pause").addEventListener("click", () => {
  cancelDrawing();
  clearTimeout(timer);
  paused.showModal();
});
$("resume").addEventListener("click", () => paused.close());
$("restart").addEventListener("click", () => {
  loadShelf(groupIndex);
  paused.close();
});
paused.addEventListener("close", arm);

loadShelf(groupIndex);


