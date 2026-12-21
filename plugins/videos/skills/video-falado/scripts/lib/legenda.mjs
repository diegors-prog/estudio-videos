// Legenda palavra por palavra + palavras grandes. Gera compositions/legenda.html e o host dela no index.html.
// Chamado pelo retime.mjs (não rode sozinho).
//
// Legenda: grupos de 1 a 3 palavras; um grupo fecha no fim da frase, em pontuação, numa pausa de 150 ms ou mais
// (só com tempos reais) ou ao chegar a 3 palavras. A palavra falada fica na cor de destaque e um pouco maior.
// Palavras grandes ("destaque" de uma frase): cada linha pula (mola) quando a fala dela começa, fica parada pelo menos
// 1,1 s e sai num corte; enquanto ela está na tela, a legenda dessas palavras não aparece (uma coisa de cada vez).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { norm } from "./tomadas.mjs";

const MAX_PALAVRAS = 3;
const PAUSA = 0.15;
const SEGURA_MIN = 1.1;
// topo da legenda por layout: na faixa livre entre a cena (0-1180) e a caixa do rosto (1290-1890); "full" embaixo
export const TOPO = { split: 1195, face: 1195, full: 1700, sobre: 1195 };
// palavras grandes: centro vertical, véu escuro por trás (só sobre cena) e tamanho máximo da letra
export const AREA = {
  rosto: { centro: 1110, veu: null, max: 124 },
  topo: { centro: 590, veu: [0, 1180], max: 168 },
  tela: { centro: 900, veu: [0, 1920], max: 132 },
};

