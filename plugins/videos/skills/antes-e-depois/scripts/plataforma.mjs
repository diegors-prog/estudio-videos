#!/usr/bin/env node
// Modo plataforma: para usar uma música em alta do Instagram ou do TikTok, que só pode entrar pelo próprio app. O
// vídeo sai sem a trilha (efeitos e voz ficam) e este script escreve a folha do encaixe: o momento forte do vídeo, as
// trocas de tela (para cortar no tempo da música) e, se a pessoa tiver um trecho da música, o pulso dela e em que
// segundo da música começar no app para a virada (refrão, drop) cair no momento forte.
//
//   node plataforma.mjs <projeto> [--musica <arquivo>] [--momento <segundo>] [--saida <arquivo.txt>]
//     <projeto>   a pasta do index.html (a video/ de um projeto antes-e-depois também vale)
//     --musica    um trecho da música que a pessoa tem (gravação da tela do app, prévia): só para medir o pulso
//     --momento   segundo do vídeo onde a virada deve cair (padrão: a troca mais forte depois de 1 s)
// Grava entrega/plataforma.txt (ou --saida). Não mexe no index.html: tirar a trilha do render é com a pessoa/agente.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { executar, lerArgs, num } from "./lib/cli.mjs";
import { ffmpegBin } from "./lib/projeto.mjs";
import { encaixe, pulso, virada } from "./lib/batidas.mjs";
import { eventos } from "./lib/prova.mjs";

function envelope(arq) {
  const r = spawnSync(ffmpegBin(), ["-v", "error", "-nostdin", "-i", arq, "-vn", "-ac", "1", "-ar", "8000", "-f", "f32le", "-"], { maxBuffer: 512 * 1024 * 1024, windowsHide: true });
  if (r.error || r.status !== 0) throw new Error(`o FFmpeg não leu ${arq}.`);
  const a = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4));
  const rms = new Float32Array(Math.floor(a.length / 80));
  for (let i = 0; i < rms.length; i++) {
    let s = 0;
    for (let k = 0; k < 80; k++) s += a[i * 80 + k] ** 2;
    rms[i] = Math.sqrt(s / 80);
  }
  return rms;
}

executar(async () => {
  const a = lerArgs(process.argv.slice(2), { valores: ["musica", "momento", "saida"] });
  if (a._.length !== 1) throw new Error("Uso: node plataforma.mjs <projeto> [--musica <arquivo>] [--momento <segundo>] [--saida <arquivo.txt>]");
  let dir = resolve(a._[0]);
  if (!existsSync(join(dir, "index.html")) && existsSync(join(dir, "video", "index.html"))) dir = join(dir, "video");
  const html = readFileSync(join(dir, "index.html"), "utf8");
  const raiz = html.match(/<div\b[^>]*id="root"[^>]*>/) || html.match(/<[^>]*data-composition-id="[^"]*"[^>]*>/);
  const total = Number(((raiz && raiz[0].match(/data-duration="([\d.]+)"/)) || [])[1]);
  const trocas = eventos(html)
    .filter((e) => e.emenda && e.peso >= 2)
    .filter((e, i, l) => !l.slice(0, i).some((x) => Math.abs(x.t - e.t) < 0.05));
  const momento = a.momento != null ? Number(String(a.momento).replace(",", ".")) : (trocas.filter((e) => e.t >= 1).sort((x, y) => y.peso - x.peso || x.t - y.t)[0] || {}).t ?? 0;
  const linhas = [
    "MÚSICA PELO APP (modo plataforma)",
    "",
    `Vídeo: ${num(total, 2)} s, sem trilha no arquivo (voz e efeitos ficam).`,
    "No app: escolha a música, deixe o volume do som original do vídeo em 100% e o da música por volta de 15 a 25%",
    "(com voz) ou 40 a 60% (sem voz), e confira no fone antes de postar.",
    "",
    `Momento forte do vídeo: ${num(momento, 2)} s.`,
    `Trocas de tela: ${trocas.map((e) => num(e.t, 2)).join("  ") || "(nenhuma)"}`,
  ];
  const avisos = [];
  if (/<audio\b[^>]*\bid="(trilha|music)"/.test(html)) avisos.push("o index.html ainda tem a trilha (#trilha ou #music): tire a tag ou ponha data-nivel/data-volume em 0 antes do render, senão as duas músicas brigam.");
  if (a.musica) {
    const rms = envelope(resolve(a.musica));
    const p = pulso(rms);
    const v = virada(rms);
    linhas.push("", `Música medida: ${a.musica}`);
    if (p) {
      linhas.push(`Pulso: ~${num(p.bpm, 0)} BPM (uma batida a cada ${num(p.periodo, 2)} s; a primeira em ${num(p.fase, 2)} s do trecho).`);
      const desvio = trocas.map((e) => {
        const k = Math.round((e.t - momento) / p.periodo);
        return Math.abs(e.t - (momento + k * p.periodo));
      });
      const fora = trocas.filter((e, i) => desvio[i] > 0.1);
      linhas.push(fora.length ? `Trocas fora da batida (mais de 0,1 s), contando a partir do momento forte: ${fora.map((e) => num(e.t, 2)).join("  ")}` : "Todas as trocas caem na batida, contando a partir do momento forte.");
    } else linhas.push("Pulso: não achei um pulso claro neste trecho.");
    const enc = encaixe({ viradaMusica: v, momentoVideo: momento });
    if (enc) {
      linhas.push(`Virada da música (refrão, drop): ${num(v, 2)} s do trecho.`);
      linhas.push(enc.sobra ? `A virada vem cedo: com a música começando junto com o vídeo, ela cai em ${num(v, 2)} s, ${num(enc.sobra, 2)} s antes do momento forte. Use um trecho da música que comece antes da virada, ou um momento forte mais cedo (--momento).` : `No app, comece o trecho da música em ${num(enc.inicioNaMusica, 2)} s (contado do começo deste arquivo) para a virada cair em ${num(momento, 2)} s do vídeo.`);
    }
  }
  linhas.push("", "Lembrete: achar a música numa busca não dá licença. Música em alta só vale dentro do app, no post feito por ele;", "anúncio pago e conta comercial seguem a biblioteca comercial da plataforma.");
  const base = /[\\/]video$/.test(dir) ? dirname(dir) : dir; // projeto antes-e-depois: a entrega fica fora de video/
  const saida = a.saida ? resolve(a.saida) : join(base, "entrega", "plataforma.txt");
  mkdirSync(dirname(saida), { recursive: true });
  writeFileSync(saida, linhas.join("\n") + "\n");
  console.log(linhas.join("\n"));
  for (const x of avisos) console.log(`aviso: ${x}`);
  console.log(`\nfolha do encaixe: ${saida}`);
});
