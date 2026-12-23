// Panneau « Capteurs » : ce que l'étudiant ferait avec ses mains sur la vraie carte.
import { CARDS, DEFAULT_SENSORS } from "../bench/sensors.js";
const $ = (id) => document.getElementById(id);

export function createSensors(onChange) {
  let values = { ...DEFAULT_SENSORS };
  const set = (changes) => { Object.assign(values, changes); render(); onChange(changes); };

  CARDS.forEach((card, i) => $("sensor-card").add(new Option(`${card.name} (${card.uid.map((b) => b.toString(16).padStart(2, "0").toUpperCase()).join(" ")})`, i + 1)));
  $("sensor-card").onchange = () => set({ card: Number($("sensor-card").value) });
  $("sensor-env").onchange = () => set({ env: Number($("sensor-env").checked) });
  $("sensor-port-b").onchange = () => set({ portB: Number($("sensor-port-b").value) });
  $("sensor-motion").onchange = () => set({ motion: Number($("sensor-motion").checked) });

  // [champ, valeur, texte]. L'échelle convertit la position du curseur en entier du simulateur.
  const SLIDERS = [
    ["temperature", 100, (v) => `${(v / 100).toFixed(1)} °C`],
    ["humidity", 100, (v) => `${(v / 100).toFixed(0)} %`],
    ["pressure", 10, (v) => `${(v / 10).toFixed(0)} hPa`],
    ["level", 1, (v) => `${((v * 3.3) / 4095).toFixed(2)} V`],
  ];
  for (const [name, scale] of SLIDERS) $(`sensor-${name}`).oninput = (e) => set({ [name]: Math.round(e.target.value * scale) });

  function render() {
    $("sensor-card").value = values.card;
    $("sensor-env").checked = values.env;
    $("sensor-port-b").value = values.portB;
    $("sensor-motion").checked = values.motion;
    $("env-values").hidden = !values.env;
    $("level-row").hidden = ![1, 2].includes(values.portB);
    $("motion-row").hidden = values.portB !== 3;
    // Le module Light donne une tension plus forte dans le noir : c'est un pont diviseur.
    $("level-label").textContent = values.portB === 2 ? "Obscurité" : "Position";
    for (const [name, scale, format] of SLIDERS) {
      $(`sensor-${name}`).value = values[name] / scale;
      $(`sensor-${name}-value`).textContent = format(values[name]);
    }
  }
  render();
  // Montre les capteurs d'un autre Dial, que les réglages suivants modifieront.
  return { show(others) { values = others; render(); } };
}
