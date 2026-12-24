// Prova do trecho difícil: antes do render inteiro, acha a janela de poucos segundos onde mais coisa acontece (troca
// de cena, transição, troca do rosto, emenda da fala, efeito sonoro, cena pesada) e diz quais quadros olhar em cada
// emenda. Puro: lê o texto do index.html e das cenas; quem renderiza e monta a folha é o prova.mjs.

const r3 = (x) => Math.round(x * 1000) / 1000;
const num = (s) => (s == null ? NaN : Number(s));
const attr = (tag, nome) => (tag.match(new RegExp(`\\s${nome}="([^"]*)"`)) || [])[1];

// cena pesada: 3D, canvas, filtro, mistura de camadas, vídeo dentro (o que mais trava ou sai diferente no render)
export const PESADO = /<canvas\b|three(\.module)?\.js|webgl|backdrop-filter|mix-blend-mode|filter\s*:\s*(blur|url)|<video\b/i;

// eventos da linha do tempo: [{ t, peso, oque, emenda }]. html: o index.html; cenas: { "compositions/x.html": texto };
// trechos: os de captions/palavras.json (emendas da fala), se houver.
export function eventos(html, { cenas = {}, trechos = null } = {}) {
  const ev = [];
  const hosts = [...html.matchAll(/<div\b[^>]*data-composition-src="[^"]*"[^>]*>/g)]
    .map((m) => m[0])
    .filter((t) => !/id="legenda"/.test(t))
    .map((t) => ({ id: attr(t, "id"), src: attr(t, "data-composition-src"), ini: num(attr(t, "data-start")), dur: num(attr(t, "data-duration")) }))
    .filter((h) => Number.isFinite(h.ini) && Number.isFinite(h.dur))
    .sort((a, b) => a.ini - b.ini);
  hosts.forEach((h, k) => {
    const ant = hosts[k - 1];
    const cruza = ant && h.ini < ant.ini + ant.dur - 0.05; // começa antes da anterior acabar: transição animada
    ev.push({ t: h.ini, peso: cruza ? 3 : 2, oque: cruza ? `transição para ${h.id}` : `entra ${h.id}`, emenda: true });
    if (PESADO.test(cenas[h.src] || "")) ev.push({ t: h.ini, peso: 0, oque: `cena pesada ${h.id}`, pesada: [h.ini, h.ini + h.dur] });
  });
  // trocas do rosto (vídeo falado): const ROSTO = [{ t, de, para, anima }]
  const mR = html.match(/const ROSTO = (\[[^\n]*\]);/);
  if (mR) {
    try {
      for (const r of JSON.parse(mR[1])) if (r.de) ev.push({ t: r.t, peso: r.anima ? 2 : 1, oque: `rosto ${r.de} -> ${r.para}`, emenda: true });
    } catch {
      // bloco do rosto ilegível: fica sem as trocas
    }
  }
  const mZ = html.match(/const ZOOM = (\[[^\n]*\]);/);
  if (mZ) {
    try {
      for (const z of JSON.parse(mZ[1])) if (Number.isFinite(z.t ?? z.ini)) ev.push({ t: z.t ?? z.ini, peso: 1, oque: "zoom no rosto" });
    } catch {
      // idem
    }
  }
  for (const m of html.matchAll(/<audio\b[^>]*\bid="sfx-[^"]*"[^>]*>/g)) ev.push({ t: num(attr(m[0], "data-start")), peso: 0.5, oque: "efeito sonoro" });
  // emendas da fala: onde um trecho da gravação encosta no outro
  if (Array.isArray(trechos)) {
    let t = 0;
    trechos.forEach((x, k) => {
      if (k > 0) ev.push({ t: r3(t), peso: 1, oque: "emenda da fala", emenda: true });
      t += x.fim - x.ini;
    });
  }
  return ev.filter((e) => Number.isFinite(e.t)).sort((a, b) => a.t - b.t);
}

// a janela [ini, fim] de `dur` s com mais peso (cena pesada conta 1 por segundo dentro da janela). Só conta o evento
// com folga dos dois lados (12 quadros antes e depois cabem na prova). Empate: a primeira.
export const FOLGA = { antes: 0.4, depois: 0.5 };
export function trechoDificil(ev, total, { dur = 4, passo = 0.5 } = {}) {
  const d = Math.min(dur, total);
  let melhor = { ini: 0, fim: r3(d), pontos: -1, oque: [] };
  for (let a = 0; a + d <= total + 1e-9; a += passo) {
    const b = a + d;
    const dentro = ev.filter((e) => e.t >= Math.max(0, a - 1e-9) + (a > 0 ? FOLGA.antes : 0) && e.t <= b - (b < total - 1e-9 ? FOLGA.depois : 0));
    let p = dentro.reduce((s, e) => s + e.peso, 0);
    for (const e of ev) if (e.pesada) p += Math.max(0, Math.min(b, e.pesada[1]) - Math.max(a, e.pesada[0]));
    if (p > melhor.pontos + 1e-9) melhor = { ini: r3(a), fim: r3(b), pontos: r3(p), oque: dentro.filter((e) => e.peso > 0).map((e) => `${r3(e.t)} s ${e.oque}`) };
  }
  return melhor;
}

// quadros da folha de uma emenda no segundo T (no filme), dentro de um clipe que começa em `ini`: os quadros 1, 2, 6
// e 12 de cada lado (antes: o último quadro da cena que sai é o 1). Índices no clipe; fora dele, ficam de fora.
export const LADOS = [1, 2, 6, 12];
export function quadrosDaEmenda(T, ini, fps, nQuadros) {
  const c = Math.round((T - ini) * fps); // primeiro quadro do que entra
  const antes = [...LADOS].reverse().map((k) => ({ q: c - k, rotulo: `-${k}` }));
  const depois = LADOS.map((k) => ({ q: c + k - 1, rotulo: `+${k}` }));
  return [...antes, ...depois].filter((x) => x.q >= 0 && x.q < nQuadros);
}
