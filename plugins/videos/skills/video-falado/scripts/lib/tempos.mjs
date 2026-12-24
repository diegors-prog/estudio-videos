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
import { FINAL, FINAL_MAX, FINAL_MIN, norm, palavrasDoTexto } from "./tomadas.mjs";

export const SEG_POR_PALAVRA = 0.38; // fala estimada (português, ritmo de vídeo curto)
export const RESPIRO = 0.45; // entre uma frase e outra, na estimativa
const ENTRADA = 0.15; // na estimativa, a 1ª palavra começa um pouco depois do bloco
const ANTECIPA = 0.1; // um trecho preso a uma palavra entra um pouco antes dela
export const TRANSICOES = { corte: 0, push: 0.45, whip: 0.4, iris: 0.5, fenda: 0.4 };
// a íris abre num ponto da cena ("ponto": "30% 60%" no trecho; padrão: o meio da área de ação)
export const PONTO_IRIS = "50% 45%";
const PONTO = /^\d{1,3}(\.\d+)?% \d{1,3}(\.\d+)?%$/;
// o que vai no ENTRA e no SAI das cenas: o tipo e, na íris, o ponto ("iris 30% 60%")
const passagem = (s) => (s.transicao === "iris" ? `iris ${s.ponto || PONTO_IRIS}` : s.transicao);
export const LAYOUTS = ["face", "split", "full", "sobre"];
// layout do rosto em cada layout de trecho: "sobre" = rosto na tela toda com a cena transparente por cima
export const ROSTO_DE = { face: "face", split: "split", full: "full", sobre: "face" };
const ZOOM_PADRAO = 1.3;
const ZOOM_SEGURA = 1.6; // o zoom volta depois disto (ou no fim do trecho, se vier antes)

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

// segundos que o vídeo segura depois da última palavra: "final" em timing.json (padrão FINAL)
export function lerFinal(timing) {
  const v = timing && timing.final;
  if (v == null) return FINAL;
  const n = Number(v);
  if (!Number.isFinite(n) || n < FINAL_MIN || n > FINAL_MAX) {
    throw new Error(`timing.json: "final" é quantos segundos o vídeo segura depois da última palavra (de ${FINAL_MIN} a ${FINAL_MAX}; veio ${JSON.stringify(v)}).`);
  }
  return n;
}

// tempos estimados: cada frase dura o número de palavras x 0,38 s, mais um respiro
export function estimar(frases, { final = FINAL } = {}) {
  let t = 0;
  const blocos = [];
  const palavras = [];
  frases.forEach((f, fi) => {
    const ws = palavrasDoTexto(f.texto);
    const dur = ws.length * SEG_POR_PALAVRA + RESPIRO + (fi === frases.length - 1 ? final : 0);
    const a = t + ENTRADA;
    const passo = (ws.length * SEG_POR_PALAVRA + RESPIRO - ENTRADA - RESPIRO * 0.6) / ws.length;
    ws.forEach((w, i) => palavras.push({ text: w.text, start: r3(a + i * passo), end: r3(a + (i + 1) * passo), frase: fi }));
    blocos.push({ ini: r3(t), fim: r3(t + dur) });
    t += dur;
  });
  return { fonte: "estimados", total: r3(t), blocos, palavras };
}

