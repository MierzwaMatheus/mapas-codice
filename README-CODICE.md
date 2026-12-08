# mapas-codice

Fork do [Azgaar's Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator) usado pelo Códice
para gerar mapas dentro de um `<iframe>`. Servido em https://mapas.mmlo.app.

O gerador é obra do Azgaar e colaboradores, sob licença MIT (ver `LICENSE`, mantida sem alteração).
Este fork só acrescenta a ponte com o Códice e a configuração de deploy.

## O que muda em relação ao upstream

- `src/bridge/`: a ponte por `postMessage` (protocolo `codice-mapas/1`, descrito em `docs/PONTE-AZGAAR.md` no repo do Códice).
  - `protocolo.ts`: validação das mensagens, conversão para `AzgaarImport`, fila de pedidos (lógica pura, com testes).
  - `codice-bridge.ts`: liga a ponte só quando a página está num iframe.
  - `codice-acoes.ts`: gerar (via `regenerateMap` + evento `map:generated`), exportar PNG (via `ExportMap.getMapURL`), dados.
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
A ponte depende de `regenerateMap`, `Pins`, `ExportMap.getMapURL`, `getPeople` e do evento `map:generated`:
se o upstream mudar algum deles, ajuste `src/bridge/codice-acoes.ts`.
