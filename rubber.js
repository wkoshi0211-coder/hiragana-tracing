const canvas = document.getElementById("field");
const ctx = canvas.getContext("2d");
const slots = document.getElementById("balls");
const status = document.getElementById("result");
const shelf = document.querySelector(".rubber-shelf");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const gravity = 7.5;
const launchHeight = 1.05;
const radius = 0.105;
const maxPull = 0.205;
const baskets = [
  {distance: 4.7, lip: 0.52, half: 0.76},
  {distance: 6.15, lip: 0.68, half: 0.67},
  {distance: 5.1, lip: 1.12, half: 0.64},
  {distance: 7.4, lip: 0.58, half: 0.65},
  {distance: 6.9, lip: 1.04, half: 0.62},
];
const palettes = [
  ["#d6edf8", "#9dca93", "#c59150"],
  ["#e9e6f8", "#a3c6ac", "#b98064"],
  ["#f8ead3", "#bed096", "#ad8650"],
];
let width = 1, height = 1;
let round = 0, count = 0;
let basket = baskets[0];
let pull, flight, captured;
let previous = [], trail = [];
let frame;
let pointer;
let guideStart;
let showGuide = !reducedMotion.matches;
let busy = false;

function resize() {
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height) return;
  width = box.width;
  height = box.height;
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  draw();
}

function project(distance, altitude) {
  const scale = 1 / (1 + Math.max(-0.8, distance) * 0.085);
  return {
    x: width * (0.245 + 0.125 * distance * scale),
    y: height * (0.86 - (0.073 * distance + 0.173 * altitude) * scale),
    scale,
  };
}

function oval(x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function stroke(points, color, thickness) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
}

function panel(x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function marble(x, y, r) {
  const gradient = ctx.createRadialGradient(x - r * .32, y - r * .36, 0, x, y, r);
  gradient.addColorStop(0, "#fff");
  gradient.addColorStop(.22, "#e3f1f6");
  gradient.addColorStop(.65, "#92a9b4");
  gradient.addColorStop(1, "#415662");
  oval(x, y, r, r, gradient);
}

function scenery() {
  const [sky, grass] = palettes[round % palettes.length];
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, sky);
  gradient.addColorStop(0.57, "#f8fbec");
  gradient.addColorStop(0.58, grass);
  gradient.addColorStop(1, "#e5edba");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  oval(width * .82, height * .17, height * .036, height * .036, "#fff8d7");
  for (let i = 0; i < 4; i++) {
    oval(width * (.15 + i * .27), height * .57, width * .20, height * (.045 + (i % 2) * .025), "#a9caa1");
  }
}

function stand(anchor, unit) {
  const ground = project(0, 0);
  oval(ground.x, ground.y + unit * .14, unit * 2.7, unit * .44, "#466c4440");
  panel(anchor.x - unit * 2, ground.y - unit * .25, unit * 4, unit * .49, unit * .15, "#b47a45");
  panel(anchor.x - unit * 2.1, ground.y - unit * .42, unit * 4.2, unit * .38, unit * .16, "#e1ad70");
  panel(anchor.x - unit * 1.4, anchor.y, unit * .53, ground.y - anchor.y - unit * .34, unit * .19, "#bd605d");
  panel(anchor.x + unit * .88, anchor.y, unit * .53, ground.y - anchor.y - unit * .34, unit * .19, "#5089a6");
}

