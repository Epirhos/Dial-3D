// « Relier un logiciel du PC » : un programme du PC parle au Dial simulé comme par le câble USB.
import { callApi } from "./api.js";

const $ = (id) => document.getElementById(id);
const toBase64 = (bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export function createPcLink({ dial, fail }) {
  let session = "", linked = false, waiting = [], sending = false;
  const show = (text) => { $("pc-link-state").textContent = text; };
  const copy = (button, target) => { button.onclick = async () => { await navigator.clipboard.writeText($(target).textContent); show("Copié."); }; };
  copy($("copy-link-program"), "link-program");
  copy($("copy-link-address"), "link-address");

  function rest(message = "") {
    session = "";
    linked = false;
    waiting = [];
    $("pc-link").checked = false;
    $("pc-link-help").hidden = true;
    show(message);
  }
  async function listen(mine) {
    try {
      for (;;) {
        const { open, messages } = await callApi("link-read", { session: mine });
        if (session !== mine) return;
        for (const message of messages) {
          if (message === "+") { linked = true; show("Un logiciel est relié."); }
          else if (message === "-") { linked = false; show("En attente d'un logiciel."); }
          else if (dial().on) dial().post({ type: "send", text: fromBase64(message) });
          else { await callApi("link-drop"); show("Un logiciel a essayé, mais le Dial est éteint. Clique d'abord sur Lancer."); }
        }
        if (!open) return rest("Liaison fermée.");
      }
    } catch (error) {
      if (session === mine) { rest(); fail(error); }
    }
  }
  $("pc-link").onchange = async () => {
    if (!$("pc-link").checked) { rest("Liaison fermée."); await callApi("link-close").catch(fail); return; }
    try {
      const answer = await callApi("link-open");
      session = answer.session;
      $("link-program").textContent = answer.program;
      $("link-address").textContent = answer.address;
      $("pc-link-help").hidden = false;
      show("En attente d'un logiciel.");
      listen(session);
    } catch (error) { rest(); fail(error); }
  };
  return {
    // Octets écrits par le programme avec Serial. Envoyés dans l'ordre, un envoi à la fois.
    async send(bytes) {
      if (!linked) return;
      waiting.push(...bytes);
      if (sending) return;
      sending = true;
      try { while (waiting.length && linked) await callApi("link-write", { session, data: toBase64(waiting.splice(0)) }); }
      catch (error) { fail(error); }
      sending = false;
    },
    allow(allowed) {
      $("pc-link-section").hidden = !allowed;
      if (!allowed && session) { rest(); callApi("link-close").catch(fail); }
    },
  };
}
