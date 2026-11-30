const overlay = document.getElementById("answer-feedback");
const circle = document.createElementNS("http://www.w3.org/2000/svg", "svg");
const ring = document.createElementNS("http://www.w3.org/2000/svg", "circle");
circle.setAttribute("viewBox", "0 0 100 100");
for (const [key, value] of Object.entries({cx:50,cy:50,r:42,fill:"none",stroke:"#dc2229","stroke-width":9})) {
  ring.setAttribute(key, value);
}
circle.append(ring);
const retry = document.createElement("span");
retry.textContent = "もういちど";

export function showAnswer(correct) {
  overlay.replaceChildren(correct ? circle : retry);
  overlay.hidden = false;
  return new Promise(resolve => setTimeout(() => {
    overlay.hidden = true;
    resolve();
  }, correct ? 580 : 780));
}
