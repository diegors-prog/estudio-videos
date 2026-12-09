// Pacote visual do ramo reforma (usado por scripts/build.mjs).
// Fita crepe escrita a pincel marcador, rolo de tinta que atravessa a tela na vertical e revela o "depois",
// e a camada extra "decor": os móveis sobem do chão com a fita "+ MÓVEIS".
// A interface do pacote está em references/cenas-e-tempos.md. O pacote não importa nada: uma cópia dele funciona
// também fora da skill (na pasta de ramos da pessoa).

const W = 1080, H = 1920; // tela do vídeo (a mesma do build)
const r2 = (x) => Math.round(x * 100) / 100;
const num = (v) => typeof v === "number" && Number.isFinite(v);

// fibra do papel da fita (ruído SVG)
const RUIDO = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.35 0 0 0 0 0.28 0 0 0 0 0.15 0 0 0 0.55 0'/></filter><rect width='220' height='220' filter='url(%23n)' opacity='0.16'/></svg>")`;

export const nome = "reforma";
// sentido do rolo: "desce" (de cima para baixo) ou "sobe" (de baixo para cima). Padrão: alterna.
export const sentidos = ["desce", "sobe"];
// nome do tempo do revelador em cena.t (o build também aceita "revela")
export const chaveRevela = "rolo";
export const laranja = "#FF5A1F";
// medidas da fita em em, para o build estimar a caixa (área segura, posição e saída da seta)
// (linha = line-height; pad* = padding; origem = transform-origin do .fita-w, em fração da caixa)
export const caixa = { linhaEm: 1.08, padTopoEm: 0.2, padBaseEm: 0.14, padEsqEm: 0.45, padDirEm: 0.45, origem: [0.2, 0.5] };
export const tamanhos = { rotulo: 96, extra: 76, nota: 52 };
export const rotulo = { x: 120, y: 330 };
export const bate = { giro: 3, dur: 0.16 };
export const final = { camDelta: 0.05 };
export const sons = { revela: 0.15 };

export const cssEtiqueta = `
    .fita-w{position:absolute;opacity:0;filter:drop-shadow(0 3px 7px rgba(0,0,0,.32));transform-origin:20% 50%}
    .fita{display:inline-block;font-family:'Permanent Marker',sans-serif;color:#1A1A1A;line-height:1.08;
      background-color:#E8D7B0;background-image:${RUIDO};padding:.2em .45em .14em;
      clip-path:polygon(6px 0,calc(100% - 4px) 0,100% 14%,calc(100% - 5px) 28%,100% 43%,calc(100% - 3px) 57%,100% 71%,calc(100% - 6px) 85%,100% 100%,5px 100%,0 87%,6px 73%,0 58%,4px 44%,0 30%,5px 16%,0 3%)}`;

export const cssFim = `
    .rolo{position:absolute;left:0;top:0;width:${W}px;height:560px}`;

// fita crepe com texto a marcador (pontas rasgadas pelo clip-path)
export function etiqueta({ id, texto, x, y, size = 46, largura }) {
  const lw = largura ? `max-width:${largura}px;` : "";
  return `<div class="fita-w" id="${id}" style="left:${x}px;top:${y}px"><span class="fita" style="font-size:${size}px;${lw}">${texto}</span></div>`;
}

