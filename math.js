import art from "./math-assets.js";

const task = new URLSearchParams(location.search).get("task");
const titles = { number: "ひとりに ひとつ", shape: "みほんと おなじに", measure: "とどく ほうを えらぼう", data: "ペアを つくろう" };
if (Object.hasOwn(titles, task)) start(task);

function start(task) {
  const $ = (id) => document.getElementById(id);
  const stage = $("stage");
  const shelf = $("shelf");
  const shelfRows = $("shelf-rows");
  const teacher = $("teacher");
  const teacherEntry = $("teacher-entry");
  $("math-menu").hidden = true;
  $("activity").hidden = false;
  teacherEntry.textContent = titles[task];
  document.title = titles[task] + "｜数学";

  const measureTypes = [
    { key: "bridge", icon: "🚶", ends: ["", ""] },
    { key: "track", icon: "🚃", ends: ["", ""] },
    { key: "ladder", icon: "🧍", ends: ["🪟", ""] },
    { key: "hose", icon: "💧", ends: ["🚰", "🌷"] },
    { key: "roller", icon: "📦", ends: ["", ""] },
  ];
  const colors = ["#cf4b68", "#397fbd", "#458b68", "#edab38", "#875aab"];
  const sizes = ["4vmin", "6vmin", "8vmin"];
  const shapes = ["round", "triangle", "square"];
  const shapeLabels = ["丸", "三角", "四角"];
  const colorLabels = ["赤", "青", "緑", "黄", "紫"];
  const sizeLabels = ["小さい", "中くらい", "大きい"];
  const places = { number: 10, shape: 3, measure: 3 };
  const shelfTitles = { number: "たべものの たな", shape: "かたちの たな", measure: "とどいた カード", data: "ペアの たな" };
  $("shelf-title").textContent = shelfTitles[task];

  let slots, deck, round, cardIndex, count, batch, drag, overlay, hold, holdPointer;
  let blocked = false;
  let matched = new Set();
  let pieces = [];

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function picture(asset) {
    const img = node("img");
    img.src = asset.src;
    img.alt = "";
    img.draggable = false;
    return img;
  }

  function shuffle(values) {
    const result = [...values];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function pick(values) {
    return values[Math.floor(Math.random() * values.length)];
  }

  function range(count) {
    return Array.from({ length: count }, (_, i) => i);
  }

  function shapeOf(spec) {
    const el = node("span", "symbol-shape " + shapes[spec.shape]);
    el.style.setProperty("--color", colors[spec.color]);
    el.style.setProperty("--size", sizes[spec.size]);
    return el;
  }

  function shapeName(spec) {
    return sizeLabels[spec.size] + " " + colorLabels[spec.color] + "の" + shapeLabels[spec.shape];
  }

  function target(name, index, label) {
    const el = node("div", name);
    el.dataset.drop = index;
    el.setAttribute("aria-label", label);
    return el;
  }

  function source(name, descriptor, child, label) {
    const el = node("div", name);
    el.dataset.token = pieces.push(descriptor) - 1;
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", label);
    el.append(child);
    return el;
  }

  function shelfStart() {
    slots = [];
    const rows = range(2).map(() => {
      const row = node("div", "shelf-row");
      for (let i = 0; i < 5; i++) {
        const cell = node("div", "shelf-slot");
        row.append(cell);
        slots.push(cell);
      }
      return row;
    });
    shelfRows.replaceChildren(...rows);
    const order = task === "measure" ? shuffle(range(5)) : shuffle(range(10));
    if (task === "shape") {
      deck = shuffle([...range(3), ...range(3), ...range(3), pick(range(3))]);
    } else {
      deck = task === "measure" ? [...order, ...shuffle(order).sort((a, b) =>
        Number(a === order.at(-1)) - Number(b === order.at(-1)))] : order;
    }
    cardIndex = 0;
  }

  function question() {
    blocked = false;
    count = 0;
    batch = 0;
    matched = new Set();
    const choice = deck[cardIndex];
    if (task === "shape") {
      const dimension = ["shape", "color", "size"][choice];
      const base = { shape: pick(range(3)), color: pick(range(5)), size: 1 };
      const variation = shuffle(range(dimension === "color" ? 5 : 3)).slice(0, 3);
      const examples = variation.map((value) => ({ ...base, [dimension]: value }));
      const otherShapes = shuffle(range(shapes.length).filter((value) => value !== base.shape));
      const otherColors = shuffle(range(colors.length).filter((value) => value !== base.color));
      const matches = examples.map((spec, i) => ({ i, spec }));
      // The extra choices differ from every model in at least two properties.
      const distractors = range(2).map((i) => ({
        i: null,
        spec: {
          shape: otherShapes[i],
          color: otherColors[i],
          size: i === 0 ? 0 : 2,
        },
      }));
      round = { examples, options: shuffle([...matches, ...distractors]), award: [examples[0]] };
    } else if (task === "data") {
      const common = pick([3, 4]);
      const difference = pick([-1, 0, 1]);
      const pair = [...art.pairs[choice]];
      if (Math.random() < .5) pair.reverse();
      round = { left: common + Number(difference < 0), right: common + Number(difference > 0), award: pair };
    } else {
      const asset = task === "number" ? art.food[choice] : art.measure[choice];
      round = { award: [asset], type: measureTypes[choice] };
    }
    render();
  }

  function render() {
    pieces = [];
    const views = { number: numberView, shape: shapeView, measure: measureView, data: dataView };
    stage.replaceChildren(...views[task]());
  }

  function showGuide() {
    const options = [...stage.querySelectorAll("[data-token]")];
    const token = task === "measure"
      ? options.find((el) => pieces[Number(el.dataset.token)].fits)
      : task === "shape" ? options.find((el) => pieces[Number(el.dataset.token)].i === 0) : options[0];
    const zone = stage.querySelector('[data-drop="0"]');
    if (!token || !zone || !stage.clientWidth) return;
    const stageRect = stage.getBoundingClientRect();
    const from = token.getBoundingClientRect();
    const to = zone.getBoundingClientRect();
    const hand = node("span", "drag-guide", "☝");
    hand.setAttribute("aria-hidden", "true");
    hand.style.left = from.x + from.width / 2 - stageRect.x + "px";
    hand.style.top = from.y + from.height / 2 - stageRect.y + "px";
    hand.style.setProperty("--dx", to.x + to.width / 2 - from.x - from.width / 2 + "px");
    hand.style.setProperty("--dy", to.y + to.height / 2 - from.y - from.height / 2 + "px");
    stage.append(hand);
    hand.addEventListener("animationend", () => hand.remove());
  }

  function numberView() {
    const people = node("div", "people");
    const bank = node("div", "food-bank");
    const food = round.award[0];
    for (const i of range(10)) {
      const person = node("div", "person");
      const face = picture({ src: art.people[i] });
      const plate = target("plate", i, (i + 1) + "人目のお皿");
      person.append(face, plate);
      people.append(person);
      bank.append(source("food-chip", { asset: food }, picture(food), food.name));
    }
    return [people, bank];
  }

  function shapeView() {
    const lines = node("div", "shape-lines");
    const bank = node("div", "shape-bank");
    for (const [i, spec] of round.examples.entries()) {
      const column = node("div", "shape-column");
      const model = node("div", "shape-model");
      model.setAttribute("aria-label", "見本 " + shapeName(spec));
      model.append(shapeOf(spec));
      column.append(model, target("shape-drop", i, shapeName(spec) + "を入れる枠"));
      lines.append(column);
    }
    for (const option of round.options) {
      bank.append(source("shape-chip", option, shapeOf(option.spec), shapeName(option.spec)));
    }
    return [lines, bank];
  }

  function measureView() {
    const asset = round.award[0];
    const type = round.type;
    const steps = node("div", "measure-steps");
    steps.setAttribute("aria-label", "６か所の進み具合");
    round.steps = range(6).map((i) => node("i", i < batch * 3 ? "lit" : ""));
    steps.append(...round.steps);
    const rows = range(3).map((i) => {
      const row = node("div", "measure-row " + type.key);
      const width = pick([54, 61, 69]);
      const short = width - (batch ? pick([12, 17]) : pick([20, 26]));
      row.style.setProperty("--gap-width", width + "%");
      row.style.setProperty("--reach", width + "%");
      const site = node("div", "measure-site");
      const drop = target("measure-drop", i, asset.name + "を置く場所");
      site.append(node("span", "measure-end end-a", type.ends[0]), node("span", "measure-end end-b", type.ends[1]), drop);
      const choices = node("div", "measure-choice");
      for (const fits of shuffle([true, false])) {
        const length = fits ? width + 11 : short;
        const choice = source("piece-option", { asset, row: i, fits, length }, picture(asset),
          (fits ? "長い" : "短い") + asset.name);
        choice.style.setProperty("--length", length + "%");
        choices.append(choice);
      }
      row.append(site, choices);
      return row;
    });
    return [...rows, steps];
  }

  function dataView() {
    const [left, right] = round.award;
    const models = node("div", "pair-grid");
    const zones = node("div", "pair-grid");
    const bank = node("div", "pair-grid bank");
    for (const i of range(round.left)) {
      const sample = node("div", "pair-cell");
      sample.append(picture(left));
      sample.dataset.pair = i;
      models.append(sample);
      zones.append(target("pair-zone", i, left.name + "と組にする場所"));
    }
    for (const i of range(round.right)) {
      bank.append(source("pair-piece", { asset: right, i }, picture(right), right.name));
    }
    return [models, zones, bank, node("div", "pair-result")];
  }

  function hit(x, y) {
    const zone = document.elementFromPoint(x, y)?.closest("[data-drop]");
    return zone && stage.contains(zone) ? zone : null;
  }

  function setHover(zone) {
    if (drag.hover === zone) return;
    drag.hover?.classList.remove("over");
    drag.hover = zone;
    zone?.classList.add("over");
  }

  function move(event) {
    if (drag?.id !== event.pointerId) return;
    drag.ghost.style.left = event.clientX + "px";
    drag.ghost.style.top = event.clientY + "px";
    setHover(hit(event.clientX, event.clientY));
  }

  function stopDrag() {
    if (!drag) return;
    const attempt = drag;
    drag = null;
    attempt.hover?.classList.remove("over");
    attempt.token.classList.remove("dragging");
    attempt.ghost.remove();
    if (stage.hasPointerCapture(attempt.id)) stage.releasePointerCapture(attempt.id);
    return attempt;
  }

  stage.addEventListener("pointerdown", (event) => {
    const token = event.target.closest("[data-token]");
    if (event.button !== 0 || drag || blocked || teacher.open || !token || token.classList.contains("spent")) return;
    event.preventDefault();
    stage.querySelector(".drag-guide")?.remove();
    const ghost = token.cloneNode(true);
    ghost.removeAttribute("data-token");
    ghost.setAttribute("aria-hidden", "true");
    ghost.classList.add("drag-image");
    const rect = token.getBoundingClientRect();
    ghost.style.width = rect.width + "px";
    ghost.style.height = rect.height + "px";
    document.body.append(ghost);
    drag = { id: event.pointerId, token, ghost, hover: null };
    token.classList.add("dragging");
    stage.setPointerCapture(event.pointerId);
    move(event);
  });
  stage.addEventListener("pointermove", move);
  stage.addEventListener("pointerup", (event) => {
    if (drag?.id !== event.pointerId) return;
    const zone = hit(event.clientX, event.clientY);
    const { token } = stopDrag();
    if (!zone || zone.classList.contains("placed")) return;
    place(token, zone);
  });
  stage.addEventListener("pointercancel", (event) => { if (drag?.id === event.pointerId) stopDrag(); });
  stage.addEventListener("lostpointercapture", (event) => {
    if (drag?.id === event.pointerId && !stage.hasPointerCapture(event.pointerId)) stopDrag();
  });

  function place(token, zone) {
    const item = pieces[Number(token.dataset.token)];
    const i = Number(zone.dataset.drop);
    if (task === "shape" && item.i !== i) return;
    if (task === "measure" && item.row !== i) return;
    if (task === "measure" && !item.fits) {
      const shortPiece = picture(item.asset);
      shortPiece.style.cssText = round.type.key === "ladder"
        ? "height:60%;width:100%;align-self:end" : "width:66%;height:100%;justify-self:start";
      if (!zone.firstChild) {
        zone.append(shortPiece);
        setTimeout(() => shortPiece.remove(), 500);
      }
      return;
    }
    zone.classList.add("placed");
    zone.replaceChildren(task === "shape" ? shapeOf(item.spec) : picture(item.asset));
    count++;
    if (task === "measure") {
      token.parentElement.querySelectorAll("[data-token]").forEach((el) => el.classList.add("spent"));
      const actor = node("span", "measure-actor" + (round.type.key === "ladder" ? " climb" : ""), round.type.icon);
      actor.setAttribute("aria-hidden", "true");
      zone.parentElement.append(actor);
      round.steps[batch * 3 + count - 1].classList.add("lit");
      if (count === 3) {
        blocked = true;
        setTimeout(() => {
          if (batch === 0) {
            batch = 1;
            count = 0;
            blocked = false;
            render();
          } else {
            finishQuestion();
          }
        }, 790);
      }
      return;
    }
    token.classList.add("spent");
    if (task === "data") {
      matched.add(i);
      if (count === Math.min(round.left, round.right)) {
        blocked = true;
        const same = round.left === round.right;
        if (!same) {
          stage.querySelectorAll("[data-pair]").forEach((el) => {
            if (!matched.has(Number(el.dataset.pair))) el.classList.add("extra");
          });
          stage.querySelectorAll(".pair-piece:not(.spent)").forEach((el) => el.classList.add("extra"));
        }
        stage.querySelector(".pair-result").textContent = same ? "✓" : "";
        setTimeout(finishQuestion, 1100);
      }
    } else if (count === places[task]) {
      finishQuestion();
    }
  }

  function finishQuestion() {
    const slot = slots[cardIndex++];
    slot.classList.add("filled");
    for (const asset of round.award) slot.append(task === "shape" ? shapeOf(asset) : picture(asset));
    if (cardIndex === 10) {
      overlay?.remove();
      overlay = node("div", "shelf-overlay");
      overlay.setAttribute("aria-hidden", "true");
      const completed = shelfRows.cloneNode(true);
      completed.removeAttribute("id");
      overlay.append(node("h2", "", shelfTitles[task]), completed, node("p", "", "できあがり！"));
      shelf.append(overlay);
      const shown = overlay;
      shown.addEventListener("animationend", (event) => { if (event.target === shown) shown.remove(); });
      shelfStart();
    }
    question();
  }

  function clearHold() {
    clearTimeout(hold);
    holdPointer = null;
  }

  teacherEntry.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || holdPointer != null) return;
    holdPointer = event.pointerId;
    teacherEntry.setPointerCapture(holdPointer);
    hold = setTimeout(() => {
      clearHold();
      stopDrag();
      teacher.showModal();
    }, 2000);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    teacherEntry.addEventListener(type, (event) => { if (event.pointerId === holdPointer) clearHold(); });
  }
  teacherEntry.addEventListener("contextmenu", (event) => event.preventDefault());
  $("resume").addEventListener("click", () => teacher.close());
  shelfStart();
  question();
  requestAnimationFrame(showGuide);
}