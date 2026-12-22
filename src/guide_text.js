// Lit la partie de Markdown utilisée par GUIDE.md. Aucun accès à la page : ce module se teste seul.
export const slug = (title) => title.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, "").replaceAll(" ", "-"); // même règle que GitHub

// Renvoie des morceaux : { kind: "text" | "bold" | "code" | "link", text, target }
export function parseInline(text) {
  const parts = [];
  let end = 0;
  for (const m of text.matchAll(/`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)|\*\*(.+?)\*\*/g)) {
    if (m.index > end) parts.push({ kind: "text", text: text.slice(end, m.index) });
    parts.push(m[1] ? { kind: "code", text: m[1] } : m[2] ? { kind: "link", text: m[2], target: m[3] } : { kind: "bold", text: m[4] });
    end = m.index + m[0].length;
  }
  if (end < text.length) parts.push({ kind: "text", text: text.slice(end) });
  return parts;
}

export function parseGuide(source) {
  const lines = source.split(/\r?\n/), blocks = [];
  const take = (test, clean) => { const taken = []; while (i < lines.length && test.test(lines[i])) taken.push(lines[i++].replace(clean, "")); return taken; };
  const cells = (row) => row.replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    let m;
    if (!line.trim()) i++;
    else if ((m = line.match(/^(#{1,3}) (.+)$/))) { blocks.push({ kind: "title", level: m[1].length, text: m[2], id: slug(m[2]) }); i++; }
    else if (line.startsWith("```")) { i++; blocks.push({ kind: "code", text: take(/^(?!```)/, "").join("\n") }); i++; }
    else if ((m = line.match(/^!\[(.*)\]\((.+)\)$/) ?? line.match(/^<img src="(?<src>[^"]+)" alt="(?<alt>[^"]+)"/))) { blocks.push({ kind: "image", alt: m.groups?.alt ?? m[1], src: m.groups?.src ?? m[2] }); i++; }
    else if (line.startsWith("|")) { const [head, , ...rows] = take(/^\|/, "").map(cells); blocks.push({ kind: "table", head, rows }); }
    else if (/^- /.test(line)) blocks.push({ kind: "list", items: take(/^- /, /^- /) });
    else if (/^\d+\. /.test(line)) blocks.push({ kind: "steps", items: take(/^\d+\. /, /^\d+\. /) });
    else if (line.startsWith("> ")) blocks.push({ kind: "note", text: take(/^> /, /^> /).join(" ") });
    else { blocks.push({ kind: "text", text: line }); i++; }
  }
  return blocks;
}
