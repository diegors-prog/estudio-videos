#!/usr/bin/env node
// Composição: devolve a foto real onde a obra não mexe. O gerador de imagem redesenha a foto inteira, inclusive o céu,
// a parede e o chão que não deviam mudar, e inventa textura ali (a cara de desenho). Este script deixa a imagem da IA
// só na área da obra; o resto volta a ser a foto, pixel por pixel.
//   1. alinha a imagem da IA à base: escala, giro e deslocamento pequenos e, quando sobra mais de 1,5 px (e há pelo
//      menos 5 blocos batendo), um campo de deslocamento local medido em blocos, em até 3 passadas;
//   2. confere o alinhamento numa grade de 8 x 12 blocos (com campo local, também numa grade deslocada, entre os
//      blocos, onde o campo foi interpolado; com menos de 5 blocos batendo ali, o campo não tem como ser conferido e
//      fica o alinhamento global). Com menos de 10 blocos batendo com a foto ou sobra (p90) acima de 3 px, as âncoras
//      não seguraram: não grava o composto, sai com código 2 e manda gerar de novo. De 1,5 a 3 px, compõe e avisa para
//      olhar as arestas retas;
//   3. máscara do que mudou: diferença de cor (ΔE em Lab, com desfoque) ou de estrutura (bordas na escala dos objetos),
//      limpa, fechada, dilatada e com borda suave. Os retângulos de foto.composicao mandam nela: limitar (só ali a IA
//      pode mudar), excluir (sempre a foto) e incluir (sempre a IA). A mudança que atravessa a borda de um limitar ou
//      excluir é cortada ali em linha reta: dá aviso, com o trecho em amarelo na folha (a zona se ajusta depois de ver a
//      imagem da IA, que põe as coisas onde quer);
//   4. dentro da máscara, leva a cor da IA à da foto (medida num anel em volta, mais um ajuste local suave) e devolve o
//      grão só quando a foto tem mais ruído que a IA;
//   5. compõe: dentro da máscara a IA, fora dela o pixel da foto.
// Camadas: depois (base = a preparada) e decor (base = o depois em uso, o composto quando houver). A noite muda a luz da
// foto inteira e não se compõe; a obra pronta (depois_original) já é foto real. Base mais nova que a imagem da IA dá
// aviso: a IA saiu de uma base antiga, e o que mudou nela entra na área da IA.
// Nunca mexe na imagem da IA (geradas/<foto>-<camada>.png). Grava:
//   geradas/<foto>-<camada>-composto.png              o composto, que passa a ser a imagem em uso (arquivoFinal)
//   conferencia/composicao-<foto>-<camada>.jpg        antes | IA alinhada | composto | área da IA, com o corte na borda
//                                                     das zonas em amarelo (na recusa, antes | IA alinhada com os blocos
//                                                     que bateram em verde)
//   conferencia/composicao-<foto>-<camada>-borda.jpg  recorte 1:1 da pior emenda: antes | IA | composto | contorno
//   conferencia/composicao.json                       status, medidas, parâmetros, a imagem da IA e a base usadas (data e
//                                                     bytes) e, na recusa, de onde saiu o composto que ficou (composto_de)
// e imprime um JSON de resumo. Código de saída: 0 composto, 2 recusado (gere de novo), 1 erro.
// Ajustes valem só nesta rodada; para ficar, grave em foto.composicao do projeto.json (mesmos nomes):
//   --limitar x,y,l,a [x,y,l,a ...]   --excluir ...   --incluir ...   retângulos em px da preparada (1024x1536)
//   --local auto|sim|nao   --estrutura 8 (0 desliga)   --limiar 10   --dilatar 8   --suavizar 4
//   --cor local|anel|nenhuma   --grao auto|0|<desvio>
//   --mesmo-assim   grava o composto mesmo recusado: só com limitar ou excluir marcando o que dá para salvar (sem eles,
//                   é erro), e olhando a folha inteira
// Uma imagem por vez: uns 30 s e 400 MB de memória. Só biblioteca padrão do Node (>= 22.19) e FFmpeg.
// Uso: node compor.mjs <projeto> <foto> [--camada depois|decor] [ajustes]
import { existsSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  FH, FW, acharFoto, arquivo, arquivoFinal, avisoCompostoVelho, camadas, carregarProjeto, compostoDe, conferirComposicao,
  depoisReal, garantirPasta, lerJson, pastas,
} from "./lib/projeto.mjs";
import { aviso, executar, formatarJson, lerArgs, num, rel } from "./lib/cli.mjs";
import { ehDoisTres, gravarRgb, lerRgb } from "./lib/imagem.mjs";

const USO =
  "Uso: node compor.mjs <projeto> <foto> [--camada depois|decor] [--limitar x,y,l,a ...] [--excluir x,y,l,a ...] " +
  "[--incluir x,y,l,a ...] [--local auto|sim|nao] [--estrutura N] [--limiar N] [--dilatar N] [--suavizar N] " +
  "[--cor local|anel|nenhuma] [--grao auto|N] [--mesmo-assim]";

// padrões de foto.composicao: os que funcionaram nos testes com fotos de celular de dia
const PADRAO = { usar: true, limitar: [], excluir: [], incluir: [], local: "auto", estrutura: 8, limiar: 10, dilatar: 8, suavizar: 4, cor: "local", grao: "auto" };
// fixos do método
const DESFOQUE = 3; // σ (px) do desfoque antes da diferença de cor
const AREA_MIN = 300; // manchas menores que isto (px) saem da máscara
const FECHAR = 6; // raio (px) do fechamento que junta pedaços vizinhos
const BURACO_MAX = 0.01; // buracos menores que esta fração da imagem são preenchidos
const ANEL = [3, 40]; // faixa (px) em volta da máscara onde a cor da foto é medida
const GRAO_SIGMA = 0.6; // correlação espacial do grão (σ px)
const LADO_BORDA = 320; // recorte 1:1 da pior emenda
// conferência do alinhamento: grade de 8 x 12 blocos; sobra = deslocamento que resta nos blocos que batem
const COLUNAS = 8, LINHAS = 12;
const BLOCOS_MIN = 10, SOBRA_BOA = 1.5, SOBRA_MAX = 3, LOCAL_MIN = 5;
const AREA_AVISO = 0.5, EMENDA_AVISO = 6;
// corte na borda das zonas: trecho de borda (px) em que a mudança da IA atravessa a borda de um retângulo sem interrupção,
// com diferença média (ΔE) de pelo menos CORTE_DE do lado que voltou a ser foto. Calibrado nos testes do projeto-piloto:
// objeto novo cortado (palmeira, cadeira, deck, placa) deu de 9 a 45, quase sempre acima de 20; grama, cerca ou parede só
// repintadas, de 5 a 18; abaixo de 8 o corte quase não se vê, e trechos curtos eram quase todos repintura
const CORTE_MIN = 24, CORTE_DE = 8, CORTE_FALHA = 3, CORTE_DENTRO = 3;
const FUNDO = [29, 27, 25]; // o mesmo fundo das outras folhas (0x1d1b19)

const r2 = (x) => (x === null || x === undefined ? null : Math.round(x * 100) / 100);
const r3 = (x) => Math.round(x * 1000) / 1000;

// ------------------------------------------------------------------ imagem planar (Float32, um vetor por canal)
const novaImg = (w, h) => ({ w, h, c: [new Float32Array(w * h), new Float32Array(w * h), new Float32Array(w * h)] });
const copiaImg = (im) => ({ w: im.w, h: im.h, c: im.c.map((x) => x.slice()) });
function deBytes({ w, h, dados }) {
  const n = w * h, im = novaImg(w, h), [R, G, B] = im.c;
  for (let i = 0, j = 0; i < n; i++, j += 3) {
    R[i] = dados[j];
    G[i] = dados[j + 1];
    B[i] = dados[j + 2];
  }
  return im;
}
function paraBytes(im) {
  const n = im.w * im.h, o = Buffer.alloc(n * 3), [R, G, B] = im.c;
  const b8 = (v) => (v <= 0 ? 0 : v >= 255 ? 255 : (v + 0.5) | 0);
  for (let i = 0, j = 0; i < n; i++, j += 3) {
    o[j] = b8(R[i]);
    o[j + 1] = b8(G[i]);
    o[j + 2] = b8(B[i]);
  }
  return o;
}
function cinza(im) {
  const n = im.w * im.h, g = new Float32Array(n), [R, G, B] = im.c;
  for (let i = 0; i < n; i++) g[i] = 0.299 * R[i] + 0.587 * G[i] + 0.114 * B[i];
  return g;
}

