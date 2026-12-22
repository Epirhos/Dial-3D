// Espace « Guide » : affiche GUIDE.md, le même fichier que sur le dépôt, avec un sommaire.
import { readText } from "./api.js";
import { parseGuide, parseInline } from "./guide_text.js";

const el = (tag, className = "", ...children) => { const e = document.createElement(tag); e.className = className; e.append(...children); return e; };

export async function createGuide(page) {
  const blocks = parseGuide(await readText("GUIDE.md")), targets = new Map();
  const goTo = (id) => { const title = targets.get(id); title.scrollIntoView(); title.focus({ preventScroll: true }); };
  const jump = (text, id) => { const link = el("a", "", text); link.href = `#${id}`; link.onclick = (event) => { event.preventDefault(); goTo(id); }; return link; };
  const inline = (text) => parseInline(text).map((part) => (part.kind === "text" ? part.text : part.kind === "link" ? jump(part.text, part.target.slice(1)) : el(part.kind === "bold" ? "strong" : "code", "", part.text)));
  const draw = {
    title({ level, text, id }) { const title = el(`h${level + 1}`, "", text); title.tabIndex = -1; targets.set(id, title); return title; },
    text: ({ text }) => el("p", "", ...inline(text)),
    note: ({ text }) => el("p", "note", ...inline(text)),
    code({ text }) { const pre = el("pre", "", text); pre.tabIndex = 0; return pre; },
    image: ({ src, alt }) => Object.assign(el("img"), { loading: "lazy", src, alt }),
    list: ({ items }) => el("ul", "", ...items.map((item) => el("li", "", ...inline(item)))),
    steps: ({ items }) => el("ol", "", ...items.map((item) => el("li", "", ...inline(item)))),
    table: ({ head, rows }) => el("div", "table", el("table", "", el("thead", "", el("tr", "", ...head.map((cell) => el("th", "", ...inline(cell))))), el("tbody", "", ...rows.map((row) => el("tr", "", ...row.map((cell) => el("td", "", ...inline(cell)))))))),
  };
  const first = blocks.findIndex((b) => b.kind === "title" && b.level === 2);
  const shown = blocks.filter((b, i) => i > first || b.kind !== "list"); // le sommaire à gauche remplace la liste de liens du début
  const menu = el("nav", "guide-menu", ...blocks.filter((b) => b.kind === "title" && b.level > 1).map((b) => { const link = jump(b.text, b.id); link.classList.toggle("sub", b.level === 3); return link; }));
  menu.setAttribute("aria-label", "Sommaire du guide");
  page.replaceChildren(menu, el("article", "guide-text", ...shown.map((b) => draw[b.kind](b))));
}
