// Modèle procédural du M5Stack Dial v1.1, utilisé tant qu'aucun fichier .glb n'est fourni.
//
// Unités : millimètres. +Y = façade, -Y = arrière, +Z = côté USB-C.
// L'extérieur suit le plan coté de M5Stack (diamètre 51 mm). À l'intérieur, la position des
// petites puces est approximative.
//
// Contrat : createFallbackModel() renvoie un groupe où chaque pièce est un nœud dont le nom est
// le champ « mesh » de parts_data.json. Une pièce solidaire est l'enfant de celle qui la porte.
import * as THREE from "three";

// Nom de la surface qui reçoit l'image du firmware, à respecter aussi dans un .glb.
export const SCREEN_NODE = "ecran_image";

// ---------- Matières : une instance par couleur, partagée entre les pièces ----------
const plastic = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0 });
const metal = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 1 });
const createMaterials = () => ({
  orange: plastic("#ff7a14"),
  grey: plastic("#6c6f75"),
  shell: plastic("#5b5e64"),
  black: plastic("#1b1d21"),
  board: plastic("#1d2a24"),
  white: plastic("#e8eaee"),
  green: plastic("#1f9a4c"),
  red: plastic("#8f1524"),
  copper: plastic("#b98b5b"),
  steel: metal("#c3c8d0"),
  gold: metal("#dcae4a"),
});

// ---------- Formes de base ----------
const mesh = (geometry, material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  return m;
};
const box = (material, [w, h, d], [x, y, z]) => mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z);

// Cylindre vertical dont la base est à la hauteur y0.
const cylinder = (material, radius, y0, y1, x = 0, z = 0, segments = 32) =>
  mesh(new THREE.CylinderGeometry(radius, radius, y1 - y0, segments), material, x, (y0 + y1) / 2, z);

// Étire un contour 2D entre deux hauteurs. ExtrudeGeometry travaille le long de Z : on redresse sur Y.
function extrude(material, shape, y0, y1, x = 0, z = 0) {
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: 48 });
  geometry.rotateX(-Math.PI / 2);
  return mesh(geometry, material, x, y0, z);
}
const circle = (radius) => new THREE.Path().absarc(0, 0, radius, 0, Math.PI * 2);

function ring(material, outer, inner, y0, y1) {
  const shape = new THREE.Shape().absarc(0, 0, outer, 0, Math.PI * 2);
  shape.holes.push(circle(inner));
  return extrude(material, shape, y0, y1);
}

// Anneau cranté : le rayon extérieur baisse de « depth » à chaque encoche.
function knurledRing(material, outer, inner, y0, y1, notches = 24, depth = 0.7) {
  const points = [];
  for (let i = 0; i < notches; i++)
    for (const [part, radius] of [[0, outer], [0.35, outer], [0.7, outer], [0.76, outer - depth], [0.94, outer - depth]]) {
      const a = ((i + part) / notches) * Math.PI * 2;
      points.push(new THREE.Vector2(radius * Math.cos(a), radius * Math.sin(a)));
    }
  const shape = new THREE.Shape(points);
  shape.holes.push(circle(inner));
  return extrude(material, shape, y0, y1);
}

function roundedRect(Type, w, h, r) {
  const p = new Type(), x = w / 2, y = h / 2;
  p.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r);
  p.lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y);
  p.lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r);
  p.lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  return p;
}
function frame(material, [w, d, r], [iw, id, ir], y0, y1, x = 0, z = 0) {
  const shape = roundedRect(THREE.Shape, w, d, r);
  shape.holes.push(roundedRect(THREE.Path, iw, id, ir));
  return extrude(material, shape, y0, y1, x, z);
}

function spring(material, x, z, radius, y0, y1, turns) {
  const points = Array.from({ length: turns * 12 + 1 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return new THREE.Vector3(x + radius * Math.cos(a), y0 + ((y1 - y0) * i) / (turns * 12), z + radius * Math.sin(a));
  });
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), turns * 16, 0.22, 6), material);
}