// ------------------------------------------------------------------ desfoque gaussiano (3 caixas para σ >= 2)
function caixasGauss(sigma, n) {
  const ideal = Math.sqrt((12 * sigma * sigma) / n + 1);
  let wl = Math.floor(ideal);
  if (wl % 2 === 0) wl--;
  const wu = wl + 2;
  const m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
  const s = [];
  for (let i = 0; i < n; i++) s.push(i < m ? wl : wu);
  return s;
}
function caixaH(src, dst, w, h, r) {
  const inv = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += src[row + (k < 0 ? 0 : k >= w ? w - 1 : k)];
    for (let x = 0; x < w; x++) {
      dst[row + x] = acc * inv;
      const ad = x + r + 1, sb = x - r;
      acc += src[row + (ad >= w ? w - 1 : ad)] - src[row + (sb < 0 ? 0 : sb)];
    }
  }
}
function caixaV(src, dst, w, h, r) {
  const inv = 1 / (2 * r + 1), acc = new Float64Array(w);
  for (let k = -r; k <= r; k++) {
    const row = (k < 0 ? 0 : k >= h ? h - 1 : k) * w;
    for (let x = 0; x < w; x++) acc[x] += src[row + x];
  }
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) dst[row + x] = acc[x] * inv;
    const ad = (y + r + 1 >= h ? h - 1 : y + r + 1) * w, sb = (y - r < 0 ? 0 : y - r) * w;
    for (let x = 0; x < w; x++) acc[x] += src[ad + x] - src[sb + x];
  }
}
function desfocar(src, w, h, sigma) {
  const out = new Float32Array(w * h);
  if (!(sigma > 0)) {
    out.set(src);
    return out;
  }
  const tmp = new Float32Array(w * h);
  if (sigma < 2) {
    const r = Math.max(1, Math.ceil(3 * sigma)), k = new Float32Array(2 * r + 1);
    let s = 0;
    for (let i = -r; i <= r; i++) {
      k[i + r] = Math.exp((-i * i) / (2 * sigma * sigma));
      s += k[i + r];
    }
    for (let i = 0; i < k.length; i++) k[i] /= s;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let i = -r; i <= r; i++) {
          let xx = x + i;
          xx = xx < 0 ? 0 : xx >= w ? w - 1 : xx;
          acc += k[i + r] * src[row + xx];
        }
        tmp[row + x] = acc;
      }
    }
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let i = -r; i <= r; i++) {
        let yy = y + i;
        yy = yy < 0 ? 0 : yy >= h ? h - 1 : yy;
        const rr = yy * w, kk = k[i + r];
        for (let x = 0; x < w; x++) out[row + x] += kk * tmp[rr + x];
      }
    }
    return out;
  }
  let cur = src;
  for (const s of caixasGauss(sigma, 3)) {
    const r = (s - 1) >> 1;
    caixaH(cur, tmp, w, h, r);
    caixaV(tmp, out, w, h, r);
    cur = out;
  }
  return out;
}
const desfocarImg = (im, s) => ({ w: im.w, h: im.h, c: im.c.map((ch) => desfocar(ch, im.w, im.h, s)) });
function meia(src, w, h) {
  const w2 = w >> 1, h2 = h >> 1, o = new Float32Array(w2 * h2);
  for (let y = 0; y < h2; y++) {
    for (let x = 0; x < w2; x++) {
      const i = 2 * y * w + 2 * x;
      o[y * w2 + x] = 0.25 * (src[i] + src[i + 1] + src[i + w] + src[i + w + 1]);
    }
  }
  return { d: o, w: w2, h: h2 };
}
function dog(g, w, h, s1, s2) {
  const a = desfocar(g, w, h, s1), b = desfocar(g, w, h, s2);
  for (let i = 0; i < a.length; i++) a[i] -= b[i];
  return a;
}
function percentil(arr, p, passo = 1) {
  // vetor tipado: sort() numérico nativo, bem mais rápido que o de Array com comparador (os valores são os mesmos)
  const v = new Float64Array(Math.ceil(arr.length / passo));
  for (let i = 0, k = 0; i < arr.length; i += passo, k++) v[k] = arr[i];
  v.sort();
  return v.length ? v[Math.min(v.length - 1, Math.floor(p * v.length))] : 0;
}
function absArr(a) {
  const o = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) o[i] = Math.abs(a[i]);
  return o;
}
const percentis = (arr) => ({ p50: r2(percentil(arr, 0.5, 5)), p75: r2(percentil(arr, 0.75, 5)), p90: r2(percentil(arr, 0.9, 5)), p98: r2(percentil(arr, 0.98, 5)) });

// ------------------------------------------------------------------ cor: sRGB <-> Lab (D65)
const lin = (v) => {
  v /= 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};
const LUT = new Float32Array(4097);
for (let i = 0; i <= 4096; i++) LUT[i] = lin((i * 255) / 4096);
const linF = (v) => {
  if (v <= 0) return 0;
  if (v >= 255) return 1;
  const t = (v * 4096) / 255, i = t | 0, f = t - i;
  return LUT[i] * (1 - f) + LUT[i + 1] * f;
};
const fLab = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
function rgbLab(im) {
  const n = im.w * im.h, L = new Float32Array(n), A = new Float32Array(n), Bb = new Float32Array(n), [R, G, B] = im.c;
  for (let i = 0; i < n; i++) {
    const r = linF(R[i]), g = linF(G[i]), b = linF(B[i]);
    const X = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
    const Y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
    const Z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
    const fx = fLab(X), fy = fLab(Y), fz = fLab(Z);
    L[i] = 116 * fy - 16;
    A[i] = 500 * (fx - fy);
    Bb[i] = 200 * (fy - fz);
  }
  return { w: im.w, h: im.h, c: [L, A, Bb] };
}
const fInv = (f) => {
  const f3 = f * f * f;
  return f3 > 0.008856 ? f3 : (f - 16 / 116) / 7.787;
};
const gam = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v < 0 ? 0 : v, 1 / 2.4) - 0.055) * 255;
function labRgb(lab) {
  const n = lab.w * lab.h, o = novaImg(lab.w, lab.h), [L, A, Bb] = lab.c, [R, G, B] = o.c;
  for (let i = 0; i < n; i++) {
    const fy = (L[i] + 16) / 116, fx = fy + A[i] / 500, fz = fy - Bb[i] / 200;
    const X = fInv(fx) * 0.95047, Y = fInv(fy), Z = fInv(fz) * 1.08883;
    R[i] = gam(3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z);
    G[i] = gam(-0.969266 * X + 1.8760108 * Y + 0.041556 * Z);
    B[i] = gam(0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z);
  }
  return o;
}
function deltaE(la, lb, i) {
  const dl = la.c[0][i] - lb.c[0][i], da = la.c[1][i] - lb.c[1][i], db = la.c[2][i] - lb.c[2][i];
  return Math.sqrt(dl * dl + da * da + db * db);
}

// ------------------------------------------------------------------ morfologia (distância euclidiana exata)
function dt1(f, n, d, v, z) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}
// distância² até o pixel ligado mais próximo
function dist2(bin, w, h) {
  const INF = 1e20, out = new Float32Array(w * h), m = Math.max(w, h);
  const f = new Float64Array(m), d = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = bin[y * w + x] ? 0 : INF;
    dt1(f, h, d, v, z);
    for (let y = 0; y < h; y++) out[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) f[x] = out[row + x];
    dt1(f, w, d, v, z);
    for (let x = 0; x < w; x++) out[row + x] = d[x];
  }
  return out;
}
function dilatar(bin, w, h, r) {
  if (r <= 0) return bin.slice();
  const d = dist2(bin, w, h), o = new Uint8Array(w * h);
  for (let i = 0; i < o.length; i++) o[i] = d[i] <= r * r ? 1 : 0;
  return o;
}
function erodir(bin, w, h, r) {
  if (r <= 0) return bin.slice();
  const inv = new Uint8Array(w * h);
  for (let i = 0; i < inv.length; i++) inv[i] = bin[i] ? 0 : 1;
  const d = dist2(inv, w, h), o = new Uint8Array(w * h);
  for (let i = 0; i < o.length; i++) o[i] = d[i] > r * r ? 1 : 0;
  return o;
}
// componentes ligados (4-vizinhos) com valor `val`: rótulo por pixel, tamanho e se toca a borda da imagem
function componentes(bin, w, h, val) {
  const n = w * h, lab = new Int32Array(n).fill(-1), pilha = new Int32Array(n), tam = [], borda = [];
  for (let i = 0; i < n; i++) {
    if (bin[i] !== val || lab[i] >= 0) continue;
    const id = tam.length;
    let sp = 0, cnt = 0, tb = false;
    pilha[sp++] = i;
    lab[i] = id;
    while (sp > 0) {
      const j = pilha[--sp];
      cnt++;
      const x = j % w, y = (j - x) / w;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) tb = true;
      if (x > 0 && bin[j - 1] === val && lab[j - 1] < 0) { lab[j - 1] = id; pilha[sp++] = j - 1; }
      if (x < w - 1 && bin[j + 1] === val && lab[j + 1] < 0) { lab[j + 1] = id; pilha[sp++] = j + 1; }
      if (y > 0 && bin[j - w] === val && lab[j - w] < 0) { lab[j - w] = id; pilha[sp++] = j - w; }
      if (y < h - 1 && bin[j + w] === val && lab[j + w] < 0) { lab[j + w] = id; pilha[sp++] = j + w; }
    }
    tam.push(cnt);
    borda.push(tb);
  }
  return { lab, tam, borda };
}
function preencherRets(bin, w, h, rets, val) {
  for (const [x, y, rw, rh] of rets) {
    const x0 = Math.max(0, Math.floor(x)), x1 = Math.min(w, Math.ceil(x + rw));
    const y0 = Math.max(0, Math.floor(y)), y1 = Math.min(h, Math.ceil(y + rh));
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) bin[yy * w + xx] = val;
  }
}

// ------------------------------------------------------------------ push-pull: preenche os buracos de um campo, suave
function pushPull(vals, peso, w, h) {
  const niveis = [{ w, h, p: vals.map((v) => { const o = new Float32Array(w * h); for (let i = 0; i < o.length; i++) o[i] = v[i] * peso[i]; return o; }), q: peso.slice() }];
  while (niveis[niveis.length - 1].w > 2 && niveis[niveis.length - 1].h > 2) {
    const a = niveis[niveis.length - 1], w2 = Math.ceil(a.w / 2), h2 = Math.ceil(a.h / 2);
    const q = new Float32Array(w2 * h2), p = vals.map(() => new Float32Array(w2 * h2));
    for (let y = 0; y < a.h; y++) {
      for (let x = 0; x < a.w; x++) {
        const i = y * a.w + x, j = (y >> 1) * w2 + (x >> 1);
        q[j] += a.q[i];
        for (let c = 0; c < p.length; c++) p[c][j] += a.p[c][i];
      }
    }
    for (let j = 0; j < q.length; j++) {
      if (q[j] > 1) {
        for (let c = 0; c < p.length; c++) p[c][j] /= q[j];
        q[j] = 1;
      }
    }
    niveis.push({ w: w2, h: h2, p, q });
  }
  for (let l = niveis.length - 2; l >= 0; l--) {
    const a = niveis[l], b = niveis[l + 1];
    for (let y = 0; y < a.h; y++) {
      for (let x = 0; x < a.w; x++) {
        // bilinear do nível grosso (centros)
        const u = Math.min(b.w - 1, Math.max(0, (x + 0.5) / 2 - 0.5)), v = Math.min(b.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5));
        const x0 = Math.min(b.w - 2 < 0 ? 0 : b.w - 2, u | 0), y0 = Math.min(b.h - 2 < 0 ? 0 : b.h - 2, v | 0);
        const fx = Math.min(1, u - x0), fy = Math.min(1, v - y0);
        const x1 = Math.min(b.w - 1, x0 + 1), y1 = Math.min(b.h - 1, y0 + 1);
        const i00 = y0 * b.w + x0, i01 = y0 * b.w + x1, i10 = y1 * b.w + x0, i11 = y1 * b.w + x1;
        const w00 = (1 - fx) * (1 - fy), w01 = fx * (1 - fy), w10 = (1 - fx) * fy, w11 = fx * fy;
        const qb = b.q[i00] * w00 + b.q[i01] * w01 + b.q[i10] * w10 + b.q[i11] * w11;
        const i = y * a.w + x, falta = 1 - a.q[i];
        if (falta <= 0) continue;
        for (let c = 0; c < a.p.length; c++) {
          const pb = b.p[c][i00] * w00 + b.p[c][i01] * w01 + b.p[c][i10] * w10 + b.p[c][i11] * w11;
          a.p[c][i] += falta * pb;
        }
        a.q[i] += falta * qb;
      }
    }
  }
  const n0 = niveis[0];
  return n0.p.map((p) => { const o = new Float32Array(w * h); for (let i = 0; i < o.length; i++) o[i] = n0.q[i] > 1e-6 ? p[i] / n0.q[i] : 0; return o; });
}

