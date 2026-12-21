#!/usr/bin/env node
// Monta o vídeo HyperFrames de um projeto antes-e-depois.
// Lê <projeto>/projeto.json e escreve <projeto>/video/index.html e video/compositions/*.html; copia a fonte da
// skill, os efeitos sonoros da skill media-use (se estiver instalada) e a trilha (se houver).
// O visual de cada ramo vem do pacote <pacote>.mjs (primeiro em <pasta de trabalho>/ramos/, depois em scripts/ramos/);
// câmera, setas, gancho, final, trocas de cena e agendador de efeitos ficam aqui. O que o projeto.json não traz é
// calculado (references/cenas-e-tempos.md).
// Uso: node build.mjs <projeto>
import { existsSync, mkdirSync, writeFileSync, copyFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, resolve, relative, basename, dirname, isAbsolute, extname } from "node:path";
import { pathToFileURL } from "node:url";
import { carregarProjeto, pastas, fotos, camadas, arquivoFinal, avisoCompostoVelho, acharSkillTerceiro, depoisReal, lerJson, SKILL_DIR, W, H } from "./lib/projeto.mjs";
import { pastaRamos, ramosDaPessoa } from "./lib/config.mjs";

const USO = `Uso: node build.mjs <projeto>
Lê <projeto>/projeto.json e gera <projeto>/video/ (index.html, compositions/ e assets/).
Depois confira com: node hf.mjs "<projeto>/video" check`;

const r2 = (x) => Math.round(x * 100) / 100;
const css = (s) => s.replace(/\s+/g, " ").trim();
const num = (v) => typeof v === "number" && Number.isFinite(v);
const ponto = (v) => Array.isArray(v) && v.length === 2 && v.every(num);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const barra = (s) => s.split("\\").join("/");
const FONTE = `@font-face{font-family:'Permanent Marker';src:url('assets/fonts/PermanentMarker.woff2') format('woff2');font-display:block}`;

// duração de cada efeito no vídeo, em s (o whoosh-cinematic é cortado em 1,2 s, com fade-out de 0,4 s)
const DUR_SFX = { pop: 0.72, whoosh: 0.57, "whoosh-short": 0.57, "whoosh-cinematic": 1.2, "impact-bass-1": 2.12, "click-soft": 0.37 };
const FADE_SFX = { "whoosh-cinematic": 0.4 };

// área segura comum a Reels, Shorts e TikTok na tela 1080x1920 (a mesma conta do 'check' da HyperFrames):
// y de 288 a 1248; x de 120 a 888, e só até 780 quando a caixa desce abaixo de y=840 (faixa de baixo do TikTok)
const SEGURA = { topo: 288, base: 1248, esq: 120, dir: 888, dirBaixo: 780, faixaBaixa: 840 };

// ---------------------------------------------------------------- medidas de texto (Permanent Marker)
// largura de avanço de cada caractere, em milésimos de em (tabela hmtx da fonte); acento usa a letra base
const LARGURAS = (() => {
  const chars = "0123456789 !\"#%&'()*+,-./:;?@ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz·–—";
  const ws = [687, 322, 650, 562, 582, 580, 501, 576, 537, 529, 370, 261, 492, 703, 644, 600, 266, 361, 361, 674, 579, 204,
    609, 229, 401, 241, 245, 557, 732, 702, 687, 611, 589, 627, 575, 789, 695, 516, 669, 776, 633, 974, 685, 744, 640, 744,
    646, 576, 607, 695, 584, 994, 623, 493, 664, 581, 573, 514, 497, 521, 455, 652, 582, 320, 534, 646, 533, 814, 564, 629,
    524, 625, 541, 464, 479, 585, 485, 825, 507, 400, 548, 227, 589, 879];
  const m = new Map();
  [...chars].forEach((c, i) => m.set(c, ws[i] / 1000));
  return m;
})();

function larguraEm(texto) {
  let s = 0;
  for (const ch of String(texto)) s += LARGURAS.get(ch) ?? LARGURAS.get(ch.normalize("NFD")[0]) ?? 0.6;
  return s;
}

// quebra em palavras como o navegador faz numa largura máxima: número de linhas e largura da linha mais larga
function quebrar(texto, size, max) {
  const esp = larguraEm(" ") * size;
  let linhas = 1, atual = 0, maior = 0;
  for (const p of String(texto).trim().split(/\s+/)) {
    const w = larguraEm(p) * size;
    if (atual && atual + esp + w > max) { maior = Math.max(maior, atual); linhas++; atual = w; } else atual += (atual ? esp : 0) + w;
  }
  return { linhas, larg: Math.max(maior, atual) };
}

// caixa da etiqueta sem girar: w, h = papel inteiro; tw = largura do texto (linha mais larga); linhas
function medir(texto, size, pk, largura) {
  const c = pk.caixa;
  const pad = (c.padEsqEm + c.padDirEm) * size;
  let tw = larguraEm(texto) * size, linhas = 1, w = tw + pad;
  if (largura && w > largura) {
    const q = quebrar(texto, size, largura - pad);
    linhas = q.linhas; tw = q.larg; w = largura;
  }
  return { w: Math.round(w), h: Math.round((linhas * c.linhaEm + c.padTopoEm + c.padBaseEm) * size), tw, linhas };
}

