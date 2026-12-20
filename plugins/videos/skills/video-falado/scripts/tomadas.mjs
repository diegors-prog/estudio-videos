#!/usr/bin/env node
// Da gravação ao rosto montado: transcreve, escolhe a tomada de cada frase do roteiro e monta.
//
//   node tomadas.mjs transcrever <projeto> <gravação...> [--audio <arquivo...>] [--modelo small] [--idioma pt]
//                                [--motor auto|whisper|parakeet] [--refazer]
//       transcreve cada gravação (HyperFrames transcribe, numa pasta separada: gravacao/transcricao/<n>/) e guarda a
//       lista em gravacao/gravacoes.json. Motor padrão: Parakeet (instalado na primeira vez, ~670 MB), que não
//       precisa de compilador; --motor whisper usa o Whisper (--modelo só vale para ele). Com --audio (um por gravação, na mesma ordem), transcreve o áudio do
//       microfone separado e acha o atraso dele em relação ao som da câmera (bata uma palma no começo).
//   node tomadas.mjs escolher <projeto> [--criterio ultima|melhor]
//       acha as tomadas de cada frase de captions/frases.json em todas as gravações, escolhe uma (padrão: a última
//       inteira) e grava gravacao/cortes.json. Mostra a tabela para a pessoa conferir. Sai com código 2 se faltar frase.
//   node tomadas.mjs montar <projeto> [--alvo -18]
//       corta as tomadas escolhidas (cortes.json, que pode ser editado à mão antes), junta em assets/rosto/rosto.mp4
//       (1080x1920, 30 fps, voz nivelada), escreve captions/palavras.json, põe o vídeo no index.html e roda o retime.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { hf } from "../../antes-e-depois/scripts/hf.mjs";
import { lerArgs } from "../../antes-e-depois/scripts/lib/cli.mjs";
import { envelopeDe, montarRosto, sonda } from "./lib/midia.mjs";
import { lerFinal, lerFrases, lerJsonProjeto } from "./lib/tempos.mjs";
import { analisar, atraso, montagem, palavrasDoTexto } from "./lib/tomadas.mjs";
import { retime } from "./retime.mjs";

const USO = `Uso:
  node tomadas.mjs transcrever <projeto> <gravação...> [--audio <arquivo...>] [--modelo small] [--idioma pt] [--motor auto] [--refazer]
  node tomadas.mjs escolher <projeto> [--criterio ultima|melhor]
  node tomadas.mjs montar <projeto> [--alvo -18]`;

