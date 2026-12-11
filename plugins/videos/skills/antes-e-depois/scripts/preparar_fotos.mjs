#!/usr/bin/env node
// Prepara as fotos do cliente para a IA e para o vídeo.
//
// Sem --video: recorte 2:3 (no centro, ou 'recorte' [x, y, largura, altura] em px do ORIGINAL), escala para
// 1024x1536 e borrão forte dentro de cada retângulo de 'borrar' ([x, y, largura, altura] em px da PREPARADA:
// placa de carro, rosto, número da casa). Grava preparadas/<id>.jpg em qualidade alta.
// Obra pronta (foto com 'depois_original'): faz o mesmo com a foto real do depois, com 'recorte_depois' e
// 'borrar_depois', e grava preparadas/<id>-depois.jpg (é o depois do vídeo e da entrega; não se gera com IA).
// Foto de celular guardada deitada com a tag de orientação sai em pé, mesmo com FFmpeg antigo.
// Avisa (sem parar) quando a foto parece ter passado por app de mensagem: lado maior abaixo de 2000 px ou JPEG com
// poucos bytes por pixel. Aí vale pedir o arquivo original.
//
// Com --video: para cada foto e camada gera video/assets/fotos/<id>-<camada>.jpg em 1080x1920
// (scale=-2:1920,crop=1080:1920): o antes (e o depois real) a partir de preparadas/ e as demais camadas a partir
// da imagem em uso de geradas/ (o composto do compor.mjs, quando houver; senão a imagem da IA). Avisa quando uma
// imagem falta, não é 2:3 ou tem composto velho. Não apaga nada.
//
// Uso:
//   node preparar_fotos.mjs <projeto> [--foto <id>]
//   node preparar_fotos.mjs <projeto> --video [--foto <id>]
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  FH, FW, H, W, acharFoto, arquivo, arquivoFinal, arquivoVideo, avisoCompostoVelho, camadas, carregarProjeto, depoisReal, fotos,
  garantirPasta,
} from "./lib/projeto.mjs";
import { aviso, executar, lerArgs, rel } from "./lib/cli.mjs";
import { JPG, avisoComprimidas, dimensoes, ehDoisTres, ff, filtroOrientacao, sinalDeCompressao } from "./lib/imagem.mjs";

// fotos de chegada que parecem comprimidas por app de mensagem (um aviso só, no fim)
const comprimidas = [];

const ehRet = (v) => Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === "number" && Number.isFinite(n));

// recorte 2:3 em px do original: o pedido no campo (recorte ou recorte_depois) ou o maior 2:3 centralizado
function calcularRecorte(foto, campo, w, h) {
  const r = foto[campo];
  if (r == null) {
    if (w / h > 2 / 3) {
      const cw = Math.round((h * 2) / 3);
      return { x: Math.floor((w - cw) / 2), y: 0, w: cw, h, centro: true };
    }
    const ch = Math.round(w * 1.5);
    return { x: 0, y: Math.floor((h - ch) / 2), w, h: ch, centro: true };
  }
  if (!ehRet(r)) throw new Error(`foto '${foto.id}': '${campo}' deve ser null ou [x, y, largura, altura] em px do original.`);
  const [x, y, rw, rh] = r.map(Math.round);
  if (x < 0 || y < 0 || rw <= 0 || rh <= 0 || x + rw > w || y + rh > h) {
    throw new Error(`foto '${foto.id}': o ${campo} [${r.join(", ")}] sai da foto original (${w}x${h}).`);
  }
  const prop = rw / rh;
  if (Math.abs(prop / (2 / 3) - 1) > 0.015) {
    throw new Error(
      `foto '${foto.id}': o ${campo} [${r.join(", ")}] não é 2:3 (largura/altura = ${prop.toFixed(3)}, precisa ser 0,667). ` +
        "Use altura = largura x 1,5.",
    );
  }
  return { x, y, w: rw, h: rh, centro: false };
}

// retângulos de borrão (borrar ou borrar_depois) validados e cortados na borda da preparada (1024x1536)
function retangulosBorrao(foto, campo) {
  const out = [];
  for (const b of foto[campo] || []) {
    if (!ehRet(b)) throw new Error(`foto '${foto.id}': cada item de '${campo}' deve ser [x, y, largura, altura] em px da preparada (1024x1536).`);
    const [bx, by, bw, bh] = b.map(Math.round);
    const x0 = Math.max(0, bx), y0 = Math.max(0, by);
    const x1 = Math.min(FW, bx + bw), y1 = Math.min(FH, by + bh);
    if (x1 - x0 < 4 || y1 - y0 < 4) {
      aviso(`foto '${foto.id}': o borrão [${b.join(", ")}] de '${campo}' é pequeno demais ou está fora da foto (1024x1536); ignorei.`);
      continue;
    }
    if (x0 !== bx || y0 !== by || x1 !== bx + bw || y1 !== by + bh) {
      aviso(`foto '${foto.id}': o borrão [${b.join(", ")}] de '${campo}' passa da borda da foto (1024x1536); cortei na borda.`);
    }
    out.push([x0, y0, x1 - x0, y1 - y0]);
  }
  return out;
}

