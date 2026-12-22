// Le Dial vu de face : on fait tourner sa bague en la tirant, comme la vraie.
const TRANSITIONS_PER_TURN = 64;

export function createRing(ring, onTurn) {
  let last = null, pending = 0;
  const angle = (e) => {
    const r = ring.getBoundingClientRect();
    return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
  };
  ring.addEventListener("pointerdown", (e) => {
    if (e.target !== ring) return; // le centre est l'écran tactile
    ring.setPointerCapture(e.pointerId);
    last = angle(e);
    pending = 0;
  });
  ring.addEventListener("pointermove", (e) => {
    if (last === null) return;
    const now = angle(e);
    const delta = Math.atan2(Math.sin(now - last), Math.cos(now - last)); // reste juste en passant par 180°
    last = now;
    pending += (delta * TRANSITIONS_PER_TURN) / (Math.PI * 2);
    const whole = Math.trunc(pending);
    if (whole) { pending -= whole; onTurn(whole); }
  });
  for (const type of ["pointerup", "pointercancel"]) ring.addEventListener(type, () => { last = null; });
  return { show(encoder) { ring.style.setProperty("--turn", `${(encoder * 360) / TRANSITIONS_PER_TURN}deg`); } };
}