// gira os cantos de um retângulo em torno de (ox, oy) e devolve a caixa alinhada aos eixos
function girar(l, t, r, b, ox, oy, rot) {
  const a = (rot * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a);
  const pts = [[l, t], [r, t], [l, b], [r, b]].map(([px, py]) => [ox + (px - ox) * co - (py - oy) * si, oy + (px - ox) * si + (py - oy) * co]);
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

// o ponto cai dentro do papel da etiqueta (girada)?
function cobreAlvo(el, [ax, ay], pk) {
  const { w, h } = medir(el.bruto, el.size, pk, el.largura);
  const ox = el.x + pk.caixa.origem[0] * w, oy = el.y + pk.caixa.origem[1] * h;
  const a = (-(el.rot || 0) * Math.PI) / 180;
  const px = ox + (ax - ox) * Math.cos(a) - (ay - oy) * Math.sin(a);
  const py = oy + (ax - ox) * Math.sin(a) + (ay - oy) * Math.cos(a);
  return px > el.x && px < el.x + w && py > el.y && py < el.y + h;
}

// só o texto (sem o padding), já girado: é o que o 'check' da HyperFrames mede para a área segura.
// Cada linha ocupa a área da fonte (ascendente 1136 + descendente 325, em 1024), centrada no line-height.
const ASC = 1136 / 1024, DESC = 325 / 1024;
function caixaTexto(el, pk) {
  const c = pk.caixa, s = el.size;
  const { w, h, tw, linhas } = medir(el.bruto, s, pk, el.largura);
  const l = el.x + c.padEsqEm * s;
  const t = el.y + c.padTopoEm * s + ((c.linhaEm - ASC - DESC) / 2) * s;
  const b = t + ((linhas - 1) * c.linhaEm + ASC + DESC) * s;
  return girar(l, t, l + tw, b, el.x + c.origem[0] * w, el.y + c.origem[1] * h, el.rot || 0);
}

const cruza = (a, b, folga = 0) => a.left < b.right + folga && b.left < a.right + folga && a.top < b.bottom + folga && b.top < a.bottom + folga;

// bordas da área segura que a caixa de texto passa (mesma regra do 'check', com 2 px de folga para a estimativa)
function foraDaArea(b) {
  const F = 2;
  const fora = [];
  if (b.top < SEGURA.topo - F) fora.push(`de cima (começa em y≈${Math.round(b.top)}; o limite é ${SEGURA.topo})`);
  if (b.bottom > SEGURA.base + F) fora.push(`de baixo (vai até y≈${Math.round(b.bottom)}; o limite é ${SEGURA.base})`);
  if (b.left < SEGURA.esq - F) fora.push(`da esquerda (começa em x≈${Math.round(b.left)}; o limite é ${SEGURA.esq})`);
  const lim = b.bottom > SEGURA.faixaBaixa + F ? SEGURA.dirBaixo : SEGURA.dir;
  if (b.right > lim + F) fora.push(`da direita (vai até x≈${Math.round(b.right)}; o limite é ${lim}${lim === SEGURA.dirBaixo ? " quando o texto desce abaixo de y=840" : ""})`);
  return fora;
}

// maior tamanho de letra (até 'max') para o texto caber numa linha, de x até o limite da direita
function tamanhoQueCabe(texto, x, pk, max) {
  const em = larguraEm(texto) + pk.caixa.padEsqEm + pk.caixa.padDirEm;
  return Math.max(28, Math.min(max, Math.floor((SEGURA.dir - 14 - x) / em)));
}

// maior tamanho (de 'max' até 'min') em que a etiqueta girada fica dentro da área segura, pela conta do aviso;
// o que já cabe no tamanho padrão fica no tamanho padrão
function tamanhoNaArea(el, pk, max, min) {
  for (let s = max; s > min; s--) if (!foraDaArea(caixaTexto({ ...el, size: s }, pk)).length) return s;
  return min;
}

// tempo mínimo de leitura de uma linha (regra 'line_unread' do check da HyperFrames)
function leitura(texto) {
  const p = String(texto || "").trim().split(/\s+/).filter(Boolean).length;
  return p <= 2 ? 0.4 : 0.75 * (0.5 + 0.3 * p);
}

// ---------------------------------------------------------------- tempos de uma cena
// valores explícitos valem como estão; o que faltar sai das regras, na ordem em que cada um depende do anterior.
// Valor que não é número é ignorado com aviso (o pacote só recebe números); "entra": null tira a entrada.
function tempos(c, ctx, pk, avisar) {
  const bruto = c.t && typeof c.t === "object" ? c.t : {};
  const e = {};
  for (const [k, v] of Object.entries(bruto)) {
    if (num(v) || (k === "entra" && v === null)) e[k] = v;
    else avisar(`"t.${k}" deve ser um número de segundos (veio ${JSON.stringify(v)}); usei o valor calculado.`);
  }
  if (c.dur !== undefined && !num(c.dur)) avisar(`"dur" deve ser um número de segundos (veio ${JSON.stringify(c.dur)}); usei o valor calculado.`);
  const val = (k, padrao) => (num(e[k]) ? e[k] : padrao);
  const T = {};
  if ("entra" in e) { if (num(e.entra)) T.entra = e.entra; } // "entra": null tira a entrada com whip
  else if (!ctx.primeira) T.entra = 0;
  if (ctx.temRotulo) T.rotulo = val("rotulo", ctx.abre ? 1.95 : 0.35);
  T.revela = val("revela", val(pk.chaveRevela, ctx.abre ? 2.15 : ctx.temRotulo ? 1.4 : 0.8));
  T.notas = val("notas", r2(T.revela + 1.6));
  T.passo = val("passo", 0.7);
  const n = ctx.n;
  let espera = n >= 3 ? 1.0 : n === 2 ? 1.1 : 1.3;
  if (ctx.abre) espera -= 0.15;
  espera = Math.max(espera, leitura(ctx.ultimaNota) - 0.28);
  T.saiNotas = val("saiNotas", n ? r2(T.notas + 0.6 + (n - 1) * T.passo + espera) : r2(T.notas + 0.6));
  const saidaPadrao = ctx.temExtra ? pk.extra.tempos(T, e) : r2(T.saiNotas + (ctx.abre ? 2.1 : ctx.temRotulo ? 1.0 : 0.4));
  let dur;
  if (num(c.dur)) { dur = c.dur; T.saida = val("saida", r2(dur - 0.3)); }
  else { T.saida = val("saida", saidaPadrao); dur = r2(T.saida + 0.3); }
  // o que a saída da cena cortaria (com "dur" ou "t.saida" explícitos curtos demais)
  const ajuste = 'aumente "dur" (ou "t.saida"), ou tire os dois para o build calcular';
  if (T.saida < T.saiNotas) avisar(`a cena sai em ${T.saida} s, antes de as notas saírem (${T.saiNotas} s): ${ajuste}.`);
  if (num(T.luz) && T.saida < r2(T.luz + 0.6)) avisar(`a luz acende em ${T.luz} s e a cena sai em ${T.saida} s, sem tempo de ver a noite (pelo menos ${r2(T.luz + 0.6)} s): ${ajuste}.`);
  if (num(T.decor) && T.saida < r2(T.decor + 1.7)) avisar(`os móveis sobem em ${T.decor} s e a cena sai em ${T.saida} s, antes de eles assentarem (pelo menos ${r2(T.decor + 1.7)} s): ${ajuste}.`);
  return { T, dur };
}

// ---------------------------------------------------------------- etiquetas e setas automáticas
// pontos ao longo da seta (curva quadrática de 'de' até 'alvo', controle 'c')
const pontosDaCurva = (de, c, alvo, n = 24) => Array.from({ length: n + 1 }, (_, k) => {
  const t = k / n, u = 1 - t;
  return [u * u * de[0] + 2 * u * t * c[0] + t * t * alvo[0], u * u * de[1] + 2 * u * t * c[1] + t * t * alvo[1]];
});
const dentro = ([x, y], b, f = 0) => x > b.left - f && x < b.right + f && y > b.top - f && y < b.bottom + f;

// posição padrão de uma nota: perto do alvo (acima dele quando cabe, senão abaixo), dentro da área segura,
// sem cobrir o alvo, os outros alvos, o rótulo, as outras notas nem as setas delas, e sem a própria seta
// passar por baixo de outra etiqueta
function posicionarNota(n, size, rot, pk, ocupado) {
  const { w, h } = medir(n.texto, size, pk);
  const [ax, ay] = n.alvo;
  const GAP = 120, Y0 = SEGURA.topo + 12, Y1 = SEGURA.base - 14 - h, X0 = 140;
  // o texto (girado) cabe na área segura, com 6 px de folga? (abaixo de y=840 o limite da direita é 780)
  const cabe = (x, y) => {
    const b = caixaTexto({ bruto: n.texto, x, y, rot, size }, pk);
    const lim = b.bottom > SEGURA.faixaBaixa ? SEGURA.dirBaixo : SEGURA.dir;
    return b.left >= SEGURA.esq + 6 && b.right <= lim - 6 && b.top >= SEGURA.topo + 6 && b.bottom <= SEGURA.base - 6;
  };
  const acima = ay - GAP - h;
  const ideal = acima >= Y0 ? acima : ay + GAP;
  const cands = [];
  for (let y = Y0; y <= Y1; y += 10) cands.push(y);
  cands.sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal) || a - b);
  const xDesejado = Math.max(X0, Math.round((ax - w / 2) / 10) * 10);
  for (const y of cands) {
    let x = xDesejado;
    while (x > X0 && !cabe(x, y)) x -= 10;
    if (!cabe(x, y)) continue;
    const b = { left: x, top: y, right: x + w, bottom: y + h };
    if (ocupado.etiquetas.some((o) => cruza(b, o, 18)) || ocupado.alvos.some((o) => cruza(b, o, 18))) continue;
    if (ax > b.left - 40 && ax < b.right + 40 && ay > b.top - 40 && ay < b.bottom + 40) continue;
    if (ocupado.tracos.some((pts) => pts.some((q) => dentro(q, b, 10)))) continue;
    const de = saidaDaSeta([x, y], w, h, rot, n.alvo, pk);
    if (pontosDaCurva(de, curva(de, n.alvo), n.alvo).slice(2).some((q) => ocupado.etiquetas.some((o) => dentro(q, o, 6)))) continue;
    return [x, y];
  }
  // nada coube: fica o mais perto do ideal (o build avisa que sai da área segura)
  return [X0, Math.round(Math.max(Y0, Math.min(ideal, Y1)) / 10) * 10];
}

