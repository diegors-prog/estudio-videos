#!/usr/bin/env node
// Mix final do vídeo: ganho fixo calculado do premaster + limitador. O vídeo é copiado (não renderiza de novo).
// Preserva a automação de volume da trilha, que o loudnorm achataria (ver references/som.md).
//
//   node master.mjs <entrada-som.mp4> <saida.mp4> [--alvo -15] [--silencio 26.8-29.3 ...]
//
// --alvo       loudness integrada desejada em LUFS (padrão: o centro da faixa que o medir.mjs aprova, -15)
// --silencio   trecho em segundos (ini-fim) que deve ficar em silêncio (frase da tese); repetível.
//              Confere no arquivo final se o volume máximo ali fica abaixo de -60 dB.
// Os alvos (faixa de loudness, tolerância e pico) vêm de antes-e-depois/scripts/lib/som.mjs, os mesmos do medir.mjs:
// o que o master aprova, o medir aprova.
// FFmpeg pelo PATH ou por HYPERFRAMES_FFMPEG_PATH / HYPERFRAMES_FFPROBE_PATH.
import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { ffmpegBin, ffprobeBin, rodar } from "../../antes-e-depois/scripts/lib/projeto.mjs";
import { LOUDNESS, PICO_MAX } from "../../antes-e-depois/scripts/lib/som.mjs";

const LIMITE_PICO = PICO_MAX; // dBTP
const TOLERANCIA = LOUDNESS.tolerancia; // LU: fora disso, um ajuste de ganho
const SILENCIO_MAX = -60; // dB

const USO = `Uso: node master.mjs <entrada-som.mp4> <saida.mp4> [--alvo ${LOUDNESS.alvo}] [--silencio ini-fim ...]`;

function lerArgs(argv) {
  const r = { pos: [], alvo: LOUDNESS.alvo, silencios: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") r.ajuda = true;
    else if (a === "--alvo") r.alvo = numero(argv[++i], "--alvo");
    else if (a === "--silencio") {
      const m = String(argv[++i] || "").replace(/,/g, ".").match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/);
      if (!m || Number(m[2]) <= Number(m[1])) throw new Error("--silencio espera ini-fim em segundos, ex.: --silencio 26.8-29.3");
      r.silencios.push([Number(m[1]), Number(m[2])]);
    } else if (a.startsWith("--")) throw new Error(`opção desconhecida: ${a}\n${USO}`);
    else r.pos.push(a);
  }
  return r;
}

function numero(v, nome) {
  const n = Number(String(v ?? "").replace(",", "."));
  if (!Number.isFinite(n)) throw new Error(`${nome} espera um número.`);
  return n;
}

// ebur128 do arquivo inteiro; lê o bloco Summary (I, LRA, pico verdadeiro)
function medir(arq) {
  const r = rodar(ffmpegBin(), ["-hide_banner", "-nostats", "-nostdin", "-i", arq, "-filter_complex", "ebur128=peak=true", "-f", "null", "-"]);
  const err = r.stderr || "";
  const k = err.lastIndexOf("Summary:");
  if (k < 0) throw new Error(`O FFmpeg não devolveu a medição de loudness de ${arq}. O arquivo tem áudio?`);
  const s = err.slice(k);
  const pega = (re) => {
    const m = s.match(re);
    return m ? Number(m[1]) : NaN;
  };
  const m = { I: pega(/\bI:\s+(-?[\d.]+|-inf)/), LRA: pega(/\bLRA:\s+(-?[\d.]+)/), pico: pega(/\bPeak:\s+(-?[\d.]+|-inf)/) };
  if (!Number.isFinite(m.I)) throw new Error(`Loudness integrada indefinida em ${arq} (áudio mudo?).`);
  return m;
}

function duracoes(arq) {
  const r = rodar(ffprobeBin(), ["-v", "error", "-show_entries", "format=duration:stream=codec_type,duration", "-of", "json", arq]);
  const j = JSON.parse(r.stdout || "{}");
  const st = (t) => Number(((j.streams || []).find((s) => s.codec_type === t) || {}).duration);
  return { total: Number((j.format || {}).duration), video: st("video"), audio: st("audio") };
}

function masterizar(entrada, saida, ganho) {
  rodar(ffmpegBin(), [
    "-hide_banner", "-nostats", "-nostdin", "-loglevel", "error", "-y", "-i", entrada, "-c:v", "copy",
    "-af", `volume=${ganho.toFixed(2)}dB,alimiter=limit=0.79:attack=2:release=60:level=false:latency=true`,
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", saida,
  ]);
}