function rolo(id, dir) {
  // cilindro com centro em y=465 (desce: cabo para cima). "sobe": espelhado (centro em y=95, cabo para baixo).
  const listras = Array.from({ length: 14 }, (_, i) => `<line x1="20" x2="1060" y1="${392 + i * 14}" y2="${392 + i * 14}"/>`).join("");
  const g = `
    <defs>
      <linearGradient id="${id}-cil" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="#F2EEE5"/><stop offset="1" stop-color="#C9C1B3"/>
      </linearGradient>
      <clipPath id="${id}-clip"><rect x="30" y="400" width="1020" height="130" rx="30"/></clipPath>
    </defs>
    <path d="M1057 465 H1068 V330 L600 232 V178" fill="none" stroke="#6F767D" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M1057 465 H1068 V330 L600 232 V178" fill="none" stroke="#C3C9CF" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="574" y="8" width="52" height="182" rx="24" fill="#262626"/>
    <rect x="584" y="22" width="9" height="150" rx="4" fill="#4A4A4A"/>
    <rect x="30" y="400" width="1020" height="130" rx="30" fill="url(#${id}-cil)"/>
    <g clip-path="url(#${id}-clip)"><g id="${id}-pelo" stroke="#D9D2C4" stroke-width="3" opacity=".7">${listras}</g></g>
    <rect x="16" y="410" width="18" height="110" rx="5" fill="#8C9196"/>
    <rect x="1046" y="410" width="18" height="110" rx="5" fill="#8C9196"/>`;
  const corpo = dir === "sobe" ? `<g transform="translate(0,560) scale(1,-1)">${g}</g>` : g;
  return `<div class="rolo" id="${id}" data-layout-allow-overflow><svg width="${W}" height="560" viewBox="0 0 ${W} 560">${corpo}</svg></div>`;
}

// revelador: a emenda (--r) vai de -110 a H+480; o rolo acompanha e entra e sai inteiro, com o cabo
const ROLO = 1.5;

export const revelador = {
  dur: ROLO,
  mascara(P, dir) {
    const mask = dir === "desce" ? "to bottom" : "to top";
    return `#${P}-depois{-webkit-mask-image:linear-gradient(${mask},#000 calc(var(--r) - 18px),transparent calc(var(--r) + 18px));mask-image:linear-gradient(${mask},#000 calc(var(--r) - 18px),transparent calc(var(--r) + 18px));--r:-110px}`;
  },
  html(P, dir) {
    return rolo(`${P}-rolo`, dir);
  },
  js(P, dir, t) {
    // cilindro: centro em 465 (desce) ou 95 (sobe) dentro do .rolo
    const yIni = dir === "desce" ? -575 : H + 15;
    const yFim = dir === "desce" ? H + 15 : -575;
    return [
      `tl.fromTo(S("rolo"), { y: ${yIni}, x: 0 }, { y: ${yFim}, duration: ${ROLO}, ease: "power2.inOut" }, ${t});`,
      `tl.fromTo(S("rolo"), { x: -5 }, { x: 5, duration: ${(ROLO / 4).toFixed(3)}, ease: "sine.inOut", repeat: 3, yoyo: true, immediateRender: false }, ${t});`,
      `tl.fromTo(S("rolo-pelo"), { y: 0 }, { y: ${dir === "desce" ? -700 : 700}, duration: ${ROLO}, ease: "power2.inOut", modifiers: { y: (v) => (parseFloat(v) % 14) + "px" } }, ${t});`,
      `tl.fromTo(S("depois"), { "--r": "-110px" }, { "--r": "${H + 480}px", duration: ${ROLO}, ease: "power2.inOut" }, ${t});`,
    ];
  },
};

// extra "decor": a versão decorada sobe do chão (máscara em degradê subindo) com a fita "+ MÓVEIS"
export const extra = {
  camada: "decor",
  id: "dec",
  texto: "+ MÓVEIS",
  x: 380,
  y: 470,
  rot: 3,
  tempos(T, e) {
    T.decor = num(e.decor) ? e.decor : r2(T.saiNotas + 0.25);
    return r2(T.decor + 2.35);
  },
  html(P, img) {
    return `<div class="camada" id="${P}-decor" style="-webkit-mask-image:linear-gradient(to top,#000 calc(var(--d) - 220px),transparent var(--d));mask-image:linear-gradient(to top,#000 calc(var(--d) - 220px),transparent var(--d));--d:0px"><img src="assets/fotos/${img}" alt=""></div>`;
  },
  js({ T, etiqueta, bate }) {
    const out = [];
    if (etiqueta) out.push(bate("dec", etiqueta.rot, T.decor));
    out.push(`tl.fromTo(S("decor"), { "--d": "0px" }, { "--d": "${H + 260}px", duration: 1.4, ease: "power2.out" }, ${(T.decor + 0.15).toFixed(2)});`);
    return out;
  },
  sons(T, b) {
    return [{ arq: "whoosh-short", at: b + T.decor + 0.2, vol: 0.48 }];
  },
};