// ------------------------------------------------------------------ ruído com semente (grão reprodutível)
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gaussiano(n, seed) {
  const r = rng(seed), o = new Float32Array(n);
  for (let i = 0; i < n; i += 2) {
    const u = Math.max(1e-12, r()), v = r(), m = Math.sqrt(-2 * Math.log(u));
    o[i] = m * Math.cos(2 * Math.PI * v);
    if (i + 1 < n) o[i + 1] = m * Math.sin(2 * Math.PI * v);
  }
  return o;
}

// ================================================================== 1. alinhamento
// transformação dos px da base (A) no nível de pirâmide de fator f para os px da IA (B) no mesmo nível
function matriz(p, A, B, f) {
  const sx = (p.kx * B.w) / A.w, sy = (p.ky * B.h) / A.h, c = Math.cos(p.rot), s = Math.sin(p.rot);
  const a = sx * c, b = -sx * s, d = sy * s, e = sy * c;
  const c0 = p.tx + B.w / 2, f0 = p.ty + B.h / 2;
  const X0 = 0.5 * f - A.w / 2, Y0 = 0.5 * f - A.h / 2;
  return { a, b, d, e, U0: (a * X0 + b * Y0 + c0) / f - 0.5, V0: (d * X0 + e * Y0 + f0) / f - 0.5 };
}
// diferença média (L1 truncado) entre os passa-banda da base e da IA transformada
function custo(FA, FB, M, passo, cT) {
  const { a, b, d, e, U0, V0 } = M, wA = FA.w, hA = FA.h, wB = FB.w, hB = FB.h, fa = FA.d, fb = FB.d;
  let soma = 0, n = 0;
  for (let y = 0; y < hA; y += passo) {
    for (let x = 0; x < wA; x += passo) {
      const u = a * x + b * y + U0, v = d * x + e * y + V0;
      let dd = cT;
      if (u >= 0 && v >= 0 && u <= wB - 1 && v <= hB - 1) {
        let x0 = u | 0, y0 = v | 0;
        if (x0 > wB - 2) x0 = wB - 2;
        if (y0 > hB - 2) y0 = hB - 2;
        const fx = u - x0, fy = v - y0, i = y0 * wB + x0;
        const val = (fb[i] * (1 - fx) + fb[i + 1] * fx) * (1 - fy) + (fb[i + wB] * (1 - fx) + fb[i + wB + 1] * fx) * fy;
        dd = Math.abs(fa[y * wA + x] - val);
        if (dd > cT) dd = cT;
      }
      soma += dd;
      n++;
    }
  }
  return soma / n;
}
// busca de padrão: anda em cada parâmetro enquanto melhora; sem melhora, divide o passo
function refinar(p, avaliar, passos, minimos, maxIt = 400) {
  let melhor = avaliar(p);
  const st = { ...passos }, chaves = Object.keys(passos);
  for (let it = 0; it < maxIt; it++) {
    let melhorou = false;
    for (const k of chaves) {
      for (const sg of [1, -1]) {
        const q = { ...p, [k]: p[k] + sg * st[k] }, c = avaliar(q);
        if (c < melhor - 1e-7) {
          melhor = c;
          p = q;
          melhorou = true;
        }
      }
    }
    if (!melhorou) {
      let fim = true;
      for (const k of chaves) {
        if (st[k] > minimos[k] * 1.0001) {
          st[k] /= 2;
          fim = false;
        }
      }
      if (fim) break;
    }
  }
  return { p, c: melhor };
}
// pirâmide de 5 níveis em passa-banda (DoG); busca grossa em 1/16 (escala 0,92 a 1,08, deslocamento até 96 px) e
// refino até 1/8 px em escala x, escala y, giro e deslocamento
function alinhar(A, B) {
  const NIV = 4, pA = [{ d: cinza(A), w: A.w, h: A.h }], pB = [{ d: cinza(B), w: B.w, h: B.h }];
  for (let l = 1; l <= NIV; l++) {
    pA.push(meia(pA[l - 1].d, pA[l - 1].w, pA[l - 1].h));
    pB.push(meia(pB[l - 1].d, pB[l - 1].w, pB[l - 1].h));
  }
  const fA = pA.map((q) => ({ w: q.w, h: q.h, d: dog(q.d, q.w, q.h, 0.8, 3) }));
  const fB = pB.map((q) => ({ w: q.w, h: q.h, d: dog(q.d, q.w, q.h, 0.8, 3) }));
  const cT = fA.map((q) => percentil(absArr(q.d), 0.75, 3) + 0.5);
  const av = (p, l, passo) => custo(fA[l], fB[l], matriz(p, A, B, 2 ** l), passo, cT[l]) / cT[l];
  const custoNominal = av({ kx: 1, ky: 1, rot: 0, tx: 0, ty: 0 }, 0, 2);
  let melhor = null;
  for (let k = 0.92; k <= 1.0801; k += 0.01) {
    for (let ty = -96; ty <= 96; ty += 16) {
      for (let tx = -96; tx <= 96; tx += 16) {
        const p = { kx: k, ky: k, rot: 0, tx, ty }, c = av(p, 4, 1);
        if (!melhor || c < melhor.c) melhor = { p, c };
      }
    }
  }
  let p = melhor.p, c = 0;
  const etapas = [
    [3, 1, { kx: 0.005, ky: 0.005, rot: 0.004, tx: 8, ty: 8 }, { kx: 0.002, ky: 0.002, rot: 0.001, tx: 2, ty: 2 }],
    [2, 1, { kx: 0.004, ky: 0.004, rot: 0.002, tx: 4, ty: 4 }, { kx: 0.001, ky: 0.001, rot: 0.0005, tx: 1, ty: 1 }],
    [1, 1, { kx: 0.002, ky: 0.002, rot: 0.001, tx: 2, ty: 2 }, { kx: 0.0005, ky: 0.0005, rot: 0.00025, tx: 0.5, ty: 0.5 }],
    [0, 2, { kx: 0.001, ky: 0.001, rot: 0.0005, tx: 1, ty: 1 }, { kx: 0.0001, ky: 0.0001, rot: 0.00005, tx: 0.125, ty: 0.125 }],
  ];
  for (const [l, passo, st, mn] of etapas) ({ p, c } = refinar(p, (q) => av(q, l, passo), st, mn));
  return { p, custoNominal, custoFinal: c };
}
function pesosCR(t, o) {
  // Catmull-Rom
  const t2 = t * t, t3 = t2 * t;
  o[0] = (-t3 + 2 * t2 - t) / 2;
  o[1] = (3 * t3 - 5 * t2 + 2) / 2;
  o[2] = (-3 * t3 + 4 * t2 + t) / 2;
  o[3] = (t3 - t2) / 2;
}
// a IA levada à grade da base (bicúbica); `valido` = 0 onde a IA não cobre
function deformar(B, A, p, campo) {
  const M = matriz(p, A, B, 1), o = novaImg(A.w, A.h), valido = new Uint8Array(A.w * A.h);
  const wB = B.w, hB = B.h, [b0, b1, b2] = B.c, [o0, o1, o2] = o.c;
  const wx = new Float64Array(4), wy = new Float64Array(4), xi = new Int32Array(4), yi = new Int32Array(4);
  for (let y = 0; y < A.h; y++) {
    for (let x = 0; x < A.w; x++) {
      const i = y * A.w + x;
      let xx = x, yy = y;
      if (campo) {
        xx += campo.dx[i];
        yy += campo.dy[i];
      }
      let u = M.a * xx + M.b * yy + M.U0, v = M.d * xx + M.e * yy + M.V0;
      valido[i] = u >= -0.5 && v >= -0.5 && u <= wB - 0.5 && v <= hB - 0.5 ? 1 : 0;
      u = u < 0 ? 0 : u > wB - 1 ? wB - 1 : u;
      v = v < 0 ? 0 : v > hB - 1 ? hB - 1 : v;
      const x1 = Math.floor(u), y1 = Math.floor(v);
      pesosCR(u - x1, wx);
      pesosCR(v - y1, wy);
      for (let k = 0; k < 4; k++) {
        let t = x1 - 1 + k;
        xi[k] = t < 0 ? 0 : t >= wB ? wB - 1 : t;
        t = y1 - 1 + k;
        yi[k] = (t < 0 ? 0 : t >= hB ? hB - 1 : t) * wB;
      }
      let s0 = 0, s1 = 0, s2 = 0;
      for (let j = 0; j < 4; j++) {
        const row = yi[j], q = wy[j];
        for (let k = 0; k < 4; k++) {
          const id = row + xi[k], ww = q * wx[k];
          s0 += ww * b0[id];
          s1 += ww * b1[id];
          s2 += ww * b2[id];
        }
      }
      o0[i] = s0;
      o1[i] = s1;
      o2[i] = s2;
    }
  }
  return { img: o, valido };
}
// deslocamento que sobrou, medido numa grade de 8 x 12 blocos (busca de ±6 px com subpixel). O bloco só conta
// (confiável) com textura, custo baixo e pico nítido: é um ponto onde a foto e a IA mostram a mesma coisa.
// `deslocada`: grade de 7 x 11 com os blocos entre os da grade normal, para conferir o campo local onde ele foi
// interpolado (na grade normal ele acerta por construção).
const _passaBanda = new WeakMap(); // passa-banda da base (não muda entre as medidas)
function residuos(A, Bw, deslocada = false) {
  const w = A.w, h = A.h;
  if (!_passaBanda.has(A)) {
    const d = dog(cinza(A), w, h, 1, 4);
    _passaBanda.set(A, { d, cT: percentil(absArr(d), 0.75, 7) + 0.5 });
  }
  const { d: fa, cT } = _passaBanda.get(A), fb = dog(cinza(Bw), w, h, 1, 4);
  const R = 6, S = 2, L = 2 * R + 1, blocos = [];
  const T = Math.floor(Math.min((w - 2 * R) / COLUNAS, (h - 2 * R) / LINHAS));
  const meio = deslocada ? T >> 1 : 0;
  const x0 = Math.floor((w - COLUNAS * T) / 2) + meio, y0 = Math.floor((h - LINHAS * T) / 2) + meio;
  for (let lj = 0; lj < LINHAS - (deslocada ? 1 : 0); lj++) {
    for (let ci = 0; ci < COLUNAS - (deslocada ? 1 : 0); ci++) {
      const bx = x0 + ci * T, by = y0 + lj * T;
      let tex = 0, nt = 0;
      for (let y = by; y < by + T; y += S) for (let x = bx; x < bx + T; x += S) { tex += Math.abs(fa[y * w + x]); nt++; }
      tex /= nt;
      const cs = new Float32Array(L * L);
      for (let dy = -R; dy <= R; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          let s = 0;
          for (let y = by; y < by + T; y += S) {
            const ra = y * w, rb = (y + dy) * w + dx;
            for (let x = bx; x < bx + T; x += S) {
              let d = Math.abs(fa[ra + x] - fb[rb + x]);
              if (d > cT) d = cT;
              s += d;
            }
          }
          cs[(dy + R) * L + dx + R] = s / nt / cT;
        }
      }
      let bi = 0;
      for (let i = 1; i < cs.length; i++) if (cs[i] < cs[bi]) bi = i;
      const iy = Math.floor(bi / L) - R, ix = (bi % L) - R, at = (yy, xx) => cs[(yy + R) * L + xx + R];
      let sx = ix, sy = iy;
      if (ix > -R && ix < R) {
        const l = at(iy, ix - 1), c = at(iy, ix), r = at(iy, ix + 1), den = l - 2 * c + r;
        if (den > 1e-9) sx = ix + (0.5 * (l - r)) / den;
      }
      if (iy > -R && iy < R) {
        const u = at(iy - 1, ix), c = at(iy, ix), dn = at(iy + 1, ix), den = u - 2 * c + dn;
        if (den > 1e-9) sy = iy + (0.5 * (u - dn)) / den;
      }
      let borda = 0, nb = 0;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (Math.max(Math.abs(dx - ix), Math.abs(dy - iy)) >= 3) { borda += at(dy, dx); nb++; }
      const nitido = nb ? borda / nb / Math.max(1e-6, cs[bi]) : 0;
      const confiavel = cs[bi] < 0.55 && tex > 0.35 * cT && nitido > 1.25 && Math.abs(ix) < R && Math.abs(iy) < R;
      blocos.push({ x: bx, y: by, cx: bx + T / 2, cy: by + T / 2, dx: sx, dy: sy, confiavel });
    }
  }
  const mags = blocos.filter((b) => b.confiavel).map((b) => Math.hypot(b.dx, b.dy)).sort((a, b) => a - b);
  const q = (p) => (mags.length ? r2(mags[Math.min(mags.length - 1, Math.floor(p * mags.length))]) : null);
  return { blocos, T, total: blocos.length, confiaveis: mags.length, mediana: q(0.5), p90: q(0.9), maximo: mags.length ? r2(mags[mags.length - 1]) : null };
}
// campo de deslocamento suave a partir dos blocos: os que não batem são preenchidos por difusão dos vizinhos e o campo
// é interpolado (bilinear) para cada pixel
function campoLocal(res, w, h) {
  const xs = [...new Set(res.blocos.map((b) => b.cx))].sort((a, b) => a - b), ys = [...new Set(res.blocos.map((b) => b.cy))].sort((a, b) => a - b);
  const gw = xs.length, gh = ys.length, gx = new Float32Array(gw * gh), gy = new Float32Array(gw * gh), ok = new Uint8Array(gw * gh);
  for (const b of res.blocos) {
    const i = ys.indexOf(b.cy) * gw + xs.indexOf(b.cx);
    if (b.confiavel) {
      gx[i] = b.dx;
      gy[i] = b.dy;
      ok[i] = 1;
    }
  }
  for (let it = 0; it < 300; it++) {
    const nx = gx.slice(), ny = gy.slice();
    for (let j = 0; j < gh; j++) {
      for (let i = 0; i < gw; i++) {
        const k = j * gw + i;
        if (ok[k]) continue;
        let sx = 0, sy = 0, n = 0;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = i + di, b = j + dj;
          if (a < 0 || b < 0 || a >= gw || b >= gh) continue;
          sx += gx[b * gw + a];
          sy += gy[b * gw + a];
          n++;
        }
        nx[k] = sx / n;
        ny[k] = sy / n;
      }
    }
    gx.set(nx);
    gy.set(ny);
  }
  const dx = new Float32Array(w * h), dy = new Float32Array(w * h);
  const pos = (arr, t) => {
    if (t <= arr[0]) return [0, 0, 0];
    if (t >= arr[arr.length - 1]) return [arr.length - 1, arr.length - 1, 0];
    let k = 0;
    while (arr[k + 1] < t) k++;
    return [k, k + 1, (t - arr[k]) / (arr[k + 1] - arr[k])];
  };
  // posição de cada coluna na grade, calculada uma vez (é a mesma em todas as linhas)
  const ci0 = new Int32Array(w), ci1 = new Int32Array(w), cfx = new Float64Array(w);
  for (let x = 0; x < w; x++) [ci0[x], ci1[x], cfx[x]] = pos(xs, x);
  for (let y = 0; y < h; y++) {
    const [j0, j1, fy] = pos(ys, y);
    for (let x = 0; x < w; x++) {
      const i0 = ci0[x], i1 = ci1[x], fx = cfx[x], i = y * w + x;
      const k00 = j0 * gw + i0, k01 = j0 * gw + i1, k10 = j1 * gw + i0, k11 = j1 * gw + i1;
      dx[i] = (gx[k00] * (1 - fx) + gx[k01] * fx) * (1 - fy) + (gx[k10] * (1 - fx) + gx[k11] * fx) * fy;
      dy[i] = (gy[k00] * (1 - fx) + gy[k01] * fx) * (1 - fy) + (gy[k10] * (1 - fx) + gy[k11] * fx) * fy;
    }
  }
  return { dx, dy };
}
// nota de um alinhamento para escolher o melhor (menor é melhor): sobra p90, com castigo abaixo do mínimo de blocos
const notaAlinhamento = (r) => (r.p90 === null ? 1e9 : r.p90) + (r.confiaveis < BLOCOS_MIN ? 100 : 0);
// campo local em até 3 passadas (cada uma mede o que sobrou e soma ao campo); fica a melhor, que pode ser a global.
// Com menos de LOCAL_MIN blocos batendo não há âncoras para um campo: fica a global.
function alinharLocal(A, B, p, global) {
  let melhor = { ...global, campo: null, passadas: 0 }, atual = melhor;
  for (let it = 1; it <= 3; it++) {
    if (atual.r.confiaveis < LOCAL_MIN) break;
    const inc = campoLocal(atual.r, A.w, A.h);
    if (atual.campo) {
      for (let i = 0; i < inc.dx.length; i++) {
        inc.dx[i] += atual.campo.dx[i];
        inc.dy[i] += atual.campo.dy[i];
      }
    }
    const W = deformar(B, A, p, inc);
    atual = { W, r: residuos(A, W.img), campo: inc, passadas: it };
    if (notaAlinhamento(atual.r) < notaAlinhamento(melhor.r) - 0.02) melhor = atual;
    else break;
  }
  return melhor;
}

