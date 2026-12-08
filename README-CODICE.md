# mapas-codice

Fork do [Azgaar's Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator) usado pelo Códice
para gerar mapas dentro de um `<iframe>`. Servido em https://mapas.mmlo.app.

O gerador é obra do Azgaar e colaboradores, sob licença MIT (ver `LICENSE`, mantida sem alteração).
Este fork só acrescenta a ponte com o Códice e a configuração de deploy.

## O que muda em relação ao upstream

- `src/bridge/`: a ponte por `postMessage` (protocolo `codice-mapas/1`, descrito em `docs/PONTE-AZGAAR.md` no repo do Códice).
  - `protocolo.ts`: validação das mensagens, conversão para `AzgaarImport`, fila de pedidos (lógica pura, com testes).
  - `codice-bridge.ts`: liga a ponte só quando a página está num iframe.
  - `codice-acoes.ts`: gerar (via `regenerateMap` + evento `map:generated`), renomear (via `States.rename`/`Burgs.rename`
    + `Layers.draw("labels")`), exportar PNG (via `ExportMap.getMapURL`), dados.
  - `determinismo.scenarios.test.ts`: gera de verdade (em Node) duas vezes com a mesma semente/parâmetros/tamanho e compara.

Versão da ponte: `PONTE_VERSAO` em `protocolo.ts` (1.1.0 = fase 7.2: `gerar` devolve `{ semente, largura, altura }` e há o
pedido `renomear`). O `ping` responde `<PONTE_VERSAO>+fmg.<versão do gerador>`.

### Gerar de novo o mesmo mapa
`gerar` devolve `largura`/`altura` = `options.map.graph` (o tamanho que o gerador usou; sem pedir, é o da janela do iframe).
Mandar de volta `semente`, os mesmos `modelo`/`reinos`/`cidades` e essa `largura`/`altura` refaz o mesmo mapa
(mesmas cidades, mesmos idx, mesmas posições). Condição: as outras configurações do gerador guardadas no navegador
(cadeados/pins e opções do painel, no `localStorage` de mapas.mmlo.app) não mudaram entre as duas gerações; noutro
navegador com cadeados diferentes o mapa pode sair diferente.

### Renomear
- `{ tipo: "renomear", reinos?: string[], cidades?: string[] }`: por ordem. Reinos na ordem do idx (sem o 0 e os removidos);
  cidades primeiro as capitais na ordem dos reinos delas, depois as demais por população decrescente (empate: menor idx).
  Nome vazio, `null` ou lista menor = mantém o do gerador.
- `{ tipo: "renomear", porIdx: { tipo: "reino" | "cidade", idx, nome }[] }`: pelo idx; idx inexistente ou removido é ignorado,
  idx repetido vale o último.
- Limites: até 100 reinos e 1000 cidades; nome texto até 80 caracteres (sem os espaços das pontas), sem quebra de linha.
- Resposta `{ reinos, cidades }`: quantos trocaram de nome de fato (nome igual ao atual não conta).
- O reino troca `name` e `fullName` pelo `States.rename` do app (troca o nome curto antigo dentro do nome completo;
  se não estiver lá, monta de novo pela forma, ex. "Principality of X"); a cidade troca `name` e o rótulo.
  Depois a camada de rótulos é redesenhada; o `exportar` seguinte sai com os nomes novos no PNG e nos dados.
- `src/main.ts`: uma linha, `import "./bridge/codice-bridge";`.
- `vite.config.ts`: `base` vira `/` também com `CODICE=1`.
- `vercel.json`: build com `CODICE=1` e `Content-Security-Policy: frame-ancestors` com as origens do Códice.

Origens aceitas: `VITE_CODICE_ORIGINS` (separadas por vírgula); padrão
`https://codice.mmlo.app,http://localhost:3000,http://127.0.0.1:3000`. Ao mudar, ajuste também o `frame-ancestors` do `vercel.json`.

## Rodar local

```bash
npm ci
npx vite --port 5174   # 5174 para não conflitar com o Códice na 3000
npx vitest run bridge  # testes da ponte
npx vitest run --config vitest.scenarios.config.ts bridge  # determinismo (gera mapas de verdade, ~6 s)
```

No Códice, aponte `VITE_MAPAS_URL` para `http://localhost:5174/Fantasy-Map-Generator/`
(sem `CODICE=1` o dev server usa o base do upstream) ou rode `CODICE=1 npx vite --port 5174` e use `http://localhost:5174/`.

## Atualizar do upstream

```bash
git remote add upstream https://github.com/Azgaar/Fantasy-Map-Generator.git  # uma vez
git fetch upstream
git merge upstream/master
npx vitest run bridge && CODICE=1 npm run build
```

Conflitos esperados ficam restritos a `src/main.ts` (a linha do import) e à linha do `base` em `vite.config.ts`.
A ponte depende de `regenerateMap`, `Pins`, `ExportMap.getMapURL`, `getPeople`, `States.rename`, `Burgs.rename`,
`Layers.draw` e do evento `map:generated`:
se o upstream mudar algum deles, ajuste `src/bridge/codice-acoes.ts`.
