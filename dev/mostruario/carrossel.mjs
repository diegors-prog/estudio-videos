#!/usr/bin/env node
// Imagens do carrossel (1080x1350, para LinkedIn) tiradas do mostruário renderizado: em cada efeito, o quadro mais
// representativo (o "rep" do mostruario.json), com o nome e o "quando usar" em cima. Mais a capa (a abertura).
//
//   node dev/mostruario/carrossel.mjs <mostruario.mp4> <mostruario.json> <pasta-de-saída>
//
// Monta cada imagem com o FFmpeg, sem renderizar de novo: corta do quadro 1080x1920 a faixa do título (y 80 a 450)
// e a do efeito (y 460 a 1440) e empilha as duas (370 + 980 = 1350).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const FFMPEG = process.env.HYPERFRAMES_FFMPEG_PATH || "ffmpeg";
const nn = (n) => String(n).padStart(2, "0");

function quadro(mp4, t, vf, saida) {
  const r = spawnSync(FFMPEG, ["-hide_banner", "-v", "error", "-y", "-ss", String(t), "-i", mp4, "-frames:v", "1", "-vf", vf, saida], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`ffmpeg falhou em ${t} s: ${(r.stderr || "").trim()}`);
}

try {
  const [mp4, json, pasta] = process.argv.slice(2).map((x) => x && resolve(x));
  if (!mp4 || !json || !pasta) throw new Error("uso: node dev/mostruario/carrossel.mjs <mostruario.mp4> <mostruario.json> <pasta-de-saída>");
  if (!existsSync(mp4)) throw new Error(`não achei ${mp4}.`);
  const m = JSON.parse(readFileSync(json, "utf8"));
  mkdirSync(pasta, { recursive: true });
  // capa: a abertura inteira, centrada (o texto dela fica entre y 470 e 1150)
  quadro(mp4, Math.min(3, m.intro - 0.5), "crop=1080:1350:0:270", join(pasta, "00-capa.png"));
  const empilha = "split[a][b];[a]crop=1080:370:0:80[t];[b]crop=1080:980:0:460[e];[t][e]vstack";
  for (const t of m.trechos) {
    const arq = join(pasta, `${nn(t.n)}-${t.id}.png`);
    quadro(mp4, (t.ini + t.rep).toFixed(3), empilha, arq);
    console.log(`${nn(t.n)} ${t.nome}: ${arq}`);
  }
  console.log(`carrossel: ${m.trechos.length + 1} imagens em ${pasta}`);
} catch (e) {
  console.error(`erro: ${e.message}`);
  process.exitCode = 1;
}
