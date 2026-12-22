// Dialogue avec le serveur local (serve.py ou l'application Windows).
export async function callApi(action, body = {}) {
  const response = await fetch(`api/${action}`, { method: "POST", headers: { "X-Dial-Bench": "1" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(response.status === 400 ? "le nom ou le fichier demandé est refusé" : "le simulateur a refusé cette action");
  return response.json();
}
export async function readText(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} est introuvable`);
  return (await response.text()).replaceAll("\r\n", "\n");
}
