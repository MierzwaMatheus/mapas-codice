// Gerar duas vezes com a mesma semente, parâmetros e tamanho dá o mesmo mapa: os passos de generate()
// (src/app/lifecycle.ts) sem o DOM, com os parâmetros como pins, como codice-acoes.ts faz
import Alea from "alea";
import { describe, expect, it } from "vitest";

const guardado = new Map<string, string>();
Object.assign(globalThis, {
  grid: undefined,
  pack: {},
  location: globalThis.location ?? new URL("http://localhost/"),
  localStorage: {
    getItem: (chave: string) => guardado.get(chave) ?? null,
    setItem: (chave: string, valor: string) => void guardado.set(chave, valor),
    removeItem: (chave: string) => void guardado.delete(chave)
  }
});

const { GenerationPipeline } = await import("@/model/generation-pipeline");
const { Options } = await import("@/model/options/options-model");
const { Pins } = await import("@/model/options/pins");

async function gerar(semente: string, largura: number, altura: number) {
  Object.assign(globalThis, { grid: undefined, pack: {} });
  Pins.set("template", "continents"); // modelo de imagem precisaria de canvas
  Pins.set("statesNumber", 6);
  Pins.set("manors", 60);
  Options.setGraphSize(largura, altura);
  options.map.seed = semente; // setSeed()
  Math.random = Alea(semente);
  Options.randomize();
  await GenerationPipeline.run({});
  return {
    tamanho: [options.map.graph.width, options.map.graph.height],
    reinos: pack.states.filter(s => s.i && !s.removed).map(s => [s.i, s.name, s.fullName]),
    cidades: pack.burgs.filter(b => b.i && !b.removed).map(b => [b.i, b.name, b.x, b.y, b.state, b.capital])
  };
}

describe("gerar de novo", () => {
  it("mesma semente, parâmetros e tamanho: mesmas cidades nas mesmas posições", async () => {
    const primeiro = await gerar("codice-determinismo", 1200, 700);
    expect(primeiro.tamanho).toEqual([1200, 700]);
    expect(primeiro.cidades.length).toBeGreaterThan(10);

    await gerar("outra-semente", 900, 900); // um mapa diferente no meio, como no uso real
    const segundo = await gerar("codice-determinismo", 1200, 700);
    expect(segundo).toEqual(primeiro);
  });

  it("outro tamanho muda o mapa: por isso o gerar devolve largura e altura", async () => {
    const a = await gerar("codice-determinismo", 1200, 700);
    const b = await gerar("codice-determinismo", 1201, 700);
    expect(b.cidades).not.toEqual(a.cidades);
  });
});
