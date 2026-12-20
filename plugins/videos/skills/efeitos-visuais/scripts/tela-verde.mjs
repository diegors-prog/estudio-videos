#!/usr/bin/env node
// Tira o fundo verde (ou azul) de uma gravação com o FFmpeg e grava um vídeo com transparência para a HyperFrames.
//
//   node tela-verde.mjs <gravação> [-o <saída.webm>] [--cor auto|verde|azul|RRGGBB] [--tolerancia 0.13]
//                       [--suavidade 0.06] [--sem-despill] [--previa [segundo]]
//
//   saída .webm (padrão: <gravação>-recorte.webm): VP9 com transparência; ponha num <video> por cima do fundo novo
//   (o navegador da HyperFrames toca com a transparência). Saída .mov: ProRes 4444, para outro editor.
//   --cor auto (padrão): lê a cor do fundo nas bordas do primeiro quadro; recusa se ela não for verde nem azul.
//   --tolerancia: quanto da cor some (0.08 a 0.25; suba se sobrar fundo, desça se o corpo furar).
//   --suavidade: borda (0.02 a 0.15).
//   --sem-despill: não tira o reflexo verde da pele e do cabelo (o padrão tira).
//   --previa [segundo]: em vez do vídeo, um PNG do quadro (padrão: 1 s) com o recorte sobre magenta e sobre
//   branco, lado a lado, para conferir a borda antes de gravar tudo.
// Sem fundo verde: use o remove-background da HyperFrames (IA no computador), pela skill irmã:
//   node "<skill>/../antes-e-depois/scripts/hf.mjs" "<projeto>" remove-background gravacao.mp4 -o eu.webm
import { spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ffmpegBin, ffprobeBin, rodar } from "../../antes-e-depois/scripts/lib/projeto.mjs";

const CORES = { verde: "00b140", azul: "0047bb" };

// cor média das bordas de um quadro (RGB 0-255), lida num quadro reduzido a 64x64
export function corDasBordas(px, w = 64, h = 64) {
  const soma = [0, 0, 0];
  let n = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const borda = x < 4 || x >= w - 4 || y < 4;
      if (!borda) continue;
      const i = (y * w + x) * 3;
      soma[0] += px[i];
      soma[1] += px[i + 1];
      soma[2] += px[i + 2];
      n++;
    }
  }
  return soma.map((s) => Math.round(s / n));
}

// verde ou azul de verdade? (um canal bem acima dos outros dois)
export function tipoDeFundo([r, g, b]) {
  if (g > r + 40 && g > b + 25) return "verde";
  if (b > r + 40 && b > g + 20) return "azul";
  return null;
}

export const hex = (rgb) => rgb.map((c) => c.toString(16).padStart(2, "0")).join("");

// filtros do recorte: chromakey (na cor do fundo) + despill (tira o reflexo) + formato com alfa
export function filtros({ cor, tolerancia, suavidade, despill, tipo }) {
  const f = [`chromakey=color=0x${cor}:similarity=${tolerancia}:blend=${suavidade}`];
  if (despill) f.push(`despill=type=${tipo === "azul" ? "blue" : "green"}`);
  f.push("format=yuva420p");
  return f.join(",");
}

function lerQuadro(arq, seg = 0) {
  const r = spawnSync(ffmpegBin(), ["-v", "error", "-nostdin", "-ss", String(seg), "-i", arq, "-frames:v", "1", "-vf", "scale=64:64", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], {
    maxBuffer: 1024 * 1024,
    windowsHide: true,
  });
  if (r.error) throw new Error(`não consegui rodar o FFmpeg (${r.error.code === "ENOENT" ? "não está instalado ou fora do PATH" : r.error.message}).`);
  if (r.status !== 0 || r.stdout.length < 64 * 64 * 3) throw new Error(`o FFmpeg não leu um quadro de ${arq}.`);
  return r.stdout;
}

