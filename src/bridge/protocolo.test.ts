import { describe, expect, it, vi } from "vitest";
import {
  type Acoes,
  type BurgLida,
  criarManipulador,
  geografia,
  kmDaLargura,
  lerOrigens,
  normalizar,
  ordemDasCidades,
  origemDoPai,
  PROTOCOLO,
  paraAzgaarImport,
  planejarRenomeacao,
  type Resposta,
  reinosComForma,
  renomear,
  type StateLido,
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
      kmLargura: null,
      reinos: [{ idx: 1, nome: "Albânia", nomeCompleto: "Reino de Albânia", vizinhos: [] }],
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
      gerar: vi.fn(async p => ({ semente: p.semente ?? "aleatoria", largura: 1600, altura: 900 })),
      renomear: vi.fn(async () => ({ reinos: 1, cidades: 2 })),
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
    expect(g).toMatchObject({ id: "g", ok: true, resultado: { semente: "abc", largura: 1600, altura: 900 } });
    expect(e).toMatchObject({ id: "e", ok: true, resultado: { largura: 10, altura: 5, dados } });
    expect((e as { resultado: { png: Blob } }).resultado.png).toBeInstanceOf(Blob);
    expect(d).toMatchObject({ id: "d", ok: true, resultado: { dados } });
  });

  it("encaminha renomear já validado e devolve as contagens", async () => {
    const { receber, respostas, acoes } = montar();
    await receber(de(pedido({ id: "r", tipo: "renomear", reinos: [" Vael "], cidades: ["", "Ostra"] })));
    expect(acoes.renomear).toHaveBeenCalledWith({ reinos: ["Vael"], cidades: ["", "Ostra"] });
    expect(respostas[0]?.[1]).toMatchObject({ id: "r", ok: true, resultado: { reinos: 1, cidades: 2 } });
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
            resolve({ semente: "s", largura: 1, altura: 1 });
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

describe("validarPedido renomear", () => {
  const renomeacao = (extra: Record<string, unknown>) => {
    const v = validarPedido(pedido({ tipo: "renomear", ...extra }));
    return v.tipo === "ok" && v.pedido.tipo === "renomear" ? v.pedido.renomeacao : v;
  };

  it("lê por ordem: nulo e vazio mantêm, espaços nas pontas saem", () => {
    expect(renomeacao({ reinos: ["  Vael ", null, ""], cidades: [] })).toEqual({
      reinos: ["Vael", "", ""],
      cidades: []
    });
    expect(renomeacao({ cidades: ["Ostra"] })).toEqual({ reinos: [], cidades: ["Ostra"] });
  });

  it("lê por idx", () => {
    expect(
      renomeacao({
        porIdx: [
          { tipo: "reino", idx: 2, nome: "Vael" },
          { tipo: "cidade", idx: 7, nome: " Ostra " }
        ]
      })
    ).toEqual({
      porIdx: [
        { tipo: "reino", idx: 2, nome: "Vael" },
        { tipo: "cidade", idx: 7, nome: "Ostra" }
      ]
    });
  });

  it("recusa o que não é nome", () => {
    const erro = (extra: Record<string, unknown>) => {
      const v = validarPedido(pedido({ tipo: "renomear", ...extra }));
      return v.tipo === "erro" ? v.erro : null;
    };
    expect(erro({})).toMatch(/reinos\/cidades ou porIdx/);
    expect(erro({ reinos: ["a"], porIdx: [] })).toMatch(/não os dois/);
    expect(erro({ reinos: "Vael" })).toMatch(/lista/);
    expect(erro({ reinos: [42] })).toMatch(/reinos\[0\] precisa ser texto/);
    expect(erro({ cidades: ["ok", "duas\nlinhas"] })).toMatch(/cidades\[1\].*quebra de linha/);
    expect(erro({ cidades: ["x".repeat(81)] })).toMatch(/80 caracteres/);
    expect(erro({ cidades: [` ${"x".repeat(80)} `] })).toBeNull();
    expect(erro({ reinos: Array(101).fill("a") })).toMatch(/no máximo 100/);
    expect(erro({ cidades: Array(1001).fill("a") })).toMatch(/no máximo 1000/);
    expect(erro({ cidades: Array(1000).fill("a") })).toBeNull();
    expect(erro({ porIdx: {} })).toMatch(/lista/);
    expect(erro({ porIdx: [{ tipo: "rio", idx: 1, nome: "a" }] })).toMatch(/reino.*cidade/);
    expect(erro({ porIdx: [{ tipo: "reino", idx: 0, nome: "a" }] })).toMatch(/idx/);
    expect(erro({ porIdx: [{ tipo: "reino", idx: 1.5, nome: "a" }] })).toMatch(/idx/);
    expect(erro({ porIdx: [{ tipo: "cidade", idx: 1, nome: "a\rb" }] })).toMatch(/quebra de linha/);
    const reinos = Array.from({ length: 101 }, (_, i) => ({ tipo: "reino", idx: i + 1, nome: "a" }));
    expect(erro({ porIdx: reinos })).toMatch(/no máximo 100 reinos/);
  });
});

describe("renomear (mapa simulado)", () => {
  // states[0] é o neutro; o 3 foi removido
  const states = (): (StateLido | undefined)[] => [
    { i: 0, name: "Neutros" },
    { i: 1, name: "Arden", fullName: "Reino de Arden" },
    { i: 2, name: "Bel" },
    { i: 3, name: "Morto", removed: true },
    { i: 4, name: "Cor" }
  ];
  // capitais: 5 (reino 4), 2 (reino 1), 6 (reino 2); 8 era capital do removido; 9 removida
  const burgs = (): (BurgLida | undefined)[] => [
    undefined,
    { i: 1, x: 0, y: 0, name: "Um", state: 1, population: 3 },
    { i: 2, x: 0, y: 0, name: "Dois", state: 1, capital: 1, population: 1 },
    { i: 3, x: 0, y: 0, name: "Tres", state: 2, population: 9 },
    { i: 4, x: 0, y: 0, name: "Quatro", state: 0, population: 3 },
    { i: 5, x: 0, y: 0, name: "Cinco", state: 4, capital: 1, population: 50 },
    { i: 6, x: 0, y: 0, name: "Seis", state: 2, capital: 1, population: 2 },
    { i: 7, x: 0, y: 0, name: "Sete", state: 4 },
    { i: 8, x: 0, y: 0, name: "Oito", state: 3, capital: 1, population: 5 },
    { i: 9, x: 0, y: 0, name: "Nove", state: 1, population: 99, removed: true }
  ];

  it("ordena capitais pela ordem dos reinos, depois por população decrescente com empate pelo idx", () => {
    expect(ordemDasCidades(burgs(), states())).toEqual([2, 6, 5, 3, 8, 1, 4, 7]);
  });

  it("por ordem: reinos sem o 0 e o removido; vazio, lista curta e nome igual mantêm", () => {
    const plano = planejarRenomeacao(
      { reinos: ["Ardenia", "", "Corvo", "Sobra"], cidades: ["Capital", "Seis", "", "Grande"] },
      { burgs: burgs(), states: states() }
    );
    expect(plano).toEqual({
      reinos: [
        { idx: 1, nome: "Ardenia" },
        { idx: 4, nome: "Corvo" }
      ],
      cidades: [
        { idx: 2, nome: "Capital" },
        { idx: 3, nome: "Grande" }
      ]
    });
  });

  it("por idx: idx inexistente, removido ou o 0 são ignorados; o último nome repetido vale", () => {
    const plano = planejarRenomeacao(
      {
        porIdx: [
          { tipo: "reino", idx: 2, nome: "Belo" },
          { tipo: "reino", idx: 3, nome: "Volta" },
          { tipo: "reino", idx: 40, nome: "Nada" },
          { tipo: "cidade", idx: 7, nome: "Setima" },
          { tipo: "cidade", idx: 7, nome: "Sétima" },
          { tipo: "cidade", idx: 9, nome: "Fantasma" },
          { tipo: "cidade", idx: 1, nome: "" }
        ]
      },
      { burgs: burgs(), states: states() }
    );
    expect(plano).toEqual({ reinos: [{ idx: 2, nome: "Belo" }], cidades: [{ idx: 7, nome: "Sétima" }] });
  });

  it("aplica com as funções dadas e conta quantos renomeou", () => {
    const mapa = { burgs: burgs(), states: states() };
    const reino = vi.fn((idx: number, nome: string) => {
      mapa.states[idx]!.name = nome;
    });
    const cidade = vi.fn((idx: number, nome: string) => {
      mapa.burgs[idx]!.name = nome;
    });
    const feitos = renomear(
      {
        porIdx: [
          { tipo: "reino", idx: 4, nome: "Corvo" },
          { tipo: "cidade", idx: 5, nome: "Ninho" }
        ]
      },
      mapa,
      { reino, cidade }
    );
    expect(feitos).toEqual({ reinos: 1, cidades: 1 });
    expect(reino).toHaveBeenCalledWith(4, "Corvo");
    expect(cidade).toHaveBeenCalledWith(5, "Ninho");
    expect(mapa.states[4]!.name).toBe("Corvo");
    expect(mapa.burgs[5]!.name).toBe("Ninho");
    // de novo com os mesmos nomes: nada muda
    expect(renomear({ porIdx: [{ tipo: "reino", idx: 4, nome: "Corvo" }] }, mapa, { reino, cidade })).toEqual({
      reinos: 0,
      cidades: 0
    });
  });
});

describe("fronteiras e escala (1.2.0)", () => {
  it("reinos levam os vizinhos vivos, sem si mesmo nem repetidos", () => {
    const dados = paraAzgaarImport({
      semente: "1",
      largura: 1000,
      altura: 500,
      burgs: [],
      states: [
        { i: 0, name: "Neutros", neighbors: [1] },
        { i: 1, name: "A", neighbors: [0, 2, 2, 3, 1] },
        { i: 2, name: "B", neighbors: [1] },
        { i: 3, name: "C", removed: true, neighbors: [1] }
      ],
      escala: { porPx: 2, unidade: "km" }
    });
    expect(dados.reinos.map(r => [r.idx, r.vizinhos])).toEqual([
      [1, [2]],
      [2, [1]]
    ]);
    expect(dados.kmLargura).toBe(2000);
  });

  it("milhas viram km; outra unidade fica sem escala", () => {
    expect(kmDaLargura(100, { porPx: 1, unidade: "mi" })).toBe(161);
    expect(kmDaLargura(100, { porPx: 1, unidade: "league" })).toBeNull();
    expect(kmDaLargura(100)).toBeNull();
  });
});

describe("geografia (1.3.0)", () => {
  // mapa 400x100 em 4 colunas de células: mar | reino 1 (costa) | reino 2 (montanha, rio) | lago
  const largura = 400;
  const altura = 100;
  const celulas = {
    p: [
      [50, 50],
      [150, 50],
      [250, 50],
      [350, 50]
    ] as [number, number][],
    h: [10, 30, 80, 10],
    state: [0, 1, 2, 0],
    t: [-1, 1, 0, -1],
    area: [10, 10, 10, 10],
    r: [0, 0, 5, 0],
    lago: (i: number) => i === 3,
    achar: (x: number) => Math.min(3, Math.floor(x / 100))
  };

  it("desenha relevo e território e descreve cada reino", () => {
    const g = geografia(celulas, largura, altura, [1, 2], 4);
    expect(g.linhas).toBe(1);
    expect(g.relevo).toEqual(["~.=o"]);
    expect(g.politico).toEqual(["~AB~"]);
    expect(g.terra).toBe(0.5);
    expect(g.reinos).toEqual([
      { idx: 1, letra: "A", centro: { x: 0.375, y: 0.5 }, extensao: { x1: 0.375, y1: 0.5, x2: 0.375, y2: 0.5 }, area: 0.5, costeiro: true },
      { idx: 2, letra: "B", centro: { x: 0.625, y: 0.5 }, extensao: { x1: 0.625, y1: 0.5, x2: 0.625, y2: 0.5 }, area: 0.5, costeiro: false }
    ]);
  });

  it("montanha sem rio vira ^ e reino sem células fica de fora", () => {
    const g = geografia({ ...celulas, r: undefined }, largura, altura, [1, 2, 9], 4);
    expect(g.relevo).toEqual(["~.^o"]);
    expect(g.reinos.map(r => r.idx)).toEqual([1, 2]);
  });

  it("paraAzgaarImport inclui a geografia quando recebe as células", () => {
    const dados = paraAzgaarImport({
      semente: "1",
      largura,
      altura,
      burgs: [],
      states: [{ i: 0, name: "N" }, { i: 1, name: "Um" }, { i: 2, name: "Dois" }],
      celulas
    });
    expect(dados.geografia?.colunas).toBe(60);
    expect(dados.geografia?.politico.every(l => l.length === 60 && l.startsWith("~"))).toBe(true);
    expect(dados.geografia?.reinos).toHaveLength(2);
  });
});

describe("reinosComForma", () => {
  it("lista só os reinos vivos cujo nome completo difere do nome curto", () => {
    const states: (StateLido | undefined)[] = [
      { i: 0, name: "Neutros", fullName: "Neutrals" },
      { i: 1, name: "Transmontana", fullName: "Principality of Transmontana" },
      { i: 2, name: "Santa Aurora", fullName: "Santa Aurora" },
      { i: 3, name: "Morto", fullName: "Kingdom of Morto", removed: true },
      { i: 4, name: "Nordmar" },
      undefined,
      { i: 6, name: "Longyuan", fullName: "Empire of Longyuan" }
    ];
    expect(reinosComForma(states)).toEqual([1, 4, 6]);
  });
});
