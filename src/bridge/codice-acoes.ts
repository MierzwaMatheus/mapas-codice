// O lado da ponte que mexe no app: carregado só depois que o primeiro mapa está na tela
import { regenerateMap } from "@/app/lifecycle";
import { heightmapTemplates } from "@/data/heightmap-templates";
import { precreatedHeightmaps } from "@/data/precreated-heightmaps";
import { Pack } from "@/model/graph/pack-generator";
import { Pins } from "@/model/options/pins";
import { Burgs } from "@/model/political/burgs-generator";
import { States } from "@/model/political/states-generator";
import { getPeople } from "@/model/units";
import { Layers } from "@/renderers/layers";
import {
  type Acoes,
  type AzgaarImport,
  type ParamsGerar,
  paraAzgaarImport,
  type Renomeacao,
  reinosComForma,
  renomear as renomearNoMapa
} from "./protocolo";

const TEMPO_LIMITE = 180_000;
const LADO_MAXIMO_PNG = 8192;
const PINS = { modelo: "template", reinos: "statesNumber", cidades: "manors" } as const;

let ultimaGeracao = 0;

function lerDados(): AzgaarImport {
  return paraAzgaarImport({
    semente: options.map.seed || null,
    largura: options.map.graph.width,
    altura: options.map.graph.height,
    burgs: pack.burgs,
    states: pack.states,
    escala: { porPx: options.map.units.distance.scale, unidade: options.map.units.distance.unit },
    pessoas: pontos => getPeople(0, pontos),
    celulas: {
      p: pack.cells.p,
      h: pack.cells.h,
      state: pack.cells.state,
      t: pack.cells.t,
      area: pack.cells.area,
      r: pack.cells.r,
      lago: i => pack.features[pack.cells.f[i]]?.type === "lake",
      achar: (x, y) => Pack.findCell(x, y)
    }
  });
}

/** Os parâmetros entram como pins (o mesmo que o cadeado da tela) e voltam ao que eram depois */
async function gerar(params: ParamsGerar): Promise<{ semente: string; largura: number; altura: number }> {
  if (params.modelo && !(params.modelo in heightmapTemplates) && !(params.modelo in precreatedHeightmaps)) {
    const validos = [...Object.keys(heightmapTemplates), ...Object.keys(precreatedHeightmaps)].join(", ");
    throw new Error(`modelo desconhecido: ${params.modelo}. Válidos: ${validos}`);
  }

  const antes = Pins.all();
  const restaurar = () => {
    for (const pin of Object.values(PINS)) {
      if (pin in antes) Pins.set(pin, antes[pin]);
      else if (Pins.has(pin)) Pins.clear(pin);
    }
  };

  // regenerateMap tem debounce de 250 ms: uma chamada dentro dele seria descartada
  const espera = ultimaGeracao + 300 - Date.now();
  if (espera > 0) await new Promise(r => setTimeout(r, espera));

  try {
    for (const [chave, pin] of Object.entries(PINS) as [keyof typeof PINS, string][]) {
      if (params[chave] !== undefined) Pins.set(pin, params[chave]);
    }

    const semente = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        window.removeEventListener("map:generated", aoGerar);
        reject(new Error("a geração não terminou a tempo (veja o diálogo de erro do gerador)"));
      }, TEMPO_LIMITE);
      function aoGerar(evento: Event) {
        clearTimeout(timer);
        window.removeEventListener("map:generated", aoGerar);
        resolve((evento as CustomEvent<{ seed: string }>).detail?.seed ?? options.map.seed);
      }
      window.addEventListener("map:generated", aoGerar);
      ultimaGeracao = Date.now();
      regenerateMap({ seed: params.semente || undefined, width: params.largura, height: params.altura });
    });

    // map:generated sai logo após o desenho; deixa o enquadramento e os relatórios terminarem
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
    // o tamanho que o gerador usou: repassado em "gerar" com a mesma semente e parâmetros, sai o mesmo mapa
    const { width: largura, height: altura } = options.map.graph;
    return { semente, largura, altura };
  } finally {
    restaurar();
  }
}

/**
 * Pelas funções do próprio app: States.rename troca o nome e o nome completo (o nome curto antigo dentro dele, ou o
 * nome completo montado de novo pela forma) e o texto de um rótulo personalizado; Burgs.rename troca o nome e o rótulo.
 * A camada "labels" (rótulos de reinos, províncias, cidades...) é redesenhada a partir dos dados, como no editor
 */
async function renomear(renomeacao: Renomeacao): Promise<{ reinos: number; cidades: number }> {
  const feitos = renomearNoMapa(
    renomeacao,
    { burgs: pack.burgs, states: pack.states },
    { reino: (idx, nome) => States.rename(idx, nome), cidade: (idx, nome) => Burgs.rename(idx, nome) }
  );
  // o rótulo do reino é o nome do Códice, sem a forma de governo em inglês; roda mesmo com o nome curto já igual
  const comForma = reinosComForma(pack.states);
  for (const idx of comForma) States.setFullName(idx, pack.states[idx].name);
  if (feitos.reinos || feitos.cidades || comForma.length) Layers.draw("labels");
  return feitos;
}

/** O mapa inteiro, sem a interface: o mesmo SVG da exportação "SVG" do app, rasterizado */
async function exportar(): Promise<{ png: Blob; largura: number; altura: number; dados: AzgaarImport }> {
  const { ExportMap } = await import("@/services/io/export");
  const { width, height } = options.map.graph;
  const escala = Math.min(options.app.export.pngResolution || 1, LADO_MAXIMO_PNG / Math.max(width, height));
  const largura = Math.round(width * escala);
  const altura = Math.round(height * escala);

  const url = await ExportMap.getMapURL("png", { fullMap: true });
  const png = await new Promise<Blob>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = largura;
      canvas.height = altura;
      canvas.getContext("2d")!.drawImage(img, 0, 0, largura, altura);
      canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error("não foi possível gerar o PNG"))), "image/png");
    };
    img.onerror = () => reject(new Error("não foi possível carregar a imagem do mapa"));
    img.src = url;
  });

  return { png, largura, altura, dados: lerDados() };
}

export const acoes: Acoes = {
  gerar,
  renomear,
  exportar,
  dados: async () => ({ dados: lerDados() })
};
