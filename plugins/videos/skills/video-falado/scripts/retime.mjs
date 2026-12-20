#!/usr/bin/env node
// Monta os tempos do vídeo falado a partir da fala. Rode depois de qualquer mudança no roteiro, no timing.json, numa
// cena ou na gravação:
//
//   node retime.mjs <projeto> [--sem-efeitos]
//
// O que ele faz, nesta ordem:
// 1. lê as frases (captions/frases.json) e os tempos delas: reais (captions/palavras.json, do tomadas.mjs montar) ou
//    estimados pela quantidade de palavras;
// 2. põe cada trecho de timing.json no tempo (começa na frase, ou na palavra, dele) e cria a cena que faltar a partir
//    do "modelo" (template/cenas/<modelo>.html da skill);
// 3. em cada cena, reescreve a linha "const D = ..." do bloco de tempos: duração, transição de entrada e de saída e
//    W, as palavras faladas durante a cena (em segundos desde o começo dela), que as batidas leem com at("palavra");
// 4. no index.html: os hosts das cenas, as trocas do rosto, a duração total, a duração do rosto e da trilha;
// 5. a legenda e as palavras grandes (compositions/legenda.html);
// 6. os efeitos sonoros (efeitos.json -> efeitos.mjs da skill video-de-texto, com os sons da skill media-use).
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { escreverLegenda } from "./lib/legenda.mjs";
import { aplicarEfeitos, montarEfeitos } from "./lib/sons.mjs";
import { efeitosDaCena, falasDoTrecho, itensNoTempo, lerFrases, lerJsonProjeto, linhaDoTempo, linhaGerada, reescreverTempos } from "./lib/tempos.mjs";

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CENAS = join(SKILL, "template", "cenas");
const r3 = (x) => Math.round(x * 1000) / 1000;

export function modelos() {
  return ["janela", "codigo", "numero", "lista", "link"].filter((m) => existsSync(join(CENAS, `${m}.html`)));
}

// cria compositions/<id>.html a partir de um modelo (troca o prefixo CENA pelo id)
export function criarCena(projeto, id, modelo) {
  const src = join(CENAS, `${modelo}.html`);
  if (!existsSync(src)) throw new Error(`modelo de cena "${modelo}" não existe. Modelos: ${modelos().join(", ")}.`);
  mkdirSync(join(projeto, "compositions"), { recursive: true });
  const dest = join(projeto, "compositions", `${id}.html`);
  writeFileSync(dest, readFileSync(src, "utf8").replace(/CENA/g, id));
  return dest;
}

function trocar(html, ini, fim, miolo, nome) {
  const a = html.indexOf(ini);
  const b = html.indexOf(fim);
  if (a < 0 || b < a) throw new Error(`index.html sem os marcadores ${ini} / ${fim} (${nome}). Ele veio do novo.mjs?`);
  return html.slice(0, a) + ini + miolo + html.slice(b);
}

