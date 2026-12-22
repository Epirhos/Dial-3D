// Dessine sur un canvas 240 × 240 les ordres envoyés par le firmware.
// Le texte utilise une police du système : sa forme est proche de la vraie, pas identique.
const SIZE = 240;
const rgb = (c) => [((c >> 11) & 31) * 255 / 31, ((c >> 5) & 63) * 255 / 63, (c & 31) * 255 / 31];
const css = (c) => `rgb(${rgb(c).join(" ")})`;

export function createDialScreen(canvas) {
  canvas.width = canvas.height = SIZE;
  const front = canvas.getContext("2d");
  let c = front; // surface qui reçoit les ordres
  const sprites = new Map(); // numéro -> image en mémoire
  const clear = () => {
    c = front;
    sprites.clear();
    front.resetTransform();
    front.fillStyle = "#000";
    front.fillRect(0, 0, SIZE, SIZE);
  };
  const arc = (x, y, r0, r1, a0, a1) => {
    const [from, to] = [a0, a1].map((a) => (a * Math.PI) / 180);
    c.arc(x, y, Math.max(r0, r1), from, to);
    c.arc(x, y, Math.min(r0, r1), to, from, true);
    c.closePath();
  };
  const triangle = (x0, y0, x1, y1, x2, y2) => { c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x2, y2); c.closePath(); };

  function sprite(op, id, a, b, transparent) {
    if (op === 0) { // créer
      const image = document.createElement("canvas");
      [image.width, image.height] = [a, b];
      const context = image.getContext("2d", { willReadFrequently: true });
      context.fillRect(0, 0, a, b); // un sprite neuf est noir
      sprites.set(id, context);
    } else if (op === 2) { // effacer
      if (c === sprites.get(id)) c = front;
      sprites.delete(id);
    } else if (op === 3) c = id ? sprites.get(id) ?? document.createElement("canvas").getContext("2d") : front; // dessiner dedans
    else if (sprites.has(id)) { // montrer
      const source = sprites.get(id).canvas;
      if (transparent < 0) { front.drawImage(source, a, b); return; }
      const pixels = sprites.get(id).getImageData(0, 0, source.width, source.height), [r, g, blue] = rgb(transparent).map(Math.round);
      for (let i = 0; i < pixels.data.length; i += 4) if (Math.abs(pixels.data[i] - r) + Math.abs(pixels.data[i + 1] - g) + Math.abs(pixels.data[i + 2] - blue) < 6) pixels.data[i + 3] = 0;
      const cut = document.createElement("canvas");
      [cut.width, cut.height] = [source.width, source.height];
      cut.getContext("2d").putImageData(pixels, 0, 0);
      front.drawImage(cut, a, b);
    }
  }
  const setBrightness = (value) => { canvas.style.filter = `brightness(${0.25 + 0.75 * Math.min(1, value / 127)})`; };

  const SHAPES = [
    (value) => setBrightness(value),
    (x, y, w, h, r) => { c.roundRect(x, y, w, h, r); c.fill(); },
    (x, y, w, h, r) => { c.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, r); c.stroke(); },
    (x, y, r) => { c.arc(x, y, r, 0, Math.PI * 2); c.fill(); },
    (x, y, r) => { c.arc(x, y, r, 0, Math.PI * 2); c.stroke(); },
    (x0, y0, x1, y1) => { c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); },
    (...v) => { arc(...v); c.fill(); },
    (...v) => { triangle(...v); c.fill(); },
    (...v) => { triangle(...v); c.stroke(); },
    (x, y, rx, ry) => { c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); },
    (x, y, rx, ry) => { c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.stroke(); },
    (...v) => { arc(...v); c.stroke(); },
    (quarter) => { front.setTransform([1, 0, -1, 0][quarter], [0, 1, 0, -1][quarter], [0, -1, 0, 1][quarter], [1, 0, -1, 0][quarter], [0, SIZE, SIZE, 0][quarter], [0, 0, SIZE, SIZE][quarter]); },
  ];
  function text(value, x, y, datum, scale, fg, bg) {
    const width = value.length * 6 * scale, height = 8 * scale;
    const left = x - ((datum & 3) * width) / 2, top = y - ((datum >> 2) * height) / 2;
    if (bg >= 0) { c.fillStyle = css(bg); c.fillRect(left, top, width, height); }
    c.fillStyle = css(fg);
    c.font = `700 ${10 * scale}px Consolas, monospace`;
    c.textBaseline = "middle";
    c.textAlign = "center";
    [...value].forEach((char, i) => c.fillText(char, left + (i + 0.5) * 6 * scale, top + height / 2));
  }
  clear();
  return {
    apply(draws) {
      for (const [kind, ...args] of draws) {
        if (kind === "text") text(...args);
        else if (kind === "sprite") sprite(...args);
        else if (kind === "shape") {
          const [op, ...rest] = args;
          c.fillStyle = c.strokeStyle = css(rest.pop());
          c.beginPath();
          SHAPES[op](...rest);
        } else clear();
      }
    },
  };
}
