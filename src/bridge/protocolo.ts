// Ponte com o Códice (docs/PONTE-AZGAAR.md no repo do Códice): só lógica pura, sem tocar no app

export const PROTOCOLO = "codice-mapas/1";
export const PONTE_VERSAO = "1.0.0";
export const ORIGENS_PADRAO = "https://codice.mmlo.app,http://localhost:3000,http://127.0.0.1:3000";

/** Cópia de convex/domain/azgaarViews.ts do Códice. Coordenadas 0..1, y de cima para baixo */
export interface AzgaarImport {
  semente: string | null;
  reinos: { idx: number; nome: string; nomeCompleto: string | null }[];
  cidades: {
    idx: number;
    nome: string;
    x: number;
    y: number;
    reinoIdx: number | null;
    capital: boolean;
    porto: boolean;
    populacao: number | null;
  }[];
}

export interface ParamsGerar {
  semente?: string;
  modelo?: string;
  reinos?: number;
  cidades?: number;
  largura?: number;
  altura?: number;
}

export type Pedido =
  | { id: string; tipo: "ping" }
  | { id: string; tipo: "gerar"; params: ParamsGerar }
  | { id: string; tipo: "exportar" }
  | { id: string; tipo: "dados" };

export type Resposta =
  | { protocolo: typeof PROTOCOLO; origem: "mapas-codice"; id: string; ok: true; resultado: unknown }
  | { protocolo: typeof PROTOCOLO; origem: "mapas-codice"; id: string; ok: false; erro: string };

export const LIMITES = {
  reinos: [0, 100], // o slider statesNumber
  cidades: [0, 1000], // manors: 1000 é "automático"
  largura: [100, 8192],
  altura: [100, 8192]
} as const;

/** Lista de origens de VITE_CODICE_ORIGINS; o que não for origem válida é descartado */
export function lerOrigens(valor: string | undefined): string[] {
  const texto = valor?.trim() ? valor : ORIGENS_PADRAO;
  const origens = new Set<string>();
  for (const parte of texto.split(",")) {
    try {
      const url = new URL(parte.trim());
      if (url.protocol === "https:" || url.protocol === "http:") origens.add(url.origin);
    } catch {
      // ignora entrada malformada
    }
  }
  return [...origens];
}

export type Validacao =
  | { tipo: "ignorar" }
  | { tipo: "erro"; id: string; erro: string }
  | { tipo: "ok"; pedido: Pedido };

const objeto = (valor: unknown): valor is Record<string, unknown> =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor);

/** Mensagem que não é do protocolo, nem do Códice, ou sem id é ignorada em silêncio: não há a quem responder */
export function validarPedido(dados: unknown): Validacao {
  if (!objeto(dados) || dados.protocolo !== PROTOCOLO || dados.origem !== "codice") return { tipo: "ignorar" };
  const { id, tipo } = dados;
  if (typeof id !== "string" || !id) return { tipo: "ignorar" };

  if (tipo === "ping" || tipo === "exportar" || tipo === "dados") return { tipo: "ok", pedido: { id, tipo } };
  if (tipo !== "gerar") return { tipo: "erro", id, erro: `tipo desconhecido: ${String(tipo)}` };

  const params = dados.params ?? {};
  if (!objeto(params)) return { tipo: "erro", id, erro: "params precisa ser um objeto" };
  const lidos: ParamsGerar = {};

  for (const chave of ["semente", "modelo"] as const) {
    const valor = params[chave];
    if (valor === undefined || valor === null || valor === "") continue;
    if (typeof valor !== "string" && typeof valor !== "number")
      return { tipo: "erro", id, erro: `${chave} precisa ser texto` };
    lidos[chave] = String(valor).trim();
  }

  for (const chave of ["reinos", "cidades", "largura", "altura"] as const) {
    const valor = params[chave];
    if (valor === undefined || valor === null) continue;
    const [min, max] = LIMITES[chave];
    if (typeof valor !== "number" || !Number.isInteger(valor) || valor < min || valor > max)
      return { tipo: "erro", id, erro: `${chave} precisa ser um inteiro entre ${min} e ${max}` };
    lidos[chave] = valor;
  }

  return { tipo: "ok", pedido: { id, tipo: "gerar", params: lidos } };
}

export const respostaOk = (id: string, resultado: unknown): Resposta => ({
  protocolo: PROTOCOLO,
  origem: "mapas-codice",
  id,
  ok: true,
  resultado
});

export const respostaErro = (id: string, erro: unknown): Resposta => ({
  protocolo: PROTOCOLO,
  origem: "mapas-codice",
  id,
  ok: false,
  erro: erro instanceof Error ? erro.message : String(erro)
});