// volume máximo (dB) num trecho do arquivo
function volumeMaximo(arq, ini, fim) {
  const r = rodar(ffmpegBin(), [
    "-hide_banner", "-nostats", "-nostdin", "-ss", String(ini), "-t", String(fim - ini), "-i", arq,
    "-vn", "-af", "volumedetect", "-f", "null", "-",
  ]);
  const m = (r.stderr || "").match(/max_volume:\s*(-?[\d.]+|-inf)/);
  if (!m) return NaN;
  return m[1] === "-inf" ? -Infinity : Number(m[1]);
}

const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : String(x));
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : String(x));
const linha = (m) => `I ${f1(m.I)} LUFS, LRA ${f1(m.LRA)} LU, pico ${f1(m.pico)} dBTP`;

function principal() {
  const a = lerArgs(process.argv.slice(2));
  if (a.ajuda || a.pos.length !== 2) {
    console.log(USO);
    process.exitCode = a.ajuda ? 0 : 1;
    return;
  }
  const entrada = resolve(a.pos[0]);
  const saida = resolve(a.pos[1]);
  if (!existsSync(entrada) || !statSync(entrada).isFile()) throw new Error(`Não achei ${entrada}.`);
  if (entrada.toLowerCase() === saida.toLowerCase()) throw new Error("A saída precisa ser outro arquivo (não sobrescreva o premaster).");

  const m0 = medir(entrada);
  console.log(`premaster: ${linha(m0)}`);
  let ganho = Math.round((a.alvo - m0.I) * 100) / 100;
  masterizar(entrada, saida, ganho);
  let m1 = medir(saida);
  console.log(`ganho ${f2(ganho)} dB -> I ${f1(m1.I)} LUFS`);
  const d = a.alvo - m1.I;
  if (Math.abs(d) > TOLERANCIA) {
    ganho = Math.round((ganho + d) * 100) / 100;
    masterizar(entrada, saida, ganho);
    m1 = medir(saida);
    console.log(`ajuste ${f2(ganho)} dB -> I ${f1(m1.I)} LUFS`);
  }

  const di = duracoes(entrada);
  const ds = duracoes(saida);
  console.log(`final: ${linha(m1)}`);
  console.log(`duração: entrada ${f2(di.total)} s (vídeo ${f2(di.video)}, áudio ${f2(di.audio)}) -> saída ${f2(ds.total)} s (vídeo ${f2(ds.video)}, áudio ${f2(ds.audio)})`);

  const problemas = [];
  if (Math.abs(a.alvo - m1.I) > TOLERANCIA) problemas.push(`loudness ${f1(m1.I)} LUFS fora de ${a.alvo} ± ${TOLERANCIA}`);
  if (m1.I < LOUDNESS.min || m1.I > LOUDNESS.max) problemas.push(`loudness ${f1(m1.I)} LUFS fora da faixa que o medir.mjs aprova (${LOUDNESS.min} a ${LOUDNESS.max})`);
  if (m1.pico > LIMITE_PICO) problemas.push(`pico ${f1(m1.pico)} dBTP acima de ${LIMITE_PICO}`);
  if (Number.isFinite(m0.LRA) && Number.isFinite(m1.LRA) && m0.LRA - m1.LRA > 1.5) {
    problemas.push(`LRA caiu de ${f1(m0.LRA)} para ${f1(m1.LRA)} LU (a automação da trilha foi achatada)`);
  }
  if (Number.isFinite(di.video) && Number.isFinite(ds.audio) && Math.abs(ds.audio - di.video) > 0.1) {
    problemas.push(`áudio (${f2(ds.audio)} s) e vídeo (${f2(di.video)} s) com durações diferentes`);
  }
  for (const [ini, fim] of a.silencios) {
    const v = volumeMaximo(saida, ini, fim);
    const ok = v < SILENCIO_MAX;
    console.log(`silêncio ${ini}-${fim} s: máximo ${f1(v)} dB ${ok ? "(ok)" : `(acima de ${SILENCIO_MAX} dB)`}`);
    if (!ok) problemas.push(`trecho ${ini}-${fim} s não está em silêncio (${f1(v)} dB)`);
  }
  if (problemas.length) {
    console.log("ATENÇÃO:");
    for (const p of problemas) console.log(`  - ${p}`);
    process.exitCode = 2;
  } else {
    console.log(`ok: ${saida}`);
  }
}

try {
  principal();
} catch (e) {
  console.error(`erro: ${e.message}`);
  process.exitCode = 1;
}
