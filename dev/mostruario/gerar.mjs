#!/usr/bin/env node
// Mostruário dos efeitos visuais: um vídeo vertical (1080x1920) com os 15 efeitos do catálogo, um depois do outro.
// Cada trecho mostra o efeito rodando no meio da tela, com o nome, "quando usar" em cima e "peça assim" embaixo,
// todos lidos de plugins/videos/skills/efeitos-visuais/references/catalogo.md (a fonte única). O efeito vem do
// exemplo vertical do catálogo (exemplos/NN-<id>.html ou o modelo de cena do vídeo falado).
//
//   node dev/mostruario/gerar.mjs <projeto> --midia <pasta> [--trilha <mp3>]
//
// <projeto>  pasta do projeto HyperFrames (criada pelo init da HyperFrames se ainda não existir; se existir, os
//            arquivos gerados são escritos de novo)
// --midia    pasta com a mídia dos exemplos, copiada para assets/efeitos/: rosto.mp4 (sem som), rosto-recorte.webm,
//            foto.png, foto-recorte.png, verde.mp4, verde-recorte.webm. Não vai para o repositório.
// --trilha   música de fundo (copiada para assets/trilha.mp3), com entrada e saída suaves
//
// Escreve também mostruario.json (início, duração e o quadro mais representativo de cada efeito), que o
// carrossel.mjs usa para tirar as imagens do carrossel do vídeo renderizado.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SKILLS = join(RAIZ, "plugins", "videos", "skills");
const { lerCatalogo, SKILL: SKILL_EFEITOS } = await import(pathToFileURL(join(SKILLS, "efeitos-visuais", "scripts", "catalogo.mjs")).href);
const { efeitosDaCena, automacaoTrilha } = await import(pathToFileURL(join(SKILLS, "video-falado", "scripts", "lib", "tempos.mjs")).href);
const { montarEfeitos, aplicarEfeitos } = await import(pathToFileURL(join(SKILLS, "video-falado", "scripts", "lib", "sons.mjs")).href);
const HF = join(SKILLS, "antes-e-depois", "scripts", "hf.mjs");

const INTRO = 4.5;
const OUTRO = 5;
const MIN_TRECHO = 6;
// segundo, dentro do trecho, do quadro que melhor mostra cada efeito (carrossel e folha de conferência)
const REP = {
  "parede-de-manchetes": (d) => d - 0.8,
  "zoom-que-atravessa": () => 1.6, // logo antes do mergulho: celular nítido, sem desfoque
  vertigem: () => 2.7,
  "tela-verde": () => 1.95,
  "mockup-de-celular": (d) => Math.min(4.6, d - 1),
  "zoom-digital": () => 2.2,
  "recorte-de-papel": () => 1.95,
  "mundo-de-interface": () => 0.55, // o momento com mais janelas na tela e nenhuma cortada
  orbita: () => 3,
  "quebra-de-moldura": () => 2.6,
  "rabisco-tremido": () => 2.6,
  "texto-adesivo": () => 3,
  "antes-e-depois": () => 2.9,
  "recuo-que-revela": () => 4.5, // depois do recuo: o painel inteiro
  "camadas-em-profundidade": () => 2.6,
};
// ajustes só do mostruário (a cena do vídeo falado foi feita para outra área da tela)
const AJUSTE = {
  "texto-adesivo": (h, id) =>
    h
      .replace("y: 1480,", "y: 1060,")
      .replace(/(<div id="root"[^>]*>)/, `$1\n    <video id="${id}-rosto" class="clip" src="assets/efeitos/rosto.mp4" data-dura-cena data-start="0" data-duration="7" data-media-start="0" data-track-index="0" muted playsinline style="position: absolute; left: 0; top: 60px; width: 1080px; height: 1350px; object-fit: cover"></video>`),
  "parede-de-manchetes": (h) => h.replace("Troque pela primeira manchete do vídeo", "Aqui entram as manchetes do seu assunto"),
};

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const r3 = (x) => Math.round(x * 1000) / 1000;
const nn = (n) => String(n).padStart(2, "0");

