// Linha do tempo do vídeo falado: a FALA manda no tempo.
//
// - captions/frases.json: as frases do roteiro, na ordem em que vão ao ar ({ texto, destaque? }).
// - captions/palavras.json (escrito pelo tomadas.mjs montar): onde cada frase e cada palavra caem no vídeo, tirado da
//   gravação. Sem ele, os tempos são estimados pela quantidade de palavras (dá para montar e revisar antes de gravar).
// - timing.json: os trechos da tela, cada um preso a uma frase (e, se quiser, a uma palavra dela). O trecho começa
//   quando a frase (ou a palavra) começa e vai até o começo do próximo.
// Puro, sem FFmpeg: os testes usam daqui o estimar(), o itensNoTempo() e o bloco de tempos das cenas.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { FINAL, norm, palavrasDoTexto } from "./tomadas.mjs";

export const SEG_POR_PALAVRA = 0.38; // fala estimada (português, ritmo de vídeo curto)
export const RESPIRO = 0.45; // entre uma frase e outra, na estimativa
const ENTRADA = 0.15; // na estimativa, a 1ª palavra começa um pouco depois do bloco
const ANTECIPA = 0.1; // um trecho preso a uma palavra entra um pouco antes dela
export const TRANSICOES = { corte: 0, push: 0.45, whip: 0.4 };
export const LAYOUTS = ["face", "split", "full"];

const r3 = (x) => Math.round(x * 1000) / 1000;

export function lerJsonProjeto(projeto, rel) {
  const arq = join(projeto, rel);
  if (!existsSync(arq)) throw new Error(`não achei ${rel} em ${projeto}.`);
  try {
    return JSON.parse(readFileSync(arq, "utf8").replace(/^\uFEFF/, ""));
  } catch (e) {
    throw new Error(`${rel} não é um JSON válido: ${e.message}`);
  }
}

export function lerFrases(projeto) {
  const { frases } = lerJsonProjeto(projeto, "captions/frases.json");
  if (!Array.isArray(frases) || !frases.length) throw new Error("captions/frases.json não tem a lista \"frases\".");
  frases.forEach((f, i) => {
    if (!f || typeof f.texto !== "string" || !palavrasDoTexto(f.texto).length) throw new Error(`frase ${i + 1} sem texto.`);
  });
  return frases;
}

// tempos estimados: cada frase dura o número de palavras x 0,38 s, mais um respiro
export function estimar(frases) {
  let t = 0;
  const blocos = [];
  const palavras = [];
  frases.forEach((f, fi) => {
    const ws = palavrasDoTexto(f.texto);
    const dur = ws.length * SEG_POR_PALAVRA + RESPIRO + (fi === frases.length - 1 ? FINAL : 0);
    const a = t + ENTRADA;
    const passo = (ws.length * SEG_POR_PALAVRA + RESPIRO - ENTRADA - RESPIRO * 0.6) / ws.length;
    ws.forEach((w, i) => palavras.push({ text: w.text, start: r3(a + i * passo), end: r3(a + (i + 1) * passo), frase: fi }));
    blocos.push({ ini: r3(t), fim: r3(t + dur) });
    t += dur;
  });
  return { fonte: "estimados", total: r3(t), blocos, palavras };
}

// tempos reais (captions/palavras.json), se baterem com o roteiro; senão, estimados (com o motivo)
export function linhaDoTempo(projeto, frases) {
  const arq = join(projeto, "captions", "palavras.json");
  if (!existsSync(arq)) return { ...estimar(frases), motivo: "ainda sem gravação montada" };
  let d;
  try {
    d = JSON.parse(readFileSync(arq, "utf8").replace(/^\uFEFF/, ""));
  } catch (e) {
    return { ...estimar(frases), motivo: `captions/palavras.json inválido (${e.message})` };
  }
  const esperado = frases.reduce((s, f) => s + palavrasDoTexto(f.texto).length, 0);
  if (!d || !Array.isArray(d.blocos) || !Array.isArray(d.palavras)) {
    return { ...estimar(frases), motivo: "captions/palavras.json sem blocos e palavras" };
  }
  if (d.blocos.length !== frases.length || d.palavras.length !== esperado) {
    return {
      ...estimar(frases),
      motivo: `captions/palavras.json é de outro roteiro (${d.blocos.length} frases e ${d.palavras.length} palavras; o roteiro tem ${frases.length} e ${esperado}). Rode o tomadas.mjs montar de novo.`,
    };
  }
  return { fonte: "reais", total: r3(Number(d.total) || d.blocos[d.blocos.length - 1].fim), blocos: d.blocos, palavras: d.palavras };
}

