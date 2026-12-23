// Aide pendant la frappe : erreurs, complétion, documentation, définitions, renommage.
// Deux analyseurs locaux parlent le même protocole (LSP) : clangd pour C et C++, Pyright pour Python.
import { MODULES } from "../bench/python_modules.js";
import { callApi, readText } from "./api.js";
import { explain } from "./error_hints.js";

const OWNER = "analyse";
const MODELS = { cpp: ["cpp", "c"], python: ["python"] };
const PYTHON_ROOT = "file:///projet";
// Seulement les erreurs sûres : un débutant ne doit pas voir trente avertissements de style.
const PYTHON_RULES = { reportAttributeAccessIssue: "error", reportCallIssue: "error", reportMissingImports: "error", reportUndefinedVariable: "error", reportPossiblyUnbound: "warning", reportIndexIssue: "none", reportWildcardImportFromLibrary: "none" };
const CAPABILITIES = {
  workspace: { configuration: true },
  textDocument: {
    completion: { completionItem: { snippetSupport: true, documentationFormat: ["markdown", "plaintext"], resolveSupport: { properties: ["documentation", "detail"] } } },
    hover: { contentFormat: ["markdown", "plaintext"] },
    signatureHelp: { signatureInformation: { documentationFormat: ["markdown", "plaintext"], parameterInformation: { labelOffsetSupport: true } } },
    documentSymbol: { hierarchicalDocumentSymbolSupport: true },
    codeAction: { codeActionLiteralSupport: { codeActionKind: { valueSet: ["quickfix"] } } },
    publishDiagnostics: {},
  },
};

// ---------- Transports ----------
async function connectClangd(project, receive, closed) {
  const { session, root } = await callApi("lsp-start", { project });
  if (!session) return null; // clangd n'est pas installé
  let open = true, queue = Promise.resolve();
  (async () => {
    while (open) {
      const answer = await callApi("lsp-read", { session });
      if (!answer.open) break;
      answer.messages.forEach((text) => open && receive(JSON.parse(text)));
    }
  })().catch(() => {}).finally(() => { if (open) closed(); });
  return {
    root,
    send(message) { queue = queue.then(() => open && callApi("lsp-send", { session, message: JSON.stringify(message) })).catch(() => {}); }, // un par un : l'ordre compte
    close() { open = false; },
  };
}
async function connectPyright(receive) {
  const workers = [], create = () => { const w = new Worker(new URL("../vendor/pyright/pyright.worker.js", import.meta.url)); workers.push(w); return w; };
  const front = create();
  front.onmessage = ({ data }) => {
    if (data?.type !== "browser/newWorker") { receive(data); return; }
    // Pyright demande un second Worker pour analyser sans bloquer ses réponses.
    create().postMessage({ type: "browser/boot", mode: "background", initialData: data.initialData, port: data.port }, [data.port]);
  };
  front.postMessage({ type: "browser/boot", mode: "foreground" });
  return { root: PYTHON_ROOT, send: (message) => front.postMessage(message), close: () => workers.forEach((w) => w.terminate()) };
}

