// Schéma commenté : des blocs, des flèches numérotées et colorées, et une phrase par flèche.
const NS = "http://www.w3.org/2000/svg";
const WIDTH = 360, BOX = [106, 46], COLUMN = 124, ROW = 96;
const KINDS = { energie: "Énergie", signal: "Information", geste: "Mouvement, onde ou fixation" };

function shape(name, attributes, text) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createDiagram({ nodes, edges }, title) {
  const at = new Map(nodes.map(([id, , column, row]) => [id, { x: 56 + column * COLUMN, y: 26 + row * ROW }]));
  const height = Math.max(...[...at.values()].map(({ y }) => y)) + 26;
  const svg = shape("svg", { viewBox: `0 0 ${WIDTH} ${height}`, role: "img", "aria-label": `${title}. Chaque flèche est expliquée dessous.` });

  edges.forEach(([from, to, kind], n) => {
    const a = at.get(from), b = at.get(to), length = Math.hypot(b.x - a.x, b.y - a.y);
    const [ux, uy] = [(b.x - a.x) / length, (b.y - a.y) / length];
    const inside = Math.min(BOX[0] / 2 / Math.abs(ux), BOX[1] / 2 / Math.abs(uy)); // du centre au bord du bloc
    // Un aller et un retour entre les mêmes blocs s'écartent pour ne pas se recouvrir.
    const twin = edges.some(([f, t]) => f === to && t === from) ? 16 : 0;
    const point = (distance, side = 0) => [a.x + ux * distance - uy * (side + twin), a.y + uy * distance + ux * (side + twin)];
    const start = point(inside + 2), end = point(length - inside - 2), middle = point(length / 2 - 3), neck = length - inside - 11;
    const group = shape("g", { class: `edge ${kind}` });
    group.append(
      shape("line", { x1: start[0], y1: start[1], x2: point(neck)[0], y2: point(neck)[1] }),
      shape("polygon", { points: [end, point(neck, 5), point(neck, -5)].map((p) => p.join()).join(" ") }),
    );
    // Entre deux blocs voisins, la flèche est trop courte : le numéro se place juste au-dessus.
    const short = length - 2 * inside < 34, spot = short ? [middle[0], middle[1] - 16] : middle;
    group.append(shape("circle", { cx: spot[0], cy: spot[1], r: 9 }), shape("text", { x: spot[0], y: spot[1] }, n + 1));
    svg.append(group);
  });
  for (const [id, label] of nodes) {
    const { x, y } = at.get(id), lines = label.split("\n");
    svg.append(shape("rect", { x: x - BOX[0] / 2, y: y - BOX[1] / 2, width: BOX[0], height: BOX[1], rx: 8 }));
    lines.forEach((line, i) => svg.append(shape("text", { x, y: y + (i - (lines.length - 1) / 2) * 16 }, line)));
  }

  const figure = document.createElement("figure"), legend = document.createElement("p"), steps = document.createElement("ol");
  figure.className = "diagram";
  legend.className = "legend";
  for (const [kind, name] of Object.entries(KINDS)) {
    if (!edges.some((edge) => edge[2] === kind)) continue;
    const item = document.createElement("span");
    item.className = kind;
    item.textContent = name;
    legend.append(item);
  }
  for (const [, , kind, comment] of edges) {
    const li = document.createElement("li");
    li.className = kind;
    li.textContent = comment;
    steps.append(li);
  }
  figure.append(legend, svg, steps);
  return figure;
}
