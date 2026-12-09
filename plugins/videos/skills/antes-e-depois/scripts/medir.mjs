#!/usr/bin/env node
// Confere o vídeo renderizado antes de entregar:
//   ffprobe     1080x1920, 30 fps, vídeo H.264 e áudio AAC; mostra a duração
//   projeto     com o mp4 dentro de um projeto antes-e-depois: a duração bate com o total de video/resolvido.json
//               (um render velho ou de outro projeto reprova) e avisa se o mp4 é mais velho que o último build
//   blackdetect nenhum quadro preto
//   ebur128     loudness integrado e pico verdadeiro dentro dos alvos de lib/som.mjs (-16 a -14 LUFS, até -1 dBTP)
//   quadros     folha com 12 quadros espalhados pelo vídeo (o primeiro é o quadro 0, o do gancho), para olhar
// A folha vai para <projeto>/conferencia/render-quadros.jpg quando o mp4 está dentro de um projeto; senão, ao lado
// do mp4 (<nome>-quadros.jpg); ou onde --saida mandar (um arquivo .jpg, ou uma pasta, onde entra <nome>-quadros.jpg).
// Imprime APROVADO ou REPROVADO por critério. Código de saída: 0 tudo aprovado, 2 algo reprovado, 1 erro.
// Uso: node medir.mjs <video.mp4> [--saida <folha.jpg ou pasta>] [--json]
import { existsSync, statSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { H, SKILLS_DIR, W, carregarProjeto, ffmpegBin, ffprobeBin, lerJson, rodar } from "./lib/projeto.mjs";
import { acharRaizProjeto, executar, lerArgs, num } from "./lib/cli.mjs";
import { emLinhas, folha } from "./lib/imagem.mjs";
import { LOUDNESS, PICO_MAX } from "./lib/som.mjs";

const QUADROS = 12;
const FOLGA_DURACAO = 0.1; // s

function fracao(s) {
  const [a, b] = String(s || "0/1").split("/").map(Number);
  return b ? a / b : a;
}

function lerNumero(txt, re) {
  const m = re.exec(txt);
  if (!m) return null;
  return m[1] === "-inf" ? -Infinity : Number(m[1]);
}

executar(async () => {
  const a = lerArgs(process.argv.slice(2), { valores: ["saida"], flags: ["json"] });
  if (a._.length !== 1) throw new Error("Uso: node medir.mjs <video.mp4> [--saida <folha.jpg ou pasta>] [--json]");
  const mp4 = resolve(a._[0]);
  if (!existsSync(mp4)) throw new Error(`Não achei ${mp4}.`);
  // --saida: o arquivo da folha (.jpg) ou uma pasta (termina em barra, já existe ou não tem extensão)
  let saidaPedida = null;
  if (a.saida) {
    const p = resolve(a.saida);
    const pasta = /[\\/]$/.test(a.saida) || (existsSync(p) && statSync(p).isDirectory()) || !extname(p);
    if (!pasta && !/\.jpe?g$/i.test(p)) throw new Error(`--saida precisa ser uma pasta ou um arquivo .jpg (veio ${a.saida}).`);
    saidaPedida = pasta ? join(p, `${basename(mp4, extname(mp4))}-quadros.jpg`) : p;
  }

  const sonda = JSON.parse(
    rodar(ffprobeBin(), ["-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate:format=duration", "-of", "json", mp4]).stdout || "{}",
  );
  const v = (sonda.streams || []).find((s) => s.codec_type === "video");
  const au = (sonda.streams || []).find((s) => s.codec_type === "audio");
  if (!v) throw new Error(`${mp4} não tem vídeo.`);
  const dur = Number((sonda.format || {}).duration) || 0;
  const fps = fracao(v.r_frame_rate) || fracao(v.avg_frame_rate);

  // uma passada só: quadros pretos (vídeo) e loudness (áudio)
  const args = ["-hide_banner", "-nostdin", "-nostats", "-i", mp4, "-vf", "blackdetect=d=0.03:pix_th=0.10"];
  if (au) args.push("-af", "ebur128=peak=true");
  else args.push("-an");
  args.push("-f", "null", "-");
  const log = rodar(ffmpegBin(), args).stderr || "";
  const pretos = [...log.matchAll(/black_start:\s*([\d.]+)\s+black_end:\s*([\d.]+)\s+black_duration:\s*([\d.]+)/g)].map((m) => ({
    inicio: Number(m[1]), fim: Number(m[2]), duracao: Number(m[3]),
  }));
  let lufs = null, pico = null;
  if (au) {
    const resumo = log.slice(log.lastIndexOf("Summary:"));
    lufs = lerNumero(resumo, /I:\s+(-?[\d.]+|-inf)\s+LUFS/);
    // o FFmpeg escreve "dBFS", mas com peak=true é o pico verdadeiro (dBTP)
    pico = lerNumero(resumo, /True peak:\s+Peak:\s+(-?[\d.]+|-inf)\s+dBFS/);
  }

  // projeto antes-e-depois em volta do mp4: a duração tem de ser a do último build
  const raiz = acharRaizProjeto(mp4);
  const arqResolvido = raiz ? join(raiz, "video", "resolvido.json") : null;
  let total = null;
  if (arqResolvido && existsSync(arqResolvido)) {
    try {
      const t = Number(lerJson(arqResolvido).total);
      if (t > 0) total = t;
    } catch {
      // resolvido.json ilegível: sem esse critério
    }
  }
  const avisos = [];
  const index = raiz ? join(raiz, "video", "index.html") : null;
  if (index && existsSync(index) && statSync(mp4).mtimeMs < statSync(index).mtimeMs) {
    avisos.push("este mp4 é mais velho que o último build (video/index.html): se o build mudou alguma coisa depois do render, renderize de novo.");
  }

  const L = LOUDNESS;
  const criterios = [];
  const crit = (ok, nome, achado) => criterios.push({ ok, nome, achado });
  crit(v.width === W && v.height === H, "Resolução 1080x1920", `${v.width}x${v.height}`);
  crit(Math.abs(fps - 30) < 0.01, "30 quadros por segundo", `${num(fps, 2)} fps`);
  crit(v.codec_name === "h264", "Vídeo H.264", v.codec_name);
  crit(!!au && au.codec_name === "aac", "Áudio AAC", au ? au.codec_name : "sem áudio");
  if (total !== null) {
    crit(Math.abs(dur - total) <= FOLGA_DURACAO, "Duração igual à do projeto (video/resolvido.json)", `${num(dur)} s; o projeto tem ${num(total)} s`);
  }
  crit(pretos.length === 0, "Nenhum quadro preto", pretos.length ? pretos.map((p) => `${num(p.inicio, 2)}-${num(p.fim, 2)} s`).join(", ") : "nenhum");
  crit(lufs !== null && lufs >= L.min && lufs <= L.max, `Loudness integrado entre ${L.min} e ${L.max} LUFS`, lufs === null ? "sem medida" : `${num(lufs)} LUFS`);
  crit(pico !== null && pico <= PICO_MAX, `Pico verdadeiro de no máximo ${PICO_MAX} dBTP`, pico === null ? "sem medida" : `${num(pico)} dBTP`);

  // folha de quadros
  const saida = saidaPedida
    ? saidaPedida
    : raiz
      ? join(raiz, "conferencia", "render-quadros.jpg")
      : join(dirname(mp4), `${basename(mp4, extname(mp4))}-quadros.jpg`);
  const itens = [];
  for (let i = 0; i < QUADROS; i++) {
    const t = (i * dur) / QUADROS;
    itens.push({ arquivo: mp4, entrada: ["-ss", t.toFixed(3), "-t", "0.2"], rotulo: `${num(t)} s` });
  }
  const folhas = folha(emLinhas(itens, 6), saida, { tw: 270, th: 480, maxLinhas: 2, tamanho: 22, rotuloH: 34 });

  // som fora do alvo: primeiro o master.mjs (ganho e limitador no arquivo, sem renderizar de novo)
  const somFora = (lufs !== null && Number.isFinite(lufs) && (lufs < L.min || lufs > L.max)) || (pico !== null && pico > PICO_MAX);
  let dicaSom = null;
  if (somFora) {
    const master = join(SKILLS_DIR, "video-de-texto", "scripts", "master.mjs");
    const mix = join(dirname(mp4), `${basename(mp4, extname(mp4))}-mix.mp4`);
    dicaSom = `corrija sem renderizar de novo: node "${master}" "${mp4}" "${mix}" (mira ${L.alvo} LUFS e limita o pico) e meça o arquivo novo.`;
    if (raiz && lufs !== null && Number.isFinite(lufs)) {
      try {
        const p = carregarProjeto(raiz);
        if (p.trilha && typeof p.trilha.volume === "number") {
          const db = L.alvo - lufs;
          const calculado = p.trilha.volume * 10 ** (db / 20);
          const novo = Math.min(1, Math.max(0.05, calculado));
          dicaSom += ` Para o próximo render, trilha.volume de ${num(p.trilha.volume, 2)} para cerca de ${num(novo, 2)}, se a música for o grosso do som`;
          dicaSom += calculado > 1 ? " (no máximo ainda falta som: escolha uma trilha mais alta)." : ".";
        }
      } catch {
        // projeto.json ilegível: fica só a dica do master
      }
    }
  }

  const reprovados = criterios.filter((c) => !c.ok);
  if (a.json) {
    console.log(JSON.stringify({ video: mp4, duracao: dur, totalProjeto: total, criterios, pretos, lufs, pico, avisos, dicaSom, folhas, aprovado: !reprovados.length }, null, 2));
  } else {
    console.log(`Vídeo: ${mp4}`);
    for (const c of criterios) console.log(`${c.ok ? "APROVADO " : "REPROVADO"}  ${c.nome}: ${c.achado}`);
    console.log(`           Duração: ${num(dur)} s`);
    for (const x of avisos) console.log(`Atenção: ${x}`);
    console.log(`Folha de quadros (olhe antes de entregar): ${folhas.join(", ")}`);
    if (dicaSom) console.log(`Dica de som: ${dicaSom}`);
    console.log(`RESULTADO: ${reprovados.length ? `REPROVADO (${reprovados.length} critério${reprovados.length > 1 ? "s" : ""})` : "APROVADO"}`);
  }
  if (reprovados.length) process.exitCode = 2;
});