// Vis : tête, tige et empreinte. « up » indique le côté vers lequel la tête est tournée.
function screw(m, x, z, headY, tipY) {
  const up = headY > tipY ? 1 : -1;
  const span = (a, b) => [Math.min(a, b), Math.max(a, b)];
  return [
    cylinder(m.steel, 1.6, ...span(headY, headY - up * 1.4), x, z, 24),
    cylinder(m.steel, 0.75, ...span(headY - up * 1.4, tipY), x, z, 16),
    cylinder(m.black, 0.65, ...span(headY, headY + up * 0.05), x, z, 6),
  ];
}

// Puce soudée sous la carte principale (dessous à y = -8,2), avec ses broches.
const UNDERSIDE = -8.2;
function chip(m, x, z, w, d, name) {
  const parts = [box(m.black, [w, 1, d], [x, UNDERSIDE - 0.5, z]), marking(name, x, UNDERSIDE - 1.01, z, w, d)];
  for (const side of [-1, 1])
    for (const row of [-1, 0, 1]) parts.push(box(m.steel, [0.7, 0.3, 0.45], [x + side * (w / 2 + 0.3), UNDERSIDE - 0.2, z + row * d * 0.3]));
  return parts;
}
const coil = (m, x, z) => [
  box(m.grey, [3, 1.6, 3], [x, UNDERSIDE - 0.8, z]),
  cylinder(m.black, 1.1, UNDERSIDE - 1.7, UNDERSIDE - 1.6, x, z),
];

// ---------- Textures dessinées ici, donc aucun fichier image à charger ----------
function drawTexture(size, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d");
  c.textAlign = "center";
  c.textBaseline = "middle";
  draw(c, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
function screenTexture() {
  return drawTexture(512, (c, s) => {
    c.fillStyle = "#0b0d12";
    c.fillRect(0, 0, s, s);
    c.lineWidth = 20;
    ["#ff7a14", "#38b6ff", "#8be04e", "#f04fd0"].forEach((color, i) => {
      c.strokeStyle = color;
      c.beginPath();
      c.arc(s / 2, s / 2, 226, (i * Math.PI) / 2 + 0.08, ((i + 1) * Math.PI) / 2 - 0.08);
      c.stroke();
    });
    c.fillStyle = "#ffffff";
    c.font = "800 210px system-ui, sans-serif";
    c.fillText("40", s / 2, s / 2 + 8);
  });
}
// Nom gravé sur le dessous d'une puce, lisible quand on la regarde seule.
function marking(name, x, y, z, w, d) {
  const texture = drawTexture(256, (c, s) => {
    c.fillStyle = "#1b1e24";
    c.fillRect(0, 0, s, s);
    c.fillStyle = "#d5dae0";
    c.font = `600 ${Math.min(64, 400 / name.length)}px system-ui, sans-serif`;
    c.fillText(name, s / 2, s / 2);
  });
  const plane = mesh(new THREE.PlaneGeometry(w * 0.94, d * 0.94), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.7 }), x, y, z);
  plane.rotation.x = Math.PI / 2;
  return plane;
}
function labelTexture() {
  return drawTexture(512, (c, s) => {
    c.fillStyle = "#f4f5f7";
    c.fillRect(0, 0, s, s);
    c.fillStyle = "#16181d";
    c.font = "800 84px system-ui, sans-serif";
    c.fillText("STAMP", s / 2, 100);
    c.fillStyle = "#c81e33";
    c.fillText("S3A", s / 2, 190);
    c.fillStyle = "#16181d";
    c.font = "600 46px system-ui, sans-serif";
    c.fillText("ESP32-S3FN8", s / 2, 330);
  });
}

