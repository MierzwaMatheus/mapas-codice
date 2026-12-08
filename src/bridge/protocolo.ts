// Ponte com o Códice (docs/PONTE-AZGAAR.md no repo do Códice): só lógica pura, sem tocar no app

export const PROTOCOLO = "codice-mapas/1";
export const PONTE_VERSAO = "1.3.0";
export const ORIGENS_PADRAO = "https://codice.mmlo.app,http://localhost:3000,http://127.0.0.1:3000";

/** Cópia de convex/domain/azgaarViews.ts do Códice. Coordenadas 0..1, y de cima para baixo */
export interface AzgaarImport {
  semente: string | null;
  /** largura do mapa em km (escala do gerador); null se a unidade não for km nem milhas */
  kmLargura?: number | null;
  /** vizinhos: idx dos reinos que fazem fronteira */
  reinos: { idx: number; nome: string; nomeCompleto: string | null; vizinhos?: number[] }[];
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
  /** terreno e território de cada reino, para quem não vê a imagem */
  geografia?: Geografia;
}

/** Esboço do mapa em texto: cada caractere é um pedaço de largura/colunas por (largura/colunas)*2 de altura */
export interface Geografia {
  colunas: number;
  linhas: number;
  /** ~ mar, o lago, . planície, n colinas, ^ montanha, = rio */
  relevo: string[];
  /** letra do reino (ver reinos[].letra), . terra sem reino, ~ água */
  politico: string[];
  /** parte do mapa que é terra (0..1) */
  terra: number;
  /** coordenadas 0..1; area = parte da terra do mapa que é do reino (0..1) */
  reinos: {
    idx: number;
    letra: string;
    centro: { x: number; y: number };
    extensao: { x1: number; y1: number; x2: number; y2: number };
    area: number;
    costeiro: boolean;
  }[];
}

/** O que a geografia lê do pack (pack.cells), sem tocar no app */
export interface Celulas {
  /** [x, y] em px */
  p: ArrayLike<readonly [number, number] | number[]>;
  h: ArrayLike<number>;
  state: ArrayLike<number>;
  /** 1 = terra na costa */
  t: ArrayLike<number>;
  area: ArrayLike<number>;
  /** rio que passa pela célula (0 = nenhum) */
  r?: ArrayLike<number>;
  /** true se a célula de água é lago */
  lago: (i: number) => boolean;
  /** célula mais próxima do ponto em px */
  achar: (x: number, y: number) => number | undefined;
}

export const COLUNAS_ESBOCO = 60;
const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const TERRA = 20;

const arred = (v: number) => Math.round(v * 1000) / 1000;