function lerArgs(argv) {
  const a = { pos: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--midia") a.midia = argv[++i];
    else if (argv[i] === "--trilha") a.trilha = argv[++i];
    else a.pos.push(argv[i]);
  }
  if (a.pos.length !== 1 || !a.midia) throw new Error("uso: node dev/mostruario/gerar.mjs <projeto> --midia <pasta> [--trilha <mp3>]");
  return a;
}

function garantirProjeto(projeto) {
  if (existsSync(join(projeto, "index.html"))) return;
  const pai = dirname(projeto);
  mkdirSync(pai, { recursive: true });
  const r = spawnSync(process.execPath, [HF, pai, "init", basename(projeto), "--skip-skills", "--resolution", "portrait", "--non-interactive"], { stdio: "inherit" });
  if (r.status !== 0 || !existsSync(join(projeto, "index.html"))) throw new Error(`o init da HyperFrames não criou ${projeto}.`);
}

function tamanhoNome(nome) {
  return Math.min(96, Math.floor(980 / (nome.length * 0.56)));
}

function cenaDoEfeito(e, id, d) {
  let h = readFileSync(join(SKILL_EFEITOS, e.exemplo), "utf8").replace(/CENA(?=[-"'])/g, id);
  if (AJUSTE[e.id]) h = AJUSTE[e.id](h, id);
  const linha = `const D = ${r3(d)}, TAIL = 0, ENTRA = "corte", SAI = "corte", W = {};`;
  if (!/^\s*const D = .*$/m.test(h)) throw new Error(`${e.exemplo}: sem a linha "const D = ..." no bloco de tempos.`);
  h = h.replace(/^(\s*)const D = .*$/m, (m, ind) => ind + linha);
  h = h.replace(/<video\b[^>]*\bdata-dura-cena\b[^>]*>/g, (tag) => tag.replace(/data-duration="[^"]*"/, `data-duration="${r3(d)}"`));
  return h;
}

function rotulos(efeitos, trechos, total) {
  const grupos = efeitos
    .map((e, i) => {
      const t = trechos[i];
      return `    <div id="rotulos-g${nn(e.n)}" class="rot-grupo">
      <div class="rot-num">${nn(e.n)} / ${nn(efeitos.length)}</div>
      <div class="rot-nome" style="font-size: ${tamanhoNome(e.nome)}px">${esc(e.nome)}</div>
      <div class="rot-qlab">QUANDO USAR</div>
      <div class="rot-quando">${esc(e.quando.charAt(0).toUpperCase() + e.quando.slice(1))}</div>
      <div class="rot-plab">PEÇA ASSIM</div>
      <div class="rot-peca">“${esc(e.peca)}”</div>
    </div><!-- ${t.ini}s -->`;
    })
    .join("\n");
  const tempos = JSON.stringify(trechos.map((t) => [t.ini, t.dur]));
  return `<template>
  <!-- GERADO por dev/mostruario/gerar.mjs a partir do catálogo dos efeitos: mude o catálogo e gere de novo. -->
  <style>
    #root {
      position: absolute;
      inset: 0;
      font-family: "Inter", sans-serif;
      color: #f5ede2;
    }
    .rot-grupo,
    #rotulos-intro,
    #rotulos-fim {
      position: absolute;
      inset: 0;
      opacity: 0;
    }
    #rotulos-intro {
      opacity: 1;
    }
    .rot-num {
      position: absolute;
      left: 60px;
      top: 92px;
      font-family: "JetBrains Mono", monospace;
      font-size: 34px;
      font-weight: 700;
      color: #f3b53f;
    }
    .rot-nome {
      position: absolute;
      left: 56px;
      top: 140px;
      width: 980px;
      font-weight: 900;
      line-height: 1.05;
      letter-spacing: -0.02em;
      white-space: nowrap;
    }
    .rot-qlab,
    .rot-plab {
      position: absolute;
      left: 60px;
      font-size: 28px;
      font-weight: 800;
      letter-spacing: 0.14em;
      color: #f3b53f;
    }
    .rot-qlab {
      top: 278px;
    }
    .rot-quando {
      position: absolute;
      left: 60px;
      top: 314px;
      width: 960px;
      font-size: 42px;
      font-weight: 600;
      line-height: 1.22;
      color: #e9dfd1;
    }
    .rot-plab {
      top: 1482px;
    }
    .rot-peca {
      position: absolute;
      left: 60px;
      top: 1522px;
      width: 960px;
      font-size: 46px;
      font-weight: 700;
      line-height: 1.25;
      color: #f5ede2;
    }
    .gr {
      position: absolute;
      left: 60px;
      width: 960px;
      text-align: center;
    }
    #rotulos-marca {
      position: absolute;
      left: 0;
      top: 1800px;
      width: 1080px;
      text-align: center;
      font-size: 28px;
      font-weight: 700;
      color: #8a7c6e;
      letter-spacing: 0.06em;
    }
  </style>
  <div id="root" data-composition-id="rotulos" data-width="1080" data-height="1920">
    <div id="rotulos-intro">
      <div class="gr" id="rotulos-i1" style="top: 470px; font-size: 32px; font-weight: 800; letter-spacing: 0.16em; color: #f3b53f">ESTÚDIO VÍDEOS</div>
      <div class="gr" id="rotulos-i2" style="top: 560px; font-size: 118px; font-weight: 900; line-height: 1.02; letter-spacing: -0.03em">15 efeitos para vídeo vertical</div>
      <div class="gr" id="rotulos-i3" style="top: 1010px; font-size: 52px; font-weight: 600; line-height: 1.25; color: #e9dfd1">e a frase para pedir cada um ao Claude</div>
    </div>
${grupos}
    <div id="rotulos-fim">
      <div class="gr" id="rotulos-f1" style="top: 600px; font-size: 120px; font-weight: 900; letter-spacing: -0.03em">Estúdio Vídeos</div>
      <div class="gr" id="rotulos-f2" style="top: 780px; font-size: 52px; font-weight: 600; line-height: 1.25; color: #e9dfd1">plugin grátis para o Claude Code, com os 15 efeitos</div>
      <div class="gr" id="rotulos-f3" style="top: 1010px; font-family: 'JetBrains Mono', monospace; font-size: 38px; font-weight: 700; color: #f3b53f">github.com/diegors-prog/estudio-videos</div>
    </div>
    <div id="rotulos-marca">ESTÚDIO VÍDEOS · EFEITOS</div>
  </div>
  <script>
    (function () {
      const TRECHOS = ${tempos}, INTRO = ${INTRO}, TOTAL = ${r3(total)};
      const gsap = window.gsap;
      const tl = gsap.timeline({ paused: true });
      // a abertura já está na tela no quadro 0 (é a miniatura no feed); só a última linha entra depois
      tl.fromTo("#rotulos-i2", { scale: 1.06 }, { scale: 1, duration: 0.8, ease: "power3.out" }, 0);
      tl.fromTo("#rotulos-i3", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 0.6);
      tl.to("#rotulos-i2", { scale: 0.96, duration: INTRO - 0.8, ease: "sine.inOut" }, 0.8);
      tl.fromTo("#rotulos-i1", { y: 0 }, { y: -14, duration: INTRO, ease: "sine.inOut" }, 0);
      tl.set("#rotulos-intro", { opacity: 0 }, INTRO);
      tl.fromTo("#rotulos-marca", { opacity: 0 }, { opacity: 1, duration: 0.4 }, INTRO);
      TRECHOS.forEach(function (t, i) {
        const g = "#rotulos-g" + String(i + 1).padStart(2, "0");
        tl.set(g, { opacity: 1 }, t[0]);
        // os textos já estão na tela no primeiro quadro do trecho (só deslizam): a troca nunca passa por um quadro escuro
        tl.fromTo(g + " .rot-num, " + g + " .rot-nome", { x: -40 }, { x: 0, duration: 0.35, ease: "power3.out", stagger: 0.06, immediateRender: false }, t[0]);
        tl.fromTo(g + " .rot-qlab, " + g + " .rot-quando", { y: 16 }, { y: 0, duration: 0.35, ease: "power2.out", stagger: 0.05, immediateRender: false }, t[0]);
        tl.fromTo(g + " .rot-plab, " + g + " .rot-peca", { y: 16 }, { y: 0, duration: 0.35, ease: "power2.out", stagger: 0.05, immediateRender: false }, t[0]);
        tl.set(g, { opacity: 0 }, t[0] + t[1]);
      });
      const fim = TRECHOS[TRECHOS.length - 1][0] + TRECHOS[TRECHOS.length - 1][1];
      tl.set("#rotulos-marca", { opacity: 0 }, fim);
      tl.set("#rotulos-fim", { opacity: 1 }, fim);
      tl.fromTo("#rotulos-f1", { y: 40 }, { y: 0, duration: 0.5, ease: "power3.out", immediateRender: false }, fim);
      tl.fromTo("#rotulos-f2, #rotulos-f3", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out", stagger: 0.3 }, fim + 0.25);
      tl.set({}, {}, TOTAL);
      window.__timelines["rotulos"] = tl;
    })();
  </script>
</template>
`;
}

function indexHtml(efeitos, trechos, total, trilha) {
  const hosts = efeitos
    .map((e, i) => {
      const id = `fx-${nn(e.n)}`;
      return `        <div id="${id}" data-composition-id="${id}" data-composition-src="compositions/${id}.html" data-start="${trechos[i].ini}" data-duration="${trechos[i].dur}" data-track-index="${i % 2}" data-track-kind="graphics" data-width="1080" data-height="1920"></div>`;
    })
    .join("\n");
  const fimTrechos = r3(trechos[trechos.length - 1].ini + trechos[trechos.length - 1].dur);
  const audioTrilha = trilha
    ? `      <audio id="trilha" class="clip" src="assets/trilha.mp3" data-start="0" data-duration="${r3(total)}" data-track-index="10" data-volume="1" data-automation='${automacaoTrilha(total, 1, { entra: 1.5, sai: 3 })}'></audio>`
    : "";
  return `<!doctype html>
<html lang="pt-BR" data-resolution="portrait">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <!-- GERADO por dev/mostruario/gerar.mjs (repositório do Estúdio Vídeos): gere de novo em vez de editar. -->
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <script src="assets/motion.js"></script>
    <link rel="stylesheet" href="assets/theme.css" />
    <style>
      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
      }
      html,
      body {
        width: 1080px;
        height: 1920px;
        overflow: hidden;
        background: #120c08;
      }
      #root {
        position: absolute;
        inset: 0;
        overflow: hidden;
        background: radial-gradient(900px 700px at 50% 900px, #24180e 0%, #120c08 70%);
        font-family: "Inter", sans-serif;
      }
      #palco {
        position: absolute;
        left: 0;
        top: 460px;
        width: 1080px;
        height: 980px;
        overflow: hidden;
      }
      #palco > div {
        position: absolute;
        left: 0;
        top: -200px;
        width: 1080px;
        height: 1920px;
      }
      #moldura {
        position: absolute;
        left: 0;
        top: 460px;
        width: 1080px;
        height: 980px;
        border-top: 2px solid #3a2c21;
        border-bottom: 2px solid #3a2c21;
        pointer-events: none;
        opacity: 0;
      }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${r3(total)}" data-width="1080" data-height="1920">
      <div id="palco">
${hosts}
      </div>
      <div id="moldura"></div>
      <div id="rotulos" data-composition-id="rotulos" data-composition-src="compositions/rotulos.html" data-start="0" data-duration="${r3(total)}" data-track-index="2" data-track-kind="graphics" data-width="1080" data-height="1920"></div>
${audioTrilha}
      <!-- efeitos:inicio -->
      <!-- efeitos:fim -->
    </div>
    <script>
      (function () {
        const tl = gsap.timeline({ paused: true });
        tl.set("#moldura", { opacity: 1 }, ${INTRO});
        tl.set("#moldura", { opacity: 0 }, ${fimTrechos});
        tl.set({}, {}, ${r3(total)});
        window.__timelines["main"] = tl;
      })();
    </script>
  </body>
</html>
`;
}

function main() {
  const a = lerArgs(process.argv.slice(2));
  const projeto = resolve(a.pos[0]);
  const midia = resolve(a.midia);
  if (!existsSync(midia)) throw new Error(`a pasta de mídia ${midia} não existe.`);
  garantirProjeto(projeto);

  const efeitos = lerCatalogo();
  let t = INTRO;
  const trechos = efeitos.map((e) => {
    const dur = r3(Math.max(MIN_TRECHO, e.leitura));
    const tr = { n: e.n, id: e.id, nome: e.nome, ini: r3(t), dur, rep: r3(REP[e.id] ? REP[e.id](dur) : dur / 2) };
    t += dur;
    return tr;
  });
  const total = r3(t + OUTRO);

  // assets: tema e fonte do plugin, mídia dos exemplos, trilha
  const assets = join(projeto, "assets");
  mkdirSync(join(assets, "efeitos"), { recursive: true });
  mkdirSync(join(assets, "fonts"), { recursive: true });
  for (const f of ["theme.css", "motion.js"]) copyFileSync(join(SKILLS, "video-falado", "template", "assets", f), join(assets, f));
  copyFileSync(join(SKILLS, "antes-e-depois", "assets", "fonts", "PermanentMarker.woff2"), join(assets, "fonts", "PermanentMarker.woff2"));
  for (const f of readdirSync(midia)) copyFileSync(join(midia, f), join(assets, "efeitos", f));
  if (a.trilha) copyFileSync(resolve(a.trilha), join(assets, "trilha.mp3"));

  // uma cena por efeito, com a duração do trecho
  mkdirSync(join(projeto, "compositions"), { recursive: true });
  const itens = [];
  const faltam = new Set();
  efeitos.forEach((e, i) => {
    const id = `fx-${nn(e.n)}`;
    const html = cenaDoEfeito(e, id, trechos[i].dur);
    writeFileSync(join(projeto, "compositions", `${id}.html`), html);
    for (const m of html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/(?:src=|url\()["']?(assets\/[^"')\s]+)/g)) if (!existsSync(join(projeto, m[1]))) faltam.add(m[1]);
    itens.push({ id, ini: trechos[i].ini, layout: "full", entra: "corte", efeitos: [["tick", 0.02], ...efeitosDaCena(html, id)] });
  });
  itens.unshift({ id: "abertura", ini: 0, layout: "full", entra: "corte", efeitos: [["whoosh", 0.1], ["pop", 0.5], ["pop", 0.85]] });
  writeFileSync(join(projeto, "compositions", "rotulos.html"), rotulos(efeitos, trechos, total));
  writeFileSync(join(projeto, "index.html"), indexHtml(efeitos, trechos, total, a.trilha));
  writeFileSync(join(projeto, "mostruario.json"), JSON.stringify({ total, intro: INTRO, outro: OUTRO, trechos }, null, 2) + "\n");

  const { lista } = montarEfeitos({ itens, destaques: [], total, volumes: { tick: 0.2 } });
  aplicarEfeitos(projeto, lista);

  console.log(`mostruário: ${efeitos.length} efeitos, ${total} s (abertura ${INTRO} s, fim ${OUTRO} s)`);
  for (const tr of trechos) console.log(`  ${nn(tr.n)} ${tr.id.padEnd(24)} ${String(tr.ini).padStart(7)} s  +${tr.dur} s  quadro ${tr.rep} s`);
  if (faltam.size) console.log(`aviso: falta mídia: ${[...faltam].join(", ")}`);
}

try {
  main();
} catch (e) {
  console.error(`erro: ${e.message}`);
  process.exitCode = 1;
}
