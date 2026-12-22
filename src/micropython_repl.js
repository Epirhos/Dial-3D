// Dialogue avec un MicroPython par le port série, en « raw REPL », comme l'outil officiel mpremote.
// « port » : { write(octets), read() -> octets, ou null si le port est fermé }. Aucun accès à la page.
const CTRL_A = "\x01", CTRL_B = "\x02", CTRL_C = "\x03", CTRL_D = "\x04";
const PROMPT = "raw REPL; CTRL-B to exit\r\n>";
const BLOCK = 256, BLOCK_PAUSE_MS = 10; // une carte perd des octets si tout arrive d'un coup
const FILE_BLOCK = 512, REPLY_MS = 5000;
const FOLDER = "dial3d"; // dossier à part : les fichiers déjà sur la carte ne sont pas touchés
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

export function createRepl(port) {
  let buffer = "", closed = false, stopping = false, wake = () => {};
  (async () => {
    for (let data; (data = await port.read()) !== null;) { for (const byte of data) buffer += String.fromCharCode(byte); wake(); }
  })().catch(() => {}).finally(() => { closed = true; wake(); });

  const text = (raw) => new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0)));
  const send = async (value) => {
    const data = new TextEncoder().encode(value);
    for (let i = 0; i < data.length; i += BLOCK) { await port.write(data.subarray(i, i + BLOCK)); if (data.length > BLOCK) await pause(BLOCK_PAUSE_MS); }
  };
  // Attend « end ». Sans délai, attend tant que le port reste ouvert. onPart reçoit le texte au fur et à mesure.
  async function until(end, { ms = REPLY_MS, onPart } = {}) {
    let seen = "";
    const limit = ms && Date.now() + ms;
    for (;;) {
      const at = buffer.indexOf(end);
      if (at >= 0) { const part = buffer.slice(0, at); buffer = buffer.slice(at + end.length); if (part) onPart?.(text(part)); return seen + part; }
      if (onPart && buffer) { onPart(text(buffer)); seen += buffer; buffer = ""; }
      if (closed) throw new Error("la carte a été débranchée");
      if (limit && Date.now() > limit) throw new Error("la carte ne répond pas comme un MicroPython");
      await Promise.race([new Promise((done) => { wake = done; }), pause(100)]);
    }
  }
  async function enter() {
    for (let attempt = 3; ; attempt--) {
      await send(`\r${CTRL_C}${CTRL_C}`); // arrête le programme en cours
      await pause(100);
      buffer = "";
      await send(`\r${CTRL_A}`);
      try { await until(PROMPT, { ms: 1500 }); return; } catch (error) { if (attempt === 1 || closed) throw error; }
    }
  }
  // Exécute du code. Renvoie sa sortie ; une erreur Python devient une erreur ici.
  async function execute(code, { ms = REPLY_MS, onPart } = {}) {
    await send(code + CTRL_D);
    await until("OK");
    const output = await until(CTRL_D, { ms, onPart }), error = text(await until(CTRL_D));
    await until(">");
    if (error) throw Object.assign(new Error(error.replaceAll("\r\n", "\n").trim()), { fromProgram: true });
    return text(output);
  }
  const quote = (value) => `'${[...new TextEncoder().encode(value)].map((b) => (b > 31 && b < 127 && b !== 39 && b !== 92 ? String.fromCharCode(b) : `\\x${b.toString(16).padStart(2, "0")}`)).join("")}'`;

  async function putFile(path, content) {
    const target = `${FOLDER}/${path}`, folders = target.split("/").slice(0, -1);
    for (let i = 1; i <= folders.length; i++) await execute(`import os\ntry:\n os.mkdir(${quote(folders.slice(0, i).join("/"))})\nexcept OSError:\n pass`);
    const data = new TextEncoder().encode(content);
    await execute(`f=open(${quote(target)},'wb')`);
    for (let i = 0; i < data.length; i += FILE_BLOCK) await execute(`f.write(b'${[...data.subarray(i, i + FILE_BLOCK)].map((b) => `\\x${b.toString(16).padStart(2, "0")}`).join("")}')`);
    await execute("f.close()");
    const size = Number(await execute(`import os\nprint(os.stat(${quote(target)})[6])`));
    if (size !== data.length) throw new Error(`« ${path} » est mal arrivé sur la carte`);
  }
  return {
    // Copie le projet dans un dossier à part, puis lance main.py. L'ancien main.py de la carte reste en place.
    async run(files, { onStep = () => {}, onOutput = () => {} } = {}) {
      await enter();
      const entries = Object.entries(files).filter(([path]) => !/^tests\//.test(path) && !/\.md$/i.test(path));
      await execute(`import os\nos.chdir('/flash' if 'flash' in os.listdir('/') else '/')`);
      for (const [path, content] of entries) { onStep(`Envoi de ${path}`); await putFile(path, content); }
      const names = entries.filter(([path]) => /\.py$/.test(path)).map(([path]) => quote(path.slice(0, -3).replaceAll("/", ".")));
      onStep("Programme en marche sur la carte.");
      const code = `import os,sys\nos.chdir('${FOLDER}')\nfor m in (${names.join(",")},):\n sys.modules.pop(m,None)\nsys.path[:]=['','lib']+[p for p in sys.path if p not in ('','lib')]\nexec(compile(open('main.py').read(),'main.py','exec'),{'__name__':'__main__'})`;
      try { await execute(code, { ms: 0, onPart: onOutput }); } catch (error) {
        if (!stopping || !/KeyboardInterrupt/.test(error.message)) throw error; // « Arrêter » n'est pas une erreur du programme
      }
    },
    async stop() { stopping = true; await send(`\r${CTRL_C}${CTRL_C}`); },
    async leave() { await send(`\r${CTRL_B}`).catch(() => {}); },
  };
}