// onde a seta nasce: na borda da etiqueta voltada para o alvo (de baixo, de cima ou do lado), 4 px para dentro,
// girada junto com a etiqueta
function saidaDaSeta(etq, w, h, rot, alvo, pk) {
  const [x, y] = etq, [ax, ay] = alvo;
  const m = Math.min(40, w / 4);
  let px, py;
  if (ay > y + h) { px = Math.max(x + m, Math.min(ax, x + w - m)); py = y + h - 4; }
  else if (ay < y) { px = Math.max(x + m, Math.min(ax, x + w - m)); py = y + 4; }
  else { py = y + h / 2; px = ax >= x + w / 2 ? x + w - 4 : x + 4; }
  const ox = x + pk.caixa.origem[0] * w, oy = y + pk.caixa.origem[1] * h;
  const a = (rot * Math.PI) / 180;
  const dx = px - ox, dy = py - oy;
  return [Math.round(ox + dx * Math.cos(a) - dy * Math.sin(a)), Math.round(oy + dx * Math.sin(a) + dy * Math.cos(a))];
}

// controle da curva: sai mais de lado e chega mais de frente no alvo
const curva = (de, alvo) => [Math.round(de[0] + 0.65 * (alvo[0] - de[0])), Math.round(de[1] + 0.35 * (alvo[1] - de[1]))];

// O traço se desenha com pathLength="1000" e o tracejado de 1000. Com o comprimento 1, o render arredonda o
// strokeDashoffset para inteiro e o traço pulava de vazio para cheio na metade do tempo em vez de se desenhar.
function seta(id, de, c, alvo) {
  const [x1, y1] = de, [cx, cy] = c, [x2, y2] = alvo;
  const ang = Math.atan2(y2 - cy, x2 - cx);
  const L = 34, a = (28 * Math.PI) / 180;
  const p = (s) => [x2 - L * Math.cos(ang + s * a), y2 - L * Math.sin(ang + s * a)].map((v) => v.toFixed(1)).join(" ");
  return `<path id="${id}-l" pathLength="1000" d="M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}"/>` +
    `<path id="${id}-p" pathLength="1000" d="M ${p(1)} L ${x2} ${y2} L ${p(-1)}"/>`;
}

// ---------------------------------------------------------------- projeto.json -> cenas
const ROT_ROTULO = [-3, 2, -2, 2];

function montarGancho(lista, pk) {
  let y = 560;
  return lista.map((g, i) => {
    if (!g || !g.texto) throw new Error(`gancho[${i}] não tem "texto".`);
    const x = num(g.x) ? g.x : 130;
    const size = num(g.size) ? g.size : tamanhoQueCabe(g.texto, x, pk, 92);
    const r = { texto: esc(g.texto), bruto: g.texto, x, y: num(g.y) ? g.y : y, rot: num(g.rot) ? g.rot : i % 2 ? 2 : -3, size };
    y = r.y + medir(g.texto, size, pk).h + 10;
    return r;
  });
}

function montarNotas(lista, cenaId, rotulo, pk) {
  const size = pk.tamanhos.nota;
  const ocupado = { etiquetas: [], alvos: [], tracos: [] };
  if (rotulo) {
    const m = medir(rotulo.bruto, rotulo.size, pk);
    ocupado.etiquetas.push({ left: rotulo.x, top: rotulo.y, right: rotulo.x + m.w, bottom: rotulo.y + m.h });
  }
  lista.forEach((n, i) => {
    if (!n || !n.texto) throw new Error(`a nota ${i + 1} da cena '${cenaId}' não tem "texto".`);
    if (!ponto(n.alvo)) throw new Error(`a nota ${i + 1} ("${n.texto}") da cena '${cenaId}' precisa de "alvo": [x, y] na tela (câmera em 1,04).`);
    ocupado.alvos.push({ left: n.alvo[0] - 24, top: n.alvo[1] - 24, right: n.alvo[0] + 24, bottom: n.alvo[1] + 24 });
  });
  return lista.map((n, i) => {
    const rot = num(n.rot) ? n.rot : i % 2 ? -2 : 2;
    const etqIn = ponto(n.etq) ? n.etq : n.etq && num(n.etq.x) && num(n.etq.y) ? [n.etq.x, n.etq.y] : null;
    const etq = etqIn || posicionarNota(n, size, rot, pk, ocupado);
    const { w, h } = medir(n.texto, size, pk);
    ocupado.etiquetas.push({ left: etq[0], top: etq[1], right: etq[0] + w, bottom: etq[1] + h });
    const de = ponto(n.de) ? n.de : saidaDaSeta(etq, w, h, rot, n.alvo, pk);
    const c = ponto(n.c) ? n.c : curva(de, n.alvo);
    ocupado.tracos.push(pontosDaCurva(de, c, n.alvo));
    return { texto: esc(n.texto), bruto: n.texto, alvo: n.alvo, etq, rot, de, c, size, auto: { etq: !etqIn, de: !ponto(n.de), c: !ponto(n.c) } };
  });
}

function montarCenas(p, pk, avisos) {
  let dirAnt = null, nRot = 0;
  const camExtraPk = pk.extra ? pk.extra.camada : null;
  return fotos(p).map((it, k) => {
    const { area, foto } = it;
    const id = foto.id; // o formato do id já foi conferido por carregarProjeto
    const c = foto.cena && typeof foto.cena === "object" ? foto.cena : {};
    const cams = camadas(foto);
    if (!cams.includes("depois")) throw new Error(`a foto '${id}' precisa da camada "depois" (campo "camadas").`);
    const temExtra = !!camExtraPk && cams.includes(camExtraPk);
    for (const x of cams) if (x !== "antes" && x !== "depois" && x !== camExtraPk)
      avisos.push(`a camada '${x}' da foto '${id}' não é usada pelo pacote '${pk.nome}': fica fora do vídeo.`);

    // rótulo: a 1ª foto de cada área mostra o rótulo da área ("rotulo": null na cena tira)
    let rotulo = null;
    const cr = c.rotulo && typeof c.rotulo === "object" ? c.rotulo : {};
    const textoRot = c.rotulo === null ? null : cr.texto !== undefined ? cr.texto : it.primeiraDaArea ? area.rotulo : null;
    if (textoRot) {
      const x = num(cr.x) ? cr.x : pk.rotulo.x, y = num(cr.y) ? cr.y : pk.rotulo.y;
      const rot = num(cr.rot) ? cr.rot : ROT_ROTULO[nRot % ROT_ROTULO.length];
      // sem "size", o maior que cabe na área segura, do tamanho do pacote até o das notas
      const size = num(cr.size) ? cr.size : tamanhoNaArea({ bruto: textoRot, x, y, rot }, pk, pk.tamanhos.rotulo, pk.tamanhos.nota);
      rotulo = { texto: esc(textoRot), bruto: textoRot, x, y, rot, size };
      nRot++;
    }
    const gancho = k === 0 && Array.isArray(p.gancho) && p.gancho.length ? montarGancho(p.gancho, pk) : null;

    // etiqueta da camada extra ("extra": null tira; texto "" também)
    let extra = null;
    if (temExtra && c.extra !== null) {
      const e = c.extra && typeof c.extra === "object" ? c.extra : {};
      const texto = e.texto !== undefined ? e.texto : pk.extra.texto;
      if (texto) extra = { texto: esc(texto), bruto: texto, x: num(e.x) ? e.x : pk.extra.x, y: num(e.y) ? e.y : pk.extra.y,
        rot: num(e.rot) ? e.rot : pk.extra.rot, size: num(e.size) ? e.size : pk.tamanhos.extra };
    } else if (!temExtra && c.extra) {
      avisos.push(`a cena '${id}' tem "extra", mas a foto não tem a camada '${camExtraPk || "extra"}': a etiqueta fica de fora.`);
    }

    const oposto = (d) => pk.sentidos[(pk.sentidos.indexOf(d) + 1) % pk.sentidos.length];
    const dir = c.dir !== undefined ? c.dir : dirAnt ? oposto(dirAnt) : pk.sentidos[0];
    if (!pk.sentidos.includes(dir)) throw new Error(`cena '${id}': "dir" deve ser ${pk.sentidos.map((s) => `"${s}"`).join(" ou ")} no pacote '${pk.nome}'.`);
    dirAnt = dir;

    if (!Array.isArray(c.notas)) avisos.push(`a cena '${id}' não tem "notas": sai sem setas.`);
    const notasIn = Array.isArray(c.notas) ? c.notas : [];
    const notas = montarNotas(notasIn, id, rotulo, pk);
    const { T, dur } = tempos(c, { primeira: k === 0, abre: !!gancho, temRotulo: !!rotulo, n: notas.length, temExtra,
      ultimaNota: notas.length ? notas[notas.length - 1].bruto : "" }, pk, (m) => avisos.push(`cena '${id}': ${m}`));
    return {
      id, k, area: area.id, dir, rotulo, gancho, extra, notas, t: T, dur,
      continuaPedido: typeof c.continua === "boolean" ? c.continua : undefined,
      camExtra: temExtra ? camExtraPk : null,
      imgs: { antes: `${id}-antes.jpg`, depois: `${id}-depois.jpg`, extra: temExtra ? `${id}-${camExtraPk}.jpg` : null },
    };
  });
}

