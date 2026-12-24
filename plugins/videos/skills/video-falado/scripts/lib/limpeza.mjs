// Limpeza dentro da tomada: o que sai da fala antes de montar (silêncio comprido, muleta, palavra repetida, frase
// recomeçada) e o modo fala livre (sem roteiro: o que foi dito vira as frases). Puro, sem arquivo e sem FFmpeg: quem
// chama passa as palavras reconhecidas ({ text, k, start, end }, do prepararReconhecidas) e, se tiver, o envelope do
// áudio ({ rms, passo }: RMS a cada 10 ms, do envelopeDe). Nada é cortado aqui: sai uma lista de propostas, cada uma
// com "aplicar" (true = corte certo, false = só sugestão), que a pessoa aprova antes do montar.
import { FPS, alinhar, norm, palavrasDoTexto, temposDasPalavras } from "./tomadas.mjs";

export const LIMPEZA = {
  silencio: 0.45, // pausa medida no áudio a partir disto vira corte
  respiro: 0.1, // o que fica de pausa de cada lado de um corte
  borda: 0.04, // até onde a borda anda para cair no ponto mais quieto
  repete: 1, // palavra repetida com até isto de pausa entre as duas
  recomecoPalavras: 12, // a primeira tentativa tem no máximo isto de palavras
  recomecoSeg: 6, // e começa no máximo isto antes da segunda
  frasePausa: 0.7, // modo livre: pausa que fecha uma frase
  fraseMax: 16, // modo livre: frase com mais palavras quebra na próxima vírgula (ou aqui, sem vírgula)
  pausaSugere: 0.15, // muleta de sugestão só conta com uma pausa encostada nela
};

// Lista nossa, curta de propósito. "corta": só som de hesitação, que não é palavra (sai marcado para cortar).
// "sugere": palavra que às vezes é muleta e às vezes é fala (sai desmarcado; a pessoa decide).
// "soComPausa": dessas, as que só são sugeridas quando há uma pausa encostada (sem pausa, quase sempre são fala).
export const MULETAS = {
  pt: {
    corta: ["hum", "humm", "hm", "hmm", "mm", "ahn", "ãh", "ãã", "hã", "hãã", "éé", "ee", "ehh", "uh", "uhm", "uhn"],
    sugere: ["né", "tipo", "assim", "sabe", "ah", "enfim", "eh"],
    soComPausa: ["tipo", "assim", "sabe", "ah", "enfim"],
  },
  es: {
    corta: ["eh", "ehh", "ee", "em", "emm", "mm", "hm", "hmm", "mmm", "ehm"],
    sugere: ["este", "o sea", "bueno", "tipo", "viste", "digamos", "ah", "nada"],
    soComPausa: ["este", "bueno", "tipo", "digamos", "ah", "nada"],
  },
};
// repetição que costuma ser de propósito ("não, não"; "muy muy"): sai como sugestão
const DOBRA_DE_PROPOSITO = new Set(["que", "muito", "não", "nao", "sim", "tá", "ta", "já", "bem", "mais", "nunca", "no", "sí", "si", "ya", "muy", "más", "mas", "vai", "dale"]);

const r3 = (x) => Math.round(x * 1000) / 1000;
const quadro = (x) => Math.round(x * FPS) / FPS;