const lerJ = (arq) => JSON.parse(readFileSync(arq, "utf8").replace(/^\uFEFF/, ""));
const gravarJ = (arq, obj) => writeFileSync(arq, JSON.stringify(obj, null, 2) + "\n");
const mmss = (s) => {
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, "0").replace(".", ",")}`;
};

// caminho guardado: relativo ao projeto se estiver dentro dele, absoluto se não
const guardar = (projeto, arq) => {
  const r = relative(projeto, arq);
  return r && !r.startsWith("..") && !isAbsolute(r) ? r.split("\\").join("/") : arq;
};
const abrir = (projeto, p) => (p ? (isAbsolute(p) ? p : join(projeto, p)) : null);

function lerGravacoes(projeto) {
  const arq = join(projeto, "gravacao", "gravacoes.json");
  return existsSync(arq) ? lerJ(arq).gravacoes || [] : [];
}

// Idiomas que o Parakeet cobre (HyperFrames 0.10.15). Ele vem pronto para Windows, Mac e Linux; o Whisper precisa
// de compilador (git, cmake, C) no Windows e no Linux, e no Mac a HyperFrames o instala pelo Homebrew.
const PARAKEET = new Set("en es fr de bg hr cs da nl et fi el hu it lv lt mt pl pt ro sk sl sv ru uk".split(" "));
// Devolve true quando o Parakeet está pronto (aí o --modelo, que é do Whisper, não vai).
let parakeet = null;
function prepararMotor(projeto, o) {
  if (parakeet !== null) return parakeet;
  parakeet = false;
  const motor = o.motor || "auto";
  if (motor === "whisper" || !PARAKEET.has(o.idioma || "pt")) return parakeet;
  console.log("preparando o Parakeet, que transcreve no seu computador (na primeira vez baixa uns 670 MB; depois só confere)...");
  const c = hf(projeto, ["models", "install", "parakeet"]);
  if (c === 0) return (parakeet = true);
  if (motor === "parakeet") throw new Error(`não consegui instalar o Parakeet (código ${c}).`);
  console.log("aviso: o Parakeet não instalou; a HyperFrames vai tentar o Whisper.");
  return parakeet;
}

function transcrever(projeto, arquivos, o) {
  const audios = o.audio || [];
  if (audios.length && audios.length !== arquivos.length) throw new Error(`--audio precisa de um arquivo por gravação (${arquivos.length}), na mesma ordem.`);
  const lista = lerGravacoes(projeto);
  arquivos.forEach((a, i) => {
    const arq = resolve(a);
    if (!existsSync(arq)) throw new Error(`não achei a gravação ${arq}.`);
    const audio = audios[i] ? resolve(audios[i]) : null;
    if (audio && !existsSync(audio)) throw new Error(`não achei o áudio ${audio}.`);
    const info = sonda(arq);
    if (!info.temVideo) throw new Error(`${arq} não tem vídeo.`);
    if (!audio && !info.temAudio) throw new Error(`${arq} não tem som (grave com o som da câmera ou passe --audio).`);
    if (info.hdr) console.log(`aviso: ${arq} parece HDR (10 bits): as cores podem sair lavadas. Grave em SDR (no iPhone: Ajustes > Câmera > Formatos, desligue o Vídeo HDR).`);
    if (info.largura > info.altura) console.log(`aviso: ${arq} está deitado (${info.largura}x${info.altura}); o rosto vai ser cortado para 1080x1920.`);
    let k = lista.findIndex((g) => abrir(projeto, g.arquivo) === arq);
    if (k < 0) {
      lista.push({ arquivo: guardar(projeto, arq) });
      k = lista.length - 1;
    }
    const g = lista[k];
    g.audio = audio ? guardar(projeto, audio) : null;
    g.duracao = Math.round((audio ? sonda(audio).duracao : info.duracao) * 1000) / 1000;
    const dir = join(projeto, "gravacao", "transcricao", String(k + 1));
    const tr = join(dir, "transcript.json");
    g.transcricao = guardar(projeto, tr);
    if (existsSync(tr) && !o.refazer) {
      console.log(`gravação ${k + 1} já transcrita (${g.transcricao}); --refazer para transcrever de novo.`);
    } else {
      mkdirSync(dir, { recursive: true });
      const comParakeet = prepararMotor(projeto, o);
      console.log(`transcrevendo a gravação ${k + 1}: ${audio || arq}`);
      const args = ["transcribe", audio || arq, "--dir", ".", "--language", o.idioma || "pt"];
      if (!comParakeet) args.push("--model", o.modelo || "small");
      if (o.motor) args.push("--engine", o.motor);
      const c = hf(dir, args);
      if (c !== 0 || !existsSync(tr)) throw new Error(`a transcrição da gravação ${k + 1} falhou (código ${c}).`);
    }
    const palavras = lerJ(tr);
    console.log(`gravação ${k + 1}: ${palavras.length} palavras em ${mmss(g.duracao)}. Começo: "${palavras.slice(0, 14).map((w) => w.text).join(" ")}"`);
    if (audio) {
      g.atraso = atraso(envelopeDe(arq), envelopeDe(audio));
      console.log(`  áudio externo ${g.atraso >= 0 ? "atrasado" : "adiantado"} ${Math.abs(g.atraso)} s em relação ao som da câmera.`);
    } else g.atraso = 0;
  });
  mkdirSync(join(projeto, "gravacao"), { recursive: true });
  gravarJ(join(projeto, "gravacao", "gravacoes.json"), {
    _leia: "GERADO pelo tomadas.mjs transcrever. Gravações do vídeo, na ordem em que entraram. atraso: segundos do áudio externo em relação ao som da câmera.",
    gravacoes: lista,
  });
  console.log(`\n${lista.length} gravação(ões) prontas. Próximo: node tomadas.mjs escolher "${projeto}"`);
}

function escolher(projeto, o) {
  const frases = lerFrases(projeto);
  const lista = lerGravacoes(projeto);
  if (!lista.length) throw new Error("nenhuma gravação transcrita ainda: rode o tomadas.mjs transcrever.");
  const gravs = lista.map((g, i) => {
    const tr = abrir(projeto, g.transcricao);
    if (!tr || !existsSync(tr)) throw new Error(`a gravação ${i + 1} não tem transcrição: rode o transcrever de novo.`);
    return { palavras: lerJ(tr), duracao: g.duracao };
  });
  const criterio = o.criterio || "ultima";
  if (!["ultima", "melhor"].includes(criterio)) throw new Error("--criterio é ultima ou melhor.");
  const final = lerFinal(lerJsonProjeto(projeto, "timing.json"));
  const res = analisar(frases.map((f) => f.texto), gravs, { criterio, final });
  gravarJ(join(projeto, "gravacao", "cortes.json"), {
    _leia:
      "GERADO pelo tomadas.mjs escolher. Para trocar a tomada de uma frase, mude 'escolhida' (número da tomada na lista, a partir de 1). Dá para mexer no 'ini' e no 'fim' de uma tomada (segundos na gravação) se o corte comeu o começo ou o fim. Depois: tomadas.mjs montar. Rodar o escolher de novo desfaz as mudanças.",
    criterio,
    frases: res,
  });
  // para a skill assistir-video (escolha pela pronúncia): o roteiro com ids e, por gravação, a lista das tomadas
  gravarJ(join(projeto, "gravacao", "roteiro.json"), { frases: res.map((f) => ({ id: `f${f.n}`, texto: f.texto })) });
  lista.forEach((g, gi) => {
    const doGrav = res.flatMap((f) =>
      f.tomadas.map((t, i) => ({ f, t, i })).filter((x) => x.t.gravacao === gi + 1).map((x) => ({ id: `f${f.n}`, n: x.i + 1, ini: x.t.ini, dur: Math.round((x.t.fim - x.t.ini) * 1000) / 1000 })),
    );
    gravarJ(join(projeto, "gravacao", `tomadas-${gi + 1}.json`), doGrav);
  });
  const faltam = [];
  for (const f of res) {
    const titulo = f.texto.length > 70 ? f.texto.slice(0, 67) + "..." : f.texto;
    console.log(`\nfrase ${f.n}: ${titulo}`);
    if (!f.tomadas.length) console.log("   (nenhuma tomada encontrada)");
    f.tomadas.forEach((t, i) => {
      const marcas = [t.completa ? "inteira" : "cortada", t.recomeco ? "recomeço" : "", t.pausa ? "pausa longa" : ""].filter(Boolean).join(", ");
      console.log(`  ${i + 1 === f.escolhida ? ">" : " "} ${i + 1}. gravação ${t.gravacao}  ${mmss(t.ini)} a ${mmss(t.fim)}  ${String(Math.round(t.cobertura * 100)).padStart(3)}%  ${marcas}`);
      if (!t.completa || i + 1 === f.escolhida) console.log(`       ouvido: "${t.ouvido}"`);
    });
    if (!f.escolhida) {
      faltam.push(f.n);
      console.log("  FALTA: nenhuma tomada inteira desta frase.");
    }
  }
  const total = res.reduce((s, f) => s + (f.escolhida ? f.tomadas[f.escolhida - 1].fim - f.tomadas[f.escolhida - 1].ini : 0), 0);
  console.log(`\n${res.length - faltam.length} de ${res.length} frases com tomada escolhida (${criterio === "ultima" ? "a última inteira" : "a de maior cobertura"}); vídeo de ~${total.toFixed(1)} s.`);
  console.log(`cortes em ${join(projeto, "gravacao", "cortes.json")}`);
  if (faltam.length) {
    console.log(`Faltam as frases ${faltam.join(", ")}: grave só elas (pode ser um arquivo novo) e rode transcrever com o arquivo novo e escolher de novo.`);
    process.exitCode = 2;
  } else console.log(`Próximo: confira a tabela com a pessoa e rode node tomadas.mjs montar "${projeto}"`);
}

async function montar(projeto, o) {
  const frases = lerFrases(projeto);
  const arqCortes = join(projeto, "gravacao", "cortes.json");
  if (!existsSync(arqCortes)) throw new Error("falta gravacao/cortes.json: rode o tomadas.mjs escolher.");
  const cortes = lerJ(arqCortes);
  const textos = frases.map((f) => f.texto);
  if (!Array.isArray(cortes.frases) || cortes.frases.length !== textos.length || cortes.frases.some((f, i) => f.texto !== textos[i])) {
    throw new Error("o roteiro (captions/frases.json) mudou depois do escolher: rode o tomadas.mjs escolher de novo.");
  }
  const lista = lerGravacoes(projeto);
  const gravacoes = lista.map((g) => ({ arquivo: abrir(projeto, g.arquivo), audio: abrir(projeto, g.audio), atraso: g.atraso || 0 }));
  for (const g of gravacoes) {
    if (!existsSync(g.arquivo)) throw new Error(`a gravação ${g.arquivo} sumiu.`);
    if (g.audio && !existsSync(g.audio)) throw new Error(`o áudio ${g.audio} sumiu.`);
  }
  let m;
  try {
    m = montagem(cortes.frases, textos);
  } catch (e) {
    if (e.faltam) throw new Error(`${e.message}: grave essas frases, transcreva e rode o escolher de novo.`);
    throw e;
  }
  const dirRosto = join(projeto, "assets", "rosto");
  mkdirSync(dirRosto, { recursive: true });
  const saida = join(dirRosto, "rosto.mp4");
  const tmp = join(dirRosto, "rosto-novo.mp4");
  const wav = join(dirRosto, "voz-medida.wav");
  const alvo = o.alvo != null ? Number(String(o.alvo).replace(",", ".")) : -18;
  if (!Number.isFinite(alvo)) throw new Error("--alvo espera um número (LUFS), ex.: --alvo -18");
  console.log(`montando ${m.trechos.length} tomadas (${m.total.toFixed(1)} s) em ${saida} ...`);
  const r = montarRosto({ trechos: m.trechos, gravacoes, saida: tmp, tmpWav: wav, alvo });
  rmSync(wav, { force: true });
  renameSync(tmp, saida);
  if (Math.abs(r.duracao - m.total) > 0.1) console.log(`aviso: o rosto montado tem ${r.duracao} s e a soma dos cortes dá ${m.total} s.`);
  console.log(`voz: ${r.vozAntes.toFixed(1)} LUFS -> ${alvo} LUFS (ganho ${r.ganho} dB)`);

  gravarJ(join(projeto, "captions", "palavras.json"), {
    _leia: "GERADO pelo tomadas.mjs montar: onde cada frase (blocos) e cada palavra do roteiro caem no vídeo, em segundos. Não edite: mude o cortes.json e monte de novo.",
    fonte: "gravacao",
    total: m.total,
    trechos: m.trechos,
    blocos: m.blocos,
    palavras: m.palavras,
  });
  const esperado = textos.reduce((s, t) => s + palavrasDoTexto(t).length, 0);
  if (m.palavras.length !== esperado) throw new Error(`palavras.json saiu com ${m.palavras.length} palavras e o roteiro tem ${esperado} (erro interno).`);

  const arqIdx = join(projeto, "index.html");
  let html = readFileSync(arqIdx, "utf8");
  const A = "<!-- rosto-midia:inicio -->";
  const B = "<!-- rosto-midia:fim -->";
  const a = html.indexOf(A);
  const b = html.indexOf(B);
  if (a < 0 || b < a) throw new Error(`o index.html não tem os marcadores ${A} / ${B}.`);
  const recuo = (html.slice(0, a).match(/[ \t]*$/) || [""])[0];
  const tag = `<video id="rosto" class="clip" src="assets/rosto/rosto.mp4" data-start="0" data-duration="${m.total}" data-track-index="3" data-has-audio="true" playsinline></video>`;
  html = html.slice(0, a) + A + "\n" + recuo + tag + "\n" + recuo + html.slice(b);
  writeFileSync(arqIdx, html);
  console.log("rosto no index.html; agora o retime:\n");
  await retime(projeto);
}

try {
  const [cmd, ...resto] = process.argv.slice(2);
  const o = lerArgs(resto, { valores: ["modelo", "idioma", "motor", "criterio", "alvo"], flags: ["refazer"], multiplos: ["audio"] });
  const projeto = o._[0] ? resolve(o._[0]) : null;
  if (!cmd || !projeto || !["transcrever", "escolher", "montar"].includes(cmd)) {
    console.log(USO);
    process.exitCode = cmd ? 1 : 0;
  } else {
    if (!existsSync(join(projeto, "captions", "frases.json"))) throw new Error(`${projeto} não parece um projeto do vídeo falado (falta captions/frases.json). Crie com o novo.mjs.`);
    if (cmd === "transcrever") {
      if (o._.length < 2) throw new Error("diga quais gravações transcrever.");
      transcrever(projeto, o._.slice(1), o);
    } else if (cmd === "escolher") escolher(projeto, o);
    else await montar(projeto, o);
  }
} catch (e) {
  console.error(`erro: ${e.message}`);
  process.exitCode = process.exitCode || 1;
}