// tempos reais (captions/palavras.json), se baterem com o roteiro; senão, estimados (com o motivo)
export function linhaDoTempo(projeto, frases, { final = FINAL } = {}) {
  const arq = join(projeto, "captions", "palavras.json");
  const est = () => estimar(frases, { final });
  if (!existsSync(arq)) return { ...est(), motivo: "ainda sem gravação montada" };
  let d;
  try {
    d = JSON.parse(readFileSync(arq, "utf8").replace(/^\uFEFF/, ""));
  } catch (e) {
    return { ...est(), motivo: `captions/palavras.json inválido (${e.message})` };
  }
  const esperado = frases.reduce((s, f) => s + palavrasDoTexto(f.texto).length, 0);
  if (!d || !Array.isArray(d.blocos) || !Array.isArray(d.palavras)) {
    return { ...est(), motivo: "captions/palavras.json sem blocos e palavras" };
  }
  if (d.blocos.length !== frases.length || d.palavras.length !== esperado) {
    return {
      ...est(),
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
    if (!LAYOUTS.includes(s.layout)) throw new Error(`${s.id}: layout "${s.layout}" não existe (face, split, full ou sobre).`);
    const n = Number(s.frase);
    const b = lt.blocos[n - 1];
    if (!Number.isInteger(n) || !b) throw new Error(`${s.id}: "frase" ${s.frase} não existe (o roteiro tem ${lt.blocos.length} frases).`);
    if (s.transicao != null && !(s.transicao in TRANSICOES)) throw new Error(`${s.id}: transicao "${s.transicao}" não existe (${Object.keys(TRANSICOES).join(", ")}).`);
    if (s.ponto != null && (s.transicao !== "iris" || !PONTO.test(String(s.ponto)))) throw new Error(`${s.id}: "ponto" é só da íris, no formato "30% 60%" (x e y dentro da cena).`);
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
    it.entra = it.transicao && k > 0 && itens[k - 1].layout !== "face" && it.layout !== "face" ? passagem(it) : "corte";
    it.sai = prox && it.tail ? passagem(prox) : "corte";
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

// ---- trilha: volume com entrada e saída suaves e abaixando sob a voz (data-automation da HyperFrames) ----
// O <audio id="trilha"> com data-nivel="0.2" ganha do retime data-volume="1" e esta automação: sobe de 0 em `entra` s,
// desce a 0 nos últimos `sai` s. Com os tempos reais da fala (`falas`), a música fica em data-nivel enquanto alguém
// fala e sobe a `livre` nas pausas longas e antes da 1ª e depois da última palavra (ducking): abaixa em ATAQUE s, logo
// antes da palavra, e só volta SEGURA s depois da última sílaba, subindo em SOLTURA s. Pausa mais curta que JUNTA não
// mexe na música (bombear a cada respiro cansa). Sem data-nivel, o retime só acerta a duração (automação à mão).
export const DUCK = { ataque: 0.08, soltura: 0.35, segura: 0.1, antes: 0.05, junta: 0.6, fator: 1.8 };
const MAX_PONTOS = 500; // a HyperFrames aceita até 512 por faixa

// trechos de fala contínua [{ ini, fim }] a partir das palavras ({ start, end }); pausas < junta ficam dentro do trecho
export function trechosDeFala(palavras, { junta = DUCK.junta } = {}) {
  const ws = (palavras || []).filter((w) => Number.isFinite(w.start) && Number.isFinite(w.end) && w.end >= w.start).sort((a, b) => a.start - b.start);
  const out = [];
  for (const w of ws) {
    const ult = out[out.length - 1];
    if (ult && w.start - ult.fim < junta) ult.fim = Math.max(ult.fim, w.end);
    else out.push({ ini: w.start, fim: w.end });
  }
  return out;
}

// nível da trilha só pelo ducking (sem entrada/saída): pontos [{ t, v }] de 0 a T
function pontosDucking(T, nivel, livre, falas, d) {
  if (!falas.length) return [{ t: 0, v: livre }, { t: T, v: livre }];
  const p = [{ t: 0, v: livre }];
  const desce = (t) => { // a música já está em `nivel` em t
    const a = Math.max(0, t - d.antes);
    p.push({ t: Math.max(0, a - d.ataque), v: livre }, { t: a, v: nivel });
  };
  const sobe = (t) => { // a fala acabou em t
    const a = Math.min(T, t + d.segura);
    p.push({ t: a, v: nivel }, { t: Math.min(T, a + d.soltura), v: livre });
  };
  falas.forEach((f, i) => {
    if (i === 0) desce(f.ini);
    else {
      const ant = falas[i - 1].fim;
      // pausa curta demais para subir e descer: segura no nível
      if (f.ini - ant < d.segura + d.soltura + d.ataque + d.antes) return;
      sobe(ant);
      desce(f.ini);
    }
  });
  sobe(falas[falas.length - 1].fim);
  p.push({ t: T, v: p[p.length - 1].v });
  // ordem e sem tempo repetido (fica o último valor de cada tempo)
  const m = new Map();
  for (const x of p.filter((x) => x.t >= 0 && x.t <= T).sort((a, b) => a.t - b.t)) m.set(r3(x.t), x.v);
  return [...m].map(([t, v]) => ({ t, v }));
}

const noPonto = (pts, t) => {
  if (t <= pts[0].t) return pts[0].v;
  for (let i = 1; i < pts.length; i++) {
    if (t <= pts[i].t) {
      const a = pts[i - 1], b = pts[i];
      return b.t === a.t ? b.v : a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t);
    }
  }
  return pts[pts.length - 1].v;
};

export function automacaoTrilha(total, nivel, { entra = 1, sai = 2.5, falas = null, livre = null, ducking = {} } = {}) {
  const n = Number(nivel);
  if (!Number.isFinite(n) || n <= 0 || n > 1) throw new Error(`trilha: data-nivel precisa ser um número entre 0 e 1 (veio ${JSON.stringify(nivel)}).`);
  const T = Number(total);
  const k = Math.min(1, (T * 0.8) / (entra + sai)); // vídeo curto: as rampas encolhem juntas
  const a = r3(entra * k);
  const b = r3(T - sai * k);
  const semDuck = () => JSON.stringify({ version: 1, lanes: [{ target: "volume", points: [{ t: 0, v: 0 }, { t: a, v: n }, { t: b, v: n }, { t: r3(T), v: 0 }] }] });
  if (!Array.isArray(falas)) return semDuck();
  const L = livre == null ? Math.min(1, n * DUCK.fator) : Number(livre);
  if (!Number.isFinite(L) || L < 0 || L > 1) throw new Error(`trilha: data-nivel-livre precisa ser um número entre 0 e 1 (veio ${JSON.stringify(livre)}).`);
  if (Math.abs(L - n) < 1e-9) return semDuck(); // livre = nível: ducking desligado
  const d = { ...DUCK, ...ducking };
  let pts;
  for (let junta = d.junta; ; junta += 0.4) { // fala picada demais: junta pausas maiores até caber
    pts = pontosDucking(T, n, L, trechosDeFala(falas, { junta }), d);
    if (pts.length + 4 <= MAX_PONTOS) break;
  }
  const fade = [{ t: 0, v: 0 }, { t: a, v: 1 }, { t: b, v: 1 }, { t: r3(T), v: 0 }];
  const tempos = [...new Set([...pts.map((x) => x.t), ...fade.map((x) => x.t)])].sort((x, y) => x - y);
  const points = tempos.map((t) => ({ t: r3(t), v: r3(noPonto(pts, t) * noPonto(fade, t)) }));
  return JSON.stringify({ version: 1, lanes: [{ target: "volume", points }] });
}

// ---- clipe: gravação de tela dentro de uma cena (modelo "clipe") ----
// trecho com "clipe": "assets/telas/<arquivo>.mp4" e, se quiser, "clipeInicio" (segundo do clipe em que a cena
// começa). O retime põe o arquivo e os tempos no <video id="<id>-clipe">. duracaoClipe: do ffprobe (NaN se não deu).
// Devolve { src, avisos }.
export function ajustarClipe(src, it, durCena, duracaoClipe) {
  const avisos = [];
  const re = new RegExp(`<video\\b[^>]*\\bid="${it.id}-clipe"[^>]*>`);
  const m = src.match(re);
  if (!m) throw new Error(`${it.id}: tem "clipe" no timing.json mas a cena não tem <video id="${it.id}-clipe"> (crie a cena pelo modelo "clipe").`);
  if (typeof it.clipe !== "string" || !it.clipe.trim() || /^[a-z]+:|^[\\/]|\.\.[\\/]/i.test(it.clipe)) {
    throw new Error(`${it.id}: "clipe" é o caminho do vídeo dentro do projeto (ex.: "assets/telas/tela.mp4").`);
  }
  const ini = it.clipeInicio == null ? 0 : Number(it.clipeInicio);
  if (!Number.isFinite(ini) || ini < 0) throw new Error(`${it.id}: "clipeInicio" é o segundo do clipe em que a cena começa (veio ${JSON.stringify(it.clipeInicio)}).`);
  let dur = r3(durCena);
  if (Number.isFinite(duracaoClipe)) {
    const resta = r3(duracaoClipe - ini);
    if (resta <= 0.1) throw new Error(`${it.id}: o clipe tem ${r3(duracaoClipe)} s e "clipeInicio" é ${ini} s.`);
    if (resta < durCena - 0.05) {
      avisos.push(`${it.id}: o clipe acaba ${r3(durCena - resta)} s antes da cena (fica o último quadro). Comece antes ("clipeInicio") ou encurte a cena.`);
      dur = resta;
    }
  } else avisos.push(`${it.id}: não consegui medir ${it.clipe} (FFmpeg); a duração do clipe não foi conferida.`);
  let tag = m[0];
  const poe = (attr, valor) => {
    const r = new RegExp(`\\s${attr}="[^"]*"`);
    tag = r.test(tag) ? tag.replace(r, ` ${attr}="${valor}"`) : tag.replace(/<video\b/, `<video ${attr}="${valor}"`);
  };
  poe("src", it.clipe.replace(/\\/g, "/"));
  poe("data-start", "0");
  poe("data-duration", String(dur));
  poe("data-media-start", String(r3(ini)));
  return { src: src.replace(m[0], tag), avisos };
}

// ---- zoom digital no rosto: "zoom" num trecho de timing.json ----
// { "palavra": "graça", "vez": 1, "escala": 1.3, "ate": "palavra que encerra" } (ou uma lista deles). O zoom entra na
// palavra (0,22 s), segura até "ate" (ou 1,6 s, ou o fim do trecho) e volta. Centro: o rosto do layout do trecho.
export function zoomsNoTempo(itens, lt) {
  const out = [];
  for (const it of itens) {
    if (it.zoom == null) continue;
    if (it.layout === "full") throw new Error(`${it.id}: zoom no rosto não vale no layout full (o rosto não aparece).`);
    const lista = Array.isArray(it.zoom) ? it.zoom : [it.zoom];
    for (const z of lista) {
      if (!z || typeof z.palavra !== "string") throw new Error(`${it.id}: "zoom" precisa de "palavra" (ex.: { "palavra": "graça", "escala": 1.3 }).`);
      const escala = z.escala == null ? ZOOM_PADRAO : Number(z.escala);
      if (!Number.isFinite(escala) || escala < 1.05 || escala > 2) throw new Error(`${it.id}: "escala" do zoom vai de 1.05 a 2 (veio ${JSON.stringify(z.escala)}).`);
      const ws = lt.palavras.filter((w) => w.start >= it.ini - 0.05 && w.start < it.fim);
      const achar = (p, vez = 1) => ws.filter((w) => norm(w.text) === norm(p))[(Number(vez) || 1) - 1];
      const w = achar(z.palavra, z.vez);
      if (!w) throw new Error(`${it.id}: a palavra "${z.palavra}" do zoom não é falada neste trecho.`);
      let ate = Math.min(w.start + ZOOM_SEGURA, it.fim);
      if (z.ate) {
        const w2 = ws.find((x) => x.start > w.start && norm(x.text) === norm(z.ate));
        if (!w2) throw new Error(`${it.id}: a palavra "${z.ate}" (fim do zoom) não vem depois de "${z.palavra}" neste trecho.`);
        ate = Math.min(w2.end + 0.1, it.fim);
      }
      out.push({ t: r3(Math.max(it.ini, w.start - 0.04)), s: escala, ate: r3(ate), layout: ROSTO_DE[it.layout] });
    }
  }
  return out;
}
