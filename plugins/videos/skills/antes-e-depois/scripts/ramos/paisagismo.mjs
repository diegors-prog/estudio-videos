// Pacote visual do ramo paisagismo (usado por scripts/build.mjs).
// Etiqueta de viveiro (papel kraft com furo e barbante), cortina de folhas que atravessa a tela na horizontal
// e revela o "depois", e a camada extra "noite": anoitece e a iluminação acende como um interruptor.
// A interface do pacote está em references/cenas-e-tempos.md. O pacote não importa nada: uma cópia dele funciona
// também fora da skill (na pasta de ramos da pessoa).

const W = 1080, H = 1920; // tela do vídeo (a mesma do build)
const r2 = (x) => Math.round(x * 100) / 100;
const num = (v) => typeof v === "number" && Number.isFinite(v);

// fibra do papel kraft (ruído SVG)
const RUIDO = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.30 0 0 0 0 0.20 0 0 0 0 0.08 0 0 0 0.6 0'/></filter><rect width='220' height='220' filter='url(%23n)' opacity='0.22'/></svg>")`;

export const nome = "paisagismo";
// sentido da cortina: "dir" (entra pela esquerda e sai pela direita) ou "esq" (o contrário). Padrão: alterna.
export const sentidos = ["dir", "esq"];
// nome do tempo do revelador em cena.t (o build também aceita "revela")
export const chaveRevela = "folhas";
// cor das setas e do sublinhado
export const laranja = "#FF6A1F";
// medidas da etiqueta em em, para o build estimar a caixa (área segura, posição e saída da seta)
// (linha = line-height; pad* = padding; origem = transform-origin do .etq-w, em fração da caixa)
export const caixa = { linhaEm: 1.08, padTopoEm: 0.22, padBaseEm: 0.16, padEsqEm: 1.05, padDirEm: 0.5, origem: [0.06, 0.5] };
export const tamanhos = { rotulo: 92, extra: 68, nota: 52 };
export const rotulo = { x: 130, y: 330 };
// "batida" da etiqueta: entra girada 'giro' graus a menos e com escala 1,12, em 'dur' segundos
export const bate = { giro: 4, dur: 0.18 };
// câmera do final: vai de camIni a camIni + camDelta
export const final = { camDelta: 0.035 };
// efeito da revelação: whoosh 'revela' segundos depois que a cortina começa
export const sons = { revela: 0.2 };

export const cssEtiqueta = `
    .etq-w{position:absolute;opacity:0;filter:drop-shadow(0 4px 8px rgba(0,0,0,.35));transform-origin:6% 50%}
    .etq{position:relative;display:inline-block;font-family:'Permanent Marker',sans-serif;color:#2A1E12;line-height:1.08;
      background-color:#CDA66F;background-image:${RUIDO};padding:.22em .5em .16em 1.05em;border-radius:.3em .5em .5em .3em}
    .etq::before{content:"";position:absolute;left:.36em;top:50%;width:.34em;height:.34em;margin-top:-.17em;border-radius:50%;
      background:#5B4528;box-shadow:0 0 0 .08em #E9D7B0}
    .barb{position:absolute;overflow:visible}
    .barb path{fill:none;stroke:#8A6A3D;stroke-width:4;stroke-linecap:round}`;

export const cssFim = `
    .folhas{position:absolute;left:0;top:-100px;width:440px;height:${H + 200}px}
    .noite{position:absolute;inset:0;background:#3E4E8C;mix-blend-mode:multiply;opacity:0}`;

// etiqueta de viveiro: kraft com furo e barbante saindo para cima e para a esquerda
export function etiqueta({ id, texto, x, y, size = 46, largura }) {
  const lw = largura ? `max-width:${largura}px;` : "";
  // furo: centro ~ (0.53em, metade da altura ~0.74em) dentro da etiqueta
  const hx = Math.round(0.53 * size), hy = Math.round(0.74 * size);
  const bw = 110, bh = 90;
  return `<div class="etq-w" id="${id}" style="left:${x}px;top:${y}px">` +
    `<svg class="barb" width="${bw}" height="${bh}" style="left:${hx - bw + 6}px;top:${hy - bh + 4}px"><path d="M ${bw - 6} ${bh - 4} C ${bw - 40} ${bh - 50}, 50 30, 4 4"/></svg>` +
    `<span class="etq" style="font-size:${size}px;${lw}">${texto}</span></div>`;
}