export function geografia(
  celulas: Celulas,
  largura: number,
  altura: number,
  reinos: number[],
  colunas = COLUNAS_ESBOCO
): Geografia {
  const letraDe = new Map(reinos.map((idx, n) => [idx, LETRAS[n] ?? "?"]));
  const passo = largura / colunas;
  const linhas = Math.max(1, Math.round(altura / (passo * 2)));
  const relevo: string[] = [];
  const politico: string[] = [];
  for (let l = 0; l < linhas; l++) {
    let rel = "";
    let pol = "";
    for (let c = 0; c < colunas; c++) {
      const i = celulas.achar((c + 0.5) * passo, ((l + 0.5) * altura) / linhas);
      if (i === undefined || celulas.h[i] < TERRA) {
        const lago = i !== undefined && celulas.lago(i);
        rel += lago ? "o" : "~";
        pol += "~";
        continue;
      }
      const h = celulas.h[i];
      rel += celulas.r?.[i] ? "=" : h >= 70 ? "^" : h >= 50 ? "n" : ".";
      pol += letraDe.get(celulas.state[i]) ?? ".";
    }
    relevo.push(rel);
    politico.push(pol);
  }

  const soma = new Map<number, { x: number; y: number; n: number; area: number; costeiro: boolean; x1: number; y1: number; x2: number; y2: number }>();
  let areaTerra = 0;
  let areaTotal = 0;
  for (let i = 0; i < celulas.h.length; i++) {
    const a = celulas.area[i] ?? 0;
    areaTotal += a;
    if (celulas.h[i] < TERRA) continue;
    areaTerra += a;
    const dono = celulas.state[i];
    if (!letraDe.has(dono)) continue;
    const [x, y] = celulas.p[i];
    const s = soma.get(dono) ?? { x: 0, y: 0, n: 0, area: 0, costeiro: false, x1: x, y1: y, x2: x, y2: y };
    s.x += x;
    s.y += y;
    s.n++;
    s.area += a;
    if (celulas.t[i] === 1) s.costeiro = true;
    s.x1 = Math.min(s.x1, x);
    s.y1 = Math.min(s.y1, y);
    s.x2 = Math.max(s.x2, x);
    s.y2 = Math.max(s.y2, y);
    soma.set(dono, s);
  }

  return {
    colunas,
    linhas,
    relevo,
    politico,
    terra: areaTotal ? arred(areaTerra / areaTotal) : 0,
    reinos: reinos.flatMap(idx => {
      const s = soma.get(idx);
      if (!s) return [];
      return [
        {
          idx,
          letra: letraDe.get(idx)!,
          centro: { x: arred(s.x / s.n / largura), y: arred(s.y / s.n / altura) },
          extensao: {
            x1: arred(s.x1 / largura),
            y1: arred(s.y1 / altura),
            x2: arred(s.x2 / largura),
            y2: arred(s.y2 / altura)
          },
          area: areaTerra ? arred(s.area / areaTerra) : 0,
          costeiro: s.costeiro
        }
      ];
    })
  };
}

export interface ParamsGerar {
  semente?: string;
  modelo?: string;
  reinos?: number;
  cidades?: number;
  largura?: number;
  altura?: number;
}

/** Um nome pelo idx do gerador (state.i / burg.i) */
export interface NomePorIdx {
  tipo: "reino" | "cidade";
  idx: number;
  nome: string;
}

/** Já validado: por ordem ("" = mantém o nome do gerador) ou pelo idx */
export type Renomeacao = { reinos: string[]; cidades: string[] } | { porIdx: NomePorIdx[] };

export type Pedido =
  | { id: string; tipo: "ping" }
  | { id: string; tipo: "gerar"; params: ParamsGerar }
  | { id: string; tipo: "renomear"; renomeacao: Renomeacao }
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

/** Limites do pedido renomear */
export const LIMITES_NOMES = { reinos: 100, cidades: 1000, caracteres: 80 } as const;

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
  if (tipo === "renomear") {
    const lida = lerRenomeacao(dados);
    return typeof lida === "string"
      ? { tipo: "erro", id, erro: lida }
      : { tipo: "ok", pedido: { id, tipo: "renomear", renomeacao: lida } };
  }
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

/** Nome aceito: texto até 80 caracteres, sem quebra de linha. Devolve o nome sem espaços nas pontas ou a mensagem de erro */
function lerNome(valor: unknown, onde: string): string | { erro: string } {
  if (valor === undefined || valor === null) return "";
  if (typeof valor !== "string") return { erro: `${onde} precisa ser texto` };
  if (/[\r\n\u2028\u2029]/.test(valor)) return { erro: `${onde} não pode ter quebra de linha` };
  const nome = valor.trim();
  if (nome.length > LIMITES_NOMES.caracteres)
    return { erro: `${onde} passa de ${LIMITES_NOMES.caracteres} caracteres` };
  return nome;
}

function lerLista(valor: unknown, chave: "reinos" | "cidades"): string[] | { erro: string } {
  if (valor === undefined || valor === null) return [];
  if (!Array.isArray(valor)) return { erro: `${chave} precisa ser uma lista de nomes` };
  const maximo = LIMITES_NOMES[chave];
  if (valor.length > maximo) return { erro: `${chave}: no máximo ${maximo} nomes` };
  const nomes: string[] = [];
  for (const [posicao, item] of valor.entries()) {
    const nome = lerNome(item, `${chave}[${posicao}]`);
    if (typeof nome !== "string") return nome;
    nomes.push(nome);
  }
  return nomes;
}

