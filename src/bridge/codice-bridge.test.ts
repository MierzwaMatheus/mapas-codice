// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { PROTOCOLO } from "./protocolo";

const dados = { semente: "s", reinos: [], cidades: [] };
vi.mock("./codice-acoes", () => ({
  acoes: {
    gerar: async (p: { semente?: string }) => ({ semente: p.semente ?? "x", largura: 1, altura: 1 }),
    renomear: async () => ({ reinos: 0, cidades: 0 }),
    exportar: async () => ({ png: new Blob(["x"]), largura: 1, altura: 1, dados }),
    dados: async () => ({ dados })
  }
}));

const espera = () => new Promise(r => setTimeout(r, 10));

describe("codice-bridge dentro de um iframe", () => {
  afterEach(() => vi.resetModules());

  async function carregar(referrer = "https://codice.mmlo.app/mundo") {
    const postMessage = vi.fn();
    const pai = { postMessage } as unknown as Window;
    Object.defineProperty(window, "parent", { value: pai, configurable: true });
    Object.defineProperty(document, "referrer", { value: referrer, configurable: true });
    await import("./codice-bridge");
    const enviar = (data: unknown, origin = "https://codice.mmlo.app", source: unknown = pai) =>
      window.dispatchEvent(new MessageEvent("message", { data, origin, source: source as Window }));
    return { postMessage, enviar };
  }

  it("manda pronto ao pai permitido depois do primeiro mapa e responde só à origem", async () => {
    const { postMessage, enviar } = await carregar();
    expect(localStorage.getItem("version")).toBeTruthy();

    window.dispatchEvent(new CustomEvent("map:generated", { detail: { seed: "1" } }));
    await espera();
    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ protocolo: PROTOCOLO, origem: "mapas-codice", tipo: "pronto" }),
      "https://codice.mmlo.app"
    );

    postMessage.mockClear();
    enviar({ protocolo: PROTOCOLO, origem: "codice", id: "g", tipo: "gerar", params: { semente: "abc" } });
    enviar({ protocolo: PROTOCOLO, origem: "codice", id: "mal", tipo: "ping" }, "https://mal.com");
    enviar({ protocolo: PROTOCOLO, origem: "codice", id: "outra-janela", tipo: "ping" }, undefined, window);
    await espera();
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ id: "g", ok: true, resultado: { semente: "abc", largura: 1, altura: 1 } }),
      "https://codice.mmlo.app"
    );
  });

  it("não manda pronto a pai de origem desconhecida, mas responde ping de origem permitida", async () => {
    const { postMessage, enviar } = await carregar("https://estranho.com/");
    window.dispatchEvent(new CustomEvent("map:generated"));
    await espera();
    expect(postMessage).not.toHaveBeenCalled();

    enviar({ protocolo: PROTOCOLO, origem: "codice", id: "p", tipo: "ping" }, "http://localhost:3000");
    await espera();
    expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ id: "p", ok: true }), "http://localhost:3000");
  });
});
