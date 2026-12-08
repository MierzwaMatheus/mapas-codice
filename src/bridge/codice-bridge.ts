// Ponte com o Códice por postMessage. Único ponto de ligação: o import em src/main.ts.
// Roda antes do app carregar, por isso só importa o protocolo puro; o resto vem em codice-acoes.ts
import { version as FMG_VERSION } from "../../package.json";
import { type Acoes, criarManipulador, lerOrigens, mensagemPronto, origemDoPai, PONTE_VERSAO } from "./protocolo";

const dentroDeIframe = (() => {
  try {
    return window.parent !== window;
  } catch {
    return true;
  }
})();

if (dentroDeIframe) iniciar();

function iniciar(): void {
  const origens = lerOrigens(import.meta.env.VITE_CODICE_ORIGINS);
  const versao = `${PONTE_VERSAO}+fmg.${FMG_VERSION}`;
  ocultarExtras();

  // o primeiro mapa na tela (gerado ou carregado) dispara map:generated; só então o app aceita pedidos
  const pronto = new Promise<Acoes>(resolve => {
    window.addEventListener("map:generated", () => void import("./codice-acoes").then(m => resolve(m.acoes)), {
      once: true
    });
  });

  const receber = criarManipulador({
    origens,
    versao,
    acoes: () => pronto,
    responder: (origem, resposta) => window.parent.postMessage(resposta, origem)
  });

  window.addEventListener("message", evento => {
    if (evento.source !== window.parent) return;
    void receber(evento);
  });

  // "pronto" vai só para a origem do pai, e só se ela for permitida; sem como saber, o Códice manda "ping"
  const pai = origemDoPai(window.location.ancestorOrigins, document.referrer);
  if (pai && origens.includes(pai)) void pronto.then(() => window.parent.postMessage(mensagemPronto(versao), pai));
}

/** Dentro do Códice: sem a janela de novidades da versão nem a bolha do assistente */
function ocultarExtras(): void {
  try {
    // a janela de novidades abre quando a versão guardada é mais velha; marcar como vista evita que abra no iframe
    localStorage.setItem("version", FMG_VERSION);
  } catch {
    // sem localStorage o app segue igual
  }
  document.documentElement.classList.add("codice-embed");
  const estilo = document.createElement("style");
  estilo.textContent = "#assistantBubble { display: none !important; }";
  document.head.append(estilo);
}