/** Os campos de renomear; string = mensagem de erro */
export function lerRenomeacao(dados: Record<string, unknown>): Renomeacao | string {
  const { reinos, cidades, porIdx } = dados;
  const porOrdem = reinos !== undefined || cidades !== undefined;

  if (porIdx !== undefined) {
    if (porOrdem) return "use porIdx ou reinos/cidades, não os dois";
    if (!Array.isArray(porIdx)) return "porIdx precisa ser uma lista";
    const contagem = { reino: 0, cidade: 0 };
    const lidos: NomePorIdx[] = [];
    for (const [posicao, item] of porIdx.entries()) {
      const onde = `porIdx[${posicao}]`;
      if (!objeto(item)) return `${onde} precisa ser um objeto`;
      if (item.tipo !== "reino" && item.tipo !== "cidade") return `${onde}.tipo precisa ser "reino" ou "cidade"`;
      if (typeof item.idx !== "number" || !Number.isInteger(item.idx) || item.idx < 1)
        return `${onde}.idx precisa ser um inteiro maior que 0`;
      const nome = lerNome(item.nome, `${onde}.nome`);
      if (typeof nome !== "string") return nome.erro;
      contagem[item.tipo]++;
      if (contagem.reino > LIMITES_NOMES.reinos) return `porIdx: no máximo ${LIMITES_NOMES.reinos} reinos`;
      if (contagem.cidade > LIMITES_NOMES.cidades) return `porIdx: no máximo ${LIMITES_NOMES.cidades} cidades`;
      lidos.push({ tipo: item.tipo, idx: item.idx, nome });
    }
    return { porIdx: lidos };
  }

  if (!porOrdem) return "renomear precisa de reinos/cidades ou porIdx";
  const listaReinos = lerLista(reinos, "reinos");
  if (!Array.isArray(listaReinos)) return listaReinos.erro;
  const listaCidades = lerLista(cidades, "cidades");
  if (!Array.isArray(listaCidades)) return listaCidades.erro;
  return { reinos: listaReinos, cidades: listaCidades };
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
  neighbors?: number[];
}

export interface Mapa {
  semente: string | null;
  largura: number;
  altura: number;
  burgs: (BurgLida | undefined)[];
  states: (StateLido | undefined)[];
  /** escala do gerador: unidades de distância por px e a unidade */
  escala?: { porPx: number; unidade: string };
  /** pontos de população da burg → pessoas (getPeople do app) */
  pessoas?: (pontos: number) => number;
  /** células do pack, para a geografia */
  celulas?: Celulas;
}

/** pack → AzgaarImport. O índice 0 de burgs e de states é o vazio/neutro; removidos ficam de fora */
/** largura do mapa em km: km e milhas viram km; outra unidade fica sem escala */
export function kmDaLargura(largura: number, escala?: { porPx: number; unidade: string }): number | null {
  if (!escala || !(escala.porPx > 0) || !(largura > 0)) return null;
  const fator = escala.unidade === "km" ? 1 : escala.unidade === "mi" ? 1.609344 : null;
  return fator ? Math.round(escala.porPx * largura * fator) : null;
}

export function paraAzgaarImport({ semente, largura, altura, burgs, states, escala, pessoas, celulas }: Mapa): AzgaarImport {
  const vivosLidos = states.filter((s): s is StateLido => !!s && s.i > 0 && !s.removed);
  const vivos = new Set(vivosLidos.map(s => s.i));
  const reinos = vivosLidos.map(s => ({
    idx: s.i,
    nome: s.name,
    nomeCompleto: s.fullName?.trim() || null,
    vizinhos: [...new Set((s.neighbors ?? []).filter(n => n !== s.i && vivos.has(n)))]
  }));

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

  const dados: AzgaarImport = { semente, kmLargura: kmDaLargura(largura, escala), reinos, cidades };
  if (celulas) dados.geografia = geografia(celulas, largura, altura, reinos.map(r => r.idx));
  return dados;
}