// largura das palavras grandes: Inter 900 em maiúsculas, em "em" por letra (medida aproximada com folga de 6 %).
// O tamanho sai da linha mais larga para caber em LARGURA_KIN px, e o pulo (mola, até ~10 % maior) ainda cabe na tela.
// O espaço conta 0,26 em da fonte mais os 0,12 em do word-spacing da .kin-box.
const LARG = {
  A: 0.76, B: 0.72, C: 0.76, D: 0.77, E: 0.64, F: 0.62, G: 0.8, H: 0.79, I: 0.32, J: 0.6, K: 0.75, L: 0.6, M: 0.96,
  N: 0.79, O: 0.82, P: 0.7, Q: 0.82, R: 0.72, S: 0.7, T: 0.68, U: 0.78, V: 0.76, W: 1.08, X: 0.75, Y: 0.74, Z: 0.68,
  " ": 0.38, ".": 0.3, ",": 0.3, ":": 0.3, ";": 0.3, "!": 0.34, "?": 0.62, "-": 0.44, "+": 0.64, "%": 0.9, "/": 0.42,
  "&": 0.78, "$": 0.7, "'": 0.28, '"': 0.5, "(": 0.4, ")": 0.4,
};
export const LARGURA_KIN = 880;
export function larguraEm(texto, pilula = false) {
  const letras = [...String(texto).toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")];
  const soma = letras.reduce((s, c) => s + (LARG[c] ?? (/[0-9]/.test(c) ? 0.68 : 0.8)), 0);
  // letter-spacing -0.02em em cada letra; pílula: 0,24 em de cada lado
  return soma * 1.06 - 0.02 * letras.length + (pilula ? 0.48 : 0);
}
export function tamanhoKin(linhas, max) {
  const em = Math.max(...linhas.map((l) => larguraEm(l.texto, l.pilula)));
  return Math.max(56, Math.min(max, Math.floor(LARGURA_KIN / em)));
}

const r3 = (n) => Math.round(n * 1000) / 1000;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// cores do tema do projeto (assets/theme.css), para a animação (o GSAP precisa do valor, não da variável)
export function coresDoTema(projeto) {
  const padrao = { "--gold": "#f3b53f", "--gold-ink": "#1b1208", "--ink": "#f5ede2", "--leg-apagada": "#a3968a", "--leg-fundo": "rgba(19, 14, 10, 0.82)", "--veu": "rgba(14, 10, 7, 0.74)" };
  const arq = join(projeto, "assets", "theme.css");
  if (!existsSync(arq)) return padrao;
  const css = readFileSync(arq, "utf8");
  const out = { ...padrao };
  for (const k of Object.keys(padrao)) {
    const m = css.match(new RegExp(`${k}\\s*:\\s*([^;]+);`));
    if (m) out[k] = m[1].trim();
  }
  return out;
}

// palavras: [{ text, start, end, frase }] no tempo do vídeo; itens: trechos de timing.json no tempo
export function montarLegenda({ frases, lt, itens }) {
  const palavras = lt.palavras.map((w) => ({ ...w }));
  const reais = lt.fonte === "reais";
  const topoEm = (seg) => {
    const it = itens.find((i) => seg >= i.ini && seg < i.fim) || itens[itens.length - 1];
    return Number.isFinite(Number(it.legenda)) ? Number(it.legenda) : TOPO[it.layout];
  };

  // palavras grandes
  const kin = [];
  frases.forEach((f, fi) => {
    if (!f.destaque) return;
    const ws = palavras.filter((p) => p.frase === fi);
    let k = 0;
    const linhas = (f.destaque.linhas || []).map((l) => {
      const alvo = String(l.fala || "").split(/\s+/).map(norm).filter(Boolean);
      let achou = -1;
      for (let i = k; alvo.length && i + alvo.length <= ws.length; i++) {
        if (alvo.every((a, j) => norm(ws[i + j].text) === a)) {
          achou = i;
          break;
        }
      }
      if (achou < 0) throw new Error(`frase ${fi + 1}: a "fala" "${l.fala}" do destaque não aparece (em ordem) em "${f.texto}".`);
      k = achou + alvo.length;
      return { texto: String(l.texto || l.fala), pilula: !!l.pilula, ini: ws[achou].start, fim: ws[k - 1].end };
    });
    if (!linhas.length) throw new Error(`frase ${fi + 1}: destaque sem linhas.`);
    const area = AREA[f.destaque.area];
    if (!area) throw new Error(`frase ${fi + 1}: area "${f.destaque.area}" não existe (rosto, topo ou tela).`);
    // fica até a fala acabar, e pelo menos 1,1 s depois do último pulo (pode entrar um pouco na frase seguinte)
    const ultimoPulo = Math.max(...linhas.map((l) => l.ini));
    const fim = Math.min(lt.total, Math.max(linhas[linhas.length - 1].fim, ultimoPulo + SEGURA_MIN));
    // tamanho da letra pela linha mais larga (largura de cada letra da Inter 900 em maiúsculas)
    const tam = tamanhoKin(linhas, area.max);
    kin.push({ frase: fi, area: f.destaque.area, ini: linhas[0].ini, fim: r3(fim), linhas, tam });
  });
  // duas palavras grandes seguidas: a primeira sai quando a segunda entra
  for (let i = 0; i + 1 < kin.length; i++) kin[i].fim = Math.min(kin[i].fim, kin[i + 1].ini);
  palavras.forEach((w) => {
    w.oculta = kin.some((k) => w.start >= k.ini - 0.001 && w.start < k.fim);
  });

  // grupos da legenda
  const visiveis = palavras.filter((w) => !w.oculta);
  const grupos = [];
  let g = null;
  visiveis.forEach((w, i) => {
    if (!g) g = { ws: [] };
    g.ws.push(w);
    const prox = visiveis[i + 1];
    const iGlobal = palavras.indexOf(w);
    const fecha =
      g.ws.length >= MAX_PALAVRAS ||
      /[.,:;?!…]["”']?$/.test(w.text) ||
      !prox ||
      prox.frase !== w.frase ||
      palavras[iGlobal + 1] !== prox ||
      (reais && prox.start - w.end >= PAUSA);
    if (fecha) {
      grupos.push(g);
      g = null;
    }
  });
  grupos.forEach((gr, i) => {
    const prox = grupos[i + 1];
    const ultima = gr.ws[gr.ws.length - 1];
    gr.ini = gr.ws[0].start;
    gr.fim =
      prox && prox.ws[0].frase === ultima.frase && palavras[palavras.indexOf(ultima) + 1] === prox.ws[0] && prox.ws[0].start - ultima.end < PAUSA
        ? prox.ws[0].start
        : ultima.end;
    gr.topo = topoEm(gr.ini);
  });
  return { palavras, grupos, kin };
}

export function escreverLegenda(projeto, { frases, lt, itens }) {
  const { palavras, grupos, kin } = montarLegenda({ frases, lt, itens });
  const cor = coresDoTema(projeto);
  const htmlLeg = grupos
    .map(
      (gr, i) =>
        `    <div id="cg${i}" class="cap-g" style="top: ${gr.topo}px"><span id="cg${i}p" class="cap-pill">` +
        gr.ws.map((w, j) => `<span id="cg${i}w${j}" class="cap-w">${esc(w.text)}</span>`).join(" ") +
        `</span></div>`,
    )
    .join("\n");
  const htmlKin = kin
    .map((k, i) => {
      const a = AREA[k.area];
      const veu = a.veu ? `<div id="k${i}v" class="kin-veu" style="top: ${a.veu[0]}px; height: ${a.veu[1] - a.veu[0]}px"></div>` : "";
      const lns = k.linhas
        .map((l, j) =>
          l.pilula
            ? `<div class="kin-ln"><span id="k${i}l${j}" class="kin-pill">${esc(l.texto)}</span></div>`
            : `<div class="kin-ln">` + l.texto.split(/\s+/).map((w, m) => `<span id="k${i}l${j}w${m}" class="kin-w">${esc(w)}</span>`).join(" ") + `</div>`,
        )
        .join("");
      return (
        `    <div id="k${i}" class="kin" data-layout-allow-caption-zone data-layout-allow-overlap>${veu}` +
        `<div class="kin-box" style="top: ${a.centro - 400}px; font-size: ${k.tam}px">${lns}</div></div>`
      );
    })
    .join("\n");
  const dadosLeg = JSON.stringify(grupos.map((gr) => [r3(gr.ini), r3(gr.fim), gr.ws.map((w) => [r3(w.start), r3(w.end)])]));
  const dadosKin = JSON.stringify(kin.map((k) => [r3(k.ini), r3(k.fim), AREA[k.area].veu ? 1 : 0, k.linhas.map((l) => [r3(l.ini), l.pilula ? 1 : 0, l.texto.split(/\s+/).length])]));

  const comp = `<template>
  <!-- Legenda e palavras grandes, geradas pelo retime.mjs (skill video-falado) a partir de captions/frases.json,
       timing.json e dos tempos ${lt.fonte === "reais" ? "reais (captions/palavras.json)" : "estimados"}. Não edite à mão: rode o retime. -->
  <link rel="stylesheet" href="assets/theme.css" />
  <style>
    #root {
      position: absolute;
      inset: 0;
      overflow: visible;
      pointer-events: none;
    }
    .cap-g {
      position: absolute;
      left: 0;
      width: 1080px;
      text-align: center;
      white-space: nowrap;
      overflow: visible;
      visibility: hidden;
      opacity: 0;
    }
    .cap-pill {
      display: inline-block;
      padding: 6px 24px 10px;
      border-radius: 18px;
      background: var(--leg-fundo);
      font-family: "Inter", sans-serif;
      font-weight: 900;
      font-size: 56px;
      line-height: 64px;
      letter-spacing: -0.01em;
      word-spacing: 0.12em;
    }
    .cap-w {
      display: inline-block;
      color: var(--leg-apagada);
    }
    .kin {
      position: absolute;
      left: 0;
      top: 0;
      width: 1080px;
      height: 1920px;
      visibility: hidden;
    }
    .kin-veu {
      position: absolute;
      left: 0;
      width: 1080px;
      background: var(--veu);
      opacity: 0;
    }
    .kin-box {
      position: absolute;
      left: 0;
      width: 1080px;
      height: 800px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.08em;
      font-family: "Inter", sans-serif;
      font-weight: 900;
      line-height: 1.08;
      letter-spacing: -0.02em;
      word-spacing: 0.12em; /* sem isto, "1 AGENTE" cola em Inter 900 (o 1 e o espaço são estreitos) */
      text-transform: uppercase;
      text-align: center;
      color: var(--ink);
    }
    .kin-ln {
      white-space: nowrap;
    }
    .kin-w {
      display: inline-block;
      text-shadow: 0 10px 40px rgba(0, 0, 0, 0.55);
    }
    .kin-pill {
      display: inline-block;
      padding: 0.02em 0.24em 0.08em;
      border-radius: 0.2em;
      background: var(--gold);
      color: var(--gold-ink);
      box-shadow: 0 30px 60px -16px rgba(0, 0, 0, 0.6);
    }
  </style>
  <div id="root" data-composition-id="legenda" data-width="1080" data-height="1920">
${htmlLeg}
${htmlKin}
  </div>
  <script>
    (function () {
      // legenda: [início, fim, [[início, fim] de cada palavra]] por grupo, em segundos do vídeo
      const G = ${dadosLeg};
      // palavras grandes: [início, fim, tem véu, [[pulo, é pílula, nº de palavras] por linha]]
      const K = ${dadosKin};
      const ACESA = ${JSON.stringify(cor["--gold"])};
      const APAGADA = ${JSON.stringify(cor["--leg-apagada"])};
      const tl = gsap.timeline({ paused: true });
      G.forEach(function (g, i) {
        const el = "#cg" + i;
        tl.set(el, { visibility: "visible", opacity: 1 }, g[0]);
        tl.fromTo("#cg" + i + "p", { scale: 0.86 }, { scale: 1, duration: 0.18, ease: "back.out(2.4)" }, g[0]);
        g[2].forEach(function (w, j) {
          const p = "#cg" + i + "w" + j;
          tl.set(p, { color: ACESA }, w[0]);
          tl.fromTo(p, { scale: 1 }, { scale: 1.08, duration: 0.1, ease: "power2.out" }, w[0]);
          if (j < g[2].length - 1) {
            tl.set(p, { color: APAGADA }, w[1]);
            tl.to(p, { scale: 1, duration: 0.1, ease: "power2.out" }, w[1]);
          }
        });
        tl.set(el, { opacity: 0, visibility: "hidden" }, g[1]);
      });
      K.forEach(function (k, i) {
        const el = "#k" + i;
        tl.set(el, { visibility: "visible" }, k[0]);
        if (k[2]) tl.fromTo(el + "v", { opacity: 0 }, { opacity: 1, duration: 0.12, ease: "power1.out" }, k[0]);
        k[3].forEach(function (l, j) {
          if (l[1]) {
            const p = el + "l" + j;
            tl.fromTo(p, { scale: 0.4 }, { scale: 1, duration: 0.5, ease: "back.out(1.6)" }, l[0]);
            tl.fromTo(p, { opacity: 0 }, { opacity: 1, duration: 0.12, ease: "power1.out" }, l[0]);
          } else {
            const ws = [];
            for (let m = 0; m < l[2]; m++) ws.push(el + "l" + j + "w" + m);
            tl.fromTo(ws, { scale: 0.55, y: 30 }, { scale: 1, y: 0, duration: 0.45, ease: "back.out(1.7)", stagger: 0.08 }, l[0]);
            tl.fromTo(ws, { opacity: 0 }, { opacity: 1, duration: 0.12, ease: "power1.out", stagger: 0.08 }, l[0]);
          }
        });
        tl.set(el, { visibility: "hidden" }, k[1]);
      });
      window.__timelines["legenda"] = tl;
    })();
  </script>
</template>
`;
  writeFileSync(join(projeto, "compositions", "legenda.html"), comp);
  return {
    palavras: palavras.length,
    grupos: grupos.length,
    destaques: kin.map((k) => ({ frase: k.frase + 1, ini: r3(k.ini), fim: r3(k.fim), pulos: k.linhas.map((l) => r3(l.ini)) })),
  };
}