// escala da câmera da cena no instante em que o final começa (0,3 s antes do fim dela)
function camNoCorte(s) {
  const T = s.t, t = s.dur - 0.3;
  let v;
  if (t <= T.revela) v = 1 + 0.04 * (t / T.revela);
  else if (t <= T.saiNotas) v = 1.04;
  else v = 1.04 + 0.03 * Math.min(1, (t - T.saiNotas) / (s.dur - T.saiNotas));
  return +v.toFixed(3);
}

const tFinal = (k) => [0.45, 0.65, 1.5, 2.3][k] ?? r2(2.3 + 0.8 * (k - 3));

function sublinhadoPadrao(l, pk) {
  const txt = l.bruto.trim();
  const ult = txt.split(/\s+/).pop();
  const antes = txt.slice(0, txt.lastIndexOf(ult));
  const xa = Math.round(l.x + pk.caixa.padEsqEm * l.size + larguraEm(antes) * l.size);
  const xb = Math.round(xa + larguraEm(ult) * l.size);
  const yb = Math.round(l.y + medir(txt, l.size, pk, l.largura).h);
  return { d: `M ${xa} ${yb + 11} Q ${Math.round((xa + xb) / 2)} ${yb + 1} ${xb} ${yb + 16}`, t: 1.05 };
}

function montarFinal(p, pk, cenas, avisos) {
  const f = p.final && typeof p.final === "object" ? p.final : {};
  if (!f.aviso || typeof f.aviso.texto !== "string" || !f.aviso.texto.trim())
    throw new Error('falta final.aviso.texto: o vídeo sempre leva o aviso de simulação (ex.: "imagens simuladas com IA a partir das fotos da casa").');
  const ultima = cenas[cenas.length - 1];
  const ultimaImg = { foto: ultima.id, camada: ultima.camExtra || "depois" };
  const fundo = f.fundo && f.fundo.foto ? { foto: f.fundo.foto, camada: f.fundo.camada || "depois" } : ultimaImg;
  if (!cenas.some((s) => s.id === fundo.foto)) throw new Error(`final.fundo.foto: '${fundo.foto}' não é o id de nenhuma foto do projeto.`);
  const camadasFundo = camadas(fotos(p).find((x) => x.foto.id === fundo.foto).foto);
  if (!camadasFundo.includes(fundo.camada)) {
    throw new Error(`final.fundo.camada: '${fundo.camada}' não está nas camadas da foto '${fundo.foto}' (${camadasFundo.join(", ")}). ` +
      `Acrescente "${fundo.camada}" em "camadas" dessa foto (e gere a imagem) ou troque a camada do fundo.`);
  }
  const mesma = fundo.foto === ultimaImg.foto && fundo.camada === ultimaImg.camada;
  const continua = typeof f.continua === "boolean" ? f.continua : mesma;
  if (continua && !mesma) avisos.push(`final.continua com fundo ${fundo.foto}-${fundo.camada}, que não é a última imagem da última cena (${ultimaImg.foto}-${ultimaImg.camada}): a troca vai aparecer seca.`);
  const camIni = num(f.camIni) ? f.camIni : continua ? camNoCorte(ultima) : 1.02;
  const camFim = num(f.camFim) ? f.camFim : +(camIni + pk.final.camDelta).toFixed(3);

  const entrada = Array.isArray(f.linhas) ? f.linhas : p.titulo ? [{ texto: String(p.titulo).toUpperCase() }] : [];
  let y = 470;
  const linhas = entrada.map((l, k) => {
    if (!l || !l.texto) throw new Error(`final.linhas[${k}] não tem "texto".`);
    const x = num(l.x) ? l.x : k === 0 ? 130 : 140;
    let size = num(l.size) ? l.size : k === 0 ? 72 : k === 1 ? 48 : 40;
    if (!num(l.size) && k < 2) size = tamanhoQueCabe(l.texto, x, pk, size);
    // com tamanho automático, a linha que não cabe quebra em 640 px; com valores explícitos, nada muda
    let largura = num(l.largura) ? l.largura : undefined;
    if (largura === undefined && !num(l.size) && medir(l.texto, size, pk).w > SEGURA.dir - 14 - x) largura = 640;
    const r = { id: `f${k + 1}`, texto: esc(l.texto), bruto: l.texto, x, y: num(l.y) ? l.y : y, rot: num(l.rot) ? l.rot : k === 0 ? -3 : k % 2 ? 2 : -1,
      size, t: num(l.t) ? l.t : tFinal(k), largura };
    y = r.y + medir(l.texto, size, pk, largura).h + 40;
    return r;
  });
  const a = f.aviso;
  const aviso = { id: "aviso", texto: esc(a.texto), bruto: a.texto, x: num(a.x) ? a.x : 140, y: num(a.y) ? a.y : y, rot: num(a.rot) ? a.rot : -1,
    size: num(a.size) ? a.size : 28, largura: num(a.largura) ? a.largura : 620,
    t: num(a.t) ? a.t : r2(Math.max(tFinal(linhas.length), linhas.length ? linhas[linhas.length - 1].t + 0.8 : 0)) };
  if (aviso.size < 28) avisos.push(`o aviso do final está com ${aviso.size} px: o mínimo legível no celular é 28 px.`);
  for (const l of linhas) if (l.size < 28) avisos.push(`a linha "${l.bruto}" do final está com ${l.size} px: o mínimo legível é 28 px.`);
  const etqs = [...linhas, aviso];
  // a última linha do vídeo precisa ficar na tela pelo menos 2 s e o tempo de leitura dela (regra do 'check')
  const ultimaEtq = etqs.reduce((a, b) => (b.t >= a.t ? b : a));
  const precisa = r2(ultimaEtq.t + Math.max(2, leitura(ultimaEtq.bruto)) + 0.15);
  const dur = num(f.dur) ? f.dur : Math.max(6.5, r2(ultimaEtq.t + 4.2), precisa);
  if (dur < precisa) avisos.push(`"${ultimaEtq.bruto}" entra em ${ultimaEtq.t} s e o final dura ${dur} s: a última linha precisa de ${Math.max(2, leitura(ultimaEtq.bruto)).toFixed(2)} s na tela. Use final.dur de pelo menos ${Math.ceil(precisa * 10) / 10}.`);
  let sublinhado = null;
  if (f.sublinhado && typeof f.sublinhado === "object") {
    const auto = linhas.length ? sublinhadoPadrao(linhas[0], pk) : null;
    const d = f.sublinhado.d || (auto && auto.d);
    if (d) sublinhado = { d, t: num(f.sublinhado.t) ? f.sublinhado.t : 1.05 };
  } else if (f.sublinhado === undefined && linhas.length) sublinhado = sublinhadoPadrao(linhas[0], pk);
  return { fundo, img: `${fundo.foto}-${fundo.camada}.jpg`, continua, camIni, camFim, linhas, aviso, etqs, dur, sublinhado };
}

