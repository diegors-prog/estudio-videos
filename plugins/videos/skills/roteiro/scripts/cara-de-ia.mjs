#!/usr/bin/env node
// Aponta, numa fala em português do Brasil, o que soa como texto gerado (lib/sinais.mjs): travessão, gangorra "não é
// X, é Y", trio de efeito, fecho de efeito, palavra de redação, frase longa, tomada longa, começo repetido. Não reescreve nada.
//   node cara-de-ia.mjs <arquivo> [--json]
//     <arquivo>  .txt ou .md (uma fala por linha; título, tabela e código ficam de fora) ou o roteiro.json / frases.json
//                ({ "frases": [{ "texto" }] } ou [ "frase", ... ])
// Sai com 0 sempre: as suspeitas são para a pessoa olhar, não reprovação. A duração estimada é só informação.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { duracao, lerFala, suspeitas, PALAVRAS_POR_SEGUNDO } from "./lib/sinais.mjs";

const args = process.argv.slice(2);
const json = args.includes("--json");
const arq = args.find((a) => !a.startsWith("--"));
try {
  if (!arq) throw new Error("Uso: node cara-de-ia.mjs <arquivo .txt, .md ou .json> [--json]");
  const caminho = resolve(arq);
  if (!existsSync(caminho)) throw new Error(`não achei ${caminho}.`);
  const linhas = lerFala(readFileSync(caminho, "utf8"), /\.json$/i.test(caminho));
  const s = suspeitas(linhas);
  const d = duracao(linhas);
  if (json) console.log(JSON.stringify({ arquivo: caminho, ...d, suspeitas: s }, null, 2));
  else {
    const unidade = /\.json$/i.test(caminho) ? "frase" : "linha";
    for (const x of s) console.log(`${unidade} ${String(x.linha).padStart(3)}  ${x.regra.padEnd(19)} "${x.trecho}"\n            -> ${x.sugestao}`);
    console.log(`\n${s.length ? `${s.length} suspeita(s)` : "nenhuma suspeita"}. Fala: ${d.palavras} palavras, ~${d.segundos} s a ${String(PALAVRAS_POR_SEGUNDO).replace(".", ",")} palavras/s (só informação).`);
    if (s.length) console.log("Nada foi mudado: leia em voz alta e decida frase por frase.");
  }
} catch (e) {
  console.error(`erro: ${e.message}`);
  process.exitCode = 1;
}
