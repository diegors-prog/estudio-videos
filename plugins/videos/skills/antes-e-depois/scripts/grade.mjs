#!/usr/bin/env node
// Grade de coordenadas, para marcar borrões, guias e setas sem chutar números.
//   --foto <img>   imagem 2:3 de até 1024x1536 (preparada, guia ou gerada): grade a cada 64 px em coordenadas
//                  1024x1536, que valem para 'borrar' e 'guias'. Linha vermelha a cada 256 px.
//                  Foto de fotos-originais/, maior que 1024x1536 ou em outra proporção (o original do celular):
//                  grade em px do original, que vale para 'recorte' (e 'recorte_depois').
//   --video <img>  a imagem como aparece no vídeo com a câmera parada em 1,04 (escala 1,04 em torno do centro,
//                  recorte 1080x1920): grade a cada 60 px em coordenadas da tela, que valem para as notas
//                  (alvo, etq, c, de), o gancho e os rótulos. Linha vermelha a cada 300 px. Avisa quando a imagem
//                  de origem (geradas/ ou preparadas/) é mais nova que esta cópia do vídeo.
// Números nas bordas (todas as linhas no alto e à esquerda; as vermelhas também embaixo e à direita) e "x,y" nos
// cruzamentos das vermelhas. Sem drawtext no FFmpeg, saem só as linhas (com aviso).
// Grava em <projeto>/conferencia/: grade-<pasta>-<nome>.jpg (ex.: grade-preparadas-frente.jpg, grade-guias-frente.jpg),
// grade-original-<nome>.jpg ou grade-video-<nome>.jpg; fora de projeto, ao lado da imagem; ou onde --saida mandar.
// Uso: node grade.mjs --foto <img> [--saida <arq>]  |  node grade.mjs --video <img> [--saida <arq>]
import { existsSync, statSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { FH, FW, H, SKILL_DIR, W, arquivoFinal, avisoCompostoVelho, camadas, carregarProjeto, fotos, garantirPasta } from "./lib/projeto.mjs";
import { acharRaizProjeto, aviso, executar, lerArgs } from "./lib/cli.mjs";
import { JPG, avisarSemTexto, dimensoes, ehDoisTres, ff, filtroOrientacao, textoDisponivel, textoFiltro } from "./lib/imagem.mjs";

const ZOOM = 1.04;
const COR_FINA = "white@0.55";
const COR_FORTE = "0xFF2A1A@0.95";
const AMARELO = "0xFFE14D";

// linhas e números de uma grade: coordenadas de 0..cw x 0..ch desenhadas numa imagem de ow x oh
function desenhoDaGrade({ ow, oh, cw, ch, passo, forte, tam }) {
  const sx = ow / cw, sy = oh / ch;
  const linhas = [];
  const textos = [];
  for (let c = passo; c < cw; c += passo) {
    const x = Math.round(c * sx);
    const f = c % forte === 0;
    linhas.push(`drawbox=x=${f ? x - 1 : x}:y=0:w=${f ? 3 : 1}:h=${oh}:color=${f ? COR_FORTE : COR_FINA}:t=fill`);
    textos.push(textoFiltro(String(c), { x: x + 4, y: 4, tamanho: tam, cor: AMARELO }));
    if (f) textos.push(textoFiltro(String(c), { x: x + 4, y: oh - tam - 6, tamanho: tam, cor: AMARELO }));
  }
  for (let c = passo; c < ch; c += passo) {
    const y = Math.round(c * sy);
    const f = c % forte === 0;
    linhas.push(`drawbox=x=0:y=${f ? y - 1 : y}:w=${ow}:h=${f ? 3 : 1}:color=${f ? COR_FORTE : COR_FINA}:t=fill`);
    textos.push(textoFiltro(String(c), { x: 4, y: y + 3, tamanho: tam, cor: AMARELO }));
    if (f) textos.push(textoFiltro(String(c), { x: `${ow - 6}-text_w`, y: y + 3, tamanho: tam, cor: AMARELO }));
  }
  for (let cx = forte; cx < cw; cx += forte) {
    for (let cy = forte; cy < ch; cy += forte) {
      const x = Math.round(cx * sx), y = Math.round(cy * sy);
      if (x + 110 > ow || y + 40 > oh) continue; // colado na borda: os números da borda já dizem
      textos.push(textoFiltro(`${cx},${cy}`, { x: x + 5, y: y + 5, tamanho: tam - 2, cor: "white", borda: 0, caixa: "black@0.6", bordaCaixa: 3 }));
    }
  }
  return { linhas, textos };
}

// a imagem do vídeo é a cópia atual da imagem em uso (geradas/, o composto quando houver, ou preparadas/)? Uma imagem
// refeita pede o preparar_fotos --video; um composto velho pede o compor.mjs
function conferirCopiaDoVideo(img, raiz) {
  let p;
  try {
    p = carregarProjeto(raiz);
  } catch {
    return;
  }
  const nome = basename(img).toLowerCase();
  for (const { foto } of fotos(p)) {
    for (const c of camadas(foto)) {
      if (`${foto.id}-${c}.jpg`.toLowerCase() !== nome) continue;
      const velho = avisoCompostoVelho(p, foto.id, c);
      if (velho) aviso(velho);
      const fonte = arquivoFinal(p, foto.id, c);
      if (existsSync(fonte) && statSync(fonte).mtimeMs > statSync(img).mtimeMs + 1000) {
        aviso(
          `${relative(raiz, fonte).split("\\").join("/")} é mais nova que esta imagem do vídeo: a grade mostraria a imagem antiga. ` +
            `Converta antes: node "${join(SKILL_DIR, "scripts", "preparar_fotos.mjs")}" "${raiz}" --video --foto ${foto.id}`,
        );
      }
      return;
    }
  }
}

executar(async () => {
  const a = lerArgs(process.argv.slice(2), { valores: ["foto", "video", "saida"] });
  const modo = a.video ? "video" : a.foto ? "foto" : null;
  if (!modo || (a.foto && a.video) || a._.length) {
    throw new Error("Uso: node grade.mjs --foto <img> [--saida <arq>]  |  node grade.mjs --video <img> [--saida <arq>]");
  }
  const img = resolve(a.video || a.foto);
  if (!existsSync(img)) throw new Error(`Não achei ${img}.`);
  const raiz = acharRaizProjeto(img);
  const pasta = basename(dirname(img));
  const original = modo === "foto" && pasta.toLowerCase() === "fotos-originais";
  const d = dimensoes(img, { exif: modo === "foto" });

  let preparo, g, explica, prefixo;
  if (modo === "video") {
    if (raiz) conferirCopiaDoVideo(img, raiz);
    prefixo = "video-";
    // 2:3 -> 1080x1920 como no vídeo (scale=-2:1920,crop) e câmera 1,04 em torno do centro (540,960)
    const zw = Math.round(W * ZOOM), zh = Math.round(H * ZOOM);
    const tela = ehDoisTres(d) ? `scale=-2:${H}:flags=lanczos,crop=${W}:${H}` : `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H}`;
    preparo = `${tela},scale=${zw}:${zh}:flags=lanczos,crop=${W}:${H}:${Math.round((zw - W) / 2)}:${Math.floor((zh - H) / 2)}`;
    g = desenhoDaGrade({ ow: W, oh: H, cw: W, ch: H, passo: 60, forte: 300, tam: 20 });
    explica = "tela 1080x1920 com a câmera em 1,04: linhas a cada 60 px, vermelhas a cada 300 px (vale para alvo, etq, c e de das notas)";
  } else if (!original && ehDoisTres(d) && d.w <= FW && d.h <= FH) {
    prefixo = raiz ? `${pasta}-` : "";
    preparo = `scale=${FW}:${FH}:flags=lanczos`;
    g = desenhoDaGrade({ ow: FW, oh: FH, cw: FW, ch: FH, passo: 64, forte: 256, tam: 18 });
    explica = "foto 1024x1536: linhas a cada 64 px, vermelhas a cada 256 px (vale para 'borrar' e 'guias')";
  } else {
    // original do celular: números em px do original, imagem reduzida para caber na tela
    const fator = Math.min(1, 1600 / Math.max(d.w, d.h));
    const ow = Math.round(d.w * fator / 2) * 2, oh = Math.round(d.h * fator / 2) * 2;
    const passo = Math.max(d.w, d.h) <= 2400 ? 100 : 200;
    prefixo = "original-";
    preparo = `${filtroOrientacao(img)}scale=${ow}:${oh}:flags=lanczos`;
    g = desenhoDaGrade({ ow, oh, cw: d.w, ch: d.h, passo, forte: passo * 5, tam: 18 });
    explica = `foto original ${d.w}x${d.h}: números em px do original, linhas a cada ${passo} px (vale para 'recorte')`;
  }

  const base = basename(img, extname(img));
  const saida = a.saida
    ? resolve(a.saida)
    : raiz
      ? join(raiz, "conferencia", `grade-${prefixo}${base}.jpg`)
      : join(dirname(img), `${base}-grade${prefixo ? `-${prefixo.slice(0, -1)}` : ""}.jpg`);
  if (resolve(saida) === img) throw new Error("--saida não pode ser a própria imagem.");
  garantirPasta(dirname(saida));

  const texto = textoDisponivel();
  if (!texto) avisarSemTexto();
  const filtro = [preparo, "format=rgb24", ...g.linhas, ...(texto ? g.textos : []), "format=yuvj444p"].join(",");
  ff(["-i", img, "-vf", filtro, ...JPG, saida], { texto });
  console.log(`Grade (${explica}): ${saida}`);
});