export const mensagemPronto = (versao: string) => ({
  protocolo: PROTOCOLO,
  origem: "mapas-codice",
  tipo: "pronto",
  versao
});

/** Posição em px do mapa → 0..1, presa às bordas */
export function normalizar(valor: number, tamanho: number): number {
  if (!(tamanho > 0) || !Number.isFinite(valor)) return 0;
  return Math.round(Math.min(1, Math.max(0, valor / tamanho)) * 1e6) / 1e6;
}

/** Só os campos de pack.burgs e pack.states que a conversão lê */
export interface BurgLida {
  i: number;
  x: number;
  y: number;
  name?: string;
  state?: number;
  capital?: number;
  port?: number;
  population?: number;
  removed?: boolean;
}
export interface StateLido {
  i: number;
  name: string;
  fullName?: string;
  removed?: boolean;
}

export interface Mapa {
  semente: string | null;
  largura: number;
  altura: number;
  burgs: (BurgLida | undefined)[];
  states: (StateLido | undefined)[];
  /** pontos de população da burg → pessoas (getPeople do app) */
  pessoas?: (pontos: number) => number;
}

/** pack → AzgaarImport. O índice 0 de burgs e de states é o vazio/neutro; removidos ficam de fora */
export function paraAzgaarImport({ semente, largura, altura, burgs, states, pessoas }: Mapa): AzgaarImport {
  const reinos = states
    .filter((s): s is StateLido => !!s && s.i > 0 && !s.removed)
    .map(s => ({ idx: s.i, nome: s.name, nomeCompleto: s.fullName?.trim() || null }));
  const vivos = new Set(reinos.map(r => r.idx));

  const cidades = burgs
    .filter((b): b is BurgLida => !!b && b.i > 0 && !b.removed)
    .map(b => ({
      idx: b.i,
      nome: b.name?.trim() || `Cidade ${b.i}`,
      x: normalizar(b.x, largura),
      y: normalizar(b.y, altura),
      reinoIdx: b.state && vivos.has(b.state) ? b.state : null,
      capital: !!b.capital,
      porto: !!b.port,
      populacao:
        typeof b.population === "number" && Number.isFinite(b.population)
          ? pessoas
            ? pessoas(b.population)
            : b.population
          : null
    }));

  return { semente, reinos, cidades };
}

/** O que o gerador faz por pedido; a implementação real fica em codice-acoes.ts */
export interface Acoes {
  gerar(params: ParamsGerar): Promise<{ semente: string }>;
  exportar(): Promise<{ png: Blob; largura: number; altura: number; dados: AzgaarImport }>;
  dados(): Promise<{ dados: AzgaarImport }>;
}

export interface EventoMensagem {
  origin: string;
  data: unknown;
}

export interface OpcoesPonte {
  origens: string[];
  versao: string;
  /** resolve quando o primeiro mapa está na tela */
  acoes: () => Promise<Acoes>;
  responder: (origem: string, resposta: Resposta) => void;
}

/** O manipulador de mensagens: filtra origem e formato, enfileira os pedidos (um mapa por vez) e responde à origem */
export function criarManipulador({ origens, versao, acoes, responder }: OpcoesPonte) {
  let fila: Promise<unknown> = Promise.resolve();

  return function receber(evento: EventoMensagem): Promise<void> | undefined {
    if (!origens.includes(evento.origin)) return undefined;
    const validacao = validarPedido(evento.data);
    if (validacao.tipo === "ignorar") return undefined;
    if (validacao.tipo === "erro") {
      responder(evento.origin, respostaErro(validacao.id, validacao.erro));
      return Promise.resolve();
    }

    const { pedido } = validacao;
    const executar = async (): Promise<unknown> => {
      if (pedido.tipo === "ping") return { versao };
      const app = await acoes();
      if (pedido.tipo === "gerar") return app.gerar(pedido.params);
      if (pedido.tipo === "exportar") return app.exportar();
      return app.dados();
    };

    // ping não espera a fila: serve para saber se a ponte está viva enquanto um mapa é gerado
    const vez = pedido.tipo === "ping" ? Promise.resolve() : fila;
    const tarefa = vez.then(executar).then(
      resultado => responder(evento.origin, respostaOk(pedido.id, resultado)),
      erro => responder(evento.origin, respostaErro(pedido.id, erro))
    );
    if (pedido.tipo !== "ping") fila = tarefa;
    return tarefa;
  };
}

/** Origem de quem embute a página, se o navegador disser (ancestorOrigins no Chromium, referrer nos outros) */
export function origemDoPai(ancestrais: ArrayLike<string> | undefined, referrer: string): string | null {
  if (ancestrais?.length) return ancestrais[0] ?? null;
  if (!referrer) return null;
  try {
    return new URL(referrer).origin;
  } catch {
    return null;
  }
}
