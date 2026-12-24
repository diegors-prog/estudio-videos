#!/usr/bin/env node
// Régua de movimento de um vídeo renderizado: quadros que de fato mudam por segundo, tempo parado, maior parada,
// trancos e cortes por minuto (lib/movimento.mjs), comparados com as faixas dos vídeos aprovados.
//   node movimento.mjs <video.mp4> [--json]
//   node movimento.mjs --referencia <a.mp4> <b.mp4> ...   mede vários e imprime a faixa de cada medida
// Decodifica o vídeo reduzido (108x192, cinza): leve, mas lê o vídeo inteiro.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { basename, resolve } from "node:path";
import { executar, lerArgs } from "./lib/cli.mjs";
import { ffmpegBin } from "./lib/projeto.mjs";
import { FAIXAS, comparar, faixas, regua } from "./lib/movimento.mjs";

const LW = 108;
const LH = 192;
const RUIDO = 10; // diferença de cinza (0 a 255) abaixo disto é compressão, não movimento

function fracoesDe(mp4) {
  return new Promise((ok, falha) => {
    const p = spawn(ffmpegBin(), ["-v", "error", "-nostdin", "-threads", "2", "-i", mp4, "-an", "-vf", `scale=${LW}:${LH},format=gray`, "-f", "rawvideo", "-"], { windowsHide: true });
    const Q = LW * LH;
    let ant = null;
    let resto = Buffer.alloc(0);
    const out = [];
    let erro = "";
    p.stderr.on("data", (d) => (erro += d));
    p.stdout.on("data", (d) => {
      resto = resto.length ? Buffer.concat([resto, d]) : d;
      while (resto.length >= Q) {
        const q = resto.subarray(0, Q);
        if (ant) {
          let n = 0;
          for (let i = 0; i < Q; i++) if (Math.abs(q[i] - ant[i]) > RUIDO) n++;
          out.push(n / Q);
        }
        ant = Buffer.from(q);
        resto = resto.subarray(Q);
      }
    });
    p.on("error", falha);
    p.on("close", (c) => (c === 0 ? ok(out) : falha(new Error(`o FFmpeg não leu ${mp4}: ${erro.trim().split("\n").pop()}`))));
  });
}

const ROTULO = { mudamPorSeg: "quadros que mudam por segundo", paradoPct: "tempo parado (% do vídeo)", maiorParada: "maior parada (s)", trancosPorMin: "trancos por minuto", cortesPorMin: "cortes por minuto" };

executar(async () => {
  const a = lerArgs(process.argv.slice(2), { flags: ["json", "referencia"] });
  if (!a._.length) throw new Error("Uso: node movimento.mjs <video.mp4> [--json]  |  node movimento.mjs --referencia <a.mp4> <b.mp4> ...");
  const arqs = a._.map((x) => resolve(x));
  for (const f of arqs) if (!existsSync(f)) throw new Error(`não achei ${f}.`);
  const reguas = [];
  for (const f of arqs) reguas.push({ arquivo: basename(f), ...regua(await fracoesDe(f)) });
  if (a.referencia) {
    for (const r of reguas) console.log(JSON.stringify(r));
    console.log(`faixas: ${JSON.stringify(faixas(reguas))}`);
    return;
  }
  const r = reguas[0];
  const cmp = FAIXAS ? comparar(r, FAIXAS) : [];
  if (a.json) {
    console.log(JSON.stringify({ ...r, comparacao: cmp }, null, 2));
    return;
  }
  console.log(`Movimento de ${r.arquivo} (${r.duracao} s):`);
  for (const k of Object.keys(ROTULO)) {
    const c = cmp.find((x) => x.medida === k);
    const extra = k === "paradoPct" ? ` (${r.paradoTotal} s)` : "";
    console.log(`  ${ROTULO[k].padEnd(32)} ${String(r[k]).padStart(6)}${extra}${c ? `   aprovados: ${c.faixa[0]} a ${c.faixa[1]}${c.onde === "dentro" ? "" : `  <- ${c.onde}`}` : ""}`);
  }
  console.log("Fora da faixa não reprova: é onde olhar (parado demais cansa; trancos são quadro repetido no meio de um movimento).");
});