// "Ééééé," -> "éé"; "Hummm" -> "humm": minúsculas, sem pontuação, acento mantido ("há" não vira "hã")
export function bruta(w) {
  return String(w ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .replace(/(\p{L})\1{2,}/gu, "$1$1");
}

export function idiomaDe(idioma) {
  const i = String(idioma || "pt").toLowerCase().slice(0, 2);
  return MULETAS[i] ? i : "pt";
}

// ponto mais quieto do envelope entre a e b (segundos); sem envelope, fica o próprio t
function maisQuieto(env, t, a, b) {
  if (!env || !env.rms || !(b > a)) return t;
  const passo = env.passo || 0.01;
  let i0 = Math.max(0, Math.ceil(a / passo));
  const i1 = Math.min(env.rms.length - 1, Math.floor(b / passo));
  if (i1 < i0) return t;
  let melhor = i0;
  for (let i = i0; i <= i1; i++) if (env.rms[i] < env.rms[melhor] - 1e-9) melhor = i;
  return (melhor + 0.5) * passo;
}

// corte que tira as palavras ws[s..e], deixando um respiro de cada lado e com a borda no ponto mais quieto
function corteDePalavras(ws, s, e, { ini, fim, env, respiro, borda }) {
  const ant = s > 0 ? ws[s - 1] : null;
  const prox = e < ws.length - 1 ? ws[e + 1] : null;
  let a;
  if (!ant) a = ini;
  else {
    const g = ws[s].start - ant.end;
    a = g >= 2 * respiro ? ant.end + respiro : ant.end + g / 2;
    a = maisQuieto(env, a, Math.max(ant.end, a - borda), Math.min(ws[s].start, a + borda));
  }
  let b;
  if (!prox) b = fim;
  else {
    const g = prox.start - ws[e].end;
    b = g >= 2 * respiro ? prox.start - respiro : ws[e].end + g / 2;
    b = maisQuieto(env, b, Math.max(ws[e].end, b - borda), Math.min(prox.start, b + borda));
  }
  return { ini: r3(Math.max(ini, a)), fim: r3(Math.min(fim, b)) };
}

// silêncios medidos no áudio dentro de [ini, fim]: trecho abaixo de -20 dB da fala forte (percentil 90 da tomada),
// sem o meio de nenhuma palavra reconhecida dentro. Sem envelope, vale o vão entre as palavras (com folga maior,
// porque o reconhecimento costuma cortar o fim da palavra).
export function silencios(ws, { ini, fim, env, silencio, respiro }) {
  const out = [];
  const temPalavra = (a, b) => ws.some((w) => (w.start + w.end) / 2 > a && (w.start + w.end) / 2 < b);
  if (env && env.rms && env.rms.length) {
    const passo = env.passo || 0.01;
    const i0 = Math.max(0, Math.ceil(ini / passo));
    const i1 = Math.min(env.rms.length, Math.floor(fim / passo));
    if (i1 - i0 < 10) return out;
    const vals = Array.from(env.rms.subarray(i0, i1)).sort((x, y) => x - y);
    const limiar = Math.max(vals[Math.floor(vals.length * 0.9)] * 0.1, 1e-4);
    let k = i0;
    while (k < i1) {
      if (env.rms[k] >= limiar) {
        k++;
        continue;
      }
      let q = k;
      while (q < i1 && env.rms[q] < limiar) q++;
      const a = k * passo;
      const b = q * passo;
      // encostado na borda da tomada é a folga do próprio corte: fica
      if (b - a >= silencio && k > i0 && q < i1 && !temPalavra(a, b)) out.push({ ini: r3(a + respiro), fim: r3(b - respiro), motivo: "silêncio", ouvido: `(${(b - a).toFixed(2).replace(".", ",")} s)`, aplicar: true });
      k = q;
    }
    return out;
  }
  for (let i = 1; i < ws.length; i++) {
    const a = ws[i - 1].end + 0.08;
    const b = ws[i].start;
    if (b - a >= silencio) out.push({ ini: r3(a + respiro), fim: r3(b - respiro), motivo: "silêncio", ouvido: `(${(b - ws[i - 1].end).toFixed(2).replace(".", ",")} s)`, aplicar: true });
  }
  return out;
}

// Propostas de corte dentro de UMA tomada. palavras: as reconhecidas dentro dela, em ordem. roteiro: as palavras (k)
// da frase do roteiro, para não cortar o que o roteiro tem; null no modo livre.
// Devolve [{ ini, fim, motivo, ouvido, aplicar }], sem sobreposição, em ordem.
export function propor(palavras, { ini, fim, env = null, idioma = "pt", roteiro = null, ...o } = {}) {
  const c = { ...LIMPEZA, ...o };
  const L = MULETAS[idiomaDe(idioma)];
  const ws = palavras.filter((w) => w.end > ini && w.start < fim).map((w) => ({ ...w, b: bruta(w.text) }));
  const doRoteiro = new Set(roteiro || []);
  const noRoteiro = (txt) => roteiro && doRoteiro.has(norm(txt));
  const dobraNoRoteiro = (k) => roteiro && roteiro.some((x, i) => i > 0 && x === k && roteiro[i - 1] === k);
  const gramaNoRoteiro = (k1, k2) => roteiro && roteiro.filter((x, i) => x === k1 && roteiro[i + 1] === k2).length >= 2;
  const props = [];
  const ctx = { ini, fim, env, respiro: c.respiro, borda: c.borda };
  const pausaJunto = (i) => (i > 0 && ws[i].start - ws[i - 1].end >= c.pausaSugere) || (i < ws.length - 1 && ws[i + 1].start - ws[i].end >= c.pausaSugere) || i === 0 || i === ws.length - 1;
  const usadas = new Set();

  // frase recomeçada: a 1ª tentativa (sem as muletas) é o começo da 2ª; fica a última
  for (let i = 0; i < ws.length; i++) {
    for (let j = i + 2; j < Math.min(ws.length - 1, i + c.recomecoPalavras + 1); j++) {
      if (ws[j].start - ws[i].start > c.recomecoSeg) break;
      if (ws[i].b !== ws[j].b || ws[i + 1].b !== ws[j + 1].b) continue;
      const tent = ws.slice(i, j).filter((w) => !L.corta.includes(w.b));
      if (tent.length < 2 || j + tent.length > ws.length) continue;
      const ok = tent.every((w, q) => {
        const x = ws[j + q].b;
        if (q < tent.length - 1) return w.b === x;
        return w.b === x || (w.b.length >= 1 && x.startsWith(w.b)); // a última pode ter ficado pela metade
      });
      if (!ok || gramaNoRoteiro(norm(ws[i].text), norm(ws[i + 1].text))) continue;
      props.push({ ...corteDePalavras(ws, i, j - 1, ctx), motivo: "recomeço", ouvido: ws.slice(i, j).map((w) => w.text).join(" "), aplicar: true });
      for (let q = i; q < j; q++) usadas.add(q);
      i = j - 1;
      break;
    }
  }

  // palavra repetida logo em seguida: sai a primeira
  for (let i = 0; i < ws.length - 1; i++) {
    if (usadas.has(i) || usadas.has(i + 1)) continue;
    if (!ws[i].b || ws[i].b !== ws[i + 1].b || ws[i + 1].start - ws[i].end > c.repete) continue;
    if (dobraNoRoteiro(norm(ws[i].text))) continue;
    props.push({ ...corteDePalavras(ws, i, i, ctx), motivo: "repetida", ouvido: `${ws[i].text} ${ws[i + 1].text}`, aplicar: !DOBRA_DE_PROPOSITO.has(ws[i].b) });
    usadas.add(i);
  }

  // muletas (uma palavra; e as de duas, como "o sea")
  for (let i = 0; i < ws.length; i++) {
    if (usadas.has(i)) continue;
    const dupla = i < ws.length - 1 ? `${ws[i].b} ${ws[i + 1].b}` : null;
    if (dupla && L.sugere.includes(dupla) && !noRoteiro(ws[i].text)) {
      props.push({ ...corteDePalavras(ws, i, i + 1, ctx), motivo: "muleta?", ouvido: `${ws[i].text} ${ws[i + 1].text}`, aplicar: false });
      usadas.add(i).add(i + 1);
      i++;
      continue;
    }
    if (noRoteiro(ws[i].text)) continue;
    if (L.corta.includes(ws[i].b)) {
      props.push({ ...corteDePalavras(ws, i, i, ctx), motivo: "muleta", ouvido: ws[i].text, aplicar: true });
      usadas.add(i);
    } else if (L.sugere.includes(ws[i].b) && (!L.soComPausa.includes(ws[i].b) || pausaJunto(i))) {
      props.push({ ...corteDePalavras(ws, i, i, ctx), motivo: "muleta?", ouvido: ws[i].text, aplicar: false });
      usadas.add(i);
    }
  }

  props.push(...silencios(ws, { ini, fim, env, silencio: c.silencio, respiro: c.respiro }));
  return juntar(props.filter((p) => p.fim - p.ini >= 0.05));
}

// cortes que se encostam viram um só, se forem do mesmo tipo (certo com certo, sugestão com sugestão): a sugestão
// continua separada para a pessoa poder aceitar uma e não a outra. Os motivos se somam.
export function juntar(props) {
  const ord = [...props].sort((a, b) => a.ini - b.ini);
  const out = [];
  for (const p of ord) {
    const u = [...out].reverse().find((x) => x.aplicar === p.aplicar);
    if (u && p.ini <= u.fim + 0.02) {
      u.fim = Math.max(u.fim, p.fim);
      if (!u.motivo.split(" + ").includes(p.motivo)) u.motivo += ` + ${p.motivo}`;
      u.ouvido = `${u.ouvido} ${p.ouvido}`;
    } else out.push({ ...p });
  }
  return out.sort((a, b) => a.ini - b.ini);
}

// O que fica de [ini, fim] depois dos cortes aprovados: [[a, b], ...] em quadros inteiros (cada pedaço dura um número
// inteiro de quadros, para o vídeo não escorregar na emenda). Pedaço com menos de 3 quadros some.
export function pedacos(ini, fim, cortes) {
  const ap = juntar(cortes.filter((c) => c.aplicar)).filter((c) => c.fim > ini && c.ini < fim);
  const out = [];
  let t = ini;
  for (const c of ap) {
    if (c.ini > t) out.push([t, c.ini]);
    t = Math.max(t, c.fim);
  }
  if (fim > t) out.push([t, fim]);
  return out.map(([a, b]) => [r3(quadro(a)), r3(quadro(b))]).filter(([a, b]) => b - a >= 3 / FPS - 1e-6);
}

// segundo t da gravação no vídeo montado, dado o começo do bloco (t0) e os pedaços. Caiu num corte: vai para a
// emenda (no vídeo, o fim de um pedaço e o começo do seguinte são o mesmo instante).
export function noMontado(t, t0, peds) {
  let off = t0;
  for (const [a, b] of peds) {
    if (t < a) return r3(off);
    if (t <= b) return r3(off + t - a);
    off += b - a;
  }
  return r3(off);
}

// Palavras do roteiro na tomada limpa: alinha a frase de novo só com as reconhecidas que ficaram (assim, num
// recomeço, as palavras ficam com a tentativa que vai ao ar). Devolve [[ini, fim]] na gravação, uma por palavra.
export function palavrasNaLimpa(texto, reconhecidas, peds) {
  const p = palavrasDoTexto(texto).map((w) => w.k);
  const ini = peds[0][0];
  const fim = peds[peds.length - 1][1];
  const dentro = (w) => peds.some(([a, b]) => (w.start + w.end) / 2 >= a && (w.start + w.end) / 2 <= b);
  const ficam = reconhecidas.filter((w) => w.end > ini && w.start < fim && dentro(w));
  if (!ficam.length) return p.map(() => [ini, ini]);
  const al = alinhar(p, ficam, 0, ficam.length);
  return temposDasPalavras(p.length, al.pares, ficam, ini, fim);
}

// Modo livre: agrupa as palavras de uma gravação em frases. Fecha a frase em pausa longa ou ponto final; frase
// comprida quebra na próxima vírgula. Devolve [{ j0, j1 }] (índices nas palavras).
export function agruparFrases(ws, { frasePausa = LIMPEZA.frasePausa, fraseMax = LIMPEZA.fraseMax } = {}) {
  const out = [];
  let j0 = 0;
  for (let j = 0; j < ws.length; j++) {
    const n = j - j0 + 1;
    const fecha =
      j === ws.length - 1 ||
      ws[j + 1].start - ws[j].end >= frasePausa ||
      /[.!?…]$/.test(ws[j].text) ||
      (n >= fraseMax * 0.6 && /[,;:]$/.test(ws[j].text)) ||
      n >= fraseMax * 1.25;
    if (fecha) {
      out.push({ j0, j1: j });
      j0 = j + 1;
    }
  }
  return out;
}

// Tabela das propostas para a pessoa aprovar
export function tabela(cortes) {
  const mmss = (s) => {
    const m = Math.floor(s / 60);
    return `${m}:${(s - m * 60).toFixed(2).padStart(5, "0").replace(".", ",")}`;
  };
  return cortes.map((c) => `  ${String(c.n).padStart(3)}. [${c.aplicar ? "x" : " "}] frase ${String(c.frase).padStart(2)}  gravação ${c.gravacao}  ${mmss(c.ini)}  -${(c.fim - c.ini).toFixed(2).replace(".", ",")} s  ${c.motivo.padEnd(10)} "${c.ouvido}"`);
}
