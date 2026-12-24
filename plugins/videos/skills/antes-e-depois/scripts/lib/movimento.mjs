// Régua de movimento: o quanto a tela de fato se mexe. Puro: recebe, para cada par de quadros seguidos, a fração de
// pixels que mudou (o movimento.mjs mede isso num vídeo reduzido a 108x192 em cinza).
//
// - quadros que mudam por segundo: um quadro "muda" quando mais de MUDA dos pixels mudam de verdade (diferença
//   maior que o ruído da compressão); 30 é a tela sempre andando, 0 é foto parada
// - tempo parado: soma dos trechos de PARADA_MIN s ou mais sem mudança; maior parada: o trecho parado mais longo
// - trancos por minuto: quadro repetido no meio de um movimento (anda, para um quadro, anda): é o engasgo que o olho
//   sente como travado
// - cortes por minuto: salto isolado, um quadro em que mais de CORTE da tela muda de uma vez e os vizinhos quase não
//   mudam (troca seca de cena)

export const MUDA = 0.002; // 0,2% dos pixels
const ANDANDO = 0.01; // 1%: movimento de verdade dos dois lados do quadro repetido
const CORTE = 0.15;
export const PARADA_MIN = 0.5;

// Faixas de quatro vídeos falados aprovados (prévias de 58 a 141 s, medidas em 24/12/2026 com o próprio
// movimento.mjs --referencia). Fora delas não reprova: é sinal para olhar.
export const FAIXAS = {
  mudamPorSeg: [10.4, 14.8],
  paradoPct: [3.4, 12],
  maiorParada: [0.7, 4.5],
  trancosPorMin: [1.2, 3.4],
  cortesPorMin: [1.8, 7.6],
};

const r2 = (x) => Math.round(x * 100) / 100;

export function regua(fracoes, fps = 30) {
  const n = fracoes.length; // pares: o quadro i+1 comparado com o i
  const dur = (n + 1) / fps;
  const muda = fracoes.map((p) => p > MUDA);
  let paradoTotal = 0;
  let maior = 0;
  let run = 0;
  const fecha = () => {
    const s = run / fps;
    if (s >= PARADA_MIN) paradoTotal += s;
    maior = Math.max(maior, s);
    run = 0;
  };
  for (const m of muda) {
    if (m) fecha();
    else run++;
  }
  fecha();
  let trancos = 0;
  for (let i = 1; i < n - 1; i++) if (!muda[i] && fracoes[i - 1] > ANDANDO && fracoes[i + 1] > ANDANDO) trancos++;
  let cortes = 0;
  for (let i = 0; i < n; i++) if (fracoes[i] > CORTE && fracoes[i] > 4 * Math.max(fracoes[i - 1] ?? 0, fracoes[i + 1] ?? 0)) cortes++;
  const min = dur / 60;
  return {
    duracao: r2(dur),
    mudamPorSeg: r2(muda.filter(Boolean).length / dur),
    paradoTotal: r2(paradoTotal),
    paradoPct: r2((100 * paradoTotal) / dur),
    maiorParada: r2(maior),
    trancosPorMin: r2(trancos / min),
    cortesPorMin: r2(cortes / min),
  };
}

// faixa (mín e máx) de cada medida num conjunto de réguas
export function faixas(reguas) {
  const out = {};
  for (const k of ["mudamPorSeg", "paradoPct", "maiorParada", "trancosPorMin", "cortesPorMin"]) {
    const v = reguas.map((r) => r[k]);
    out[k] = [Math.min(...v), Math.max(...v)];
  }
  return out;
}

// compara uma régua com as faixas: [{ medida, valor, faixa, onde: "abaixo" | "dentro" | "acima" }]
export function comparar(r, fx) {
  return Object.entries(fx).map(([k, [a, b]]) => ({ medida: k, valor: r[k], faixa: [a, b], onde: r[k] < a ? "abaixo" : r[k] > b ? "acima" : "dentro" }));
}