// cortina de folhas (SVG determinístico: PRNG com semente fixa no build, nada aleatório no vídeo)
function prng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function folhas(id, seed) {
  // trepadeira pendente: galho central ondulado + folhas nascendo dele (bases a no máximo 34 px do centro),
  // densa no meio para esconder a emenda. Ocupa x de ~-220 a ~660 no sistema da faixa (centro em 220).
  const r = prng(seed);
  const cores = [["#1E4A2A", "#2F6B3A"], ["#2F6B3A", "#4C8F4A"], ["#3F7F3C", "#6BAF5C"], ["#285E34", "#5A9E4F"], ["#16391F", "#2B5E33"]];
  const HH = H + 200;
  const onda = (y) => 220 + 26 * Math.sin(y / 170);
  let galho = `M ${onda(0).toFixed(0)} 0`;
  for (let y = 40; y <= HH; y += 40) galho += ` L ${onda(y).toFixed(0)} ${y}`;
  const camadas = [[], [], []];
  for (let camada = 0; camada < 3; camada++) {
    const n = [34, 40, 30][camada];
    for (let i = 0; i < n; i++) {
      const y = (i + r() * 0.9) * (HH / n);
      const lado = i % 2 ? -1 : 1;
      const x = onda(y) + lado * r() * 34;
      const L = [250, 205, 165][camada] + r() * 70;
      const Wd = L * (0.38 + r() * 0.12);
      const ang = (lado < 0 ? 180 : 0) + lado * (r() * 70 - 20);
      const [c1, c2] = cores[Math.floor(r() * cores.length)];
      const d = `M0 0 C ${(L * 0.25).toFixed(0)} ${(-Wd * 0.62).toFixed(0)}, ${(L * 0.72).toFixed(0)} ${(-Wd * 0.48).toFixed(0)}, ${L.toFixed(0)} 0 C ${(L * 0.72).toFixed(0)} ${(Wd * 0.48).toFixed(0)}, ${(L * 0.25).toFixed(0)} ${(Wd * 0.62).toFixed(0)}, 0 0 Z`;
      camadas[camada].push(
        `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${ang.toFixed(0)})">` +
        `<path d="${d}" fill="${camada === 2 ? c2 : c1}"/>` +
        `<path d="M0 0 C ${(L * 0.3).toFixed(0)} ${(-Wd * 0.05).toFixed(0)}, ${(L * 0.6).toFixed(0)} 0, ${(L * 0.92).toFixed(0)} 0" fill="none" stroke="#B9DFA0" stroke-opacity=".45" stroke-width="3"/></g>`);
    }
  }
  // folhas de miolo, deitadas ao longo do galho, para fechar a faixa central
  const miolo = [];
  for (let y = 0; y < HH; y += 46) {
    const L = 150 + r() * 40, Wd = L * 0.5;
    const ang = 90 + (r() * 30 - 15);
    const [c1] = cores[Math.floor(r() * cores.length)];
    const d = `M0 0 C ${(L * 0.25).toFixed(0)} ${(-Wd * 0.62).toFixed(0)}, ${(L * 0.72).toFixed(0)} ${(-Wd * 0.48).toFixed(0)}, ${L.toFixed(0)} 0 C ${(L * 0.72).toFixed(0)} ${(Wd * 0.48).toFixed(0)}, ${(L * 0.25).toFixed(0)} ${(Wd * 0.62).toFixed(0)}, 0 0 Z`;
    miolo.push(`<g transform="translate(${onda(y).toFixed(0)} ${(y - 60).toFixed(0)}) rotate(${ang.toFixed(0)})"><path d="${d}" fill="${c1}"/></g>`);
  }
  return `<div class="folhas" id="${id}" data-layout-allow-overflow><svg width="440" height="${HH}" viewBox="0 0 440 ${HH}" overflow="visible">` +
    `<g>${miolo.join("")}</g><g opacity=".96">${camadas[0].join("")}</g>` +
    `<path d="${galho}" fill="none" stroke="#24452A" stroke-width="16" stroke-linecap="round"/>` +
    `<g>${camadas[1].join("")}</g><g>${camadas[2].join("")}</g></svg></div>`;
}

