import { describe, expect, it, vi } from "vitest";
import {
  type Acoes,
  criarManipulador,
  lerOrigens,
  normalizar,
  origemDoPai,
  PROTOCOLO,
  paraAzgaarImport,
  type Resposta,
  validarPedido
} from "./protocolo";

const pedido = (extra: Record<string, unknown>) => ({ protocolo: PROTOCOLO, origem: "codice", id: "p1", ...extra });

describe("lerOrigens", () => {
  it("usa o padrão quando vazio", () => {
    expect(lerOrigens(undefined)).toEqual([
      "https://codice.mmlo.app",
      "http://localhost:3000",
      "http://127.0.0.1:3000"
    ]);
    expect(lerOrigens("  ")).toHaveLength(3);
  });

  it("normaliza, deduplica e descarta o inválido", () => {
    expect(lerOrigens(" https://a.com/ , https://a.com,lixo, ftp://b.com,http://c.com:8080/x")).toEqual([
      "https://a.com",
      "http://c.com:8080"
    ]);
  });
});

describe("validarPedido", () => {
  it("ignora o que não é do protocolo, do Códice ou sem id", () => {
    expect(validarPedido(null).tipo).toBe("ignorar");
    expect(validarPedido("ping").tipo).toBe("ignorar");
    expect(validarPedido({ ...pedido({ tipo: "ping" }), protocolo: "outro/1" }).tipo).toBe("ignorar");
    expect(validarPedido({ ...pedido({ tipo: "ping" }), origem: "mapas-codice" }).tipo).toBe("ignorar");
    expect(validarPedido({ ...pedido({ tipo: "ping" }), id: "" }).tipo).toBe("ignorar");
  });

  it("aceita ping, exportar e dados", () => {
    for (const tipo of ["ping", "exportar", "dados"])
      expect(validarPedido(pedido({ tipo }))).toEqual({ tipo: "ok", pedido: { id: "p1", tipo } });
  });

  it("recusa tipo desconhecido com erro", () => {
    expect(validarPedido(pedido({ tipo: "apagar" }))).toEqual({
      tipo: "erro",
      id: "p1",
      erro: "tipo desconhecido: apagar"
    });
  });

  it("lê os params de gerar", () => {
    const v = validarPedido(
      pedido({
        tipo: "gerar",
        params: { semente: 123, modelo: " pangea ", reinos: 5, cidades: 40, largura: 1600, altura: 900 }
      })
    );
    expect(v).toEqual({
      tipo: "ok",
      pedido: {
        id: "p1",
        tipo: "gerar",
        params: { semente: "123", modelo: "pangea", reinos: 5, cidades: 40, largura: 1600, altura: 900 }
      }
    });
    expect(validarPedido(pedido({ tipo: "gerar" }))).toEqual({
      tipo: "ok",
      pedido: { id: "p1", tipo: "gerar", params: {} }
    });
  });

  it("recusa params fora do limite ou do tipo", () => {
    expect(validarPedido(pedido({ tipo: "gerar", params: { reinos: 101 } })).tipo).toBe("erro");
    expect(validarPedido(pedido({ tipo: "gerar", params: { cidades: 2.5 } })).tipo).toBe("erro");
    expect(validarPedido(pedido({ tipo: "gerar", params: { largura: "800" } })).tipo).toBe("erro");
    expect(validarPedido(pedido({ tipo: "gerar", params: { modelo: {} } })).tipo).toBe("erro");
    expect(validarPedido(pedido({ tipo: "gerar", params: [] })).tipo).toBe("erro");
  });
});

describe("normalizar", () => {
  it("divide pelo tamanho e prende em 0..1", () => {
    expect(normalizar(480, 960)).toBe(0.5);
    expect(normalizar(-3, 960)).toBe(0);
    expect(normalizar(1000, 960)).toBe(1);
    expect(normalizar(10, 0)).toBe(0);
    expect(normalizar(Number.NaN, 960)).toBe(0);
    expect(normalizar(1, 3)).toBe(0.333333);
  });
});

describe("paraAzgaarImport", () => {
  const mapa = {
    semente: "42",
    largura: 1000,
    altura: 500,
    burgs: [
      undefined,
      { i: 1, x: 500, y: 250, name: "Alba", state: 1, capital: 1, port: 3, population: 2.5 },
      { i: 2, x: 100, y: 50, name: "Brisa", state: 0 },
      { i: 3, x: 1, y: 1, name: "Sumida", removed: true },
      { i: 4, x: 0, y: 500, name: "", state: 2 }
    ],
    states: [
      { i: 0, name: "Neutros" },
      { i: 1, name: "Albânia", fullName: "Reino de Albânia" },
      { i: 2, name: "Caída", removed: true }
    ]
  };

  it("converte reinos e cidades", () => {
    expect(paraAzgaarImport({ ...mapa, pessoas: p => p * 1000 })).toEqual({
      semente: "42",
      reinos: [{ idx: 1, nome: "Albânia", nomeCompleto: "Reino de Albânia" }],
      cidades: [
        { idx: 1, nome: "Alba", x: 0.5, y: 0.5, reinoIdx: 1, capital: true, porto: true, populacao: 2500 },
        { idx: 2, nome: "Brisa", x: 0.1, y: 0.1, reinoIdx: null, capital: false, porto: false, populacao: null },
        { idx: 4, nome: "Cidade 4", x: 0, y: 1, reinoIdx: null, capital: false, porto: false, populacao: null }
      ]
    });
  });

  it("sem conversor, devolve os pontos de população", () => {
    expect(paraAzgaarImport(mapa).cidades[0].populacao).toBe(2.5);
  });
});