// ---------- Pièces : nom du nœud -> liste de formes ----------
const PARTS = {
  // Avant
  facade: (m) => [
    ring(m.orange, 22.8, 17.5, 11.2, 14.1),
    ...[0, 1, 2, 3].map((i) => {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      return box(m.orange, [2.2, 3, 2.2], [20.4 * Math.sin(a), 9.8, 20.4 * Math.cos(a)]);
    }),
  ],
  module_ecran: (m) => {
    const pins = [];
    for (let i = 0; i < 6; i++) for (const row of [-1, 1]) pins.push(box(m.gold, [0.62, 7, 0.62], [-6.35 + i * 2.54, 3, 3 + row * 1.27]));
    return [
      cylinder(m.steel, 17, 11.2, 13, 0, 0, 64),
      cylinder(m.board, 19, 8.6, 9.8, 0, 0, 64),
      box(m.copper, [9, 1.4, 1.2], [0, 10.5, 16.6]), // nappe de la dalle
      box(m.black, [15.2, 2.6, 5], [0, 7.3, 3]),
      ...pins,
    ];
  },
  tactile: (m) => {
    const image = mesh(new THREE.CircleGeometry(16.3, 64), new THREE.MeshStandardMaterial({ map: screenTexture(), roughness: 0.25 }), 0, 14.34, 0);
    image.name = SCREEN_NODE;
    image.rotation.x = -Math.PI / 2;
    return [cylinder(m.black, 17.4, 13.3, 14.3, 0, 0, 64), image];
  },
  antenne_rfid: (m) => [18.5, 17.4, 16.3].map((r) => ring(m.gold, r, r - 0.55, 9.8, 9.95)),
  lecteur_rfid: (m) => [box(m.black, [5, 1, 5], [7, 8.1, -8]), marking("WS1850S", 7, 7.59, -8, 5, 5), box(m.steel, [2.5, 1, 3.2], [12, 8.1, -5.5])],

  // Milieu
  bague: (m) => [
    knurledRing(m.grey, 25.5, 23.1, -0.6, 14),
    ring(m.grey, 23.2, 13.6, 1.6, 3.2),
    ...[0, 1, 2, 3].map((i) => box(m.grey, [2.4, 2.4, 2.4], [13.4 * Math.sin((i * Math.PI) / 2), 0.9, 13.4 * Math.cos((i * Math.PI) / 2)])),
  ],
  anneau_ressorts: (m) => [ring(m.orange, 21, 17.2, -0.4, 0.9), spring(m.steel, 19, 0, 1.2, -5.8, -0.4, 5), spring(m.steel, -19, 0, 1.2, -5.8, -0.4, 5)],
  vis_carte: (m) =>
    [0, 1, 2].flatMap((i) => {
      const a = 1.05 + (i * Math.PI * 2) / 3;
      return screw(m, 18.6 * Math.sin(a), 18.6 * Math.cos(a), -5.6, -12);
    }),

  // Carte principale et composants soudés
  pcb: (m) => {
    const parts = [cylinder(m.board, 20.4, UNDERSIDE, -7, 0, 0, 64), box(m.black, [15.2, 2.8, 5], [0, -5.6, 3])];
    for (const side of [-1, 1]) parts.push(box(m.black, [1.8, 1.8, 22], [side * 8.4, UNDERSIDE - 0.9, 1]));
    for (const [x, z] of [[12, -7.5], [15, -8], [-12, -7.5], [12, 7], [15.5, 8], [-12, 8], [4, -13], [-4, -13]]) parts.push(box(m.copper, [1.5, 0.7, 0.8], [x, UNDERSIDE - 0.35, z]));
    return parts;
  },
  encodeur: (m) => [ring(m.black, 16, 8.4, -7, -2.2), ring(m.steel, 16.2, 15.6, -6.4, -2), ring(m.black, 12.8, 9.2, -2.2, 3.6)],
  bouton_wake: (m) => [box(m.steel, [3.6, 1.6, 3], [0, -6.2, 18.4]), cylinder(m.black, 0.9, -5.4, -4.7, 0, 18.4)],
  bouton_rst: (m) => [box(m.steel, [3.4, 1.6, 3], [-13.4, -9, 12.4]), cylinder(m.black, 0.9, -10.4, -9.8, -13.4, 12.4)],
  buzzer: (m) => [box(m.black, [5.4, 2.2, 5], [-1, -5.9, -4]), cylinder(m.grey, 0.8, -4.8, -4.7, -1, -4)],
  horloge: (m) => [...chip(m, 12.8, 10.8, 2.6, 2.6, "BM8563"), box(m.steel, [1.5, 1, 3.2], [15.6, -8.7, 12])],
  maintien: (m) => [...chip(m, -13.6, -11.8, 1.8, 2, "Q3"), ...chip(m, -16.6, -9.2, 1.5, 1.6, "Q2")],
  chargeur: (m) => chip(m, 13, -12, 2.6, 3, "TP4057"),
  abaisseur_3v3: (m) => [...chip(m, 11.2, 15.6, 1.8, 2, "SY8089"), ...coil(m, 7.2, 16.8)],
  elevateur_5v: (m) => [...chip(m, 7.4, -16.2, 2.4, 2.4, "SY7088"), ...coil(m, 11, -15.6)],
  abaisseur_entree: (m) => [...chip(m, -7.4, -16.2, 2.4, 2.4, "ME3116"), ...coil(m, -11, -15.6)],
  port_a: (m) => port(m, m.red, -17),
  port_b: (m) => port(m, m.black, 17),
  bornier: (m) => [
    frame(m.green, [7.6, 7, 0.3], [6, 5.4, 0.2], -15.2, UNDERSIDE, 0, -16.8),
    box(m.green, [6, 1.4, 5.4], [0, -9, -16.8]),
    ...[-1, 1].map((s) => box(m.gold, [0.8, 4, 0.8], [s * 1.27, -11.5, -16.8])),
  ],
  prise_batterie: (m) => [box(m.white, [5.6, 2.2, 3.6], [0, -9.3, -4]), ...[-1, 1].map((s) => box(m.gold, [0.4, 0.3, 2], [s * 0.62, -10.5, -4]))],

  // Arrière
  vis_internes: (m) => [...screw(m, 4.6, 6, -9.8, -3.8), ...screw(m, -4.6, 6, -9.8, -3.8)],
  boitier: (m) => [ring(m.shell, 21.4, 20.7, -14.8, -1.2), ring(m.shell, 21.4, 12.9, -14.8, -13.6), ...[0, 1, 2, 3].map((i) => ring(m.shell, 22.4, 21.3, -3.7 - i * 2.6, -3 - i * 2.6))],
  ecrou: (m) => [knurledRing(m.orange, 25.5, 22.7, -7, -2)],
  stamp: (m) => {
    const label = mesh(new THREE.PlaneGeometry(13.6, 18), new THREE.MeshStandardMaterial({ map: labelTexture(), roughness: 0.6 }), 0, -14.14, 0);
    label.rotation.x = Math.PI / 2;
    label.rotation.z = Math.PI;
    return [box(m.board, [18, 1, 24], [0, -11.6, 1]), box(m.white, [14.6, 2, 19], [0, -13.1, 0]), label, ...[-1, 1].map((s) => box(m.gold, [0.4, 1.2, 21.6], [s * 8.4, -10.6, 1]))];
  },
  usb_c: (m) => {
    const socket = frame(m.steel, [9, 3.2, 1.5], [8, 2.2, 1.05], -3.6, 3.6);
    socket.geometry.rotateX(Math.PI / 2); // l'ouverture regarde vers +Z
    socket.position.set(0, -13.1, 9.9);
    return [socket, box(m.black, [6.4, 0.7, 5.6], [0, -13.1, 13.4])];
  },
  bride: (m) => [
    frame(m.orange, [21.6, 25, 4], [14.6, 18.4, 1.4], -16.8, -14.8),
    ...[-1, 1].map((s) => cylinder(m.orange, 2.7, -16.8, -14.8, s * 12, 0)),
  ],
  vis_bride: (m) => [...screw(m, 12, 0, -18.2, -10), ...screw(m, -12, 0, -18.2, -10)],
};
function port(m, material, x) {
  return [
    frame(material, [5, 10, 0.4], [3.6, 8.6, 0.3], -15, UNDERSIDE, x, 0),
    box(material, [3.6, 1.4, 8.6], [x, -9, 0]),
    ...[0, 1, 2, 3].map((i) => box(m.gold, [0.6, 4, 0.6], [x, -11.5, -3 + i * 2])),
  ];
}

// La hiérarchie vient des données (attached_to), pas du code.
export function createFallbackModel(data) {
  const materials = createMaterials();
  const root = new THREE.Group();
  root.name = data.module.id;
  const nodes = new Map();
  for (const part of data.parts) {
    const node = new THREE.Group();
    node.name = part.mesh;
    if (PARTS[part.mesh]) node.add(...PARTS[part.mesh](materials));
    nodes.set(part.id, node);
  }
  for (const part of data.parts) (nodes.get(part.attached_to) ?? root).add(nodes.get(part.id));
  return root;
}