// Un analyseur par langage. Un projet qui a les deux langages utilise les deux en même temps.
export function createLanguageHelp(monaco, language, { onStatus, onLibrary }) {
  const ALL = MODELS[language], CPP = MODELS.cpp;
  let current = null; // analyseur du projet ouvert
  let turn = 0;

  // ---------- Une connexion ----------
  async function start(project) {
    stop();
    const mine = ++turn, pending = new Map();
    let nextId = 1;
    onStatus("Aide en préparation");
    const receive = (message) => {
      if (mine !== turn) return;
      if (message.method && message.id !== undefined) link.send({ jsonrpc: "2.0", id: message.id, result: answerServer(message) });
      else if (message.method === "textDocument/publishDiagnostics") showDiagnostics(message.params);
      else if (pending.has(message.id)) {
        const { resolve, reject } = pending.get(message.id);
        pending.delete(message.id);
        message.error ? reject(new Error(message.error.message)) : resolve(message.result);
      }
    };
    const closed = () => { if (mine === turn) { stop(); onStatus("Aide arrêtée"); } };
    const link = language === "cpp" ? await connectClangd(project.name, receive, closed) : await connectPyright(receive);
    if (mine !== turn) { link?.close(); return; }
    if (!link) { onStatus("Aide absente : clangd n'est pas installé"); return; }

    const root = decodeURIComponent(link.root).toLowerCase() + "/";
    const client = {
      project, link, diagnostics: new Map(), opened: new Set(),
      request: (method, params) => new Promise((resolve, reject) => { pending.set(nextId, { resolve, reject }); link.send({ jsonrpc: "2.0", id: nextId++, method, params }); }),
      notify: (method, params) => link.send({ jsonrpc: "2.0", method, params }),
      uri: (path) => `${link.root}/${path.split("/").map(encodeURIComponent).join("/")}`,
      // Chemin dans le projet, ou null si le fichier appartient à une librairie.
      path(uri) {
        const full = decodeURIComponent(uri);
        if (!full.toLowerCase().startsWith(root)) return null;
        const path = full.slice(root.length);
        return project.models().find((file) => file.path.toLowerCase() === path.toLowerCase())?.path ?? null;
      },
      dispose() { link.close(); pending.forEach(({ reject }) => reject(new Error("analyseur fermé"))); pending.clear(); },
    };
    const answerServer = ({ method, params }) => (method === "workspace/configuration"
      ? params.items.map(({ section = "" }) => (/analysis$/.test(section) ? { typeCheckingMode: "off", diagnosticMode: "openFilesOnly", diagnosticSeverityOverrides: PYTHON_RULES } : {}))
      : null);
    function showDiagnostics({ uri, diagnostics }) {
      const list = diagnostics.filter((d) => d.code !== "unused-includes"); // question de style, qui inquiète pour rien
      const path = client.path(uri), model = path && project.models().find((file) => file.path === path)?.model;
      if (!model) return;
      client.diagnostics.set(path, list);
      monaco.editor.setModelMarkers(model, OWNER, list.map((d) => {
        const text = d.message.split("\n")[0].replace(" (fix available)", ""), hint = explain(language, text);
        return { ...range(d.range), message: hint ? `${hint}\n${text}` : text, severity: [0, 8, 4, 2, 1][d.severity ?? 1], tags: d.tags };
      }));
    }

    let files; // Pyright n'a pas accès au disque : on lui donne les fichiers
    if (language === "python") {
      files = Object.fromEntries(await Promise.all(MODULES.map(async (name) => [`/projet/${name}.py`, await readText(`bench/micropython/${name}.py`)])));
      // Ces modules existent aussi dans le Python de bureau, avec d'autres fonctions : le dossier typings passe avant.
      files["/projet/typings/time.pyi"] = files["/projet/time.py"];
      for (const name of ["micropython", "gc"]) files[`/projet/typings/${name}.pyi`] = await readText(`bench/python_stubs/${name}.pyi`);
      for (const { path, model } of project.models()) if (ALL.includes(model.getLanguageId())) files[`/projet/${path}`] = model.getValue(1);
      files["/projet/pyrightconfig.json"] = JSON.stringify({ typeCheckingMode: "off", pythonVersion: "3.10", reportShadowedImports: false, ...PYTHON_RULES });
    }
    if (mine !== turn) { link.close(); return; }
    await client.request("initialize", {
      processId: null, locale: "fr", rootUri: link.root, capabilities: CAPABILITIES,
      workspaceFolders: [{ name: "projet", uri: link.root }], initializationOptions: files ? { files } : {},
    });
    if (mine !== turn) return;
    client.notify("initialized", {});
    if (files) client.notify("workspace/didChangeConfiguration", { settings: {} });
    current = client;
    // clangd lit les autres fichiers sur le disque ; il suffit d'ouvrir ceux que l'on regarde.
    for (const { path, model } of project.models()) if (files || model.isAttachedToEditor()) opened(path, model);
    onStatus("");
  }
  function stop() {
    turn++;
    current?.dispose();
    current = null;
    for (const model of monaco.editor.getModels()) if (ALL.includes(model.getLanguageId())) monaco.editor.setModelMarkers(model, OWNER, []);
  }
  function opened(path, model) {
    const languageId = model.getLanguageId();
    if (!current || current.opened.has(path) || !ALL.includes(languageId)) return;
    current.opened.add(path);
    current.notify("textDocument/didOpen", { textDocument: { uri: current.uri(path), languageId, version: model.getVersionId(), text: model.getValue(1) } });
  }
  function changed(path, model) {
    if (!current?.opened.has(path)) return;
    current.notify("textDocument/didChange", { textDocument: { uri: current.uri(path), version: model.getVersionId() }, contentChanges: [{ text: model.getValue(1) }] });
  }

  // ---------- Conversions ----------
  const range = (r) => ({ startLineNumber: r.start.line + 1, startColumn: r.start.character + 1, endLineNumber: r.end.line + 1, endColumn: r.end.character + 1 });
  const lspRange = (r) => ({ start: { line: r.startLineNumber - 1, character: r.startColumn - 1 }, end: { line: r.endLineNumber - 1, character: r.endColumn - 1 } });
  const markdown = (content) => {
    const list = Array.isArray(content) ? content : [content];
    return { value: list.map((c) => (typeof c === "string" ? c : c.language ? `\`\`\`${c.language}\n${c.value}\n\`\`\`` : c.value)).join("\n\n") };
  };
  const pathOf = (model) => (model.uri.scheme === "projet" ? model.uri.path.slice(1) : null);
  async function ask(method, model, position, more = {}) {
    const path = pathOf(model), client = current;
    if (!client || !path) return null;
    opened(path, model);
    const at = position ? { position: { line: position.lineNumber - 1, character: position.column - 1 } } : {};
    return client.request(method, { textDocument: { uri: client.uri(path) }, ...at, ...more }).catch(() => null);
  }
  async function places(answer) {
    const found = [];
    for (const item of [answer ?? []].flat()) {
      const uri = item.uri ?? item.targetUri, path = current?.path(uri);
      const model = path ? current.project.models().find((file) => file.path === path).model : await onLibrary(decodeURIComponent(uri));
      if (model) found.push({ uri: model.uri, range: range(item.range ?? item.targetSelectionRange) });
    }
    return found;
  }
  function workspaceEdit(edit) {
    const groups = edit?.changes ? Object.entries(edit.changes) : (edit?.documentChanges ?? []).filter((c) => c.edits).map((c) => [c.textDocument.uri, c.edits]);
    const edits = groups.flatMap(([uri, list]) => {
      const path = current?.path(uri), model = path && current.project.models().find((file) => file.path === path).model;
      return model ? list.map((e) => ({ resource: model.uri, versionId: undefined, textEdit: { range: range(e.range), text: e.newText } })) : [];
    });
    return { edits };
  }

  // ---------- Branchement sur l'éditeur ----------
  const { languages } = monaco, Kind = languages.CompletionItemKind;
  const KINDS = [, "Text", "Method", "Function", "Constructor", "Field", "Variable", "Class", "Interface", "Module", "Property", "Unit", "Value", "Enum", "Keyword", "Snippet", "Color", "File", "Reference", "Folder", "EnumMember", "Constant", "Struct", "Event", "Operator", "TypeParameter"].map((name) => Kind[name]);
  languages.registerCompletionItemProvider(ALL, {
    triggerCharacters: [".", ">", ":", "<", "\"", "/"],
    async provideCompletionItems(model, position) {
      const answer = await ask("textDocument/completion", model, position, { context: { triggerKind: 1 } });
      const word = model.getWordUntilPosition(position);
      const here = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
      return {
        incomplete: Boolean(answer?.isIncomplete),
        suggestions: (answer?.items ?? answer ?? []).filter((item) => !item.label.trim().startsWith("_")).map((item) => ({
          label: item.label.trim(), kind: KINDS[item.kind] ?? Kind.Text, detail: item.detail, sortText: item.sortText, filterText: item.filterText,
          documentation: item.documentation && markdown(item.documentation),
          insertText: item.textEdit?.newText ?? item.insertText ?? item.label.trim(),
          insertTextRules: item.insertTextFormat === 2 ? languages.CompletionItemInsertTextRule.InsertAsSnippet : 0,
          range: item.textEdit?.range ? range(item.textEdit.range) : here, lsp: item,
        })),
      };
    },
    async resolveCompletionItem(item) {
      if (item.documentation || language !== "python") return item;
      const full = await current.request("completionItem/resolve", item.lsp).catch(() => null);
      return full?.documentation ? { ...item, documentation: markdown(full.documentation) } : item;
    },
  });
  languages.registerHoverProvider(ALL, { async provideHover(model, position) {
    const answer = await ask("textDocument/hover", model, position);
    return answer && { contents: [markdown(answer.contents)], range: answer.range && range(answer.range) };
  } });
  languages.registerSignatureHelpProvider(ALL, {
    signatureHelpTriggerCharacters: ["(", ","],
    async provideSignatureHelp(model, position) {
      const answer = await ask("textDocument/signatureHelp", model, position);
      if (!answer?.signatures.length) return null;
      const signatures = answer.signatures.map((s) => ({ ...s, parameters: s.parameters ?? [], documentation: s.documentation && markdown(s.documentation) }));
      return { value: { signatures, activeSignature: answer.activeSignature ?? 0, activeParameter: answer.activeParameter ?? 0 }, dispose() {} };
    },
  });
  languages.registerDefinitionProvider(ALL, { provideDefinition: async (model, position) => places(await ask("textDocument/definition", model, position)) });
  languages.registerReferenceProvider(ALL, { provideReferences: async (model, position) => places(await ask("textDocument/references", model, position, { context: { includeDeclaration: true } })) });
  languages.registerRenameProvider(ALL, { provideRenameEdits: async (model, position, newName) => workspaceEdit(await ask("textDocument/rename", model, position, { newName })) });
  if (language === "cpp") languages.registerDocumentFormattingEditProvider(CPP, { provideDocumentFormattingEdits: async (model, options) =>
    (await ask("textDocument/formatting", model, null, { options }) ?? []).map((e) => ({ range: range(e.range), text: e.newText })) });
  const symbol = (s) => ({ name: s.name, detail: s.detail ?? "", kind: s.kind - 1, tags: [], range: range(s.range), selectionRange: range(s.selectionRange), children: (s.children ?? []).map(symbol) });
  languages.registerDocumentSymbolProvider(ALL, { provideDocumentSymbols: async (model) => (await ask("textDocument/documentSymbol", model) ?? []).filter((s) => s.selectionRange).map(symbol) });
  // Une correction en un clic aide un professionnel, mais prive l'étudiant de l'exercice.
  if (language === "cpp") languages.registerCodeActionProvider(CPP, { async provideCodeActions(model, where) {
    const list = current?.project.kind === "personnel" ? current.diagnostics.get(pathOf(model)) ?? [] : [], at = lspRange(where);
    const near = list.filter((d) => d.range.start.line <= at.end.line && d.range.end.line >= at.start.line);
    const answer = near.length ? await ask("textDocument/codeAction", model, null, { range: at, context: { diagnostics: near, only: ["quickfix"] } }) : null;
    return { actions: (answer ?? []).filter((a) => a.edit).map((a) => ({ title: a.title, kind: "quickfix", edit: workspaceEdit(a.edit), isPreferred: a.isPreferred })), dispose() {} };
  } });

  return { start, stop, opened, changed };
}
