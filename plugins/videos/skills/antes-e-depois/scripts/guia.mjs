#!/usr/bin/env node
// Retângulos-guia: desenha os retângulos vermelhos das 'guias' (px da PREPARADA, 1024x1536) sobre
// preparadas/<id>.jpg e grava guias/<id>.jpg. Essa imagem vai para a IA como referência extra: o objeto pedido
// só pode existir dentro do retângulo (e o retângulo não pode aparecer no resultado).
// Também monta conferencia/guias.jpg com todas as guias e o nome do objeto de cada retângulo, para mostrar ao
// cliente e pedir o ok do local ANTES de gerar qualquer imagem.
// Uso: node guia.mjs <projeto> [--foto <id>]
import { existsSync } from "node:fs";
import { join } from "node:path";
import { FH, FW, acharFoto, arquivo, carregarProjeto, fotos, garantirPasta, pastas } from "./lib/projeto.mjs";
import { aviso, executar, lerArgs, rel } from "./lib/cli.mjs";
import { JPG, emLinhas, ff, folha } from "./lib/imagem.mjs";

const ESPESSURA = 8;
const VERMELHO = "0xFF0000";
const ehRet = (v) => Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === "number" && Number.isFinite(n));

// guias validadas e cortadas na borda da preparada
function guiasDaFoto(foto) {
  const out = [];
  for (const g of foto.guias || []) {
    if (!g || !ehRet(g.rect)) {
      throw new Error(`foto '${foto.id}': cada guia deve ser { "rect": [x, y, largura, altura], "objeto": "..." } em px da preparada (1024x1536).`);
    }
    const [x, y, w, h] = g.rect.map(Math.round);
    const x0 = Math.max(0, x), y0 = Math.max(0, y);
    const x1 = Math.min(FW, x + w), y1 = Math.min(FH, y + h);
    if (x1 - x0 < 2 * ESPESSURA || y1 - y0 < 2 * ESPESSURA) {
      aviso(`foto '${foto.id}': a guia [${g.rect.join(", ")}] é pequena demais ou está fora da foto; ignorei.`);
      continue;
    }
    if (x0 !== x || y0 !== y || x1 !== x + w || y1 !== y + h) aviso(`foto '${foto.id}': a guia [${g.rect.join(", ")}] passa da borda; cortei na borda.`);
    if (!g.objeto) aviso(`foto '${foto.id}': guia sem 'objeto'; o prompt não vai dizer o que fica nesse retângulo.`);
    out.push({ rect: [x0, y0, x1 - x0, y1 - y0], objeto: g.objeto || "" });
  }
  return out;
}

function desenhar(p, foto, guias) {
  const origem = arquivo(p, foto.id, "antes");
  if (!existsSync(origem)) throw new Error(`Falta ${rel(p.raiz, origem)}: rode preparar_fotos.mjs primeiro.`);
  const caixas = guias.map(({ rect: [x, y, w, h] }) => `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=${VERMELHO}:t=${ESPESSURA}`);
  // desenha em RGB: em YUV o drawbox entrega um vermelho mais fraco (238,14,14)
  const destino = join(garantirPasta(pastas(p).guias), `${foto.id}.jpg`);
  ff(["-i", origem, "-vf", `format=rgb24,${caixas.join(",")},format=yuvj444p`, ...JPG, destino]);
  console.log(`${foto.id}: ${guias.length} retângulo${guias.length > 1 ? "s" : ""} (${guias.map((g) => g.objeto || "?").join(", ")}) -> ${rel(p.raiz, destino)}`);
}

executar(async () => {
  const a = lerArgs(process.argv.slice(2), { valores: ["foto"] });
  if (a._.length !== 1) throw new Error("Uso: node guia.mjs <projeto> [--foto <id>]");
  const p = carregarProjeto(a._[0]);
  const todas = fotos(p).map((it) => ({ ...it, guias: guiasDaFoto(it.foto) }));
  const alvo = a.foto ? [todas.find((it) => it.foto.id === acharFoto(p, a.foto).foto.id)] : todas;
  const comGuia = alvo.filter((it) => it.guias.length);
  if (!comGuia.length) {
    console.log(a.foto ? `A foto '${a.foto}' não tem 'guias' no projeto.json.` : "Nenhuma foto tem 'guias' no projeto.json.");
    return;
  }
  for (const it of comGuia) desenhar(p, it.foto, it.guias);

  // folha para o cliente: todas as guias desenhadas, com o nome do objeto em cima de cada retângulo
  const itens = todas
    .filter((it) => it.guias.length && existsSync(join(pastas(p).guias, `${it.foto.id}.jpg`)))
    .map((it) => ({
      arquivo: join(pastas(p).guias, `${it.foto.id}.jpg`),
      rotulo: `${it.area.rotulo || it.area.id}: ${it.foto.id}`,
      dims: { w: FW, h: FH },
      textos: it.guias.map((g) => ({ x: g.rect[0], y: g.rect[1], texto: g.objeto || "?", acima: true, tamanho: 26, cor: "white", caixa: "0xD00000@0.92" })),
    }));
  for (const f of folha(emLinhas(itens, 3), join(pastas(p).conferencia, "guias.jpg"), { tw: 540, th: 810, maxLinhas: 2, tamanho: 28, rotuloH: 46 })) {
    console.log(`Folha para confirmar o local com o cliente: ${f}`);
  }
});