// trechos de timing.json no tempo: { ...item, ini, fim, tail }
export function itensNoTempo(sequence, lt) {
  if (!Array.isArray(sequence) || !sequence.length) throw new Error("timing.json não tem a lista \"sequence\".");
  const ids = new Set();
  const itens = sequence.map((s, k) => {
    if (!s || typeof s.id !== "string" || !/^[a-z][a-z0-9-]*$/.test(s.id)) {
      throw new Error(`trecho ${k + 1} de timing.json: "id" precisa ser minúsculo, sem espaço (ex.: "s02-print").`);
    }
    if (ids.has(s.id)) throw new Error(`timing.json: o id "${s.id}" aparece duas vezes.`);
    ids.add(s.id);
    if (!LAYOUTS.includes(s.layout)) throw new Error(`${s.id}: layout "${s.layout}" não existe (face, split ou full).`);
    const n = Number(s.frase);
    const b = lt.blocos[n - 1];
    if (!Number.isInteger(n) || !b) throw new Error(`${s.id}: "frase" ${s.frase} não existe (o roteiro tem ${lt.blocos.length} frases).`);
    if (s.transicao != null && !(s.transicao in TRANSICOES)) throw new Error(`${s.id}: transicao "${s.transicao}" não existe (corte, push ou whip).`);
    let ini = b.ini;
    if (s.palavra) {
      const alvo = norm(s.palavra);
      const qual = Number(s.vez) || 1;
      const ws = lt.palavras.filter((w) => w.frase === n - 1 && norm(w.text) === alvo);
      const w = ws[qual - 1];
      if (!w) throw new Error(`${s.id}: a palavra "${s.palavra}" (vez ${qual}) não está na frase ${n}.`);
      ini = Math.max(b.ini, w.start - ANTECIPA);
    }
    if (Number.isFinite(Number(s.atraso))) ini += Number(s.atraso);
    return { ...s, frase: n, ini: r3(k === 0 ? 0 : ini) };
  });
  for (let k = 1; k < itens.length; k++) {
    if (itens[k].ini < itens[k - 1].ini + 0.3) {
      throw new Error(`${itens[k].id} começa em ${itens[k].ini} s, colado ou antes de ${itens[k - 1].id} (${itens[k - 1].ini} s): mude a frase, a palavra ou a ordem.`);
    }
  }
  itens.forEach((it, k) => {
    const prox = itens[k + 1];
    it.fim = prox ? prox.ini : lt.total;
    it.tail = prox && it.layout !== "face" && prox.layout !== "face" ? TRANSICOES[prox.transicao || "corte"] : 0;
    it.entra = it.transicao && k > 0 && itens[k - 1].layout !== "face" && it.layout !== "face" ? it.transicao : "corte";
    it.sai = prox && it.tail ? prox.transicao : "corte";
    if (it.fim - it.ini < 0.3) throw new Error(`${it.id} fica só ${r3(it.fim - it.ini)} s na tela.`);
  });
  return itens;
}

// falas de um trecho, em segundos desde o começo dele: { "palavra": [t1, t2, ...] } (as cenas leem com at())
export function falasDoTrecho(it, palavras) {
  const W = {};
  for (const w of palavras) {
    if (w.start < it.ini - 0.3 || w.start >= it.fim + it.tail) continue;
    const k = norm(w.text);
    (W[k] = W[k] || []).push(r3(w.start - it.ini));
  }
  return W;
}

// ---- bloco de tempos das cenas ----
//   // tempos:start
//   const D = 4, TAIL = 0, ENTRA = "corte", SAI = "corte", W = {};   <- o retime reescreve esta linha
//   const at = ...;   const T = {...};   const SFX = [["pop", T.x], ...];
//   // tempos:end
const INI = "// tempos:start";
const FIM = "// tempos:end";
const LINHA = /^([ \t]*)const D = .*;[ \t]*$/m;

export function blocoTempos(src, nome = "cena") {
  const a = src.indexOf(INI);
  const b = src.indexOf(FIM);
  if (a < 0 || b < a) throw new Error(`${nome}: bloco "${INI}" ... "${FIM}" não encontrado.`);
  return { a, b, bloco: src.slice(a, b) };
}

export function linhaGerada(it, W) {
  return `const D = ${r3(it.fim - it.ini)}, TAIL = ${it.tail}, ENTRA = ${JSON.stringify(it.entra)}, SAI = ${JSON.stringify(it.sai)}, W = ${JSON.stringify(W)};`;
}

// troca a linha gerada; devolve o src novo
export function reescreverTempos(src, linha, nome = "cena") {
  const { a, b, bloco } = blocoTempos(src, nome);
  if (!LINHA.test(bloco)) throw new Error(`${nome}: a linha "const D = ...;" sumiu do bloco de tempos.`);
  const novo = bloco.replace(LINHA, (_, recuo) => recuo + linha);
  return src.slice(0, a) + novo + src.slice(b);
}

// avalia o bloco (JavaScript puro) para saber os efeitos da cena: [[tipo, segundo desde o começo da cena], ...]
export function efeitosDaCena(src, nome = "cena") {
  const { bloco } = blocoTempos(src, nome);
  let r;
  try {
    r = new Function(bloco + "\nreturn { D, SFX: typeof SFX === 'undefined' ? [] : SFX };")();
  } catch (e) {
    throw new Error(`${nome}: erro no bloco de tempos (${e.message}).`);
  }
  if (!Array.isArray(r.SFX)) throw new Error(`${nome}: SFX precisa ser uma lista [["pop", segundo], ...].`);
  r.SFX.forEach((s, i) => {
    if (!Array.isArray(s) || typeof s[0] !== "string" || !Number.isFinite(s[1])) {
      throw new Error(`${nome}: efeito ${i + 1} do SFX precisa ser ["tipo", segundo] (veio ${JSON.stringify(s)}).`);
    }
  });
  return r.SFX;
}
