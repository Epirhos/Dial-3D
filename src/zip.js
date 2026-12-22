// Fichiers .zip, pour échanger un projet avec d'autres outils. Lecture et écriture, sans librairie.
const LOCAL = 0x04034b50, CENTRAL = 0x02014b50, END = 0x06054b50;
const UTF8 = 0x0800, DEFLATE = 8;
const LIMIT = 20e6; // un petit .zip piégé peut en contenir un énorme

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = (data) => { let c = ~0; for (const byte of data) c = TABLE[(c ^ byte) & 255] ^ (c >>> 8); return ~c >>> 0; };

function record(size, fields) {
  const view = new DataView(new ArrayBuffer(size));
  for (const [offset, bytes, value] of fields) bytes === 4 ? view.setUint32(offset, value, true) : view.setUint16(offset, value, true);
  return new Uint8Array(view.buffer);
}

// « files » : chemin -> texte. Renvoie les octets du .zip, sans compression.
export function writeZip(files, date = new Date()) {
  const encoder = new TextEncoder(), parts = [], directory = [];
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  let offset = 0, count = 0;
  for (const [path, text] of Object.entries(files)) {
    const name = encoder.encode(path), data = encoder.encode(text), crc = crc32(data);
    const common = (at) => [[at, 2, 20], [at + 2, 2, UTF8], [at + 6, 2, time], [at + 8, 2, day], [at + 10, 4, crc], [at + 14, 4, data.length], [at + 18, 4, data.length], [at + 22, 2, name.length]];
    parts.push(record(30, [[0, 4, LOCAL], ...common(4)]), name, data);
    directory.push(record(46, [[0, 4, CENTRAL], [4, 2, 20], ...common(6), [42, 4, offset]]), name);
    offset += 30 + name.length + data.length;
    count++;
  }
  const size = directory.reduce((sum, part) => sum + part.length, 0);
  const all = [...parts, ...directory, record(22, [[0, 4, END], [8, 2, count], [10, 2, count], [12, 4, size], [16, 4, offset]])];
  const out = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of all) { out.set(part, at); at += part.length; }
  return out;
}

async function inflate(data, limit) {
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), chunks = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { await reader.cancel(); throw new Error("ce fichier .zip est trop gros"); }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

// Renvoie chemin -> octets.
export async function readZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), files = {};
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== END) end--;
  if (end < 0) throw new Error("ce fichier .zip est illisible");
  let at = view.getUint32(end + 16, true), left = LIMIT;
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (view.getUint32(at, true) !== CENTRAL) throw new Error("ce fichier .zip est abîmé");
    const method = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true), start = view.getUint32(at + 42, true);
    const nameSize = view.getUint16(at + 28, true);
    const path = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameSize)).replaceAll("\\", "/");
    at += 46 + nameSize + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (path.endsWith("/")) continue;
    if (method !== 0 && method !== DEFLATE) throw new Error("ce fichier .zip utilise une compression inconnue");
    const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true), raw = bytes.subarray(from, from + size);
    const data = method ? await inflate(raw, left) : raw;
    left -= data.length;
    if (left < 0) throw new Error("ce fichier .zip est trop gros");
    files[path] = data;
  }
  return files;
}