export function retime(projeto, { efeitos = true } = {}) {
  const frases = lerFrases(projeto);
  const lt = linhaDoTempo(projeto, frases);
  const { sequence } = lerJsonProjeto(projeto, "timing.json");
  const itens = itensNoTempo(sequence, lt);
  const avisos = [];
  if (lt.motivo) avisos.push(`tempos estimados: ${lt.motivo}.`);

  // cenas
  const criadas = [];
  for (const it of itens) {
    if (it.layout === "face") continue;
    const arq = join(projeto, "compositions", `${it.id}.html`);
    if (!existsSync(arq)) {
      if (!it.modelo) throw new Error(`${it.id}: falta compositions/${it.id}.html. Ponha "modelo" no timing.json (${modelos().join(", ")}) ou crie a cena.`);
      criarCena(projeto, it.id, it.modelo);
      criadas.push(`${it.id} (${it.modelo})`);
    }
    const src = reescreverTempos(readFileSync(arq, "utf8"), linhaGerada(it, falasDoTrecho(it, lt.palavras)), it.id);
    writeFileSync(arq, src);
    it.efeitos = efeitosDaCena(src, it.id);
  }
  itens.forEach((it, k) => {
    const ant = itens[k - 1];
    if (it.entra !== "corte" && ant.layout !== it.layout) avisos.push(`${it.id}: ${it.entra} entre layouts diferentes (${ant.layout} -> ${it.layout}) fica estranho; prefira corte.`);
    if (it.transicao && it.transicao !== "corte" && it.entra === "corte") avisos.push(`${it.id}: transicao "${it.transicao}" ignorada (só vale entre duas cenas).`);
  });
  const usadas = new Set(itens.map((i) => `${i.id}.html`).concat("legenda.html"));
  const dirComp = join(projeto, "compositions");
  const sobras = (existsSync(dirComp) ? readdirSync(dirComp) : []).filter((f) => f.endsWith(".html") && !usadas.has(f));
  if (sobras.length) avisos.push(`cenas fora do timing.json (não entram no vídeo; apague se não for usar): ${sobras.join(", ")}`);
  const nTrans = itens.filter((i) => i.entra !== "corte").length;
  if (nTrans > 4) avisos.push(`${nTrans} transições animadas: mais de 4 cansa; deixe o resto em corte seco.`);

  // index.html
  let total = lt.total;
  const hosts = [];
  let n = 0;
  for (const it of itens) {
    if (it.layout === "face") continue;
    const dur = r3(it.fim - it.ini + it.tail);
    total = Math.max(total, it.ini + dur);
    hosts.push(
      `      <div id="${it.id}" data-composition-id="${it.id}" data-composition-src="compositions/${it.id}.html" data-start="${it.ini}" data-duration="${dur}" data-track-index="${n % 2}" data-track-kind="graphics" data-width="1080" data-height="1920"></div>`,
    );
    n++;
  }
  total = r3(total);
  const rosto = [];
  let anterior = null;
  for (const it of itens) {
    if (!anterior) rosto.push({ t: 0, de: null, para: it.layout, anima: false });
    else if (anterior !== it.layout) rosto.push({ t: it.ini, de: anterior, para: it.layout, anima: !!it.rostoAnimado });
    anterior = it.layout;
  }
  const arqIdx = join(projeto, "index.html");
  let html = readFileSync(arqIdx, "utf8");
  html = trocar(html, "<!-- cenas:inicio -->", "<!-- cenas:fim -->", "\n" + hosts.join("\n") + (hosts.length ? "\n" : "") + "      ", "cenas");
  html = trocar(
    html,
    "// rosto:inicio",
    "// rosto:fim",
    " (o retime.mjs reescreve este bloco a partir de timing.json)\n" + `        const ROSTO = ${JSON.stringify(rosto)};\n` + `        const TOTAL = ${total};\n        `,
    "rosto",
  );
  html = html.replace(/(<div id="root"[^>]*data-duration=")[^"]*(")/, `$1${total}$2`);
  const temRosto = /<video[^>]*id="rosto"/.test(html);
  if (temRosto) html = html.replace(/(<video[^>]*id="rosto"[^>]*data-duration=")[^"]*(")/, `$1${total}$2`);
  if (temRosto && lt.fonte !== "reais") avisos.push("o index.html tem a gravação (#rosto) mas os tempos são estimados: rode o tomadas.mjs montar de novo.");
  if (!temRosto && lt.fonte === "reais") avisos.push("os tempos são da gravação, mas o index.html não tem o <video id=\"rosto\">: rode o tomadas.mjs montar de novo.");
  if (/<audio[^>]*id="trilha"/.test(html)) html = html.replace(/(<audio[^>]*id="trilha"[^>]*data-duration=")[^"]*(")/, `$1${total}$2`);
  const host = `\n      <div id="legenda" data-composition-id="legenda" data-composition-src="compositions/legenda.html" data-start="0" data-duration="${total}" data-track-index="2" data-track-kind="captions" data-width="1080" data-height="1920"></div>\n      `;
  html = trocar(html, "<!-- legenda:inicio -->", "<!-- legenda:fim -->", host, "legenda");
  writeFileSync(arqIdx, html);

  // legenda e palavras grandes
  mkdirSync(join(projeto, "compositions"), { recursive: true });
  const leg = escreverLegenda(projeto, { frases, lt: { ...lt, total }, itens });

  // efeitos sonoros
  let nEfeitos = null;
  let calados = [];
  if (efeitos) {
    const { lista, calados: c } = montarEfeitos({ itens, destaques: leg.destaques, total });
    calados = c;
    nEfeitos = aplicarEfeitos(projeto, lista) ? lista.length : 0;
  }

  console.log(`tempos ${lt.fonte}: ${frases.length} frases, ${lt.palavras.length} palavras, total ${total} s`);
  console.log(`${itens.length} trechos, ${hosts.length} cenas${criadas.length ? ` (criadas agora: ${criadas.join(", ")})` : ""}, ${rosto.length - 1} trocas de rosto (${rosto.filter((m) => m.anima).length} animadas), ${nTrans} transições`);
  console.log(`legenda: ${leg.grupos} grupos; palavras grandes: ${leg.destaques.length}${nEfeitos != null ? `; efeitos: ${nEfeitos}` : ""}`);
  for (const it of itens) console.log(`  ${String(it.ini.toFixed(2)).padStart(6)} s  ${it.layout.padEnd(5)}  ${it.id}${it.entra !== "corte" ? ` (${it.entra})` : ""}  frase ${it.frase}`);
  if (calados.length) console.log(`efeitos calados por palavra grande: ${calados.join("; ")}`);
  for (const a of avisos) console.log(`aviso: ${a}`);
  return { total, itens, fonte: lt.fonte };
}

// rodado direto (node retime.mjs ...) ou importado (tomadas.mjs, novo.mjs)? Caminhos reais (links simbólicos no Mac)
function rodadoDireto() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  }
}

if (rodadoDireto()) {
  const args = process.argv.slice(2);
  const pos = args.filter((a) => !a.startsWith("--"));
  if (!pos.length || args.includes("-h") || args.includes("--help")) {
    console.log("Uso: node retime.mjs <projeto> [--sem-efeitos]");
    process.exitCode = pos.length ? 0 : 1;
  } else {
    try {
      const projeto = resolve(pos[0]);
      if (!existsSync(join(projeto, "index.html"))) throw new Error(`não achei ${join(projeto, "index.html")}. Passe a pasta do projeto (crie com o novo.mjs).`);
      retime(projeto, { efeitos: !args.includes("--sem-efeitos") });
    } catch (e) {
      console.error(`erro: ${e.message}`);
      process.exitCode = 1;
    }
  }
}