// uma foto do celular -> 2:3, 1024x1536, com borrões
function prepararImagem(p, foto, { campoOriginal, campoRecorte, campoBorrar, destino, nome }) {
  const original = foto[campoOriginal];
  if (!original) throw new Error(`A foto '${foto.id}' não tem '${campoOriginal}' no projeto.json.`);
  const orig = join(p.raiz, original);
  if (!existsSync(orig)) throw new Error(`Não achei ${original} (foto '${foto.id}', campo '${campoOriginal}').`);
  const d = dimensoes(orig, { exif: true });
  const sinal = sinalDeCompressao(orig, d);
  if (sinal) comprimidas.push({ nome: original, sinal });
  const rc = calcularRecorte(foto, campoRecorte, d.w, d.h);
  if (rc.w < FW * 0.75) aviso(`foto '${nome}': o recorte tem só ${rc.w}x${rc.h} px; ao ampliar para 1024x1536 a foto perde nitidez.`);
  const rets = retangulosBorrao(foto, campoBorrar);
  // tudo em RGB planar (gbrp) para o borrão e a sobreposição não mexerem na faixa de cor do JPEG
  const grafo = [`[0:v]${filtroOrientacao(orig)}crop=${rc.w}:${rc.h}:${rc.x}:${rc.y},scale=${FW}:${FH}:flags=lanczos,setsar=1,format=gbrp[b0]`];
  rets.forEach(([x, y, w, h], i) => {
    const raio = Math.max(1, Math.min(60, Math.ceil(Math.min(w, h) / 2) - 1));
    grafo.push(
      `[b${i}]split=2[m${i}][s${i}]`,
      `[s${i}]crop=${w}:${h}:${x}:${y},boxblur=luma_radius=${raio}:luma_power=3:chroma_radius=${raio}:chroma_power=3[z${i}]`,
      `[m${i}][z${i}]overlay=${x}:${y}:format=gbrp[b${i + 1}]`,
    );
  });
  grafo.push(`[b${rets.length}]format=yuvj444p[saida]`);
  garantirPasta(dirname(destino));
  ff(["-i", orig, "-filter_complex", grafo.join(";"), "-map", "[saida]", ...JPG, destino]);
  const comoRecortou = rc.centro ? "centro" : `[${foto[campoRecorte].join(", ")}]`;
  console.log(
    `${nome}: ${d.w}x${d.h} -> recorte ${rc.w}x${rc.h} (${comoRecortou}) -> ${FW}x${FH}` +
      `${rets.length ? `, ${rets.length} borr${rets.length > 1 ? "ões" : "ão"}` : ""} -> ${rel(p.raiz, destino)}`,
  );
}

function preparar(p, foto) {
  prepararImagem(p, foto, { campoOriginal: "original", campoRecorte: "recorte", campoBorrar: "borrar", destino: arquivo(p, foto.id, "antes"), nome: foto.id });
  if (depoisReal(foto)) {
    prepararImagem(p, foto, {
      campoOriginal: "depois_original", campoRecorte: "recorte_depois", campoBorrar: "borrar_depois",
      destino: arquivo(p, foto.id, "depois"), nome: `${foto.id} (depois real)`,
    });
  }
}

// imagem 2:3 -> 1080x1920 do vídeo (recorte central); outra proporção cobre a tela e recorta no centro.
// A origem é a imagem em uso (arquivoFinal): o composto, quando houver.
function paraVideo(p, foto, camada) {
  const velho = avisoCompostoVelho(p, foto.id, camada);
  if (velho) aviso(velho);
  const origem = arquivoFinal(p, foto.id, camada);
  const destino = arquivoVideo(p, foto.id, camada);
  if (!existsSync(origem)) {
    if (camada === "antes" || (camada === "depois" && depoisReal(foto))) aviso(`falta ${rel(p.raiz, origem)}: rode preparar_fotos.mjs sem --video primeiro.`);
    else aviso(`falta ${rel(p.raiz, origem)}: gere essa imagem antes de montar o vídeo.`);
    return false;
  }
  const d = dimensoes(origem);
  let filtro = `scale=-2:${H}:flags=lanczos,crop=${W}:${H}`;
  if (!ehDoisTres(d)) {
    aviso(
      `${rel(p.raiz, origem)} tem ${d.w}x${d.h}, não é 2:3: o recorte do vídeo não vai bater com o antes. ` +
        "Gere de novo em retrato 2:3 (1024x1536).",
    );
    filtro = `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H}`;
  }
  garantirPasta(dirname(destino));
  ff(["-i", origem, "-vf", `${filtro},setsar=1,format=yuvj420p`, ...JPG, destino]);
  return origem !== arquivo(p, foto.id, camada) ? "composto" : true;
}

executar(async () => {
  const a = lerArgs(process.argv.slice(2), { valores: ["foto"], flags: ["video"] });
  if (a._.length !== 1) throw new Error("Uso: node preparar_fotos.mjs <projeto> [--foto <id>]  |  <projeto> --video [--foto <id>]");
  const p = carregarProjeto(a._[0]);
  const lista = a.foto ? [acharFoto(p, a.foto)] : fotos(p);
  if (a.video) {
    let feitas = 0, faltas = 0, compostas = 0;
    for (const { foto } of lista) {
      for (const c of camadas(foto)) {
        const r = paraVideo(p, foto, c);
        if (r) feitas++;
        else faltas++;
        if (r === "composto") compostas++;
      }
    }
    console.log(
      `Imagens do vídeo (1080x1920): ${feitas} gravadas em video/assets/fotos/${compostas ? ` (${compostas} do composto)` : ""}` +
        `${faltas ? `, ${faltas} faltando` : ""}.`,
    );
    return;
  }
  for (const { foto } of lista) preparar(p, foto);
  const msg = avisoComprimidas(comprimidas);
  if (msg) aviso(msg);
  console.log("Confira o recorte e os borrões: node conferir.mjs <projeto> preparadas");
});