// ---------------------------------------------------------------- conferências
// texto fora da área segura (mesma regra do 'check', com 2 px de folga para a estimativa) e etiqueta em cima do alvo
function conferirLayout(cenas, fin, pk, avisos) {
  const ver = (el, onde, dica) => {
    const fora = foraDaArea(caixaTexto(el, pk));
    if (fora.length) avisos.push(`"${el.bruto}" (${onde}) passa da borda ${fora.join(" e da borda ")} da área segura de Reels, Shorts e TikTok: ${dica}.`);
  };
  for (const s of cenas) {
    if (s.rotulo) ver(s.rotulo, `cena ${s.id}, rótulo`, `encurte o "rotulo" da área (no tamanho padrão cabem uns 10 caracteres) ou ponha "size" menor em cena.rotulo`);
    (s.gancho || []).forEach((g, i) => ver(g, `gancho, linha ${i + 1}`, "encurte a linha ou divida em duas linhas do gancho"));
    if (s.extra) ver(s.extra, `cena ${s.id}, etiqueta extra`, "mude x e y em cena.extra ou encurte o texto");
    s.notas.forEach((n, i) => {
      const el = { bruto: n.bruto, x: n.etq[0], y: n.etq[1], rot: n.rot, size: n.size };
      ver(el, `cena ${s.id}, nota ${i + 1}`, 'mude "etq" ou encurte o texto');
      if (cobreAlvo(el, n.alvo, pk)) avisos.push(`a etiqueta "${n.bruto}" (cena ${s.id}) fica em cima do alvo da própria seta: mude "etq".`);
    });
  }
  fin.etqs.forEach((x) => ver(x, x.id === "aviso" ? "final, aviso" : `final, linha ${x.id.slice(1)}`, 'encurte o texto, divida em mais linhas ou ponha "largura" menor'));
}

// o aviso do final conta a origem certa das imagens: simulação com IA (proposta) ou fotos reais (obra pronta)
function conferirAviso(p, cenas, fin, avisos) {
  const porId = new Map(fotos(p).map((x) => [x.foto.id, x.foto]));
  const comIA = cenas.filter((s) => !depoisReal(porId.get(s.id)) || s.camExtra).map((s) => s.id);
  const falaIA = /\bIA\b|simula/i.test(fin.aviso.bruto);
  if (!comIA.length && falaIA) {
    avisos.push('todas as fotos do depois são reais ("depois_original") e o aviso do final fala em IA ou simulação: escreva a origem certa, por exemplo "fotos reais do antes e do depois".');
  } else if (comIA.length && !falaIA) {
    avisos.push(`${comIA.join(", ")} ${comIA.length > 1 ? "mostram" : "mostra"} imagem gerada com IA e o aviso do final não diz isso: escreva, por exemplo, "imagens simuladas com IA a partir das fotos".`);
  }
}

// as imagens do vídeo existem? E são as atuais? (uma imagem refeita em geradas/ ou preparadas/ depois do
// preparar_fotos --video deixa a cópia do vídeo velha: aviso, porque nos exemplos a cópia do vídeo é a original).
// A fonte é a imagem em uso (arquivoFinal: o composto do compor.mjs, quando houver); composto velho também avisa.
function conferirImagens(p, cenas, fin, avisos) {
  const d = pastas(p);
  const scripts = join(SKILL_DIR, "scripts");
  const porId = new Map(fotos(p).map((x) => [x.foto.id, x.foto]));
  const faltam = new Map();
  const velhas = new Map();
  const vistos = new Set();
  const ver = (fotoId, camada) => {
    const nomeArq = `${fotoId}-${camada}.jpg`;
    if (vistos.has(nomeArq)) return;
    vistos.add(nomeArq);
    const composto = avisoCompostoVelho(p, fotoId, camada);
    if (composto) avisos.push(composto);
    const destino = join(d.fotosVideo, nomeArq);
    if (!existsSync(destino)) { faltam.set(nomeArq, { fotoId, camada, nomeArq }); return; }
    const fonte = arquivoFinal(p, fotoId, camada);
    if (existsSync(fonte) && statSync(fonte).mtimeMs > statSync(destino).mtimeMs + 1000) {
      if (!velhas.has(fotoId)) velhas.set(fotoId, []);
      velhas.get(fotoId).push(barra(relative(p.raiz, fonte)));
    }
  };
  for (const s of cenas) {
    ver(s.id, "antes");
    ver(s.id, "depois");
    if (s.camExtra) ver(s.id, s.camExtra);
  }
  ver(fin.fundo.foto, fin.fundo.camada);
  for (const [id, fontes] of velhas) {
    avisos.push(`${fontes.join(" e ")} ${fontes.length > 1 ? "são mais novas" : "é mais nova"} que a cópia em video/assets/fotos/: o vídeo sairia com a imagem antiga. ` +
      `Converta de novo: node "${join(scripts, "preparar_fotos.mjs")}" "${p.raiz}" --video --foto ${id} (depois confira os alvos das setas na grade).`);
  }
  if (!faltam.size) return;
  const linhas = [`faltam ${faltam.size} imagens em video/assets/fotos/ (1080x1920):`];
  let preparar = false, gerar = false;
  for (const f of faltam.values()) {
    const fonte = arquivoFinal(p, f.fotoId, f.camada);
    const rel = barra(relative(p.raiz, fonte));
    if (existsSync(fonte)) linhas.push(`  - ${f.nomeArq} (${rel} existe: falta converter)`);
    else if (f.camada === "antes" || (f.camada === "depois" && depoisReal(porId.get(f.fotoId)))) {
      linhas.push(`  - ${f.nomeArq} (falta ${rel}: prepare a foto)`);
      preparar = true;
    } else { linhas.push(`  - ${f.nomeArq} (falta ${rel}: gere a imagem)`); gerar = true; }
  }
  linhas.push("Para resolver:");
  if (preparar) linhas.push(`  node "${join(scripts, "preparar_fotos.mjs")}" "${p.raiz}"   (recorta e borra as fotos de fotos-originais/)`);
  if (gerar) linhas.push(`  node "${join(scripts, "prompt.mjs")}" "${p.raiz}" <foto> --camada <camada>   (depois gere a imagem com a skill gerar-imagem)`);
  linhas.push(`  node "${join(scripts, "preparar_fotos.mjs")}" "${p.raiz}" --video   (converte preparadas/ e geradas/ para video/assets/fotos/)`);
  throw new Error(linhas.join("\n"));
}

