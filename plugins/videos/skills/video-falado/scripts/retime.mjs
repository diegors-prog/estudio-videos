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
//    do "modelo" (template/cenas/<modelo>.html da skill ou um exemplo da skill efeitos-visuais, pelo id);
// 3. em cada cena, reescreve a linha "const D = ..." do bloco de tempos: duração, transição de entrada e de saída e
//    W, as palavras faladas durante a cena (em segundos desde o começo dela), que as batidas leem com at("palavra");
// 4. no index.html: os hosts das cenas, as trocas do rosto, a duração total, a duração do rosto e da trilha;
// 5. a legenda e as palavras grandes (compositions/legenda.html);
// 6. os efeitos sonoros (efeitos.json -> efeitos.mjs da skill video-de-texto, com os sons da skill media-use).
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { escreverLegenda } from "./lib/legenda.mjs";
import { aplicarEfeitos, lerVolumes, montarEfeitos } from "./lib/sons.mjs";
import {
  ajustarClipe,
  automacaoTrilha,
  efeitosDaCena,
  falasDoTrecho,
  itensNoTempo,
  lerFinal,
  ROSTO_DE,
  zoomsNoTempo,
  lerFrases,
  lerJsonProjeto,
  linhaDoTempo,
  linhaGerada,
  reescreverTempos,
} from "./lib/tempos.mjs";

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CENAS = join(SKILL, "template", "cenas");
const r3 = (x) => Math.round(x * 1000) / 1000;

// os exemplos da skill efeitos-visuais (exemplos/NN-<id>.html) também servem de modelo, pelo id
const EXEMPLOS = join(SKILL, "..", "efeitos-visuais", "exemplos");
const PROPRIOS = ["janela", "codigo", "codigo-tela", "clipe", "numero", "lista", "link", "parede-de-manchetes", "mundo-de-interface", "texto-adesivo"];

function exemplos() {
  if (!existsSync(EXEMPLOS)) return {};
  const m = {};
  for (const f of readdirSync(EXEMPLOS).sort()) {
    const x = f.match(/^\d{2}-([a-z0-9-]+)\.html$/);
    if (x) m[x[1]] = join(EXEMPLOS, f);
  }
  return m;
}

export function modelos() {
  const ex = Object.keys(exemplos());
  return PROPRIOS.filter((m) => existsSync(join(CENAS, `${m}.html`))).concat(ex.filter((m) => !PROPRIOS.includes(m)));
}

export function arquivoDoModelo(modelo) {
  const proprio = join(CENAS, `${modelo}.html`);
  if (PROPRIOS.includes(modelo) && existsSync(proprio)) return proprio;
  return exemplos()[modelo] || null;
}

