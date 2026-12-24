#!/usr/bin/env node
// Narração: grava a fala do jeito que se diz, uma frase por linha (números, dinheiro, porcentagem e hora por extenso;
// siglas trocadas pelo que a pessoa disser em --siglas). Serve para o teleprompter, para a voz-guia e para contar as
// palavras como são faladas. Não muda o roteiro: grava um arquivo ao lado. Só português.
//   node narracao.mjs <arquivo> [--siglas "ADK=a dê cá, CRM=cê érre ême"] [--saida <narracao.txt>]
//     <arquivo>  roteiro.json / frases.json ou .txt / .md, como o cara-de-ia.mjs
//     --saida    padrão: <arquivo>-narracao.txt, na mesma pasta
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { lerFormas, narracao, soletrar } from "./lib/narracao.mjs";
import { lerFala, PALAVRAS_POR_SEGUNDO } from "./lib/sinais.mjs";

const args = process.argv.slice(2);
const valor = (k) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : null;
};
try {
  const arq = args.find((a, i) => !a.startsWith("--") && !["--siglas", "--saida"].includes(args[i - 1]));
  if (!arq) throw new Error('Uso: node narracao.mjs <arquivo> [--siglas "ADK=a dê cá"] [--saida <narracao.txt>]');
  const caminho = resolve(arq);
  if (!existsSync(caminho)) throw new Error(`não achei ${caminho}.`);
  const frases = lerFala(readFileSync(caminho, "utf8"), /\.json$/i.test(caminho)).map((l) => l.texto);
  if (!frases.length) throw new Error("o arquivo não tem fala.");
  const r = narracao(frases, { formas: lerFormas(valor("--siglas")) });
  const saida = resolve(valor("--saida") || join(dirname(caminho), `${basename(caminho, extname(caminho))}-narracao.txt`));
  if (saida === caminho) throw new Error("a saída não pode ser o próprio roteiro.");
  writeFileSync(saida, r.linhas.join("\n") + "\n");
  console.log(`narração: ${saida} (${r.linhas.length} frases, ${r.palavras} palavras faladas, ~${Math.round(r.palavras / PALAVRAS_POR_SEGUNDO)} s, só informação).`);
  if (r.generos.length) console.log(`\nGênero adivinhado pela palavra seguinte (confira):\n${r.generos.map((g) => `  ${g}`).join("\n")}`);
  if (r.siglas.length) {
    console.log(`\nSiglas que ficaram como estão: pergunte à pessoa como ela diz e rode de novo com --siglas.`);
    for (const s of r.siglas) console.log(`  ${s}: letra por letra seria "${soletrar(s)}"; ou como palavra`);
  }
} catch (e) {
  console.error(`erro: ${e.message}`);
  process.exitCode = 1;
}