// ================================================================== 3. máscara
// ganho e deslocamento por canal (nos 50% de pixels mais parecidos, 4 passadas), só para medir a diferença
function normalizarGlobal(A, Bw, valido) {
  const n = A.w * A.h, g = [1, 1, 1], o = [0, 0, 0];
  let m0 = 0;
  for (let i = 0; i < n; i += 3) if (valido[i]) m0++;
  const idx = new Int32Array(m0);
  for (let i = 0, k = 0; i < n; i += 3) if (valido[i]) idx[k++] = i;
  let usar = idx;
  const r = new Float64Array(idx.length);
  for (let it = 0; it < 4 && idx.length; it++) {
    for (let c = 0; c < 3; c++) {
      let sa = 0, sb = 0, sbb = 0, sab = 0;
      const a = A.c[c], b = Bw.c[c];
      for (let k = 0; k < usar.length; k++) {
        const i = usar[k];
        sa += a[i];
        sb += b[i];
        sbb += b[i] * b[i];
        sab += a[i] * b[i];
      }
      const m = usar.length, vb = sbb / m - (sb / m) ** 2, cab = sab / m - (sa / m) * (sb / m);
      g[c] = vb > 1e-6 ? Math.min(1.5, Math.max(0.67, cab / vb)) : 1;
      o[c] = sa / m - (g[c] * sb) / m;
    }
    for (let k = 0; k < idx.length; k++) {
      const i = idx[k];
      r[k] = Math.abs(A.c[0][i] - g[0] * Bw.c[0][i] - o[0]) + Math.abs(A.c[1][i] - g[1] * Bw.c[1][i] - o[1]) + Math.abs(A.c[2][i] - g[2] * Bw.c[2][i] - o[2]);
    }
    const lim = Float64Array.from(r).sort()[Math.floor(r.length * 0.5)];
    let cnt = 0;
    for (let k = 0; k < r.length; k++) if (r[k] <= lim) cnt++;
    usar = new Int32Array(cnt);
    for (let k = 0, j = 0; k < r.length; k++) if (r[k] <= lim) usar[j++] = idx[k];
  }
  const out = copiaImg(Bw);
  for (let c = 0; c < 3; c++) {
    const ch = out.c[c];
    for (let i = 0; i < n; i++) ch[i] = g[c] * ch[i] + o[c];
  }
  return { img: out, ganho: g.map(r3), desloc: o.map((v) => Math.round(v * 10) / 10) };
}
// máscara do que a IA mudou (1 = IA), com os retângulos de limitar, incluir e excluir; alfa = máscara com borda suave
function fazerMascara(A, Bw, valido, cfg, rets) {
  const w = A.w, h = A.h, n = w * h, info = {};
  const nb = normalizarGlobal(A, Bw, valido);
  info.normalizacao = { ganho: nb.ganho, desloc: nb.desloc };
  const la = rgbLab(desfocarImg(A, DESFOQUE)), lb = rgbLab(desfocarImg(nb.img, DESFOQUE));
  const D = new Float32Array(n);
  for (let i = 0; i < n; i++) D[i] = deltaE(la, lb, i);
  info.deltaE = percentis(D);
  // estrutura: diferença de bordas na escala dos objetos (folha, poste), que a cor sozinha perde (cinza sobre cinza)
  let S = null;
  if (cfg.estrutura > 0) {
    const ea = dog(cinza(A), w, h, 2, 6), eb = dog(cinza(nb.img), w, h, 2, 6);
    for (let i = 0; i < n; i++) ea[i] = Math.abs(ea[i] - eb[i]);
    S = desfocar(ea, w, h, 4);
    info.estrutura = percentis(S);
  }
  let bin = new Uint8Array(n), bruta = 0;
  for (let i = 0; i < n; i++) {
    if (valido[i] && (D[i] > cfg.limiar || (S && S[i] > cfg.estrutura))) {
      bin[i] = 1;
      bruta++;
    }
  }
  info.areaBruta = r3(bruta / n);
  // limpeza: manchas pequenas saem, fechamento junta vizinhas, buracos pequenos são preenchidos
  let cc = componentes(bin, w, h, 1);
  for (let i = 0; i < n; i++) if (bin[i] && cc.tam[cc.lab[i]] < AREA_MIN) bin[i] = 0;
  bin = erodir(dilatar(bin, w, h, FECHAR), w, h, FECHAR);
  cc = componentes(bin, w, h, 0);
  const lim = BURACO_MAX * n;
  for (let i = 0; i < n; i++) if (!bin[i] && !cc.borda[cc.lab[i]] && cc.tam[cc.lab[i]] < lim) bin[i] = 1;
  cc = null;
  const crua = bin.slice(); // o que mudou, antes dos retângulos: serve para achar o que a borda deles corta
  // retângulos: limitar (só ali a IA), incluir (sempre a IA); depois a dilatação; excluir (sempre a foto) com folga
  // da borda suave, para o alfa já chegar a zero na borda do retângulo
  if (rets.limitar.length) {
    const m = new Uint8Array(n);
    preencherRets(m, w, h, rets.limitar, 1);
    for (let i = 0; i < n; i++) bin[i] &= m[i];
  }
  if (rets.incluir.length) preencherRets(bin, w, h, rets.incluir, 1);
  bin = dilatar(bin, w, h, cfg.dilatar);
  const folga = Math.ceil(2 * cfg.suavizar);
  if (rets.excluir.length) preencherRets(bin, w, h, rets.excluir.map(([x, y, l, a]) => [x - folga, y - folga, l + 2 * folga, a + 2 * folga]), 0);
  for (let i = 0; i < n; i++) bin[i] &= valido[i];
  const f = new Float32Array(n);
  for (let i = 0; i < n; i++) f[i] = bin[i];
  const alfa = desfocar(f, w, h, cfg.suavizar);
  // abaixo de 1/512 o pixel da IA não muda o byte da foto: zera, para "fora da máscara" ser a foto exata
  for (let i = 0; i < n; i++) alfa[i] = !valido[i] || alfa[i] < 1 / 512 ? 0 : alfa[i] > 1 ? 1 : alfa[i];
  if (rets.excluir.length) {
    const m = new Uint8Array(n);
    preencherRets(m, w, h, rets.excluir, 1);
    for (let i = 0; i < n; i++) if (m[i]) alfa[i] = 0;
  }
  let s = 0;
  for (let i = 0; i < n; i++) s += alfa[i];
  info.area = r3(s / n);
  const cortes = cortesNaBorda(crua, alfa, D, rets, w, h, cfg);
  return { alfa, bin, info, cortes };
}

