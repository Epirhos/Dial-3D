// Règles de montage et de démontage. Elles viennent toutes de depends_on dans parts_data.json.
// Aucun accès à la page ni à la 3D : ce module se teste seul.
export function createAssembly(allParts) {
  const parts = allParts.filter((part) => part.step !== null).sort((a, b) => a.step - b.step);
  const byId = new Map(parts.map((part) => [part.id, part]));
  const removed = new Set();

  // Pour retirer : les pièces à retirer avant. Pour remettre : les pièces à remettre avant.
  const blockers = (id) => removed.has(id)
    ? parts.filter((part) => part.depends_on.includes(id) && removed.has(part.id)).map((part) => part.id)
    : byId.get(id).depends_on.filter((other) => !removed.has(other));

  // Renvoie les pièces qui bloquent ; une liste vide signifie que le geste est fait.
  function toggle(id) {
    const blocking = blockers(id);
    if (!blocking.length && !removed.delete(id)) removed.add(id);
    return blocking;
  }
  return {
    parts,
    blockers,
    toggle,
    isRemoved: (id) => removed.has(id),
    get removedCount() { return removed.size; },
    nextToRemove: () => parts.find((part) => !removed.has(part.id))?.id ?? null,
    nextToMount: () => parts.findLast((part) => removed.has(part.id))?.id ?? null,
    reset: () => removed.clear(),
  };
}
