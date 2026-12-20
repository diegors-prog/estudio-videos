#!/usr/bin/env node
// Lê o catálogo dos efeitos visuais (references/catalogo.md), a fonte única dos textos de cada efeito.
//
//   node catalogo.mjs                 lista os efeitos: número, nome, quando usar e como pedir
//   node catalogo.mjs <id ou número>  mostra um efeito inteiro
//   node catalogo.mjs --json          tudo em JSON (o mostruário e os testes usam)
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const ARQ_CATALOGO = join(SKILL, "references", "catalogo.md");
const CAMPOS = { "Quando usar": "quando", "Peça assim": "peca", Como: "como", "No vertical": "vertical", Cuidado: "cuidado", "Licença": "licenca" };

// palavras de um texto (para o tempo de leitura: 0,5 s + 0,3 s por palavra)
export const palavras = (s) => String(s).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

export function lerCatalogo(arq = ARQ_CATALOGO) {
  const md = readFileSync(arq, "utf8").replace(/^﻿/, "").replace(/\r\n/g, "\n");
  const partes = md.split(/^## /m).slice(1);
  const efeitos = partes.map((p) => {
    const linhas = p.split("\n");
    const m = linhas[0].match(/^(\d{2}) · (.+?)\s*$/);
    if (!m) throw new Error(`catálogo: título fora do formato "## NN · Nome": "${linhas[0]}"`);
    const e = { n: Number(m[1]), nome: m[2] };
    for (const l of linhas.slice(1)) {
      const id = l.match(/^id:\s*([a-z0-9-]+)\s*$/);
      if (id) e.id = id[1];
      const c = l.match(/^- \*\*(.+?):\*\* (.+)$/);
      if (c && CAMPOS[c[1]]) e[CAMPOS[c[1]]] = c[2].trim();
    }
    if (e.peca) e.peca = e.peca.replace(/^"|"$/g, "");
    for (const k of ["id", ...Object.values(CAMPOS)]) {
      if (!e[k]) throw new Error(`catálogo: o efeito ${m[1]} (${m[2]}) não tem o campo ${k === "id" ? "id:" : Object.keys(CAMPOS).find((x) => CAMPOS[x] === k)}.`);
    }
    // o exemplo vertical: exemplos/NN-<id>.html, ou o modelo de cena do vídeo falado com o mesmo id
    e.exemplo = `exemplos/${m[1]}-${e.id}.html`;
    const cena = `../video-falado/template/cenas/${e.id}.html`;
    if (!existsSync(join(SKILL, e.exemplo)) && existsSync(join(SKILL, cena))) e.exemplo = cena;
    // tempo de leitura do que o mostruário põe na tela: nome + quando usar + peça assim
    e.leitura = Math.round((0.5 + 0.3 * (palavras(e.nome) + palavras(e.quando) + palavras(e.peca))) * 100) / 100;
    return e;
  });
  efeitos.forEach((e, i) => {
    if (e.n !== i + 1) throw new Error(`catálogo: o efeito ${e.n} (${e.nome}) está fora da ordem (esperado ${i + 1}).`);
  });
  const ids = new Set();
  for (const e of efeitos) {
    if (ids.has(e.id)) throw new Error(`catálogo: o id ${e.id} aparece duas vezes.`);
    ids.add(e.id);
  }
  return efeitos;
}

function rodadoDireto() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  }
}

if (rodadoDireto()) {
  try {
    const a = process.argv.slice(2);
    const efeitos = lerCatalogo();
    if (a.includes("--json")) console.log(JSON.stringify(efeitos, null, 2));
    else if (a[0]) {
      const e = efeitos.find((x) => x.id === a[0] || x.n === Number(a[0]));
      if (!e) throw new Error(`não há efeito "${a[0]}". Ids: ${efeitos.map((x) => x.id).join(", ")}.`);
      const ex = join(SKILL, e.exemplo);
      console.log(`${String(e.n).padStart(2, "0")} · ${e.nome} (${e.id})`);
      for (const [rot, k] of Object.entries(CAMPOS)) console.log(`\n${rot}: ${k === "peca" ? `"${e[k]}"` : e[k]}`);
      console.log(`\nExemplo vertical: ${existsSync(ex) ? ex : "(sem exemplo)"}`);
    } else {
      for (const e of efeitos) console.log(`${String(e.n).padStart(2, "0")}  ${e.nome.padEnd(24)} ${e.quando}\n    peça assim: "${e.peca}"`);
    }
  } catch (e) {
    console.error(`erro: ${e.message}`);
    process.exitCode = 1;
  }
}