// o que a IA mudou e atravessa a borda de um retângulo, de dentro para fora no limitar (a IA fica dentro) e de fora para
// dentro no excluir (a IA fica fora): o composto corta ali em linha reta (meia cadeira, palmeira sem copa, sombra que
// acaba de repente). Anda por cada lado do retângulo e marca onde a máscara crua é contínua desde o ponto em que o
// composto é a IA (alfa >= 0,5) até o ponto em que já é a foto (alfa 0). Trechos de CORTE_MIN px ou mais contam; a
// lista sai em px da imagem base, com a mudança média (ΔE) no lado que voltou a ser foto
function cortesNaBorda(crua, alfa, D, rets, w, h, cfg) {
  const longe = cfg.dilatar + Math.ceil(3 * cfg.suavizar) + 2; // limitar: aqui fora do retângulo o alfa já é 0
  const longeEx = 2 * Math.ceil(2 * cfg.suavizar) + 2; // excluir: aqui fora (folga mais borda suave) o alfa já é da IA
  const cortes = [];
  for (const [zona, lista] of [["limitar", rets.limitar], ["excluir", rets.excluir]]) {
    lista.forEach((ret, k) => {
      const x0 = Math.round(ret[0]), y0 = Math.round(ret[1]), x1 = Math.round(ret[0] + ret[2]) - 1, y1 = Math.round(ret[1] + ret[3]) - 1;
      const lados = [
        { lado: "de cima", horiz: true, fixo: y0, sinal: -1, de: x0, ate: x1 },
        { lado: "de baixo", horiz: true, fixo: y1, sinal: 1, de: x0, ate: x1 },
        { lado: "da esquerda", horiz: false, fixo: x0, sinal: -1, de: y0, ate: y1 },
        { lado: "da direita", horiz: false, fixo: x1, sinal: 1, de: y0, ate: y1 },
      ];
      for (const L of lados) {
        // d > 0 é fora do retângulo; o lado da IA e o da foto dependem da zona
        const [dIA, dFoto] = zona === "limitar" ? [-CORTE_DENTRO, longe] : [longeEx, -CORTE_DENTRO];
        const passo = dFoto > dIA ? 1 : -1;
        const pt = (t, d) => {
          const s = L.fixo + L.sinal * d;
          if (s < 0 || s >= (L.horiz ? h : w)) return -1;
          return L.horiz ? s * w + t : t * w + s;
        };
        const marcas = [];
        const fim = Math.min(L.ate, (L.horiz ? w : h) - 1);
        for (let t = Math.max(0, L.de); t <= fim; t++) {
          const ia = pt(t, dIA), fo = pt(t, dFoto);
          if (ia < 0 || fo < 0 || alfa[ia] < 0.5 || alfa[fo] !== 0) continue;
          let continua = true;
          for (let d = dIA; d !== dFoto + passo; d += passo) {
            const i = pt(t, d);
            if (i < 0 || !crua[i]) {
              continua = false;
              break;
            }
          }
          if (continua) marcas.push({ t, dE: D[fo] });
        }
        // junta as marcas em trechos (falha de até CORTE_FALHA px não interrompe)
        let ini = null, ult = null, soma = 0, qtd = 0;
        const fechar = () => {
          if (ini !== null && ult - ini + 1 >= CORTE_MIN && soma / qtd >= CORTE_DE) {
            cortes.push({ zona, n: k + 1, lado: L.lado, horiz: L.horiz, fixo: L.fixo, de: ini, ate: ult, px: ult - ini + 1, dE: r2(soma / qtd) });
          }
        };
        for (const m of marcas) {
          if (ini === null || m.t - ult > CORTE_FALHA + 1) {
            fechar();
            ini = m.t;
            soma = 0;
            qtd = 0;
          }
          ult = m.t;
          soma += m.dE;
          qtd++;
        }
        fechar();
      }
    });
  }
  // dois retângulos com a borda na mesma linha dão o mesmo trecho duas vezes: junta os que se sobrepõem na mesma linha
  const unicos = [];
  for (const c of cortes.sort((a, b) => Number(a.horiz) - Number(b.horiz) || a.fixo - b.fixo || a.de - b.de)) {
    const u = unicos[unicos.length - 1];
    if (u && u.horiz === c.horiz && u.fixo === c.fixo && c.de <= u.ate) {
      if (c.ate > u.ate) {
        u.dE = r2((u.dE * u.px + c.dE * (c.ate - u.ate)) / (c.ate - u.de + 1));
        u.ate = c.ate;
        u.px = u.ate - u.de + 1;
      }
    } else {
      unicos.push({ ...c });
    }
  }
  // da maior diferença para a menor: no alto da lista, o que mais parece objeto cortado
  return unicos.sort((a, b) => b.dE - a.dE);
}