describe("origemDoPai", () => {
  it("prefere ancestorOrigins, senão o referrer", () => {
    expect(origemDoPai(["https://codice.mmlo.app"], "https://x.com/a")).toBe("https://codice.mmlo.app");
    expect(origemDoPai([], "http://localhost:3000/mundo/1")).toBe("http://localhost:3000");
    expect(origemDoPai(undefined, "")).toBeNull();
    expect(origemDoPai(undefined, "lixo")).toBeNull();
  });
});

describe("criarManipulador (gerador simulado)", () => {
  const dados = { semente: "s", reinos: [], cidades: [] };
  const montar = (acoes: Partial<Acoes> = {}) => {
    const respostas: [string, Resposta][] = [];
    const completas: Acoes = {
      gerar: vi.fn(async p => ({ semente: p.semente ?? "aleatoria" })),
      exportar: vi.fn(async () => ({ png: new Blob(["x"], { type: "image/png" }), largura: 10, altura: 5, dados })),
      dados: vi.fn(async () => ({ dados })),
      ...acoes
    };
    const receber = criarManipulador({
      origens: ["https://codice.mmlo.app"],
      versao: "1.0.0+fmg.1",
      acoes: async () => completas,
      responder: (origem, resposta) => respostas.push([origem, resposta])
    });
    return { receber, respostas, acoes: completas };
  };
  const de = (data: unknown, origin = "https://codice.mmlo.app") => ({ origin, data });

  it("ignora origem não permitida", async () => {
    const { receber, respostas } = montar();
    expect(receber(de(pedido({ tipo: "ping" }), "https://mal.com"))).toBeUndefined();
    expect(respostas).toEqual([]);
  });

  it("responde ping com a versão, só para a origem", async () => {
    const { receber, respostas } = montar();
    await receber(de(pedido({ tipo: "ping" })));
    expect(respostas).toEqual([
      [
        "https://codice.mmlo.app",
        { protocolo: PROTOCOLO, origem: "mapas-codice", id: "p1", ok: true, resultado: { versao: "1.0.0+fmg.1" } }
      ]
    ]);
  });

  it("gera, exporta e devolve dados", async () => {
    const { receber, respostas, acoes } = montar();
    await receber(de(pedido({ id: "g", tipo: "gerar", params: { semente: "abc", reinos: 3 } })));
    await receber(de(pedido({ id: "e", tipo: "exportar" })));
    await receber(de(pedido({ id: "d", tipo: "dados" })));
    expect(acoes.gerar).toHaveBeenCalledWith({ semente: "abc", reinos: 3 });
    const [g, e, d] = respostas.map(([, r]) => r);
    expect(g).toMatchObject({ id: "g", ok: true, resultado: { semente: "abc" } });
    expect(e).toMatchObject({ id: "e", ok: true, resultado: { largura: 10, altura: 5, dados } });
    expect((e as { resultado: { png: Blob } }).resultado.png).toBeInstanceOf(Blob);
    expect(d).toMatchObject({ id: "d", ok: true, resultado: { dados } });
  });

  it("erro do gerador e pedido inválido viram ok:false", async () => {
    const { receber, respostas } = montar({ gerar: async () => Promise.reject(new Error("falhou")) });
    await receber(de(pedido({ id: "g", tipo: "gerar" })));
    await receber(de(pedido({ id: "x", tipo: "gerar", params: { reinos: -1 } })));
    expect(respostas.map(([, r]) => r)).toEqual([
      { protocolo: PROTOCOLO, origem: "mapas-codice", id: "g", ok: false, erro: "falhou" },
      expect.objectContaining({ id: "x", ok: false, erro: expect.stringContaining("reinos") })
    ]);
  });

  it("executa um pedido por vez, na ordem", async () => {
    const ordem: string[] = [];
    let liberar!: () => void;
    const { receber } = montar({
      gerar: () =>
        new Promise(resolve => {
          ordem.push("gerar:inicio");
          liberar = () => {
            ordem.push("gerar:fim");
            resolve({ semente: "s" });
          };
        }),
      dados: async () => {
        ordem.push("dados");
        return { dados };
      }
    });
    const g = receber(de(pedido({ id: "g", tipo: "gerar" })));
    const d = receber(de(pedido({ id: "d", tipo: "dados" })));
    await new Promise(r => setTimeout(r, 0));
    expect(ordem).toEqual(["gerar:inicio"]);
    liberar();
    await Promise.all([g, d]);
    expect(ordem).toEqual(["gerar:inicio", "gerar:fim", "dados"]);
  });
});
