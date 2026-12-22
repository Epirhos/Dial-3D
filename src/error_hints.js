// Explique en français les erreurs les plus courantes. Dit quoi chercher, sans écrire la correction.
const HINTS = {
  cpp: [
    [/expected ';'/, "Il manque un point-virgule, souvent à la fin de la ligne précédente."],
    [/expected '\}'/, "Une accolade ouverte n'est jamais refermée."],
    [/extraneous closing brace/, "Il y a une accolade fermante en trop."],
    [/expected '\)'/, "Une parenthèse ouverte n'est pas refermée."],
    [/expected expression/, "Il manque une valeur ou un calcul à cet endroit."],
    [/expected unqualified-id/, "Il manque un nom ici, par exemple après un point."],
    [/use of undeclared identifier '(.+?)'/, "Le nom « $1 » n'existe pas ici. Vérifie son orthographe, ou déclare-le plus haut."],
    [/call to undeclared (?:library )?function '(.+?)'/, "La fonction « $1 » n'est pas connue. Il manque un #include ou une déclaration avant cette ligne."],
    [/no member named '(.+?)' in '(.+?)'/, "« $2 » n'a rien qui s'appelle « $1 ». Soit le nom est faux, soit le simulateur ne connaît pas cette fonction."],
    [/'(.+?)' file not found/, "Le fichier « $1 » est introuvable. Librairie non simulée, ou fichier absent de src, include ou lib."],
    [/no matching (?:member )?function for call to '(.+?)'/, "« $1 » existe, mais pas avec ces paramètres. Vérifie leur nombre et leur type."],
    [/too (many|few) arguments/, "Le nombre de paramètres ne correspond pas à la fonction."],
    [/redefinition of '(.+?)'/, "« $1 » est défini deux fois."],
    [/unknown type name '(.+?)'/, "Le type « $1 » n'est pas connu ici. Vérifie son nom ou son #include."],
    [/non-void function does not return a value/, "Cette fonction promet un résultat, mais un chemin ne renvoie rien."],
    [/unused variable '(.+?)'/, "La variable « $1 » n'est jamais utilisée."],
    [/using the result of an assignment as a condition/, "Un seul « = » range une valeur. Pour comparer, il en faut deux."],
    [/undefined symbol: (?:setup\(\)|_?setup)/, "Il manque la fonction setup()."],
    [/undefined symbol: (?:loop\(\)|_?loop)/, "Il manque la fonction loop()."],
    [/undefined symbol: (\S+)/, "« $1 » est annoncé mais écrit nulle part. Entre un fichier .c et un .cpp, l'en-tête a besoin de extern \"C\"."],
    [/duplicate symbol: (\S+)/, "« $1 » est écrit dans deux fichiers."],
    [/unterminated|missing terminating/, "Un texte entre guillemets n'est pas refermé."],
  ],
  python: [
    [/^Import "(.+?)" could not be resolved/, "Le module « $1 » n'existe pas dans le simulateur, ni dans ton projet."],
    [/^Cannot access attribute "(.+?)" for class "(.+?)"/, "« $2 » n'a rien qui s'appelle « $1 ». Soit le nom est faux, soit le simulateur ne connaît pas cette fonction."],
    [/^"(.+?)" is not a known attribute of module "(.+?)"/, "Le module « $2 » n'a rien qui s'appelle « $1 »."],
    [/^"(.+?)" is unknown import symbol/, "Ce module n'a rien qui s'appelle « $1 »."],
    [/^"(.+?)" is not defined/, "Le nom « $1 » n'existe pas. Vérifie son orthographe, ou donne-lui une valeur avant."],
    [/^"(.+?)" is possibly unbound/, "« $1 » n'a pas toujours reçu une valeur avant cette ligne."],
    [/^Expected (?:\d+|no) (?:more )?positional arguments?|^Argument missing for parameter/, "Le nombre de paramètres ne correspond pas à la fonction."],
    [/^Expected ":"/, "Il manque deux-points à la fin de la ligne."],
    [/^"\(" was not closed/, "Une parenthèse ouverte n'est pas refermée."],
    [/^"\[" was not closed/, "Un crochet ouvert n'est pas refermé."],
    [/^String literal is unterminated/, "Un texte entre guillemets n'est pas refermé."],
    [/^Expected indented block/, "La ligne après les deux-points doit être décalée vers la droite."],
    [/^Unindent not expected|^Unexpected indentation|^Unindent amount/, "Le décalage de la ligne ne correspond pas aux lignes voisines."],
    [/^Expected attribute name after/, "Il manque un nom après le point."],
    [/^Expected expression/, "Il manque une valeur ou un calcul à cet endroit."],
    [/IndentationError|unindent|unexpected indent|indent/i, "Le décalage de la ligne ne correspond pas aux lignes voisines."],
    [/NameError: name '(.+?)' isn't defined/, "Le nom « $1 » n'existe pas. Vérifie son orthographe, ou donne-lui une valeur avant."],
    [/ImportError: no module named '(.+?)'/, "Le module « $1 » n'existe pas dans le simulateur, ni dans ton projet."],
    [/AttributeError: '(.+?)' object has no attribute '(.+?)'/, "« $1 » n'a rien qui s'appelle « $2 ». Soit le nom est faux, soit le simulateur ne connaît pas cette fonction."],
    [/TypeError: unsupported types? for/, "Ce calcul mélange deux types différents, par exemple un texte et un nombre."],
    [/TypeError: function (?:takes|expected|missing)/, "Le nombre de paramètres ne correspond pas à la fonction."],
    [/IndexError/, "Tu demandes un élément au-delà de la fin de la liste."],
    [/KeyError/, "Cette clé n'existe pas dans le dictionnaire."],
    [/ZeroDivisionError/, "Le programme divise par zéro."],
    [/ValueError/, "La valeur donnée n'est pas acceptée par cette fonction."],
    [/MemoryError/, "Le programme demande trop de mémoire."],
    [/SyntaxError/, "Python ne comprend pas cette ligne. Regarde les parenthèses, les guillemets et les deux-points."],
  ],
};
export function explain(language, message) {
  for (const [pattern, text] of HINTS[language] ?? []) {
    const match = message.match(new RegExp(pattern.source, "i")); // clangd met une majuscule, pas le compilateur
    if (match) return text.replace(/\$(\d)/g, (_, n) => match[n]);
  }
  return "";
}

// Erreurs du compilateur, avec leur place. « prefix » : dossier de l'exercice, absent de l'éditeur.
export function parseBuild(messages, prefix = "") {
  const problems = [];
  for (const row of messages.split(/\r?\n/)) {
    const place = row.match(/^(.+?):(\d+):(\d+): (?:fatal )?(error|warning): (.*)$/), link = row.match(/^(?:wasm-ld|error): .*?((?:undefined|duplicate) symbol: .*)$/);
    if (place) {
      const path = place[1].replaceAll("\\", "/");
      problems.push({ path: path.startsWith(prefix) ? path.slice(prefix.length) : path, line: Number(place[2]), column: Number(place[3]), severity: place[4], message: place[5] });
    } else if (link) problems.push({ path: "", line: 0, column: 0, severity: "error", message: link[1] });
  }
  return problems;
}
// Dernière ligne du projet citée par une erreur MicroPython : c'est la plus proche de la cause.
export function parseTraceback(message, paths) {
  const places = [...message.matchAll(/File "([^"]+)", line (\d+)/g)].map(([, file, line]) => ({ path: file.replace(/^(?:\.|\/projet)\//, ""), line: Number(line) }));
  const place = places.findLast(({ path }) => paths.includes(path)) ?? { path: "", line: 0 };
  return { ...place, column: 1, severity: "error", message: message.split("\n").at(-1) };
}
