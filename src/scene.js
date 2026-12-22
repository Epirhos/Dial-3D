// Scène 3D : rendu, caméra orbitale, éclairage et chargement du modèle.
// Ce module ne connaît ni l'interface ni les règles de montage.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { SCREEN_NODE, createFallbackModel } from "./fallback_model.js";

const START_DIRECTION = new THREE.Vector3(0.55, 0.6, 0.85).normalize();
const KEY_ROTATION = 0.12; // radians par appui sur une flèche

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = THREE.NeutralToneMapping; // garde l'orange fidèle

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 1500);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.minDistance = 25;

  // Un studio calculé une seule fois sert de reflets ; deux lampes donnent le relief. Pas d'ombres.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.5;
  const key = new THREE.DirectionalLight("#ffffff", 1.3);
  key.position.set(-40, 60, 50);
  camera.add(key); // la lampe suit la caméra : l'arrière du Dial reste lisible
  scene.add(camera);

  let model = null;
  // home : place d'origine ; offset : vecteur d'éclatement ; pull : écart dû à la main, qui rejoint pullGoal.
  let parts = [];
  let explosion = 0;
  let isolated = null; // { viewpoint } : une seule pièce est affichée, « viewpoint » est la vue d'avant
  let framed = false; // vrai quand la caméra a été cadrée dans une vue visible
  let dirty = true;
  const requestRender = () => { dirty = true; };

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas.parentElement;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (model && !framed) resetView();
    requestRender();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas.parentElement);

  // Une image n'est calculée que si la caméra bouge encore ou si quelque chose a changé.
  renderer.setAnimationLoop(() => {
    if (!canvas.clientWidth) return; // l'autre espace est affiché
    movePartsStep();
    const moving = controls.update();
    if (!moving && !dirty) return;
    dirty = false;
    renderer.render(scene, camera);
  });

  // Place la caméra pour que tout le modèle tienne dans la vue, quel que soit le format.
  function getSphere() {
    const box = new THREE.Box3();
    model.updateWorldMatrix(true, true);
    model.traverse((mesh) => { if (mesh.isMesh && mesh.visible) box.expandByObject(mesh); });
    return box.getBoundingSphere(new THREE.Sphere());
  }
  function resetView() {
    if (!model || !canvas.clientWidth) return;
    framed = true;
    const sphere = getSphere();
    const vertical = THREE.MathUtils.degToRad(camera.fov) / 2;
    const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
    const distance = (sphere.radius / Math.sin(Math.min(vertical, horizontal))) * 1.05;
    controls.maxDistance = distance * 3;
    controls.minDistance = isolated ? distance * 0.35 : 25;
    camera.near = isolated ? 0.1 : 1; // une puce ne mesure que 2 mm
    camera.updateProjectionMatrix();
    controls.target.copy(sphere.center);
    camera.position.copy(sphere.center).addScaledVector(START_DIRECTION, distance);
    // Les pièces de l'arrière se regardent par l'arrière.
    if (isolated?.fromBehind) camera.position.y = 2 * sphere.center.y - camera.position.y;
    controls.update();
    requestRender();
  }

  // Vue éclatée et démontage : chaque pièce glisse le long de son vecteur « explode ».
  // La caméra recule dans la même proportion que le modèle grandit : l'angle choisi est conservé.
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  function setExplosion(amount) { explosion = amount; requestRender(); }
  function setRemoved(id, removed) {
    const part = parts.find((other) => other.id === id);
    if (part) part.removed = removed;
    requestRender();
  }
  const place = (part) => part.node.position.copy(part.home).addScaledVector(part.offset, part.amount).add(part.pull);
  function movePartsStep() {
    const goal = (part) => (part.removed ? 1 : explosion);
    const moving = parts.filter((part) => part.amount !== goal(part) || !part.pull.equals(part.pullGoal));
    if (!moving.length) return;
    // Une pièce tirée à la main ne doit pas faire bouger la caméra.
    const follow = moving.some((part) => part.amount !== goal(part) || part.follow);
    const before = getSphere();
    for (const part of moving) {
      const left = goal(part) - part.amount;
      part.amount = calm.matches || Math.abs(left) < 0.01 ? goal(part) : part.amount + left * 0.22;
      part.pull.lerp(part.pullGoal, 0.22);
      if (calm.matches || part.pull.distanceTo(part.pullGoal) < 0.05) part.pull.copy(part.pullGoal);
      if (!part.pull.lengthSq()) part.follow = false;
      place(part);
    }
    requestRender();
    if (!follow) return;
    const after = getSphere(), scale = after.radius / before.radius;
    const view = camera.position.clone().sub(controls.target).multiplyScalar(scale);
    controls.maxDistance *= scale;
    controls.target.sub(before.center).multiplyScalar(scale).add(after.center);
    camera.position.copy(controls.target).add(view);
  }

  // ---------- Déplacement libre ----------
  // Un point du monde, vu depuis le parent de la pièce : une puce soudée bouge dans le repère de sa carte.
  const toParent = (part, point) => part.node.parent.worldToLocal(point.clone());
  const sphereOf = (object) => new THREE.Box3().setFromObject(object).getBoundingSphere(new THREE.Sphere());
  const movedParts = () => parts.filter((part) => part.pullGoal.lengthSq()).map((part) => part.id);
  function pullOut(id) { // sans souris : la pièce sort sur le côté droit de la vue
    const part = parts.find((other) => other.id === id);
    if (!part) return;
    const all = getSphere(), own = sphereOf(part.node);
    const goal = all.center.clone().add(new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(all.radius + own.radius));
    part.pullGoal.copy(part.pull).add(toParent(part, goal)).sub(toParent(part, own.center));
    part.follow = true;
    requestRender();
  }
  function putBack(id = null) { // sans nom : toutes les pièces
    for (const part of parts) if (!id || part.id === id) part.pullGoal.set(0, 0, 0);
    requestRender();
  }

  // Détache une pièce : elle reste seule à l'écran, avec ce qui est soudé dessus. null : tout revient.
  function isolate(id) {
    if (!model || (!id && !isolated)) return;
    const viewpoint = isolated?.viewpoint ?? { position: camera.position.clone(), target: controls.target.clone(), max: controls.maxDistance };
    const root = parts.find((part) => part.id === id);
    const kept = new Set(root ? parts.filter((part) => { let n = part.node; while (n && n !== root.node) n = n.parent; return n; }).map((part) => part.id) : []);
    model.traverse((mesh) => { if (mesh.isMesh) mesh.visible = !root || kept.has(partOf(mesh)); });
    if (root) {
      isolated = { viewpoint, fromBehind: root.fromBehind };
      resetView();
    } else {
      isolated = null;
      resetView();
      camera.position.copy(viewpoint.position);
      controls.target.copy(viewpoint.target);
      controls.maxDistance = viewpoint.max;
    }
    requestRender();
  }

  // ---------- Désignation des pièces ----------
  function partOf(object) {
    for (let node = object; node; node = node.parent) {
      const part = parts.find((other) => other.node === node);
      if (part) return part.id;
    }
    return null;
  }
  const raycaster = new THREE.Raycaster();
  function aim(event) {
    const r = canvas.getBoundingClientRect(), side = (value) => THREE.MathUtils.clamp(value, 0.02, 0.98); // la pièce ne sort pas de la vue
    raycaster.setFromCamera(new THREE.Vector2(side((event.clientX - r.left) / r.width) * 2 - 1, 1 - side((event.clientY - r.top) / r.height) * 2), camera);
  }
  function hitsAt(event) {
    aim(event);
    return model ? raycaster.intersectObject(model, true).filter((hit) => hit.object.visible) : [];
  }
  const partAt = (event) => partOf(hitsAt(event)[0]?.object);

  // Tirer une pièce la déplace ; tirer le fond tourne la vue ; un clic sur place choisit.
  let pick = () => {}, hover = () => {}, grab = () => {}, pressedAt = null, hoverEvent = null, held = null;
  function hold(event) {
    if (isolated || event.button !== 0 || !event.isPrimary) return null;
    const hits = hitsAt(event);
    // La pièce choisie se laisse attraper même derrière une autre : elle est visible en bleu.
    const hit = hits.find(({ object }) => partOf(object) === chosen) ?? hits[0];
    const id = partOf(hit?.object);
    // Au doigt, il faut choisir la pièce avant : sinon, on ne pourrait plus tourner la vue.
    if (!id || (event.pointerType === "touch" && id !== chosen)) return null;
    const part = parts.find((other) => other.id === id);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), hit.point);
    return { part, plane, from: toParent(part, hit.point), pull: part.pull.clone(), active: false };
  }
  const isClick = (e) => Math.hypot(e.clientX - pressedAt[0], e.clientY - pressedAt[1]) < 5;
  const onDown = (e) => {
    if (!e.isPrimary) return;
    pressedAt = [e.clientX, e.clientY];
    hover(null);
    held = hold(e);
    if (!held) return;
    controls.enabled = false; // cet écouteur passe avant celui de la caméra
    canvas.setPointerCapture(e.pointerId);
  };
  function release() {
    if (held?.active) {
      const { part } = held;
      if (part.pull.length() < 3) putBack(part.id); // lâchée tout près de sa place : elle y retourne
      grab(part.id, false);
    }
    held = pressedAt = null;
    controls.enabled = true;
    canvas.style.cursor = "";
  }
  const onUp = (e) => {
    if (!e.isPrimary) return;
    const click = pressedAt && e.button === 0 && !held?.active && isClick(e);
    release();
    if (click) pick(partAt(e));
  };
  function drag(e) {
    if (!held.active) {
      if (isClick(e)) return;
      held.active = true;
      canvas.style.cursor = "grabbing";
      grab(held.part.id, true);
    }
    aim(e);
    const point = raycaster.ray.intersectPlane(held.plane, new THREE.Vector3());
    if (!point) return;
    const { part } = held;
    part.pull.copy(held.pull).add(toParent(part, point)).sub(held.from);
    part.pullGoal.copy(part.pull);
    place(part);
    requestRender();
  }
  const onMove = (e) => {
    if (held && e.isPrimary) return drag(e);
    if (pressedAt || e.pointerType === "touch") return;
    if (!hoverEvent) requestAnimationFrame(() => { // au plus une recherche par image
      if (hoverEvent) { const id = partAt(hoverEvent); canvas.style.cursor = id && !isolated ? "move" : ""; hover(id, hoverEvent.offsetX, hoverEvent.offsetY); }
      hoverEvent = null;
    });
    hoverEvent = e;
  };
  const onLeave = () => { hoverEvent = null; hover(null); };
  const POINTER = { pointerdown: onDown, pointerup: onUp, pointermove: onMove, pointerleave: onLeave, pointercancel: release };
  for (const [type, handler] of Object.entries(POINTER)) canvas.addEventListener(type, handler, true);

  // Les matières sont partagées entre pièces : on teinte des copies, puis on rend les originales.
  let tinted = [], chosen = null;
  function highlight(selected, blocking = []) {
    chosen = selected;
    for (const { mesh, material, ghost } of tinted) {
      ghost.removeFromParent();
      ghost.material.dispose();
      mesh.material.dispose();
      mesh.material = material;
    }
    tinted = [];
    requestRender();
    if (isolated) return; // seule à l'écran, une pièce garde ses vraies couleurs
    const colors = new Map([[selected, "#2f8fff"], ...blocking.map((id) => [id, "#e0303a"])]);
    const found = [];
    model?.traverse((mesh) => {
      const color = mesh.isMesh && mesh.name !== SCREEN_NODE && !Array.isArray(mesh.material) && colors.get(partOf(mesh));
      if (color && mesh.material.emissive) found.push([mesh, color]);
    });
    for (const [mesh, color] of found) {
      // Un double visible seulement derrière les autres pièces : on voit ainsi une puce cachée.
      const ghost = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, toneMapped: false, depthFunc: THREE.GreaterDepth, depthWrite: false }));
      ghost.renderOrder = 1;
      mesh.add(ghost);
      tinted.push({ mesh, material: mesh.material, ghost });
      mesh.material = mesh.material.clone();
      mesh.material.emissive.set(color);
      mesh.material.emissiveIntensity = 0.55;
    }
  }

  function rotatePart(id, angle) {
    const node = parts.find((part) => part.id === id)?.node;
    if (!node || node.rotation.y === angle) return;
    node.rotation.y = angle;
    requestRender();
  }

  // Affiche un canvas sur l'écran du Dial. Renvoie la fonction à appeler quand il change.
  function useScreen(canvas2d) {
    const surface = model?.getObjectByName(SCREEN_NODE);
    if (!surface) return () => {};
    const texture = new THREE.CanvasTexture(canvas2d);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    surface.material.map?.dispose();
    surface.material.map = texture;
    surface.material.needsUpdate = true;
    return () => { texture.needsUpdate = true; requestRender(); };
  }

  function onKeyDown(event) {
    const [turn, tilt] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key] ?? [0, 0];
    const zoom = { "+": 0.9, "-": 1.1 }[event.key] ?? 1;
    if (!turn && !tilt && zoom === 1) return;
    event.preventDefault();
    const offset = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    offset.theta += turn * KEY_ROTATION;
    offset.phi += tilt * KEY_ROTATION;
    offset.radius = THREE.MathUtils.clamp(offset.radius * zoom, controls.minDistance, controls.maxDistance);
    offset.makeSafe();
    camera.position.setFromSpherical(offset).add(controls.target);
    requestRender();
  }
  canvas.addEventListener("keydown", onKeyDown);

  // Charge le .glb indiqué par les données, sinon le modèle procédural.
  // Renvoie la source utilisée et les pièces sans volume dans le modèle.
  async function loadModel(data) {
    let source = "procedural";
    let next = null;
    let error = null;
    if (data.module.model) {
      try {
        next = (await new GLTFLoader().loadAsync(data.module.model)).scene;
        source = "glb";
      } catch (cause) {
        error = cause;
      }
    }
    next ??= createFallbackModel(data);
    if (model) disposeObject(model);
    model = next;
    scene.add(model);
    parts = data.parts.flatMap((part) => {
      const node = model.getObjectByName(part.mesh);
      return node ? [{ id: part.id, node, home: node.position.clone(), offset: new THREE.Vector3(...part.explode), fromBehind: part.seen_from === "back", amount: 0, removed: false, pull: new THREE.Vector3(), pullGoal: new THREE.Vector3(), follow: false }] : [];
    });
    explosion = 0;
    framed = false;
    resize();
    const missing = data.parts.filter((part) => !model.getObjectByName(part.mesh)?.getObjectByProperty("isMesh", true)).map((part) => part.id);
    return { source, missing, error };
  }

  function disposeObject(object) {
    object.removeFromParent();
    object.traverse((node) => {
      node.geometry?.dispose();
      for (const material of [node.material ?? []].flat()) {
        for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
        material.dispose();
      }
    });
  }

  function dispose() {
    highlight(null);
    for (const [type, handler] of Object.entries(POINTER)) canvas.removeEventListener(type, handler, true);
    renderer.setAnimationLoop(null);
    observer.disconnect();
    canvas.removeEventListener("keydown", onKeyDown);
    controls.dispose();
    if (model) disposeObject(model);
    environment.dispose();
    renderer.dispose();
  }

  return { loadModel, resetView, setExplosion, setRemoved, pullOut, putBack, movedParts, isolate, highlight, rotatePart, useScreen, dispose, info: renderer.info, onPick: (f) => { pick = f; }, onGrab: (f) => { grab = f; }, onHover: (f) => { hover = f; } };
}