// revelador: a emenda (--r) vai de -520 a W+520; a cortina (folhas de ~-220 a ~660 em torno do centro 220)
// entra e sai inteira, então a emenda fica sempre escondida sob as folhas
const FOLHAS = 1.5;
const R_INI = -520, R_FIM = W + 520;

export const revelador = {
  dur: FOLHAS,
  // máscara do "depois", guiada pela variável --r
  mascara(P, dir) {
    const mask = dir === "dir" ? "to right" : "to left";
    return `#${P}-depois{-webkit-mask-image:linear-gradient(${mask},#000 calc(var(--r) - 18px),transparent calc(var(--r) + 18px));mask-image:linear-gradient(${mask},#000 calc(var(--r) - 18px),transparent calc(var(--r) + 18px));--r:${R_INI}px}`;
  },
  // k = posição da cena no vídeo (muda a semente das folhas de cena para cena)
  html(P, dir, k) {
    return folhas(`${P}-folhas`, 1009 + k * 77);
  },
  js(P, dir, t) {
    const xIni = dir === "dir" ? R_INI - 220 : W - R_INI - 220;
    const xFim = dir === "dir" ? R_FIM - 220 : W - R_FIM - 220;
    return [
      `tl.fromTo(S("folhas"), { x: ${xIni} }, { x: ${xFim}, duration: ${FOLHAS}, ease: "power2.inOut" }, ${t});`,
      `tl.fromTo(S("folhas"), { y: -10 }, { y: 10, duration: ${(FOLHAS / 3).toFixed(3)}, ease: "sine.inOut", repeat: 2, yoyo: true, immediateRender: false }, ${t});`,
      `tl.fromTo(S("depois"), { "--r": "${R_INI}px" }, { "--r": "${R_FIM}px", duration: ${FOLHAS}, ease: "power2.inOut" }, ${t});`,
    ];
  },
};

// extra "noite": tinta azul multiplicada escurece a cena (cai), e no tempo 'luz' entra a foto noturna
// com as luzes acesas, seca como um interruptor, com a etiqueta "+ ILUMINAÇÃO" e um clique
export const extra = {
  camada: "noite",
  id: "luz",
  texto: "+ ILUMINAÇÃO",
  x: 150,
  y: 1040,
  rot: 3,
  // completa os tempos do extra que o projeto não trouxe e devolve o 'saida' padrão
  tempos(T, e) {
    T.cai = num(e.cai) ? e.cai : r2(T.saiNotas + 0.25);
    T.luz = num(e.luz) ? e.luz : r2(T.cai + 0.9);
    return r2(T.luz + 2.35);
  },
  html(P, img) {
    return `<div class="noite" id="${P}-tinta"></div><div class="camada" id="${P}-noite" style="opacity:0"><img src="assets/fotos/${img}" alt=""></div>`;
  },
  js({ T, etiqueta, bate }) {
    const out = [
      `tl.to(S("tinta"), { opacity: 0.82, duration: 0.85, ease: "power2.inOut" }, ${T.cai});`,
      `tl.set(S("noite"), { opacity: 1 }, ${T.luz});`,
      `tl.set(S("tinta"), { opacity: 0 }, ${T.luz});`,
    ];
    if (etiqueta) out.push(bate("luz", etiqueta.rot, (T.luz + 0.05).toFixed(2)));
    return out;
  },
  // b = início da cena no vídeo
  sons(T, b) {
    return [{ arq: "click-soft", at: b + T.luz, vol: 0.96 }];
  },
};