// ---------------------------------------------------------------- HTML
function estiloBase(pk) {
  return css(`
    ${FONTE}
    #root{position:absolute;inset:0;overflow:hidden}
    .cena{position:absolute;inset:0;overflow:hidden}
    .cam{position:absolute;inset:0;transform-origin:50% 50%}
    .cam img,.camada img{position:absolute;inset:0;width:${W}px;height:${H}px;object-fit:cover;display:block}
    .camada{position:absolute;inset:0}
    ${pk.cssEtiqueta}
    .riscos{position:absolute;inset:0;width:${W}px;height:${H}px;overflow:visible}
    .riscos path{fill:none;stroke:${pk.laranja};stroke-width:9;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1000;stroke-dashoffset:1000}
    ${pk.cssFim}
  `);
}

// trocas de cena: whip vertical de 0,3 s (com blur de 16 px, ou sem blur no render_leve)
const blur = (leve, px) => (leve ? "" : `, filter: "blur(${px}px)"`);
const whipEntra = (P, leve) => `tl.fromTo("#${P}-cena", { y: ${H}${blur(leve, 16)} }, { y: 0${blur(leve, 0)}, duration: 0.3, ease: "power3.out" }, 0);`;
const whipSai = (P, t, leve) => `tl.fromTo("#${P}-cena", { y: 0${blur(leve, 0)} }, { y: -${H}${blur(leve, 16)}, duration: 0.3, ease: "power3.in", immediateRender: false }, ${t});`;

const fazBate = (pk) => (sel, rot, t) =>
  `tl.fromTo(S("${sel}"), { opacity: 0, scale: 1.12, rotation: ${rot - pk.bate.giro} }, { opacity: 1, scale: 1, rotation: ${rot}, duration: ${pk.bate.dur}, ease: "power4.out" }, ${t});`;

function htmlCena(s, pk, leve) {
  const T = s.t, P = s.id;
  const bate = fazBate(pk);
  const etqs = [
    ...(s.rotulo ? [pk.etiqueta({ id: `${P}-rot`, ...s.rotulo })] : []),
    ...(s.gancho || []).map((g, i) => pk.etiqueta({ id: `${P}-g${i}`, ...g })),
    ...(s.extra ? [pk.etiqueta({ id: `${P}-${pk.extra.id}`, ...s.extra })] : []),
    ...s.notas.map((n, i) => pk.etiqueta({ id: `${P}-n${i}`, texto: n.texto, x: n.etq[0], y: n.etq[1], size: n.size })),
  ].join("\n      ");
  const setas = s.notas.map((n, i) => seta(`${P}-s${i}`, n.de, n.c, n.alvo)).join("");

  const js = [];
  js.push(`const tl = gsap.timeline({ paused: true });`);
  js.push(`const S = (sel) => "#${P}-" + sel;`);
  if (T.entra !== undefined) js.push(whipEntra(P, leve));
  if (s.continua) {
    // continua no final (mesma imagem): não sai com whip, só o rótulo e a etiqueta extra descolam
    for (const q of [...(s.rotulo ? ["rot"] : []), ...(s.extra ? [pk.extra.id] : [])])
      js.push(`tl.to(S("${q}"), { opacity: 0, x: -50, duration: 0.22, ease: "power3.in" }, ${(T.saida - 0.25).toFixed(2)});`);
  } else {
    js.push(whipSai(P, T.saida, leve));
  }
  // câmera: push no "antes" até a revelação, parada nas anotações, push leve no fim
  js.push(`tl.fromTo(S("cam"), { scale: 1 }, { scale: 1.04, duration: ${T.revela}, ease: "none" }, 0);`);
  js.push(`tl.to(S("cam"), { scale: 1.07, duration: ${(s.dur - T.saiNotas).toFixed(2)}, ease: "none" }, ${T.saiNotas});`);
  // gancho: já visível no quadro 0, sai antes do rótulo
  (s.gancho || []).forEach((g, i) => {
    js.push(`tl.set(S("g${i}"), { opacity: 1, rotation: ${g.rot} }, 0);`);
    js.push(`tl.to(S("g${i}"), { opacity: 0, x: -60, rotation: ${g.rot - 8}, duration: 0.22, ease: "power3.in" }, ${(1.7 + i * 0.06).toFixed(2)});`);
  });
  if (s.rotulo) js.push(bate("rot", s.rotulo.rot, T.rotulo));
  js.push(...pk.revelador.js(P, s.dir, T.revela));
  // anotações: linha da seta, ponta, etiqueta batendo; todas saem juntas em saiNotas
  s.notas.forEach((n, i) => {
    const t0 = +(T.notas + i * T.passo).toFixed(2);
    js.push(`tl.to(S("s${i}-l"), { strokeDashoffset: 0, duration: 0.35, ease: "power2.out" }, ${t0});`);
    js.push(`tl.to(S("s${i}-p"), { strokeDashoffset: 0, duration: 0.12, ease: "power2.out" }, ${(t0 + 0.33).toFixed(2)});`);
    js.push(bate(`n${i}`, n.rot, (t0 + 0.42).toFixed(2)));
    for (const q of [`n${i}`, `s${i}-l`, `s${i}-p`]) js.push(`tl.to(S("${q}"), { opacity: 0, duration: 0.2, ease: "power3.in" }, ${(T.saiNotas + i * 0.05).toFixed(2)});`);
  });
  if (s.imgs.extra) js.push(...pk.extra.js({ P, T, etiqueta: s.extra, bate }));
  js.push(`window.__timelines["${P}"] = tl;`);

  return `<template>
  <style>${estiloBase(pk)}
    ${pk.revelador.mascara(P, s.dir)}
  </style>
  <div id="root" data-composition-id="${P}" data-width="${W}" data-height="${H}">
    <div class="cena" id="${P}-cena" data-layout-allow-overflow>
      <div class="cam" id="${P}-cam" data-layout-allow-overflow>
        <div class="camada"><img src="assets/fotos/${s.imgs.antes}" alt=""></div>
        <div class="camada" id="${P}-depois"><img src="assets/fotos/${s.imgs.depois}" alt=""></div>
        ${s.imgs.extra ? pk.extra.html(P, s.imgs.extra) : ""}
      </div>
      <svg class="riscos" viewBox="0 0 ${W} ${H}">${setas}</svg>
      ${pk.revelador.html(P, s.dir, s.k)}
      ${etqs}
    </div>
  </div>
  <script>
    ${js.join("\n    ")}
  </script>
</template>
`;
}

function htmlFinal(f, pk, leve) {
  const P = "final";
  const bate = fazBate(pk);
  const js = [`const tl = gsap.timeline({ paused: true });`, `const S = (sel) => "#${P}-" + sel;`];
  if (!f.continua) js.push(whipEntra(P, leve));
  js.push(`tl.fromTo(S("cam"), { scale: ${f.camIni} }, { scale: ${f.camFim}, duration: ${f.dur}, ease: "none" }, 0);`);
  for (const x of f.etqs) js.push(bate(x.id, x.rot, x.t));
  if (f.sublinhado) js.push(`tl.to(S("sub"), { strokeDashoffset: 0, duration: 0.4, ease: "power2.out" }, ${f.sublinhado.t});`);
  js.push(`window.__timelines["${P}"] = tl;`);
  const etqs = f.etqs.map((x) => pk.etiqueta({ ...x, id: `${P}-${x.id}` })).join("\n      ");
  const sub = f.sublinhado ? `<path id="${P}-sub" pathLength="1000" d="${f.sublinhado.d}" style="stroke-width:11"/>` : "";
  return `<template>
  <style>${estiloBase(pk)}</style>
  <div id="root" data-composition-id="${P}" data-width="${W}" data-height="${H}">
    <div class="cena" id="${P}-cena" data-layout-allow-overflow>
      <div class="cam" id="${P}-cam" data-layout-allow-overflow><div class="camada"><img src="assets/fotos/${f.img}" alt=""></div></div>
      ${etqs}
      <svg class="riscos" viewBox="0 0 ${W} ${H}">${sub}</svg>
    </div>
  </div>
  <script>
    ${js.join("\n    ")}
  </script>
</template>
`;
}