// ================================================================== 4. cor e grão
function estat(ch, sel) {
  let s = 0, s2 = 0;
  for (const i of sel) {
    s += ch[i];
    s2 += ch[i] * ch[i];
  }
  const mu = s / sel.length;
  return { mu, sd: Math.sqrt(Math.max(1e-9, s2 / sel.length - mu * mu)) };
}
// cor em Lab: média e desvio por canal medidos num anel em volta da máscara; no modo local, mais o resto da diferença
// (só onde nada mudou) levado para dentro da máscara por push-pull e bem suavizado
function corrigirCor(A, Bw, bin, valido, alfa, cfg) {
  const w = A.w, h = A.h, n = w * h, info = { modo: cfg.cor };
  if (cfg.cor === "nenhuma") return { img: Bw, info };
  const d2 = dist2(bin, w, h), [ri, ro] = ANEL, anel = [];
  for (let i = 0; i < n; i++) if (valido[i] && !bin[i] && d2[i] > ri * ri && d2[i] <= ro * ro) anel.push(i);
  info.anel_px = anel.length;
  if (anel.length < 500) {
    info.aviso = "anel pequeno demais: cor sem ajuste";
    return { img: Bw, info };
  }
  const la = rgbLab(A), lb = rgbLab(Bw);
  info.canais = [];
  for (let c = 0; c < 3; c++) {
    const ea = estat(la.c[c], anel), eb = estat(lb.c[c], anel);
    const g = Math.min(1.4, Math.max(0.7, ea.sd / eb.sd)), ch = lb.c[c];
    for (let i = 0; i < n; i++) ch[i] = (ch[i] - eb.mu) * g + ea.mu;
    info.canais.push({ canal: "Lab"[c], foto: [r2(ea.mu), r2(ea.sd)], ia: [r2(eb.mu), r2(eb.sd)], ganho: r3(g) });
  }
  if (cfg.cor === "local") {
    const peso = new Float32Array(n), dif = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    for (let i = 0; i < n; i++) {
      if (!valido[i] || bin[i]) continue;
      if (deltaE(la, lb, i) > 2.5 * cfg.limiar) continue;
      peso[i] = 1;
      for (let c = 0; c < 3; c++) dif[c][i] = la.c[c][i] - lb.c[c][i];
    }
    const campo = pushPull(dif, peso, w, h).map((ch) => desfocar(ch, w, h, 8));
    let mx = 0;
    for (let c = 0; c < 3; c++) {
      const ch = lb.c[c], f = campo[c];
      for (let i = 0; i < n; i++) {
        ch[i] += f[i];
        if (alfa[i] > 0.5) mx = Math.max(mx, Math.abs(f[i]));
      }
    }
    info.local_max_dentro = r2(mx);
  }
  return { img: labRgb(lb), info };
}
// ruído por faixa de luminância: percentil 10 do desvio do passa-alta em blocos de 8x8 (só onde `sel`)
function perfilRuido(lum, w, h, sel) {
  const hp = new Float32Array(lum.length), b = desfocar(lum, w, h, 1.2);
  for (let i = 0; i < hp.length; i++) hp[i] = lum[i] - b[i];
  const N = 8, bins = Array.from({ length: 8 }, () => []), todos = [];
  for (let by = 0; by + N <= h; by += N) {
    for (let bx = 0; bx + N <= w; bx += N) {
      if (sel && !sel[(by + N / 2) * w + bx + N / 2]) continue;
      let s = 0, s2 = 0, m = 0;
      for (let y = by; y < by + N; y++) {
        for (let x = bx; x < bx + N; x++) {
          const i = y * w + x;
          s += hp[i];
          s2 += hp[i] * hp[i];
          m += lum[i];
        }
      }
      const mu = m / (N * N);
      if (mu < 12 || mu > 243) continue;
      const sd = Math.sqrt(Math.max(0, s2 / (N * N) - (s / (N * N)) ** 2));
      bins[Math.min(7, mu >> 5)].push(sd);
      todos.push(sd);
    }
  }
  const p10 = (a) => {
    if (!a.length) return null;
    const v = [...a].sort((x, y) => x - y);
    return v[Math.floor(0.1 * v.length)];
  };
  const g = p10(todos);
  return { global: g, bins: bins.map((a) => (a.length >= 30 ? p10(a) : g)), blocos: todos.length };
}
// ruído gaussiano com correlação espacial, com desvio 1 no mesmo passa-alta usado na medida
function graoSintetico(w, h, sig) {
  const z = gaussiano(w * h, 12345), zs = sig > 0 ? desfocar(z, w, h, sig) : z, b = desfocar(zs, w, h, 1.2);
  let s2 = 0;
  for (let i = 0; i < zs.length; i++) {
    const d = zs[i] - b[i];
    s2 += d * d;
  }
  const k = 1 / Math.sqrt(s2 / zs.length);
  for (let i = 0; i < zs.length; i++) zs[i] *= k;
  return zs;
}
// grão dentro da máscara: no automático, só o que falta para a IA chegar ao ruído da foto (medido na mesma região sem
// mudança nas duas); nas fotos de dia a foto costuma ter menos ruído que a IA, e aí não soma nada
function devolverGrao(A, Bc, alfa, grao) {
  const w = A.w, h = A.h, n = w * h, info = {};
  const fora = new Uint8Array(n);
  for (let i = 0; i < n; i++) fora[i] = alfa[i] < 0.02 ? 1 : 0;
  const gBc = cinza(Bc), pa = perfilRuido(cinza(A), w, h, fora), pb = perfilRuido(gBc, w, h, fora);
  info.foto = r2(pa.global);
  info.ia = r2(pb.global);
  if (grao === 0) {
    info.somado = 0;
    return { img: Bc, info };
  }
  const fixo = grao === "auto" ? null : Number(grao);
  const falta = pa.bins.map((a, k) => {
    const b = pb.bins[k] ?? pb.global ?? 0;
    return Math.sqrt(Math.max(0, (a ?? pa.global ?? 0) ** 2 - b ** 2));
  });
  info.somado = fixo !== null ? fixo : falta.map(r2);
  if (fixo === null && falta.every((v) => v === 0)) return { img: Bc, info };
  const z = graoSintetico(w, h, GRAO_SIGMA), o = copiaImg(Bc);
  for (let i = 0; i < n; i++) {
    if (alfa[i] <= 0) continue;
    let s;
    if (fixo !== null) s = fixo;
    else {
      const t = Math.min(7, Math.max(0, gBc[i] / 32 - 0.5)), k = Math.floor(t), f = t - k;
      s = falta[k] * (1 - f) + falta[Math.min(7, k + 1)] * f;
    }
    const e = s * z[i];
    o.c[0][i] += e;
    o.c[1][i] += e;
    o.c[2][i] += e;
  }
  return { img: o, info };
}

// ================================================================== folhas de conferência
function painel(W, H) {
  const b = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) b.set(FUNDO, i * 3);
  return b;
}
// cola um pedaço (sx, sy, cw, ch) da imagem planar no painel RGB de largura W, em (x0, y0)
function colar(dst, W, im, x0, y0, sx = 0, sy = 0, cw = im.w, ch = im.h) {
  const [R, G, B] = im.c, b8 = (v) => (v <= 0 ? 0 : v >= 255 ? 255 : (v + 0.5) | 0);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const i = (sy + y) * im.w + sx + x, j = ((y0 + y) * W + x0 + x) * 3;
      dst[j] = b8(R[i]);
      dst[j + 1] = b8(G[i]);
      dst[j + 2] = b8(B[i]);
    }
  }
}
function metadeImg(im) {
  const c = im.c.map((ch) => meia(ch, im.w, im.h));
  return { w: c[0].w, h: c[0].h, c: c.map((x) => x.d) };
}
// a foto em cinza escuro, com a área da IA em vermelho (mais forte onde o alfa é maior)
function painelMascara(A, alfa) {
  const g = cinza(A), o = novaImg(A.w, A.h);
  for (let i = 0; i < g.length; i++) {
    const a = alfa[i], v = g[i] * 0.55;
    o.c[0][i] = v * (1 - a) + a * (v * 0.4 + 255 * 0.6);
    o.c[1][i] = v * (1 - a * 0.6);
    o.c[2][i] = v * (1 - a * 0.6);
  }
  return o;
}
// contorno amarelo da máscara (alfa 0,5)
function comContorno(im, alfa) {
  const o = copiaImg(im), w = im.w, h = im.h;
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const i = y * w + x, a = alfa[i] >= 0.5;
      if (a !== alfa[i + 1] >= 0.5 || a !== alfa[i + w] >= 0.5) {
        o.c[0][i] = 255;
        o.c[1][i] = 230;
        o.c[2][i] = 0;
      }
    }
  }
  return o;
}
// retângulo vazado de 2 px no painel
function moldura(dst, W, x0, y0, l, a, cor) {
  for (let t = 0; t < 2; t++) {
    for (let x = x0; x < x0 + l; x++) for (const y of [y0 + t, y0 + a - 1 - t]) dst.set(cor, (y * W + x) * 3);
    for (let y = y0; y < y0 + a; y++) for (const x of [x0 + t, x0 + l - 1 - t]) dst.set(cor, (y * W + x) * 3);
  }
}
// painéis lado a lado em meia resolução, com o nome de cada um no alto
function folhaPaineis(imgs, nomes, arq, extra) {
  const ps = imgs.map(metadeImg), g = 10, topo = 50, pw = ps[0].w, ph = ps[0].h;
  const W = pw * ps.length + g * (ps.length - 1), H = ph + topo, buf = painel(W, H);
  ps.forEach((p, k) => colar(buf, W, p, k * (pw + g), topo));
  if (extra) extra(buf, W, topo, pw + g);
  gravarRgb(buf, W, H, arq, { textos: nomes.map((t, k) => ({ texto: t, x: k * (pw + g) + 10, y: 12, tamanho: 26 })) });
}
// janela com a pior emenda (e a típica): ΔE entre a foto e o composto na faixa de transição da máscara
function piorEmenda(A, C, alfa) {
  const w = A.w, h = A.h, L = Math.min(LADO_BORDA, w, h), la = rgbLab(desfocarImg(A, 1.5)), lc = rgbLab(desfocarImg(C, 1.5));
  const s = new Float32Array(w * h), faixa = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (alfa[i] > 0.1 && alfa[i] < 0.9) {
      faixa[i] = 1;
      s[i] = deltaE(la, lc, i);
    }
  }
  const cand = [];
  for (let y = 0; y + L <= h; y += 32) {
    for (let x = 0; x + L <= w; x += 32) {
      let n = 0, t = 0;
      for (let yy = y; yy < y + L; yy += 2) {
        for (let xx = x; xx < x + L; xx += 2) {
          const i = yy * w + xx;
          if (faixa[i]) {
            n++;
            t += s[i];
          }
        }
      }
      if (n > 150) cand.push({ x, y, m: t / n });
    }
  }
  if (!cand.length) return null;
  cand.sort((a, b) => b.m - a.m);
  const pior = cand[0], tipica = cand[Math.floor(cand.length / 2)];
  return { x: pior.x, y: pior.y, lado: L, pior: r2(pior.m), tipica: r2(tipica.m) };
}
function recorteBorda(A, Bw, C, alfa, e, arq, nomeBase) {
  const L = e.lado, g = 8, topo = 44, W = L * 4 + g * 3, H = L + topo, buf = painel(W, H);
  [A, Bw, C, comContorno(C, alfa)].forEach((im, k) => colar(buf, W, im, k * (L + g), topo, e.x, e.y, L, L));
  const nomes = [`${nomeBase} (${e.x},${e.y})`, "IA", "composto", "composto e borda"];
  gravarRgb(buf, W, H, arq, { textos: nomes.map((t, k) => ({ texto: t, x: k * (L + g) + 8, y: 10, tamanho: 22 })) });
}

// ================================================================== registro e argumentos
// a entrada atual de "<foto>-<camada>" em conferencia/composicao.json (ou null), antes de a rodada trocá-la
function entradaAnterior(p, chave) {
  try {
    const todos = lerJson(join(pastas(p).conferencia, "composicao.json"));
    const e = todos && typeof todos === "object" && !Array.isArray(todos) ? todos[chave] : null;
    return e && typeof e === "object" ? e : null;
  } catch {
    return null; // sem registro ou ilegível
  }
}
// conferencia/composicao.json: uma entrada por "<foto>-<camada>", trocada a cada rodada
function registrar(p, chave, entrada) {
  const arq = join(garantirPasta(pastas(p).conferencia), "composicao.json");
  let todos = {};
  if (existsSync(arq)) {
    try {
      todos = lerJson(arq);
      if (!todos || typeof todos !== "object" || Array.isArray(todos)) todos = {};
    } catch {
      aviso("conferencia/composicao.json estava ilegível: gravei de novo só com esta rodada.");
      todos = {};
    }
  }
  todos[chave] = entrada;
  const tmp = `${arq}.tmp`;
  writeFileSync(tmp, `${formatarJson(todos)}\n`, "utf8");
  renameSync(tmp, arq);
  return arq;
}
// ajustes da linha de comando, no formato de foto.composicao
function ajustesDaLinha(a, fotoId) {
  const o = {};
  for (const k of ["estrutura", "limiar", "dilatar", "suavizar"]) if (a[k] !== undefined) o[k] = Number(a[k]);
  if (a.cor !== undefined) o.cor = a.cor;
  if (a.grao !== undefined) o.grao = a.grao === "auto" ? "auto" : Number(a.grao);
  if (a.local !== undefined) {
    const v = { auto: "auto", sim: true, nao: false, "não": false }[a.local];
    if (v === undefined) throw new Error("--local: use auto, sim ou nao.");
    o.local = v;
  }
  for (const k of ["limitar", "excluir", "incluir"]) {
    if (a[k] === undefined) continue;
    o[k] = a[k].map((t) => {
      const v = String(t).split(",").map((x) => Number(x.trim()));
      if (v.length !== 4 || !v.every(Number.isFinite)) throw new Error(`--${k}: cada retângulo é x,y,largura,altura sem espaços (ex.: --${k} 0,480,970,336); '${t}' não é.`);
      return v;
    });
  }
  try {
    conferirComposicao(o, fotoId);
  } catch (e) {
    throw new Error(`Ajuste inválido na linha de comando: ${e.message.replace(/^projeto\.json: /, "")}`);
  }
  return o;
}

