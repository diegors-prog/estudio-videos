#!/usr/bin/env node
// Prova do trecho difícil, antes do render inteiro: renderiza só a janela de 3 a 6 s onde mais coisa acontece e monta
// a folha das emendas dela (quadros 1, 2, 6 e 12 de cada lado de cada troca), para ver tranco, quadro vazio, cena que
// some cedo ou texto que pula antes de gastar o render longo.
//
//   node prova.mjs <projeto> [--em <segundo> | --emenda <segundo>] [--dur 4] [--quality draft] [--plano]
//     <projeto>  a pasta do index.html (num projeto antes-e-depois, a pasta video/ dele também vale)
//     --em       começa a prova neste segundo, em vez de deixar o script escolher
//     --emenda   a prova de uma troca (corte ou transição) que você quer ver: começa 1 s antes dela
//     --dur      duração da prova, de 3 a 6 s (padrão 4)
//     --plano    só mostra a janela escolhida e por quê, sem renderizar
// Grava renders/prova_<ini>-<fim>.mp4 e renders/prova_<ini>-<fim>-emendas.jpg.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { hf } from "./hf.mjs";
import { executar, lerArgs, num } from "./lib/cli.mjs";
import { folha } from "./lib/imagem.mjs";
import { ffprobeBin, rodar } from "./lib/projeto.mjs";
import { eventos, quadrosDaEmenda, trechoDificil } from "./lib/prova.mjs";

const FPS_PADRAO = 30;

executar(async () => {
  const a = lerArgs(process.argv.slice(2), { valores: ["em", "emenda", "dur", "quality"], flags: ["plano"] });
  if (a._.length !== 1) throw new Error("Uso: node prova.mjs <projeto> [--em <segundo> | --emenda <segundo>] [--dur 4] [--quality draft] [--plano]");
  let dir = resolve(a._[0]);
  if (!existsSync(join(dir, "index.html")) && existsSync(join(dir, "video", "index.html"))) dir = join(dir, "video");
  const arqIdx = join(dir, "index.html");
  if (!existsSync(arqIdx)) throw new Error(`não achei ${arqIdx}.`);
  const html = readFileSync(arqIdx, "utf8");
  const raiz = html.match(/<div\b[^>]*id="root"[^>]*>/) || html.match(/<[^>]*data-composition-id="[^"]*"[^>]*>/);
  const total = Number(((raiz && raiz[0].match(/data-duration="([\d.]+)"/)) || [])[1]);
  if (!(total > 0)) throw new Error("o index.html não diz a duração da composição raiz (data-duration).");
  const fps = Number(((raiz && raiz[0].match(/data-fps="([\d.]+)"/)) || [])[1]) || FPS_PADRAO;
  const dur = a.dur != null ? Number(String(a.dur).replace(",", ".")) : 4;
  if (!(dur >= 3 && dur <= 6)) throw new Error("--dur vai de 3 a 6 segundos.");

  const cenas = {};
  for (const m of html.matchAll(/data-composition-src="([^"]*)"/g)) {
    const arq = join(dir, m[1]);
    if (existsSync(arq)) cenas[m[1]] = readFileSync(arq, "utf8");
  }
  let trechos = null;
  const arqPal = join(dir, "captions", "palavras.json");
  if (existsSync(arqPal)) {
    try {
      trechos = JSON.parse(readFileSync(arqPal, "utf8").replace(/^\uFEFF/, "")).trechos || null;
    } catch {
      trechos = null;
    }
  }
  const ev = eventos(html, { cenas, trechos });
  let jan;
  if (a.em != null && a.emenda != null) throw new Error("use --em ou --emenda, não os dois.");
  const pedida = a.em != null ? Number(String(a.em).replace(",", ".")) : a.emenda != null ? Number(String(a.emenda).replace(",", ".")) - 1 : null;
  if (pedida != null) {
    if (!Number.isFinite(pedida)) throw new Error("--em e --emenda pedem um segundo (ex.: 11.5).");
    const ini = Math.max(0, Math.min(total - dur, pedida));
    jan = { ini, fim: Math.min(total, ini + dur), oque: ev.filter((e) => e.t >= ini && e.t < ini + dur && e.peso > 0).map((e) => `${num(e.t, 2)} s ${e.oque}`) };
  } else jan = trechoDificil(ev, total, { dur });
  // em quadros inteiros
  jan.ini = Math.round(jan.ini * fps) / fps;
  jan.fim = Math.round(jan.fim * fps) / fps;
  console.log(`prova: ${num(jan.ini, 2)} a ${num(jan.fim, 2)} s de ${num(total, 2)} s${pedida != null ? " (pedida)" : " (a janela com mais coisa acontecendo)"}`);
  for (const o of jan.oque) console.log(`  ${o}`);
  if (a.plano) return;

  const tag = `${num(jan.ini, 2)}-${num(jan.fim, 2)}`.replace(/,/g, ".");
  const saida = join("renders", `prova_${tag}.mp4`);
  const c = hf(dir, ["render", "--start", String(jan.ini), "--end", String(jan.fim), "--quality", a.quality || "draft", "-o", saida]);
  const mp4 = join(dir, saida);
  if (c !== 0 || !existsSync(mp4)) throw new Error(`o render da prova falhou (código ${c}).`);
  const d = Number(String(rodar(ffprobeBin(), ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp4]).stdout).trim());
  const esperado = jan.fim - jan.ini;
  console.log(`prova renderizada: ${mp4} (${num(d, 2)} s; esperado ${num(esperado, 2)} s)${Math.abs(d - esperado) > 0.1 ? "  ATENÇÃO: duração diferente" : ""}`);

  // folha das emendas: uma linha por troca dentro da prova
  const nQ = Math.round(d * fps);
  const emendas = [];
  for (const e of ev) if (e.emenda && e.t > jan.ini + 0.5 / fps && e.t < jan.fim && !emendas.some((x) => Math.abs(x.t - e.t) < 0.1)) emendas.push(e);
  if (!emendas.length) {
    console.log("nenhuma emenda dentro da prova: olhe o vídeo inteiro da prova.");
    return;
  }
  const linhas = emendas.map((e) =>
    quadrosDaEmenda(e.t, jan.ini, fps, nQ).map((x) => ({
      arquivo: mp4,
      entrada: ["-ss", Math.max(0, (x.q - 0.25) / fps).toFixed(4)],
      rotulo: `${num(e.t, 2)} s ${x.rotulo}`,
    })),
  );
  const folhas = folha(linhas, join(dir, "renders", `prova_${tag}-emendas.jpg`), { tw: 180, th: 320, maxLinhas: 4, tamanho: 18, rotuloH: 30 });
  console.log(`folha das emendas (${emendas.map((e) => `${num(e.t, 2)} s ${e.oque}`).join("; ")}): ${folhas.join(", ")}`);
  console.log("Olhe em cada linha: o -1 e o +1 são o último quadro de uma e o primeiro da outra (nada vazio, nada pela metade).");
});