// mídia que a cena pede (src="assets/..." ou url("assets/...")) e que ainda não está no projeto
export function midiaFaltando(projeto, html) {
  const pedidas = [...html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/(?:src=|url\()["']?(assets\/[^"')\s]+)/g)].map((m) => m[1]);
  return [...new Set(pedidas)].filter((a) => !existsSync(join(projeto, a)));
}

// vídeos marcados com data-dura-cena acompanham a duração da cena (os exemplos de efeitos usam)
export function videosDaCena(html, dur) {
  return html.replace(/<video\b[^>]*\bdata-dura-cena\b[^>]*>/g, (tag) => tag.replace(/data-duration="[^"]*"/, `data-duration="${r3(dur)}"`));
}

// duração de um vídeo do projeto (ffprobe); NaN se o FFmpeg não estiver à mão (o retime segue sem conferir)
async function duracaoDe(arq) {
  try {
    const { sonda } = await import("./lib/midia.mjs");
    return sonda(arq).duracao;
  } catch {
    return NaN;
  }
}

// cria compositions/<id>.html a partir de um modelo (troca o prefixo CENA pelo id: só onde vem seguido de - ou aspas,
// que é como ids, classes e o id da composição aparecem; um "CENA" no texto da tela fica como está)
export function criarCena(projeto, id, modelo) {
  const src = arquivoDoModelo(modelo);
  if (!src) throw new Error(`modelo de cena "${modelo}" não existe. Modelos: ${modelos().join(", ")}.`);
  mkdirSync(join(projeto, "compositions"), { recursive: true });
  const dest = join(projeto, "compositions", `${id}.html`);
  writeFileSync(dest, readFileSync(src, "utf8").replace(/CENA(?=[-"'])/g, id));
  return dest;
}

function trocar(html, ini, fim, miolo, nome) {
  const a = html.indexOf(ini);
  const b = html.indexOf(fim);
  if (a < 0 || b < a) throw new Error(`index.html sem os marcadores ${ini} / ${fim} (${nome}). Ele veio do novo.mjs?`);
  return html.slice(0, a) + ini + miolo + html.slice(b);
}

export async function retime(projeto, { efeitos = true } = {}) {
  const frases = lerFrases(projeto);
  const timing = lerJsonProjeto(projeto, "timing.json");
  const lt = linhaDoTempo(projeto, frases, { final: lerFinal(timing) });
  const { sequence } = timing;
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
    let src = reescreverTempos(readFileSync(arq, "utf8"), linhaGerada(it, falasDoTrecho(it, lt.palavras)), it.id);
    src = videosDaCena(src, it.fim - it.ini + it.tail);
    const faltam = midiaFaltando(projeto, src);
    if (faltam.length) avisos.push(`${it.id}: a cena pede ${faltam.join(", ")}, que não está no projeto (ponha o arquivo ou troque o caminho na cena).`);
    // a raiz da cena estilizada por classe reprova no check (subcomposition_root_styled_by_class): use #root
    if (/<div\b(?=[^>]*\bid="root")[^>]*\bclass="/.test(src)) avisos.push(`${it.id}: o <div id="root"> da cena tem class; estilize a raiz por #root (ou no style) que o check da HyperFrames não reprova.`);
    if (it.clipe == null && new RegExp(`<video\\b[^>]*\\bid="${it.id}-clipe"`).test(src)) avisos.push(`${it.id}: cena de clipe sem "clipe" no timing.json (fica o lugar marcado).`);
    if (it.clipe != null) {
      const durClipe = existsSync(join(projeto, it.clipe)) ? await duracaoDe(join(projeto, it.clipe)) : NaN;
      if (!existsSync(join(projeto, it.clipe))) avisos.push(`${it.id}: o clipe ${it.clipe} não existe no projeto.`);
      const c = ajustarClipe(src, it, it.fim - it.ini + it.tail, durClipe);
      src = c.src;
      avisos.push(...c.avisos);
    }
    writeFileSync(arq, src);
    it.efeitos = efeitosDaCena(src, it.id);
  }
  itens.forEach((it, k) => {
    const ant = itens[k - 1];
    if (it.entra !== "corte" && ant.layout !== it.layout) avisos.push(`${it.id}: ${it.entra.split(" ")[0]} entre layouts diferentes (${ant.layout} -> ${it.layout}) fica estranho; prefira corte.`);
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
    // "sobre": a cena fica por cima do rosto (que está na tela toda), abaixo da legenda
    const z = it.layout === "sobre" ? ' style="z-index: 5"' : "";
    hosts.push(
      `      <div id="${it.id}"${z} data-composition-id="${it.id}" data-composition-src="compositions/${it.id}.html" data-start="${it.ini}" data-duration="${dur}" data-track-index="${n % 2}" data-track-kind="graphics" data-width="1080" data-height="1920"></div>`,
    );
    n++;
  }
  total = r3(total);
  const rosto = [];
  let anterior = null;
  for (const it of itens) {
    const lay = ROSTO_DE[it.layout];
    if (!anterior) rosto.push({ t: 0, de: null, para: lay, anima: false });
    else if (anterior !== lay) rosto.push({ t: it.ini, de: anterior, para: lay, anima: !!it.rostoAnimado });
    anterior = lay;
  }
  const zooms = zoomsNoTempo(itens, lt);
  const arqIdx = join(projeto, "index.html");
  let html = readFileSync(arqIdx, "utf8");
  html = trocar(html, "<!-- cenas:inicio -->", "<!-- cenas:fim -->", "\n" + hosts.join("\n") + (hosts.length ? "\n" : "") + "      ", "cenas");
  html = trocar(
    html,
    "// rosto:inicio",
    "// rosto:fim",
    " (o retime.mjs reescreve este bloco a partir de timing.json)\n" +
      `        const ROSTO = ${JSON.stringify(rosto)};\n` +
      `        const ZOOM = ${JSON.stringify(zooms)};\n` +
      `        const TOTAL = ${total};\n        `,
    "rosto",
  );
  html = html.replace(/(<div id="root"[^>]*data-duration=")[^"]*(")/, `$1${total}$2`);
  const temRosto = /<video[^>]*id="rosto"/.test(html);
  if (temRosto) html = html.replace(/(<video[^>]*id="rosto"[^>]*data-duration=")[^"]*(")/, `$1${total}$2`);
  if (zooms.length && !/#face-zoom/.test(html)) avisos.push("timing.json pede zoom no rosto, mas este index.html é de uma versão anterior (sem #face-zoom): o zoom não aparece. Projeto novo (novo.mjs) já vem com ele.");
  if (temRosto && lt.fonte !== "reais") avisos.push("o index.html tem a gravação (#rosto) mas os tempos são estimados: rode o tomadas.mjs montar de novo.");
  if (!temRosto && lt.fonte === "reais") avisos.push("os tempos são da gravação, mas o index.html não tem o <video id=\"rosto\">: rode o tomadas.mjs montar de novo.");
  const tagTrilha = (html.match(/<audio\b[^>]*\bid="trilha"[^>]*>/) || [])[0];
  if (tagTrilha) {
    let tag = tagTrilha.replace(/(\sdata-duration=")[^"]*(")/, `$1${total}$2`);
    const nivel = (tag.match(/\sdata-nivel="([^"]*)"/) || [])[1];
    if (nivel != null) {
      // com a gravação montada, a música abaixa sob a voz e sobe nas pausas (data-nivel-livre; igual ao nível desliga)
      const livre = (tag.match(/\sdata-nivel-livre="([^"]*)"/) || [])[1];
      const iniT = Number((tag.match(/\sdata-start="([^"]*)"/) || [])[1]) || 0;
      const falas = lt.fonte === "reais" ? lt.palavras.map((w) => ({ start: w.start - iniT, end: w.end - iniT })) : null;
      const auto = automacaoTrilha(total, nivel, { falas, livre: livre ?? null }).replace(/'/g, "&#39;");
      tag = /\sdata-automation='/.test(tag) ? tag.replace(/(\sdata-automation=')[^']*(')/, `$1${auto}$2`) : tag.replace(/<audio\b/, `<audio data-automation='${auto}'`);
      tag = /\sdata-volume="/.test(tag) ? tag.replace(/(\sdata-volume=")[^"]*(")/, "$11$2") : tag.replace(/<audio\b/, '<audio data-volume="1"');
    }
    html = html.replace(tagTrilha, tag);
    const arqTrilha = (tag.match(/\ssrc="([^"]*)"/) || [])[1];
    const iniTrilha = Number((tag.match(/\sdata-media-start="([^"]*)"/) || [])[1]) || 0;
    if (arqTrilha && !/^[a-z]+:/i.test(arqTrilha)) {
      const d = existsSync(join(projeto, arqTrilha)) ? await duracaoDe(join(projeto, arqTrilha)) : NaN;
      if (!existsSync(join(projeto, arqTrilha))) avisos.push(`trilha: ${arqTrilha} não existe no projeto.`);
      else if (Number.isFinite(d) && d - iniTrilha < total - 0.05) avisos.push(`trilha: a música acaba ${r3(total - (d - iniTrilha))} s antes do vídeo; escolha outra mais longa ou comece antes (data-media-start).`);
    }
  }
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
    const { lista, calados: c } = montarEfeitos({ itens, destaques: leg.destaques, total, volumes: lerVolumes(timing) });
    calados = c;
    nEfeitos = aplicarEfeitos(projeto, lista) ? lista.length : 0;
  }

  console.log(`tempos ${lt.fonte}: ${frases.length} frases, ${lt.palavras.length} palavras, total ${total} s`);
  console.log(`${itens.length} trechos, ${hosts.length} cenas${criadas.length ? ` (criadas agora: ${criadas.join(", ")})` : ""}, ${rosto.length - 1} trocas de rosto (${rosto.filter((m) => m.anima).length} animadas), ${nTrans} transições${zooms.length ? `, ${zooms.length} zooms no rosto` : ""}`);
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
      await retime(projeto, { efeitos: !args.includes("--sem-efeitos") });
    } catch (e) {
      console.error(`erro: ${e.message}`);
      process.exitCode = 1;
    }
  }
}