// ================================================================== principal
executar(async () => {
  const t0 = Date.now();
  const tempos = {};
  const marca = (k) => (tempos[k] = r2((Date.now() - t0) / 1000));
  const a = lerArgs(process.argv.slice(2), {
    valores: ["camada", "local", "estrutura", "limiar", "dilatar", "suavizar", "cor", "grao"],
    multiplos: ["limitar", "excluir", "incluir"],
    flags: ["mesmo-assim"],
  });
  if (a._.length !== 2) throw new Error(USO);
  const camada = a.camada || "depois";
  if (camada === "antes") throw new Error("O antes é a foto preparada: não há o que compor. Use --camada depois ou decor.");
  if (camada === "noite") {
    throw new Error(
      "A composição não se aplica à camada noite: a luz muda na foto inteira e não sobra área igual à foto para devolver. " +
        "A noite fica como a IA gerou.",
    );
  }
  if (camada !== "depois" && camada !== "decor") throw new Error(`Camada desconhecida: '${camada}'. Use depois ou decor.`);
  const p = carregarProjeto(a._[0]);
  const { foto } = acharFoto(p, a._[1]);
  if (camada === "depois" && depoisReal(foto)) {
    throw new Error(`A foto '${foto.id}' é de obra pronta: o depois já é a foto real (${foto.depois_original}), não há o que compor.`);
  }
  if (!camadas(foto).includes(camada)) {
    aviso(`a foto '${foto.id}' não tem a camada '${camada}' em 'camadas': o composto não vai entrar no vídeo enquanto ela não estiver lá.`);
  }
  const linha = ajustesDaLinha(a, foto.id);
  const cfg = { ...PADRAO, ...(foto.composicao || {}), ...linha };
  if (a["mesmo-assim"] && !cfg.limitar.length && !cfg.excluir.length) {
    throw new Error(
      "--mesmo-assim só vale com 'limitar' ou 'excluir' (no projeto.json ou na linha de comando) marcando a parte que dá " +
        "para salvar (o céu, o piso da frente). Sem eles, gere a imagem de novo.",
    );
  }
  if (cfg.usar === false) {
    aviso(`'composicao.usar' está false na foto '${foto.id}': o composto é gravado, mas o vídeo, as folhas e a entrega continuam com a imagem da IA até tirar o "usar": false.`);
  }

  const arqBase = camada === "depois" ? arquivo(p, foto.id, "antes") : arquivoFinal(p, foto.id, "depois");
  const arqIA = arquivo(p, foto.id, camada);
  const saida = compostoDe(p, foto.id, camada);
  const d = pastas(p);
  const chave = `${foto.id}-${camada}`;
  const nomeBase = camada === "depois" ? "antes (foto real)" : "base: depois em uso";
  const arqFolha = join(d.conferencia, `composicao-${chave}.jpg`);
  const arqBorda = join(d.conferencia, `composicao-${chave}-borda.jpg`);
  if (!existsSync(arqBase)) {
    throw new Error(
      camada === "depois"
        ? `Falta a foto preparada ${rel(p.raiz, arqBase)}: rode preparar_fotos.mjs primeiro.`
        : `Falta o depois da foto '${foto.id}' (${rel(p.raiz, arqBase)}): a decor é composta sobre o depois em uso; gere (e componha) o depois primeiro.`,
    );
  }
  if (!existsSync(arqIA)) throw new Error(`Falta a imagem da IA ${rel(p.raiz, arqIA)}: gere a camada '${camada}' antes de compor.`);

  // ---- leitura
  const stIA = statSync(arqIA);
  const stBase = statSync(arqBase);
  const bytesA = lerRgb(arqBase);
  const A = deBytes(bytesA);
  const B = deBytes(lerRgb(arqIA));
  const avisos = [];
  if (!ehDoisTres(B)) avisos.push(`a imagem da IA tem ${B.w}x${B.h}, não é 2:3: o alinhamento esticou para caber; confira a folha com atenção`);
  // a IA precisa ter saído da base atual: base mais nova que a imagem da IA quer dizer que ela mudou depois da geração, e o
  // que mudou nela (borrão, recorte, um ajuste no depois) entra na área da IA com a versão antiga
  if (stBase.mtimeMs > stIA.mtimeMs) {
    avisos.push(
      camada === "depois"
        ? "a preparada é mais nova que a imagem da IA: se ela mudou depois da geração (borrão novo, recorte), a IA saiu da " +
            "versão antiga e o que mudou entra na área da IA; gere de novo a partir da preparada atual"
        : "o depois em uso é mais novo que a decor da IA: se ele mudou depois da geração, a decor saiu de um depois antigo e " +
            "o que mudou nele volta como era dentro da área da IA; gere a decor de novo a partir do depois atual",
    );
  }
  if (camada === "decor") {
    const v = avisoCompostoVelho(p, foto.id, "depois");
    if (v) avisos.push(`a base (o depois em uso) tem aviso: ${v}`);
  }
  // retângulos do projeto.json (px de 1024x1536) levados ao tamanho da base
  const sx = A.w / FW, sy = A.h / FH;
  const escalar = (lista) => (lista || []).map(([x, y, l, al]) => [x * sx, y * sy, l * sx, al * sy]);
  const rets = { limitar: escalar(cfg.limitar), excluir: escalar(cfg.excluir), incluir: escalar(cfg.incluir) };

  // ---- 1. alinhamento global e, se preciso, local
  marca("leitura");
  const al = alinhar(A, B);
  marca("alinhamento");
  const W0 = deformar(B, A, al.p, null);
  const global = { W: W0, r: residuos(A, W0.img) };
  const querLocal = cfg.local === true || (cfg.local === "auto" && (global.r.confiaveis < BLOCOS_MIN || (global.r.p90 ?? 0) > SOBRA_BOA));
  let usado = querLocal ? alinharLocal(A, B, al.p, global) : { ...global, campo: null, passadas: 0 };
  // com campo local, confere também na grade deslocada (entre os blocos, onde o campo foi interpolado; na grade do ajuste
  // ele acerta por construção). Com menos de LOCAL_MIN blocos batendo ali, o campo não tem como ser conferido: fica a
  // global, como quando faltam âncoras para montar o campo
  let rv = usado.campo ? residuos(A, usado.W.img, true) : null;
  let descartado = null;
  if (rv && rv.confiaveis < LOCAL_MIN) {
    descartado = { passadas: usado.passadas, ajuste_p90: usado.r.p90, entre_blocos: { blocos: rv.total, confiaveis: rv.confiaveis } };
    avisos.push(
      `o campo local foi descartado: só ${rv.confiaveis} de ${rv.total} blocos batem entre os blocos (o mínimo é ${LOCAL_MIN}), ` +
        "e sem eles não dá para conferir o campo; ficou o alinhamento global",
    );
    usado = { ...global, campo: null, passadas: 0 };
    rv = null;
  }
  const r = usado.r;
  const Bw = usado.W.img, valido = usado.W.valido;
  marca("blocos");
  // a sobra que vale (p90 e máximo) é a maior entre a grade do ajuste e a grade deslocada
  const sobra = rv && rv.p90 > r.p90 ? rv.p90 : r.p90;
  const sobraMax = rv && rv.maximo > r.maximo ? rv.maximo : r.maximo;
  const sxIA = (al.p.kx * B.w) / A.w, syIA = (al.p.ky * B.h) / A.h;
  const alinhamento = {
    escala: [r3(al.p.kx), r3(al.p.ky)],
    giro_graus: r3((al.p.rot * 180) / Math.PI),
    desloc_px: [r2(al.p.tx / sxIA), r2(al.p.ty / syIA)],
    custo: [r3(al.custoNominal), r3(al.custoFinal)],
    blocos: r.total,
    confiaveis: r.confiaveis,
    sobra_mediana: r.mediana,
    sobra_p90: sobra,
    sobra_max: sobraMax,
    campo_local: !!usado.campo,
    ...(usado.campo ? { passadas: usado.passadas, ajuste_p90: r.p90, entre_blocos: { blocos: rv.total, confiaveis: rv.confiaveis, sobra_p90: rv.p90, sobra_max: rv.maximo } } : {}),
    ...(descartado ? { campo_descartado: descartado } : {}),
    global: { confiaveis: global.r.confiaveis, sobra_p90: global.r.p90 },
  };

  // ---- 2. conferência do alinhamento
  let recusa = null;
  if (r.confiaveis < BLOCOS_MIN) {
    recusa = `só ${r.confiaveis} de ${r.total} blocos batem com a foto (o mínimo é ${BLOCOS_MIN}): a IA refez a cena em vez de editar a foto e as âncoras não seguraram`;
  } else if (sobra > SOBRA_MAX) {
    recusa = `sobra de alinhamento de ${num(sobra, 2)} px (p90 dos blocos que batem; o limite é ${num(SOBRA_MAX, 0)} px)${
      usado.campo ? ", mesmo com o campo local" : descartado ? ", com o campo local descartado por falta de blocos para conferir" : ""
    }: a IA deformou a foto`;
  } else if (sobra > SOBRA_BOA) {
    avisos.push(`sobra de alinhamento de ${num(sobra, 2)} px (p90)${usado.campo ? " depois do campo local" : descartado ? " no alinhamento global" : ", com o campo local desligado"}: olhe as arestas retas na borda da área da IA (beiral, muro, poste), que podem sair dobradas`);
  }
  const forcar = !!(recusa && a["mesmo-assim"]);
  const base = {
    arquivo: rel(p.raiz, arqBase),
    bytes: stBase.size,
    data: new Date(stBase.mtimeMs).toISOString(),
    dimensoes: `${A.w}x${A.h}`,
  };
  const ia = { arquivo: rel(p.raiz, arqIA), bytes: stIA.size, data: new Date(stIA.mtimeMs).toISOString(), dimensoes: `${B.w}x${B.h}` };
  const parametros = { ...cfg };

  if (recusa && !forcar) {
    // antes | IA alinhada, com os blocos que bateram em verde
    folhaPaineis([A, Bw], [nomeBase, `IA alinhada: ${r.confiaveis} de ${r.total} blocos batem`], arqFolha, (buf, W, topo, passo) => {
      for (const b of r.blocos) if (b.confiavel) moldura(buf, W, passo + (b.x >> 1), topo + (b.y >> 1), r.T >> 1, r.T >> 1, [60, 220, 90]);
    });
    rmSync(arqBorda, { force: true });
    // a recusa não grava composto: o que está no disco é de uma rodada anterior. A entrada nova guarda de que imagem da
    // IA e de que base ele saiu (composto_de), para o compostoVelho() saber se ele é desta imagem
    const ant = existsSync(saida) ? entradaAnterior(p, chave) : null;
    const compostoAnterior = !ant ? null : ant.status === "recusado" ? ant.composto_de || null : ant.ia ? { ia: ant.ia, ...(ant.base ? { base: ant.base } : {}) } : null;
    registrar(p, chave, {
      status: "recusado", motivo: recusa, data: new Date().toISOString(), ia, base, composto: null,
      ...(existsSync(saida) ? { composto_de: compostoAnterior } : {}), alinhamento, parametros,
      segundos: r2((Date.now() - t0) / 1000), tempos, memoria_mb: Math.round(process.resourceUsage().maxRSS / 1024),
    });
    const emUso = arquivoFinal(p, foto.id, camada);
    const desta = !!(compostoAnterior && compostoAnterior.ia && compostoAnterior.ia.bytes === stIA.size);
    console.log(JSON.stringify({
      foto: foto.id, camada, status: "recusado", motivo: recusa, composto: null,
      em_uso: rel(p.raiz, emUso), folha: rel(p.raiz, arqFolha),
      blocos: `${r.confiaveis} de ${r.total}`, sobra_p90: sobra, campo_local: !!usado.campo, avisos,
      proximo: `Gere a imagem de novo segurando a geometria (mesma câmera, âncoras no lugar) e rode o compor.mjs outra vez. ${
        emUso !== saida
          ? "Até lá o vídeo e a entrega usam a imagem da IA como está."
          : desta
            ? "Até lá continua em uso o composto anterior, desta mesma imagem."
            : "Até lá o vídeo e a entrega usam um composto anterior, feito de outra imagem da IA (o build avisa)."
      } Para salvar só uma parte (céu, piso), marque 'limitar' ou 'excluir' e repita com --mesmo-assim, olhando a folha inteira.`,
    }, null, 2));
    process.exitCode = 2;
    return;
  }
  if (forcar) avisos.push(`recusado (${recusa}), mas composto por causa do --mesmo-assim: confira a folha inteira e o recorte da borda`);

  // ---- 3. máscara
  const mk = fazerMascara(A, Bw, valido, cfg, rets);
  marca("mascara");
  if (mk.info.area > AREA_AVISO) {
    avisos.push(`a IA mexeu em ${num(mk.info.area * 100, 0)}% da foto (mais da metade): confira na folha se ela refez algo fora do pedido (céu, gramado, vizinho) e use 'limitar' ou 'excluir'`);
  } else if (mk.info.area < 0.002) {
    avisos.push("quase nada mudou entre a foto e a imagem da IA: o composto é praticamente a foto; a obra ficou de fora da imagem?");
  }
  // a mudança da IA que atravessa a borda de uma zona (limitar ou excluir), em px do projeto (os do grade.mjs)
  const cortes = mk.cortes.map((c) => ({
    zona: c.zona,
    retangulo: c.n,
    lado: c.lado,
    ...(c.horiz
      ? { x: [Math.round(c.de / sx), Math.round(c.ate / sx)], y: Math.round(c.fixo / sy) }
      : { x: Math.round(c.fixo / sx), y: [Math.round(c.de / sy), Math.round(c.ate / sy)] }),
    px: Math.round(c.px / (c.horiz ? sx : sy)),
    deltaE: c.dE,
  }));
  if (cortes.length) {
    const onde = (c) =>
      `${c.zona} ${c.retangulo}, lado ${c.lado}: ${Array.isArray(c.x) ? `x ${c.x[0]} a ${c.x[1]}, y ${c.y}` : `y ${c.y[0]} a ${c.y[1]}, x ${c.x}`}, ΔE ${num(c.deltaE, 0)}`;
    avisos.push(
      `a mudança da IA passa da borda da zona em ${cortes.length === 1 ? "1 trecho" : `${cortes.length} trechos`} ` +
        `(${cortes.slice(0, 3).map(onde).join("; ")}${cortes.length > 3 ? `; e mais ${cortes.length - 3}` : ""}): ali o composto ` +
        "corta em linha reta (em amarelo na folha). ΔE acima de uns 20 costuma ser objeto novo cortado: aumente o 'limitar' " +
        "ou diminua o 'excluir' até envolver o objeto inteiro e rode de novo. Grama, cerca ou parede só repintadas podem ficar",
    );
  }

  // ---- 4. cor e grão
  const cc = corrigirCor(A, Bw, mk.bin, valido, mk.alfa, cfg);
  if (cc.info.aviso) avisos.push(`cor: ${cc.info.aviso}`);
  const gr = devolverGrao(A, cc.img, mk.alfa, cfg.grao);
  marca("cor_grao");

  // ---- 5. composição
  const n = A.w * A.h, C = novaImg(A.w, A.h), alfa = mk.alfa;
  for (let c = 0; c < 3; c++) {
    const pa = A.c[c], pb = gr.img.c[c], o = C.c[c];
    for (let i = 0; i < n; i++) o[i] = alfa[i] * pb[i] + (1 - alfa[i]) * pa[i];
  }
  const bytesC = paraBytes(C);
  let iguais = 0, difFora = 0;
  for (let i = 0, j = 0; i < n; i++, j += 3) {
    const dd = Math.max(Math.abs(bytesC[j] - bytesA.dados[j]), Math.abs(bytesC[j + 1] - bytesA.dados[j + 1]), Math.abs(bytesC[j + 2] - bytesA.dados[j + 2]));
    if (dd === 0) iguais++;
    else if (alfa[i] === 0 && dd > difFora) difFora = dd;
  }
  if (difFora > 0) avisos.push(`fora da máscara o composto difere da foto em até ${difFora} (devia ser 0): avise quem mantém o plugin`);
  const tmp = saida.replace(/\.png$/i, ".tmp.png");
  gravarRgb(bytesC, A.w, A.h, tmp);
  renameSync(tmp, saida);
  marca("composto");

  // ---- folhas e registro
  // os cortes na borda das zonas vão em amarelo sobre o painel da área da IA (o 4º, em meia resolução)
  const marcarCortes = (buf, W, topo, passo) => {
    const x0 = 3 * passo, pw = A.w >> 1, ph = A.h >> 1;
    for (const c of mk.cortes) {
      for (let t = c.de; t <= c.ate; t++) {
        const cx = (c.horiz ? t : c.fixo) >> 1, cy = (c.horiz ? c.fixo : t) >> 1;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const x = cx + dx, y = cy + dy;
            if (x >= 0 && x < pw && y >= 0 && y < ph) buf.set([255, 220, 0], ((topo + y) * W + x0 + x) * 3);
          }
        }
      }
    }
  };
  folhaPaineis(
    [A, Bw, C, painelMascara(A, alfa)],
    [nomeBase, "IA alinhada", "composto", cortes.length ? "área da IA; corte em amarelo" : "área da IA (vermelho)"],
    arqFolha,
    cortes.length ? marcarCortes : undefined,
  );
  const em = piorEmenda(A, C, alfa);
  if (em) {
    recorteBorda(A, Bw, C, alfa, em, arqBorda, camada === "depois" ? "antes" : "base");
    if (em.pior > EMENDA_AVISO) avisos.push(`a pior emenda tem ΔE ${num(em.pior, 1)} (acima de ${EMENDA_AVISO}): olhe o recorte da borda; se aparecer, ajuste 'excluir' ou 'incluir' ali`);
  } else {
    rmSync(arqBorda, { force: true });
  }
  const status = forcar ? "forcado" : "composto";
  const mascara = {
    area: mk.info.area,
    area_bruta: mk.info.areaBruta,
    identica: r3(iguais / n),
    retangulos: { limitar: rets.limitar.length, excluir: rets.excluir.length, incluir: rets.incluir.length },
    normalizacao: mk.info.normalizacao,
    deltaE: mk.info.deltaE,
    ...(mk.info.estrutura ? { estrutura: mk.info.estrutura } : {}),
    cortes,
  };
  const emenda = em ? { pior: em.pior, tipica: em.tipica, recorte: [em.x, em.y, em.lado, em.lado] } : null;
  registrar(p, chave, {
    status, ...(forcar ? { motivo: recusa } : {}), data: new Date().toISOString(), ia, base, composto: rel(p.raiz, saida),
    alinhamento, mascara, emenda, cor: cc.info, grao: gr.info, parametros, avisos,
    segundos: r2((Date.now() - t0) / 1000), tempos, memoria_mb: Math.round(process.resourceUsage().maxRSS / 1024),
  });
  console.log(JSON.stringify({
    foto: foto.id, camada, status, composto: rel(p.raiz, saida), em_uso: rel(p.raiz, arquivoFinal(p, foto.id, camada)),
    folha: rel(p.raiz, arqFolha), borda: em ? rel(p.raiz, arqBorda) : null,
    blocos: `${r.confiaveis} de ${r.total}`, sobra_p90: sobra, campo_local: !!usado.campo,
    area_ia: mascara.area, identica: mascara.identica, emenda_pior: emenda ? emenda.pior : null, cortes_na_borda: cortes.length,
    grao: Array.isArray(gr.info.somado) ? Math.max(0, ...gr.info.somado) : gr.info.somado, avisos,
    proximo:
      "Olhe a folha e o recorte da borda (Read). Objeto novo cortado em linha reta na borda de uma zona (amarelo na folha): " +
      "aumente o 'limitar' ou diminua o 'excluir' até envolver o objeto inteiro; cortado no meio da área: baixe 'estrutura' " +
      "(menor pega mais) ou use 'incluir'; mancha de IA no céu ou na grama: 'excluir' ou 'limitar'; remoção pedida que " +
      "voltou: 'incluir'; aresta dobrada: gere de novo. Ajuste em foto.composicao (px da preparada, lidos no grade.mjs) e " +
      "rode de novo. A pessoa aprova o composto, não a imagem da IA.",
  }, null, 2));
});
