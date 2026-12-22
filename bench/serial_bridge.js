// Donne au firmware simulé un « port série » pour tester un logiciel PC, sans carte :
//   node bench/serial_bridge.js
// puis, en Python : serial.serial_for_url("socket://127.0.0.1:7777")
import { readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { pathToFileURL } from "node:url";
import { DialRuntime } from "./runtime.js";

export function createBridge(module) {
  let client = null;
  const dial = new DialRuntime(module, { onSerial: (data) => client?.write(data) });
  dial.setPower({ usb: true });
  const timer = setInterval(() => { dial.advance(10); dial.takeOutputs(); }, 10);
  const server = createServer((socket) => {
    client?.destroy(); // un port série n'a qu'un utilisateur à la fois
    client = socket;
    socket.on("data", (data) => dial.send(data.toString()));
    socket.on("error", () => {});
    socket.on("close", () => { if (client === socket) client = null; });
  });
  server.on("close", () => clearInterval(timer));
  return { server, dial };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const port = Number(process.argv[2] ?? 7777);
  const module = await WebAssembly.compile(await readFile(new URL("../build/firmware.wasm", import.meta.url)));
  createBridge(module).server.listen(port, "127.0.0.1", () => console.log(`Port série simulé : socket://127.0.0.1:${port}  (Ctrl + C pour arrêter)`));
}
