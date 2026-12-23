// Les Dials simulés de la page. Un seul est grand et reçoit les gestes ; les autres restent visibles en petit.
// Tous font tourner le même programme et se parlent par ESP-NOW, sans qu'aucune onde ne sorte du PC.
import { SharedInput } from "../bench/shared_input.js";
import { DEFAULT_SENSORS } from "../bench/sensors.js";
import { createDialScreen } from "./dial_screen.js";

const LOG_LIMIT = 20000;
export const MAX_DIALS = 4;

export function createDials({ facade, list, addButton, removeButton, onMessage, onSwitch, onChange }) {
  const dials = [];
  let active = null;

  function make() {
    const number = [1, 2, 3, 4].find((n) => !dials.some((d) => d.number === n));
    const canvas = Object.assign(document.createElement("canvas"), { id: "dial-screen" });
    canvas.setAttribute("aria-label", `Écran du Dial ${number}. Clic : toucher.`);
    const button = Object.assign(document.createElement("button"), { type: "button", className: "mini-dial" });
    const slot = Object.assign(document.createElement("span"), { className: "mini-screen" });
    const mini = Object.assign(document.createElement("canvas"), { width: 240, height: 240 });
    slot.append(mini);
    button.append(slot, `Dial ${number}`);
    const dial = {
      number, canvas, button, screen: createDialScreen(canvas), worker: null, input: null, nvs: new Map(), log: "", watchdog: 0,
      power: { usb: true, battery: false }, sensors: { ...DEFAULT_SENSORS }, on: false, hold: false, asleep: false, encoder: 0,
      post(message) { if (dial.input) dial.input.apply(message); else dial.worker?.postMessage(message); },
      show(draws) {
        dial.screen.apply(draws);
        mini.getContext("2d").drawImage(canvas, 0, 0);
        mini.style.filter = canvas.style.filter;
      },
      write(text) { dial.log = (dial.log + text).slice(-LOG_LIMIT); },
      stop() {
        dial.worker?.terminate();
        dial.worker = dial.input = null;
        clearTimeout(dial.watchdog);
        dial.show([["off"]]);
        dial.on = dial.hold = dial.asleep = false;
      },
      start(worker, program) {
        dial.stop();
        dial.worker = worker;
        worker.onmessage = ({ data }) => {
          if (data.type === "radio") { for (const other of dials) if (other !== dial && !other.input) other.post(data); return; }
          onMessage(dial, data);
        };
        const { nvs, power, sensors } = dial;
        if (program.language === "python") {
          dial.input = new SharedInput();
          dial.input.apply({ type: "power", power });
          dial.input.apply({ type: "sensors", values: sensors });
          worker.postMessage({ type: "start", ...program, nvs, buffer: dial.input.buffer });
        } else worker.postMessage({ type: "start", ...program, nvs, power, sensors, number });
      },
    };
    button.onclick = () => select(dial);
    dials.push(dial);
    dials.sort((a, b) => a.number - b.number);
    return dial;
  }
  function draw() {
    for (const dial of dials) dial.button.setAttribute("aria-pressed", dial === active);
    if (active.canvas.parentElement !== facade) facade.replaceChildren(active.canvas);
    const buttons = dials.length > 1 ? dials.map((d) => d.button) : [];
    if (buttons.length !== list.children.length || buttons.some((b, i) => list.children[i] !== b)) list.replaceChildren(...buttons);
    list.hidden = dials.length < 2;
    addButton.hidden = dials.length >= MAX_DIALS;
    removeButton.hidden = dials.length < 2;
    removeButton.textContent = `Retirer le Dial ${active.number}`;
  }
  function select(dial) {
    if (dial === active) return;
    active?.post({ type: "touch", point: null }); // aucun doigt ne reste posé sur l'ancien
    active?.post({ type: "wake", pressed: false });
    active = dial;
    draw();
    onSwitch(dial);
  }
  addButton.onclick = () => { const dial = make(); select(dial); onChange(dial); };
  removeButton.onclick = () => {
    const gone = active;
    gone.stop();
    dials.splice(dials.indexOf(gone), 1);
    select(dials[0]);
    (dials.length > 1 ? dials[0].button : addButton).focus(); // le bouton cliqué peut avoir disparu
  };
  select(make());
  return {
    all: dials,
    get active() { return active; },
    // MicroPython n'a pas la radio ici : un seul Dial suffit.
    allowSeveral(allowed) {
      if (!allowed) { select(dials[0]); for (const dial of dials.splice(1)) dial.stop(); }
      draw();
      addButton.parentElement.hidden = !allowed;
    },
  };
}