function basketArt(goal) {
  const mouth = project(goal.distance, goal.lip);
  const ground = project(goal.distance, 0);
  const edge = project(goal.distance + goal.half, goal.lip);
  const rx = Math.abs(edge.x - mouth.x);
  const ry = rx * .30;
  const body = Math.min(height * .086 * mouth.scale, ground.y - mouth.y);
  oval(ground.x, ground.y + height * .008, rx * 1.2, ry * .65, "#466c4440");
  if (ground.y - mouth.y > body + 3) {
    panel(mouth.x - rx * .65, mouth.y + body * .7, rx * 1.3, ground.y - mouth.y - body * .7, 4, "#aa794e");
  }
  oval(mouth.x, mouth.y, rx, ry, "#56391f");
  if (captured) marble(mouth.x, mouth.y + ry * .08, Math.min(ry * .88, height * .018 * mouth.scale));
  ctx.beginPath();
  ctx.moveTo(mouth.x - rx, mouth.y);
  ctx.bezierCurveTo(mouth.x - rx * .75, mouth.y + body, mouth.x - rx * .65, mouth.y + body, mouth.x, mouth.y + body);
  ctx.bezierCurveTo(mouth.x + rx * .65, mouth.y + body, mouth.x + rx * .75, mouth.y + body, mouth.x + rx, mouth.y);
  ctx.quadraticCurveTo(mouth.x, mouth.y + ry * 2, mouth.x - rx, mouth.y);
  ctx.fillStyle = palettes[round % palettes.length][2];
  ctx.fill();
  for (const fraction of [.45, .7]) {
    const y = mouth.y + body * fraction;
    stroke([[mouth.x-rx*.70, y], [mouth.x, y+ry*.32], [mouth.x+rx*.70,y]], "#f4c980", 2);
  }
  ctx.beginPath();
  ctx.ellipse(mouth.x, mouth.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.strokeStyle = captured ? "#f5db62" : "#e6ab65";
  ctx.lineWidth = captured ? 5 : 3;
  ctx.stroke();
}

function draw(now = 0) {
  if (width <= 1) return;
  const anchor = project(0, launchHeight);
  const unit = Math.min(width, height) * .029;
  scenery();
  for (const point of previous) {
    const p = project(point.x, point.y);
    oval(p.x, p.y, 2.1, 2.1, "#587c9190");
  }
  basketArt(basket);
  stand(anchor, unit);
  const dragged = pull ? {x: anchor.x - pull.x * width, y: anchor.y + pull.y * width} : anchor;
  const ends = [[anchor.x - unit * 1.13, anchor.y], [anchor.x + unit * 1.13, anchor.y]];
  const pouch = flight || captured ? anchor : dragged;
  stroke([ends[0], [pouch.x, pouch.y], ends[1]], "#8a521d", unit * .27);
  stroke([ends[0], [pouch.x, pouch.y], ends[1]], "#f4c259", unit * .16);
  for (const [x, y] of ends) oval(x, y, unit * .29, unit * .29, "#f4c259");

  if (flight) {
    const p = project(flight.x, flight.y);
    const shadow = project(flight.x, 0);
    oval(shadow.x, shadow.y, unit * .58 * shadow.scale, unit * .15 * shadow.scale, "#344f544e");
    marble(p.x, p.y, unit * .59 * p.scale);
  } else if (!captured) {
    marble(dragged.x, dragged.y, unit * .7);
  }

  if (pull && Math.hypot(pull.x, pull.y) > .02) {
    const v = launchVelocity(pull);
    const ahead = project(v.x * .12, launchHeight + v.y * .12);
    const angle = Math.atan2(ahead.y - anchor.y, ahead.x - anchor.x);
    const head = unit * .63;
    stroke([[anchor.x, anchor.y], [ahead.x, ahead.y]], "#245caa", 3);
    stroke([[ahead.x - head*Math.cos(angle-.55), ahead.y - head*Math.sin(angle-.55)],
      [ahead.x,ahead.y], [ahead.x-head*Math.cos(angle+.55), ahead.y-head*Math.sin(angle+.55)]], "#245caa", 3);
  }

  if (showGuide && !busy && pointer === undefined) {
    guideStart ??= now;
    const phase = Math.min(1, Math.max(0, (now - guideStart) / 1150));
    const tip = {x: anchor.x - width * .102 * phase, y: anchor.y + height * .15 * phase};
    ctx.font = Math.round(unit * 1.65) + "px system-ui";
    ctx.fillText("👆", tip.x - unit * .52, tip.y + unit * 1.4);
    if (phase >= 1) showGuide = false;
    else frame = requestAnimationFrame(draw);
  }
}

function launchVelocity(vector) {
  const factor = 59;
  return {x: vector.x * factor, y: vector.y * factor};
}

function resetShelf() {
  slots.replaceChildren(...Array.from({length: 5}, () => {
    const slot = document.createElement("div");
    slot.className = "shelf-slot";
    return slot;
  }));
  shelf.classList.remove("complete");
}

function finish(success) {
  flight = undefined;
  pull = undefined;
  captured = success;
  previous = success ? [] : trail;
  if (success) {
    slots.children[count].classList.add("filled");
    count++;
    status.textContent = "はいった！";
    if (count === 5) shelf.classList.add("complete");
  } else {
    status.textContent = "もういちど";
  }
  draw();
  setTimeout(() => {
    if (count === 5) {
      count = 0;
      round++;
      resetShelf();
    }
    if (success) basket = baskets[(count + round) % baskets.length];
    captured = false;
    busy = false;
    status.textContent = "";
    draw();
  }, success ? (count === 5 ? 1400 : 850) : 550);
}

function shoot(vector) {
  const velocity = launchVelocity(vector);
  if (velocity.x < 1.2) {
    draw();
    return;
  }
  busy = true;
  flight = {x: 0, y: launchHeight, vx: velocity.x, vy: velocity.y};
  trail = [{x: 0, y: launchHeight}];
  let before, time = 0, sample = 0;
  function tick(now) {
    before ??= now;
    let remaining = Math.min((now - before) / 1000, .05);
    before = now;
    while (remaining > 0) {
      const dt = Math.min(remaining, 1 / 120);
      remaining -= dt;
      time += dt;
      const priorX = flight.x, priorY = flight.y;
      flight.x += flight.vx * dt;
      flight.y += flight.vy * dt - gravity * dt * dt / 2;
      flight.vy -= gravity * dt;
      if (time >= sample) {
        trail.push({x: flight.x, y: Math.max(0, flight.y)});
        sample = time + .055;
      }
      if (priorY > basket.lip && flight.y <= basket.lip && flight.vy < 0) {
        const portion = (priorY - basket.lip) / (priorY - flight.y);
        const crossing = priorX + (flight.x - priorX) * portion;
        const difference = Math.abs(crossing - basket.distance);
        if (difference <= basket.half - radius) {
          finish(true);
          return;
        }
        if (difference < basket.half + radius * 1.5) {
          flight.y = basket.lip + .005;
          flight.vy *= -.32;
          flight.vx *= .72;
        }
      }
      if (flight.y <= radius || flight.x > 12 || time > 5) {
        finish(false);
        return;
      }
    }
    draw();
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
}

function updatePull(event) {
  const bounds = canvas.getBoundingClientRect();
  const anchor = project(0, launchHeight);
  const x = Math.max(0, (anchor.x - event.clientX + bounds.left) / width);
  const y = Math.max(0, (event.clientY - bounds.top - anchor.y) / width);
  const scale = Math.min(1, maxPull / (Math.hypot(x, y) || 1));
  pull = {x: x * scale, y: y * scale};
  draw();
}
canvas.addEventListener("pointerdown", event => {
  if (busy || pointer !== undefined || event.button !== 0) return;
  const anchor = project(0, launchHeight);
  const bounds = canvas.getBoundingClientRect();
  if (Math.hypot(event.clientX - bounds.left - anchor.x, event.clientY - bounds.top - anchor.y) > Math.max(38, height * .079)) return;
  showGuide = false;
  cancelAnimationFrame(frame);
  pointer = event.pointerId;
  canvas.setPointerCapture(pointer);
  pull = {x: 0, y: 0};
  draw();
});
canvas.addEventListener("pointermove", event => {
  if (event.pointerId === pointer) updatePull(event);
});
canvas.addEventListener("pointerup", event => {
  if (event.pointerId !== pointer) return;
  updatePull(event);
  const vector = pull;
  pointer = undefined;
  pull = undefined;
  shoot(vector);
});
for (const type of ["pointercancel", "lostpointercapture"]) {
  canvas.addEventListener(type, event => {
    if (event.pointerId !== pointer) return;
    pointer = undefined;
    pull = undefined;
    draw();
  });
}
canvas.addEventListener("contextmenu", event => event.preventDefault());

const teacher = document.getElementById("teacher");
const heading = document.getElementById("teacher-entry");
let hold;
heading.addEventListener("pointerdown", event => {
  if (event.button !== 0 || teacher.open) return;
  heading.setPointerCapture(event.pointerId);
  hold = setTimeout(() => teacher.showModal(), 2000);
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  heading.addEventListener(type, () => clearTimeout(hold));
}
heading.addEventListener("contextmenu", event => event.preventDefault());
document.getElementById("resume").addEventListener("click", () => teacher.close());
resetShelf();
new ResizeObserver(resize).observe(canvas);