/** Ordem das cidades no renomear por ordem: as capitais na ordem dos reinos delas, depois as demais por população decrescente (empate: idx) */
export function ordemDasCidades(burgs: (BurgLida | undefined)[], states: (StateLido | undefined)[]): number[] {
  const posicaoDoReino = new Map(reinosVivos(states).map((s, posicao) => [s.i, posicao]));
  const vivas = burgs.filter((b): b is BurgLida => !!b && b.i > 0 && !b.removed);
  const ehCapital = (b: BurgLida) => !!b.capital && posicaoDoReino.has(b.state ?? 0);

  const capitais = vivas
    .filter(ehCapital)
    .sort((a, b) => posicaoDoReino.get(a.state!)! - posicaoDoReino.get(b.state!)! || a.i - b.i);
  const demais = vivas
    .filter(b => !ehCapital(b))
    .sort((a, b) => (b.population ?? 0) - (a.population ?? 0) || a.i - b.i);
  return [...capitais, ...demais].map(b => b.i);
}

/** Reinos que contam: sem o 0 (neutros) e sem os removidos, na ordem do idx */
function reinosVivos(states: (StateLido | undefined)[]): StateLido[] {
  return states.filter((s): s is StateLido => !!s && s.i > 0 && !s.removed).sort((a, b) => a.i - b.i);
}

/** Quem de fato troca de nome: idx que existe, nome não vazio e diferente do atual. O último nome de um idx repetido vale */
export function planejarRenomeacao(
  renomeacao: Renomeacao,
  { burgs, states }: Pick<Mapa, "burgs" | "states">
): { reinos: { idx: number; nome: string }[]; cidades: { idx: number; nome: string }[] } {
  const reinos = new Map<number, string>();
  const cidades = new Map<number, string>();

  if ("porIdx" in renomeacao) {
    for (const { tipo, idx, nome } of renomeacao.porIdx) (tipo === "reino" ? reinos : cidades).set(idx, nome);
  } else {
    reinosVivos(states).forEach((s, posicao) => {
      reinos.set(s.i, renomeacao.reinos[posicao] ?? "");
    });
    ordemDasCidades(burgs, states).forEach((i, posicao) => {
      cidades.set(i, renomeacao.cidades[posicao] ?? "");
    });
  }

  const vivo = (e: { i: number; removed?: boolean; name?: string } | undefined, idx: number) =>
    !!e && e.i === idx && idx > 0 && !e.removed;
  const filtrar = (nomes: Map<number, string>, lista: (StateLido | BurgLida | undefined)[]) =>
    [...nomes]
      .filter(([idx, nome]) => nome && vivo(lista[idx], idx) && lista[idx]!.name !== nome)
      .map(([idx, nome]) => ({ idx, nome }));

  return { reinos: filtrar(reinos, states), cidades: filtrar(cidades, burgs) };
}

/** Aplica o plano com as funções do app; devolve quantos renomeou */
export function renomear(
  renomeacao: Renomeacao,
  mapa: Pick<Mapa, "burgs" | "states">,
  aplicar: { reino: (idx: number, nome: string) => void; cidade: (idx: number, nome: string) => void }
): { reinos: number; cidades: number } {
  const plano = planejarRenomeacao(renomeacao, mapa);
  for (const { idx, nome } of plano.reinos) aplicar.reino(idx, nome);
  for (const { idx, nome } of plano.cidades) aplicar.cidade(idx, nome);
  return { reinos: plano.reinos.length, cidades: plano.cidades.length };
}

/** Reinos vivos cujo nome completo ainda leva a forma de governo do gerador ("Principality of X"), que sai em inglês no mapa */
export function reinosComForma(states: (StateLido | undefined)[]): number[] {
  return reinosVivos(states)
    .filter(s => s.name && s.fullName !== s.name)
    .map(s => s.i);
}

/** O que o gerador faz por pedido; a implementação real fica em codice-acoes.ts */
export interface Acoes {
  gerar(params: ParamsGerar): Promise<{ semente: string; largura: number; altura: number }>;
  renomear(renomeacao: Renomeacao): Promise<{ reinos: number; cidades: number }>;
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
      if (pedido.tipo === "renomear") return app.renomear(pedido.renomeacao);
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