// início de cada cena no vídeo (cada uma entra 0,3 s antes do fim da anterior) e do final
function linhaDoTempo(cenas, fin) {
  const inicios = [];
  let t = 0;
  for (const s of cenas) {
    inicios.push(t);
    t = +(t + s.dur - 0.3).toFixed(2);
  }
  return { inicios, inicioFinal: t, total: +(t + fin.dur).toFixed(2) };
}

// efeitos: pop no rótulo, whoosh alternado na revelação, o som do extra, whoosh-cinematic em cada whip e
// impacto na primeira linha do final. Faixas a partir da 6, alocadas de forma gulosa (nenhum efeito se sobrepõe
// a outro na mesma faixa).
function agendarSons(cenas, fin, tempo, pk, disponiveis) {
  const pedidos = [];
  const som = (arq, at, vol) => pedidos.push({ arq, at: +(+at).toFixed(2), vol });
  cenas.forEach((s, i) => {
    const b = tempo.inicios[i];
    if (s.rotulo) som("pop", b + s.t.rotulo, 0.56);
    som(i % 2 ? "whoosh" : "whoosh-short", b + s.t.revela + pk.sons.revela, 0.5);
    if (s.imgs.extra) for (const x of pk.extra.sons(s.t, b)) som(x.arq, x.at, x.vol);
    if (s.t.entra !== undefined) som("whoosh-cinematic", b, 0.56);
  });
  if (!fin.continua) som("whoosh-cinematic", tempo.inicioFinal, 0.56);
  som("impact-bass-1", tempo.inicioFinal + (fin.linhas.length ? fin.linhas[0].t : fin.aviso.t), 0.72);
  const usados = pedidos.filter((x) => disponiveis.has(x.arq));
  usados.sort((a, b) => a.at - b.at);
  const fimFaixa = [];
  let n = 0;
  return usados.map((x) => {
    const d = disponiveis.get(x.arq) ?? 1;
    let f = fimFaixa.findIndex((fim) => fim <= x.at);
    if (f < 0) { f = fimFaixa.length; fimFaixa.push(0); }
    fimFaixa[f] = x.at + d;
    const fade = FADE_SFX[x.arq] ? ` data-fade-out="${FADE_SFX[x.arq]}"` : "";
    return `<audio id="sfx${++n}" class="clip" src="assets/sfx/${x.arq}.mp3" data-start="${x.at.toFixed(2)}" data-duration="${d}" data-track-index="${6 + f}" data-volume="${x.vol}"${fade}></audio>`;
  });
}

function nomesDeSons(cenas, pk) {
  const s = new Set(["pop", "whoosh", "whoosh-short", "whoosh-cinematic", "impact-bass-1"]);
  if (cenas.some((c) => c.imgs.extra)) for (const x of pk.extra.sons({ cai: 0, luz: 0, decor: 0 }, 0)) s.add(x.arq);
  return [...s];
}