function temAudio(arq) {
  const r = rodar(ffprobeBin(), ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", arq]);
  return r.stdout.trim().length > 0;
}

function lerOpcoes(a) {
  const o = { cor: "auto", tolerancia: 0.13, suavidade: 0.06, despill: true, previa: null, saida: null, entrada: null };
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const prox = () => {
      if (i + 1 >= a.length) throw new Error(`${x} precisa de um valor.`);
      return a[++i];
    };
    if (x === "-o" || x === "--saida") o.saida = prox();
    else if (x === "--cor") o.cor = prox().toLowerCase().replace(/^#|^0x/, "");
    else if (x === "--tolerancia") o.tolerancia = Number(prox().replace(",", "."));
    else if (x === "--suavidade") o.suavidade = Number(prox().replace(",", "."));
    else if (x === "--sem-despill") o.despill = false;
    else if (x === "--previa") o.previa = a[i + 1] && /^\d/.test(a[i + 1]) ? Number(a[++i].replace(",", ".")) : 1;
    else if (x.startsWith("-")) throw new Error(`opção desconhecida: ${x}`);
    else if (!o.entrada) o.entrada = x;
    else throw new Error(`arquivo a mais: ${x}`);
  }
  if (!(o.tolerancia >= 0.01 && o.tolerancia <= 0.5)) throw new Error("--tolerancia vai de 0.01 a 0.5 (comece em 0.13).");
  if (!(o.suavidade >= 0 && o.suavidade <= 0.5)) throw new Error("--suavidade vai de 0 a 0.5 (comece em 0.06).");
  return o;
}

export function telaVerde(args) {
  const o = lerOpcoes(args);
  if (!o.entrada) throw new Error("diga a gravação: node tela-verde.mjs <gravação> [-o saída.webm]");
  const entrada = resolve(o.entrada);
  if (!existsSync(entrada)) throw new Error(`não achei ${entrada}.`);

  let cor;
  let tipo;
  if (o.cor === "auto") {
    const rgb = corDasBordas(lerQuadro(entrada));
    tipo = tipoDeFundo(rgb);
    if (!tipo) {
      throw new Error(
        `o fundo não parece verde nem azul (cor das bordas: #${hex(rgb)}). Para tirar um fundo comum, use o remove-background ` +
          `da HyperFrames (IA): node "<skill>/../antes-e-depois/scripts/hf.mjs" "<projeto>" remove-background "${basename(entrada)}" -o eu.webm. ` +
          "Se o fundo for verde e a borda do quadro não, passe a cor: --cor verde (ou RRGGBB).",
      );
    }
    cor = hex(rgb);
  } else if (CORES[o.cor]) {
    tipo = o.cor;
    cor = CORES[o.cor];
  } else if (/^[0-9a-f]{6}$/.test(o.cor)) {
    cor = o.cor;
    tipo = tipoDeFundo([0, 2, 4].map((i) => parseInt(cor.slice(i, i + 2), 16))) || "verde";
  } else throw new Error("--cor é auto, verde, azul ou RRGGBB (ex.: 00b140).");
  const vf = filtros({ cor, tolerancia: o.tolerancia, suavidade: o.suavidade, despill: o.despill, tipo });

  if (o.previa != null) {
    // a prévia é sempre PNG: com -o de vídeo, ela vai ao lado (<saída>-previa.png), sem tomar o lugar do vídeo
    const base = o.saida ? resolve(o.saida) : entrada;
    const saida = o.saida && /\.png$/i.test(o.saida) ? resolve(o.saida) : join(dirname(base), `${basename(base, extname(base))}-previa.png`);
    // recorte sobre magenta (mostra sobra de fundo e reflexo) e sobre branco (mostra furo e borda escura), lado a lado
    const fc =
      `[0:v]${vf},split[a][b];` +
      `[a]split[a1][a2];[a2]drawbox=c=0xff00ff:t=fill,format=rgb24[mg];[mg][a1]overlay=format=auto,format=rgb24[pm];` +
      `[b]split[b1][b2];[b2]drawbox=c=white:t=fill,format=rgb24[br];[br][b1]overlay=format=auto,format=rgb24[pb];` +
      `[pm][pb]hstack=inputs=2,scale=-2:960[out]`;
    rodar(ffmpegBin(), ["-hide_banner", "-v", "error", "-nostdin", "-y", "-ss", String(o.previa), "-i", entrada, "-frames:v", "1", "-filter_complex", fc, "-map", "[out]", saida]);
    console.log(`prévia: ${saida}`);
    console.log(`fundo #${cor} (${tipo}); tolerância ${o.tolerancia}, suavidade ${o.suavidade}${o.despill ? ", com despill" : ""}.`);
    console.log("Magenta à mostra no lugar do fundo = sobrou fundo: suba a --tolerancia. Buraco no corpo (magenta/branco dentro dele): desça.");
    return saida;
  }

  const saida = resolve(o.saida || join(dirname(entrada), `${basename(entrada, extname(entrada))}-recorte.webm`));
  const ext = extname(saida).toLowerCase();
  if (![".webm", ".mov"].includes(ext)) throw new Error("a saída é .webm (para a HyperFrames) ou .mov (ProRes 4444, para outro editor).");
  const audio = temAudio(entrada);
  const cod =
    ext === ".webm"
      ? ["-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", "24", "-row-mt", "1", "-deadline", "good", "-cpu-used", "4", "-auto-alt-ref", "0", ...(audio ? ["-c:a", "libopus", "-b:a", "128k"] : [])]
      : ["-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", ...(audio ? ["-c:a", "pcm_s16le"] : [])];
  console.log(`recortando ${basename(entrada)} (fundo #${cor}, ${tipo}) ...`);
  rodar(ffmpegBin(), ["-hide_banner", "-v", "error", "-nostdin", "-y", "-i", entrada, "-vf", vf.replace("yuva420p", ext === ".mov" ? "yuva444p10le" : "yuva420p"), ...cod, saida]);
  const r = rodar(ffprobeBin(), ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", saida]);
  console.log(`pronto: ${saida} (${Number(r.stdout).toFixed(2)} s, com transparência).`);
  return saida;
}

function rodadoDireto() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  }
}

if (rodadoDireto()) {
  const a = process.argv.slice(2);
  if (!a.length || a.includes("-h") || a.includes("--help")) {
    console.log('Uso: node tela-verde.mjs <gravação> [-o saída.webm] [--cor auto|verde|azul|RRGGBB] [--tolerancia 0.13] [--suavidade 0.06] [--sem-despill] [--previa [segundo]]');
    process.exitCode = a.length ? 0 : 1;
  } else {
    try {
      telaVerde(a);
    } catch (e) {
      console.error(`erro: ${e.message}`);
      process.exitCode = 1;
    }
  }
}
