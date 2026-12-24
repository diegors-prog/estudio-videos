// Batidas de uma música e o encaixe dela num vídeo (modo plataforma: a música entra pelo app, não no arquivo). Puro:
// recebe o envelope de energia (RMS a cada 10 ms) e os tempos do vídeo.

const r2 = (x) => Math.round(x * 100) / 100;

// pulso (BPM) e onde caem as batidas: autocorrelação dos ataques (subidas de energia), de 70 a 180 BPM.
// Devolve { bpm, periodo, fase, batidas: [s] } ou null se não houver pulso claro.
export function pulso(rms, passo = 0.01) {
  const n = rms.length;
  if (n < 400) return null;
  const at = new Float64Array(n);
  for (let i = 1; i < n; i++) at[i] = Math.max(0, rms[i] - rms[i - 1]);
  const media = at.reduce((s, x) => s + x, 0) / n;
  for (let i = 0; i < n; i++) at[i] -= media;
  const lagMin = Math.round(60 / 180 / passo);
  const lagMax = Math.round(60 / 70 / passo);
  let melhor = 0;
  let melhorV = -Infinity;
  const v0 = at.reduce((s, x) => s + x * x, 0) || 1;
  for (let lag = lagMin; lag <= lagMax; lag++) {
    let s = 0;
    for (let i = 0; i + lag < n; i++) s += at[i] * at[i + lag];
    if (s > melhorV) {
      melhorV = s;
      melhor = lag;
    }
  }
  if (melhorV / v0 < 0.05) return null;
  // fase: o deslocamento (dentro de um período) que mais soma ataques
  let fase = 0;
  let melhorF = -Infinity;
  for (let f = 0; f < melhor; f++) {
    let s = 0;
    for (let i = f; i < n; i += melhor) s += at[i];
    if (s > melhorF) {
      melhorF = s;
      fase = f;
    }
  }
  const periodo = melhor * passo;
  const batidas = [];
  for (let t = fase * passo; t < n * passo; t += periodo) batidas.push(r2(t));
  return { bpm: r2(60 / periodo), periodo: r2(periodo), fase: r2(fase * passo), batidas };
}

// a virada: o segundo em que a energia média dos próximos 2 s mais supera a dos 2 s anteriores (o refrão, o drop)
export function virada(rms, passo = 0.01, janela = 2) {
  const w = Math.round(janela / passo);
  const soma = new Float64Array(rms.length + 1);
  for (let i = 0; i < rms.length; i++) soma[i + 1] = soma[i] + rms[i];
  let melhor = null;
  let melhorV = -Infinity;
  for (let i = w; i + w <= rms.length; i += 10) {
    const antes = (soma[i] - soma[i - w]) / w;
    const depois = (soma[i + w] - soma[i]) / w;
    const v = depois - antes;
    if (v > melhorV) {
      melhorV = v;
      melhor = i * passo;
    }
  }
  return melhor == null ? null : r2(melhor);
}

// encaixe: em que segundo da música o app deve começar para a virada cair no momento forte do vídeo
export function encaixe({ viradaMusica, momentoVideo }) {
  if (viradaMusica == null || momentoVideo == null) return null;
  const inicio = viradaMusica - momentoVideo;
  return { inicioNaMusica: r2(Math.max(0, inicio)), sobra: inicio < 0 ? r2(-inicio) : 0 };
}