function htmlRaiz(cenas, fin, tempo, audios) {
  let z = 1;
  const hosts = cenas.map((s, i) =>
    `<div id="${s.id}" data-composition-id="${s.id}" data-composition-src="compositions/${s.id}.html" data-start="${tempo.inicios[i]}" data-duration="${s.dur}" data-track-index="${1 + (i % 2)}" data-track-kind="graphics" data-width="${W}" data-height="${H}" style="z-index:${z++}"></div>`);
  hosts.push(`<div id="final" data-composition-id="final" data-composition-src="compositions/final.html" data-start="${tempo.inicioFinal}" data-duration="${fin.dur}" data-track-index="${1 + (cenas.length % 2)}" data-track-kind="graphics" data-width="${W}" data-height="${H}" style="z-index:${z++}"></div>`);
  const sons = audios.length ? `\n      ${audios.join("\n      ")}` : "";
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${W}, height=${H}" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: #151413; }
      #root { position: relative; width: 100%; height: 100%; overflow: hidden; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${tempo.total}" data-width="${W}" data-height="${H}">
      ${hosts.join("\n      ")}${sons}
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = gsap.timeline({ paused: true });
    </script>
  </body>
</html>
`;
}

// ---------------------------------------------------------------- arquivos de apoio
function copiarSeDiferente(de, para) {
  if (existsSync(para) && statSync(para).size === statSync(de).size) return;
  mkdirSync(dirname(para), { recursive: true });
  copyFileSync(de, para);
}

// copia os efeitos usados da skill media-use para video/assets/sfx/; devolve nome -> duração no vídeo
function prepararEfeitos(nomes, dirVideo, avisos) {
  const mu = acharSkillTerceiro("media-use");
  const origem = mu ? join(mu, "audio", "assets", "sfx") : null;
  let manifesto = {};
  try {
    if (origem) manifesto = lerJson(join(origem, "manifest.json"));
  } catch {
    manifesto = {};
  }
  const dur = (n) => DUR_SFX[n] ?? Math.min(2.5, (manifesto[n] && manifesto[n].duration) || 1);
  const ok = new Map();
  const faltando = [];
  for (const n of nomes) {
    const para = join(dirVideo, "assets", "sfx", `${n}.mp3`);
    const de = origem ? join(origem, `${n}.mp3`) : null;
    if (de && existsSync(de)) { copiarSeDiferente(de, para); ok.set(n, dur(n)); }
    else if (existsSync(para)) ok.set(n, dur(n));
    else faltando.push(n);
  }
  if (faltando.length && !mu) avisos.push("não achei a skill media-use (efeitos sonoros): o vídeo sai sem efeitos. Para ter os efeitos, instale o pacote de skills da HyperFrames (veja a skill preparar).");
  else if (faltando.length) avisos.push(`a skill media-use não tem ${faltando.map((n) => `${n}.mp3`).join(", ")}: esses efeitos ficam de fora.`);
  return ok;
}

function prepararTrilha(p, dirVideo, avisos) {
  const t = p.trilha;
  if (!t) return null;
  if (!t.arquivo) { avisos.push('"trilha" sem "arquivo": o vídeo sai sem trilha.'); return null; }
  const abs = resolve(p.raiz, t.arquivo);
  if (!existsSync(abs)) {
    avisos.push(`a trilha ${t.arquivo} não existe: o vídeo sai sem trilha. Baixe uma com scripts/trilha.mjs ou ponha o arquivo nesse caminho.`);
    return null;
  }
  let rel = barra(relative(dirVideo, abs));
  if (rel.startsWith("../") || isAbsolute(rel) || /[^A-Za-z0-9._/-]/.test(rel)) {
    const nome = basename(abs, extname(abs)).normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "trilha";
    const para = join(dirVideo, "assets", "bgm", `${nome}${extname(abs).toLowerCase() || ".mp3"}`);
    copiarSeDiferente(abs, para);
    rel = barra(relative(dirVideo, para));
  }
  return { src: rel, volume: num(t.volume) ? t.volume : 0.75, inicio: num(t.inicio) ? t.inicio : 0 };
}

function escreverSeFaltar(arq, conteudo) {
  if (!existsSync(arq)) writeFileSync(arq, conteudo);
}

// ---------------------------------------------------------------- principal
// o pacote visual vem primeiro da pasta de ramos da pessoa (<pasta de trabalho>/ramos/, que sobrevive às
// atualizações do plugin) e depois da skill (scripts/ramos/)
async function carregarPacote(p, avisos) {
  const nome = p.pacote || p.ramo;
  const dirRamos = join(SKILL_DIR, "scripts", "ramos");
  if (!/^[a-z0-9-]+$/.test(nome)) throw new Error(`nome de pacote visual inválido: '${nome}'.`);
  const daPessoa = join(pastaRamos(), `${nome}.mjs`);
  const daSkill = join(dirRamos, `${nome}.mjs`);
  const arq = existsSync(daPessoa) ? daPessoa : existsSync(daSkill) ? daSkill : null;
  if (!arq) {
    const tem = [...new Set([...readdirSync(dirRamos).filter((f) => f.endsWith(".mjs")).map((f) => f.slice(0, -4)), ...ramosDaPessoa(".mjs")])];
    throw new Error(`não há pacote visual '${nome}' (nem em ${pastaRamos()}, nem em scripts/ramos/ da skill). Ponha no projeto.json o campo "pacote" com o mais parecido: ${tem.join(", ")}.`);
  }
  if (arq === daPessoa && existsSync(daSkill)) {
    avisos.push(`o pacote visual '${nome}' existe na sua pasta de ramos e na skill: usei o seu (${daPessoa}). Se o plugin passou a trazer esse pacote, compare os dois e apague o seu.`);
  }
  let pk;
  try {
    pk = await import(pathToFileURL(arq).href);
  } catch (e) {
    const dica = arq === daPessoa ? " Um pacote fora da skill não pode importar arquivos dela: defina nele as constantes W = 1080 e H = 1920." : "";
    throw new Error(`não consegui carregar o pacote visual ${arq}: ${e.message}.${dica}`);
  }
  const falta = ["sentidos", "chaveRevela", "laranja", "caixa", "tamanhos", "rotulo", "bate", "final", "sons", "cssEtiqueta", "cssFim", "etiqueta", "revelador"]
    .filter((k) => pk[k] === undefined);
  if (falta.length) throw new Error(`o pacote '${nome}' não exporta: ${falta.join(", ")} (veja references/cenas-e-tempos.md).`);
  return { nome, ...pk };
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes("-h") || args.includes("--help")) {
    console.log(USO);
    process.exit(args.length ? 0 : 1);
  }
  const p = carregarProjeto(args[0]);
  const avisos = [];
  const pk = await carregarPacote(p, avisos);
  const leve = p.render_leve === true;

  const cenas = montarCenas(p, pk, avisos);
  if (!cenas[0].gancho) avisos.push('sem "gancho": o quadro 0 (a miniatura nos apps) mostra só a foto. Ponha 1 ou 2 linhas em "gancho".');
  const fin = montarFinal(p, pk, cenas, avisos);
  cenas.forEach((s, i) => { s.continua = s.continuaPedido !== undefined ? s.continuaPedido : i === cenas.length - 1 && fin.continua; });
  conferirLayout(cenas, fin, pk, avisos);
  conferirAviso(p, cenas, fin, avisos);
  conferirImagens(p, cenas, fin, avisos);

  const dirVideo = pastas(p).video;
  const dirComp = join(dirVideo, "compositions");
  mkdirSync(dirComp, { recursive: true });
  copiarSeDiferente(join(SKILL_DIR, "assets", "fonts", "PermanentMarker.woff2"), join(dirVideo, "assets", "fonts", "PermanentMarker.woff2"));
  const disponiveis = prepararEfeitos(nomesDeSons(cenas, pk), dirVideo, avisos);
  const trilha = prepararTrilha(p, dirVideo, avisos);

  const tempo = linhaDoTempo(cenas, fin);
  const audios = agendarSons(cenas, fin, tempo, pk, disponiveis);
  if (trilha) audios.unshift(`<audio id="bgm" class="clip" src="${trilha.src}" data-start="0" data-duration="${tempo.total}" data-media-start="${trilha.inicio}" data-track-index="5" data-volume="${trilha.volume}" data-fade-in="0.4" data-fade-out="1.5"></audio>`);

  const escritos = new Set();
  for (const s of cenas) {
    writeFileSync(join(dirComp, `${s.id}.html`), htmlCena(s, pk, leve));
    escritos.add(`${s.id}.html`);
  }
  writeFileSync(join(dirComp, "final.html"), htmlFinal(fin, pk, leve));
  escritos.add("final.html");
  // composições de cenas que saíram do projeto atrapalham o 'check': remove
  for (const f of readdirSync(dirComp)) if (f.endsWith(".html") && !escritos.has(f)) rmSync(join(dirComp, f));
  writeFileSync(join(dirVideo, "index.html"), htmlRaiz(cenas, fin, tempo, audios));
  escreverSeFaltar(join(dirVideo, "hyperframes.json"), JSON.stringify({
    $schema: "https://hyperframes.heygen.com/schema/hyperframes.json",
    registry: "https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry",
    paths: { blocks: "compositions", components: "compositions/components", assets: "assets" },
    media: { autoProxy: true },
  }, null, 2) + "\n");
  const slug = basename(p.raiz).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "video";
  escreverSeFaltar(join(dirVideo, "meta.json"), JSON.stringify({ id: slug, name: slug }, null, 2) + "\n");
  // valores resolvidos (os automáticos inclusive), para conferir ou copiar para o projeto.json
  writeFileSync(join(dirVideo, "resolvido.json"), JSON.stringify({
    pacote: pk.nome,
    cenas: cenas.map((s, i) => ({
      id: s.id, inicio: tempo.inicios[i], dur: s.dur, dir: s.dir, continua: s.continua, t: s.t,
      rotulo: s.rotulo && { texto: s.rotulo.bruto, x: s.rotulo.x, y: s.rotulo.y, rot: s.rotulo.rot },
      extra: s.extra && { texto: s.extra.bruto, x: s.extra.x, y: s.extra.y, rot: s.extra.rot },
      notas: s.notas.map((n) => {
        const calculado = Object.keys(n.auto).filter((k) => n.auto[k]);
        return { texto: n.bruto, alvo: n.alvo, etq: n.etq, rot: n.rot, c: n.c, de: n.de, ...(calculado.length ? { calculado } : {}) };
      }),
    })),
    gancho: cenas[0].gancho && cenas[0].gancho.map((g) => ({ texto: g.bruto, x: g.x, y: g.y, rot: g.rot, size: g.size })),
    final: {
      inicio: tempo.inicioFinal, dur: fin.dur, fundo: fin.fundo, continua: fin.continua, camIni: fin.camIni, camFim: fin.camFim,
      linhas: fin.linhas.map((l) => ({ texto: l.bruto, x: l.x, y: l.y, rot: l.rot, size: l.size, t: l.t, ...(l.largura ? { largura: l.largura } : {}) })),
      aviso: { texto: fin.aviso.bruto, x: fin.aviso.x, y: fin.aviso.y, rot: fin.aviso.rot, size: fin.aviso.size, t: fin.aviso.t, largura: fin.aviso.largura },
      sublinhado: fin.sublinhado,
    },
    total: tempo.total,
  }, null, 2) + "\n");

  for (const a of avisos) console.warn(`aviso: ${a}`);
  const efeitos = audios.length - (trilha ? 1 : 0);
  console.log(`ok: video/index.html + ${cenas.length} ${cenas.length === 1 ? "cena" : "cenas"} + final, ${String(tempo.total).replace(".", ",")} s` +
    ` (${efeitos} efeitos, ${trilha ? "com" : "sem"} trilha${leve ? ", render leve" : ""}).`);
  console.log(`Confira: node "${join(SKILL_DIR, "scripts", "hf.mjs")}" "${dirVideo}" check`);
}

main().catch((e) => {
  console.error(`erro: ${e.message}`);
  process.exit(1);
});
