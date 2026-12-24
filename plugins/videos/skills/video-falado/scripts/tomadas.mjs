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
//   node tomadas.mjs limpar <projeto> [--idioma pt]
//       dentro de cada tomada escolhida, propõe o que tirar: silêncio medido no áudio, muleta, palavra repetida, frase
//       recomeçada (fica a última). Grava gravacao/limpeza.json (cada corte com "aplicar") e mostra a lista para a
//       pessoa aprovar. Não corta nada: quem corta é o montar.
//   node tomadas.mjs livre <projeto> [--idioma pt]
//       fala livre, sem roteiro: o que foi dito nas gravações vira as frases (captions/frases.json), uma tomada por
//       frase (gravacao/cortes.json) e as propostas de limpeza (gravacao/limpeza.json), para aprovar antes do montar.
//   node tomadas.mjs montar <projeto> [--alvo -18]
//       corta as tomadas escolhidas (cortes.json, que pode ser editado à mão antes) e os cortes aprovados do
//       limpeza.json, junta em assets/rosto/rosto.mp4 (1080x1920, 30 fps, voz nivelada), escreve
//       captions/palavras.json, põe o vídeo no index.html e roda o retime.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hf } from "../../antes-e-depois/scripts/hf.mjs";
import { lerArgs } from "../../antes-e-depois/scripts/lib/cli.mjs";
import { envelopeDe, montarRosto, sonda } from "./lib/midia.mjs";
import { agruparFrases, idiomaDe, palavrasNaLimpa, pedacos, propor, silencios, tabela, LIMPEZA } from "./lib/limpeza.mjs";
import { lerFinal, lerFrases, lerJsonProjeto } from "./lib/tempos.mjs";
import { analisar, atraso, corte, montagem, norm, palavrasDoTexto, prepararReconhecidas } from "./lib/tomadas.mjs";
import { retime } from "./retime.mjs";

const USO = `Uso:
  node tomadas.mjs transcrever <projeto> <gravação...> [--audio <arquivo...>] [--modelo small] [--idioma pt] [--motor auto] [--refazer]
  node tomadas.mjs escolher <projeto> [--criterio ultima|melhor]
  node tomadas.mjs limpar <projeto> [--idioma pt]
  node tomadas.mjs livre <projeto> [--idioma pt]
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
    g.idioma = o.idioma || "pt";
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

// palavras reconhecidas e envelope de cada gravação (o envelope sai do arquivo que foi transcrito)
function carregarGravacoes(projeto, { comEnvelope = true } = {}) {
  const lista = lerGravacoes(projeto);
  if (!lista.length) throw new Error("nenhuma gravação transcrita ainda: rode o tomadas.mjs transcrever.");
  return lista.map((g, i) => {
    const tr = abrir(projeto, g.transcricao);
    if (!tr || !existsSync(tr)) throw new Error(`a gravação ${i + 1} não tem transcrição: rode o transcrever de novo.`);
    const fonte = abrir(projeto, g.audio) || abrir(projeto, g.arquivo);
    const env = comEnvelope && existsSync(fonte) ? { rms: envelopeDe(fonte, (g.duracao || 600) + 1), passo: 0.01 } : null;
    return { ...g, recs: prepararReconhecidas(lerJ(tr)), env };
  });
}
const ARQ_LIMPEZA = (projeto) => join(projeto, "gravacao", "limpeza.json");
const LEIA_LIMPEZA =
  "GERADO pelo tomadas.mjs limpar (ou livre). O que sai de dentro de cada tomada, na gravação (segundos). aplicar: true corta no montar, false fica. muleta? e repetidas de propósito vêm desmarcadas: só a pessoa sabe se é fala. Mexa só no aplicar (ou no ini/fim, se o corte comer um pedaço de palavra). Rodar o limpar de novo desfaz as mudanças.";

function mostrarLimpeza(projeto, cortes) {
  const marcados = cortes.filter((c) => c.aplicar);
  const seg = marcados.reduce((s, c) => s + c.fim - c.ini, 0);
  console.log(tabela(cortes).join("\n") || "  (nada a tirar)");
  console.log(`\n${marcados.length} cortes marcados (-${seg.toFixed(1)} s) e ${cortes.length - marcados.length} sugestões desmarcadas em ${ARQ_LIMPEZA(projeto)}`);
  console.log(`Próximo: mostre a lista à pessoa, mude o "aplicar" do que ela não quiser (ou quiser) e rode node tomadas.mjs montar "${projeto}"`);
}

function limpar(projeto, o) {
  const arqCortes = join(projeto, "gravacao", "cortes.json");
  if (!existsSync(arqCortes)) throw new Error("falta gravacao/cortes.json: rode o tomadas.mjs escolher (ou o livre, sem roteiro).");
  const cortes = lerJ(arqCortes);
  if (cortes.modo === "livre") throw new Error("este projeto está em fala livre: as propostas saem do tomadas.mjs livre.");
  const gravs = carregarGravacoes(projeto);
  const idioma = idiomaDe(o.idioma || gravs[0].idioma);
  const lista = [];
  for (const f of cortes.frases) {
    const tom = f.escolhida && f.tomadas[f.escolhida - 1];
    if (!tom) continue;
    const g = gravs[tom.gravacao - 1];
    const roteiro = palavrasDoTexto(f.texto).map((w) => w.k);
    for (const c of propor(g.recs, { ini: tom.ini, fim: tom.fim, env: g.env, idioma, roteiro })) lista.push({ frase: f.n, gravacao: tom.gravacao, ...c });
  }
  lista.forEach((c, i) => (c.n = i + 1));
  gravarJ(ARQ_LIMPEZA(projeto), { _leia: LEIA_LIMPEZA, modo: "roteiro", idioma, cortes: lista });
  mostrarLimpeza(projeto, lista);
}

// fala livre: o texto de cada frase é o que sobra das palavras dela depois dos cortes aprovados
function textosLivres(cortesJ, gravs, limpos) {
  const ap = limpos.filter((c) => c.aplicar);
  return cortesJ.frases.map((f) => {
    const tom = f.tomadas[0];
    const ws = gravs[tom.gravacao - 1].recs.slice(tom.j0, tom.j1 + 1);
    const ficam = ws.filter((w) => !ap.some((c) => c.gravacao === tom.gravacao && (w.start + w.end) / 2 > c.ini && (w.start + w.end) / 2 < c.fim));
    return { ficam, texto: ficam.map((w) => w.text).join(" ") };
  });
}

function escreverFrasesLivres(projeto, textos) {
  const arq = join(projeto, "captions", "frases.json");
  const velho = existsSync(arq) ? lerJ(arq) : {};
  const antigas = Array.isArray(velho.frases) ? velho.frases : [];
  // destaque já posto numa frase continua, se as palavras dele ainda estão nela
  const frases = textos.map((texto, i) => {
    const a = antigas[i];
    const d = a && a.destaque && (a.destaque.linhas || []).every((l) => norm(texto).includes(norm(l.fala || "")));
    return d ? { texto, destaque: a.destaque } : { texto };
  });
  gravarJ(arq, { _leia: velho._leia || "As frases do vídeo, na ordem em que vão ao ar.", modo: "livre", frases });
}

function livre(projeto, o) {
  const gravs = carregarGravacoes(projeto);
  const idioma = idiomaDe(o.idioma || gravs[0].idioma);
  const final = lerFinal(lerJsonProjeto(projeto, "timing.json"));
  const frases = [];
  const props = [];
  gravs.forEach((g, gi) => {
    const grupos = agruparFrases(g.recs);
    // muleta, repetida e recomeço olham a gravação inteira (o recomeço pode passar de uma frase para a outra)
    const fimGrav = g.duracao || (g.recs.length ? g.recs[g.recs.length - 1].end + 1 : 0);
    for (const c of propor(g.recs, { ini: 0, fim: fimGrav, env: g.env, idioma, silencio: Infinity })) props.push({ gravacao: gi + 1, ...c });
    grupos.forEach((gr) => {
      const m = gr.j1 - gr.j0 + 1;
      const ultima = gi === gravs.length - 1 && gr === grupos[grupos.length - 1];
      const c = corte({ jIni: gr.j0, jFim: gr.j1, iIni: 0, iFim: m - 1 }, g.recs, m, g.duracao, ultima ? final : 0);
      const ws = g.recs.slice(gr.j0, gr.j1 + 1);
      const ouvido = ws.map((w) => w.text).join(" ");
      frases.push({ n: frases.length + 1, texto: ouvido, escolhida: 1, tomadas: [{ gravacao: gi + 1, ini: c.ini, fim: c.fim, cobertura: 1, completa: true, recomeco: false, pausa: false, ouvido, j0: gr.j0, j1: gr.j1, palavras: ws.map((w) => [w.start, w.end]) }] });
      // silêncio: dentro da tomada de cada frase
      for (const s of silencios(ws, { ini: c.ini, fim: c.fim, env: g.env, silencio: LIMPEZA.silencio, respiro: LIMPEZA.respiro })) props.push({ gravacao: gi + 1, ...s });
    });
  });
  if (!frases.length) throw new Error("as gravações não têm fala reconhecida.");
  // cada corte fica com a frase em que começa (ou a seguinte, se cair entre duas)
  const lista = props
    .sort((a, b) => a.gravacao - b.gravacao || a.ini - b.ini)
    .map((c) => {
      const f = frases.find((x) => x.tomadas[0].gravacao === c.gravacao && c.ini < x.tomadas[0].fim) || frases[frases.length - 1];
      return { frase: f.n, ...c };
    });
  lista.forEach((c, i) => (c.n = i + 1));
  const cortesJ = { _leia: "GERADO pelo tomadas.mjs livre: uma tomada por frase do que foi dito. Os cortes de dentro delas estão no limpeza.json. Rodar o livre de novo desfaz as mudanças.", modo: "livre", criterio: "livre", frases };
  const tx = textosLivres(cortesJ, gravs, lista);
  frases.forEach((f, i) => (f.texto = tx[i].texto));
  mkdirSync(join(projeto, "gravacao"), { recursive: true });
  gravarJ(join(projeto, "gravacao", "cortes.json"), cortesJ);
  gravarJ(ARQ_LIMPEZA(projeto), { _leia: LEIA_LIMPEZA, modo: "livre", idioma, cortes: lista });
  escreverFrasesLivres(projeto, tx.map((t) => t.texto).filter(Boolean));
  // timing.json ainda o do modelo (que fala de 7 frases que não existem aqui): fica só o rosto
  const arqT = join(projeto, "timing.json");
  const modelo = join(dirname(fileURLToPath(import.meta.url)), "..", "template", "timing.json");
  if (existsSync(modelo) && readFileSync(arqT, "utf8").replace(/^\uFEFF/, "").trim() === readFileSync(modelo, "utf8").trim()) {
    const t = lerJ(arqT);
    gravarJ(arqT, { _leia: t._leia, final: t.final, sequence: [{ id: "abertura", layout: "face", frase: 1 }] });
    console.log("timing.json do modelo trocado por um só trecho de rosto (frase 1).");
  }
  console.log(`fala livre: ${frases.length} frases de ${gravs.length} gravação(ões).\n`);
  frases.forEach((f) => console.log(`  ${String(f.n).padStart(3)}. ${f.texto || "(sai inteira nos cortes)"}`));
  console.log("\ncortes propostos:");
  mostrarLimpeza(projeto, lista);
  console.log("Depois do montar, escreva o timing.json pelas frases novas (captions/frases.json).");
}

// aplica o limpeza.json aprovado nas tomadas escolhidas (e, na fala livre, refaz os textos). Devolve os textos.
function aplicarLimpeza(projeto, cortesJ) {
  const arq = ARQ_LIMPEZA(projeto);
  const livreModo = cortesJ.modo === "livre";
  if (!existsSync(arq)) {
    if (livreModo) throw new Error("falta gravacao/limpeza.json: rode o tomadas.mjs livre de novo.");
    return null;
  }
  const L = lerJ(arq);
  const cortes = Array.isArray(L.cortes) ? L.cortes : [];
  const gravs = carregarGravacoes(projeto, { comEnvelope: false });
  let fora = 0;
  let textos = null;
  if (livreModo) {
    const tx = textosLivres(cortesJ, gravs, cortes);
    cortesJ.frases = cortesJ.frases.filter((f, i) => {
      f.texto = tx[i].texto;
      f.tomadas[0].palavras = tx[i].ficam.map((w) => [w.start, w.end]);
      return tx[i].ficam.length > 0;
    });
    cortesJ.frases.forEach((f, i) => (f.n = i + 1));
    textos = cortesJ.frases.map((f) => f.texto);
  }
  for (const f of cortesJ.frases) {
    const tom = f.escolhida && f.tomadas[f.escolhida - 1];
    if (!tom) continue;
    const meus = cortes.filter((c) => c.gravacao === tom.gravacao && c.fim > tom.ini && c.ini < tom.fim && (livreModo || c.frase === f.n));
    if (!livreModo) fora += cortes.filter((c) => c.frase === f.n && c.aplicar && !(c.gravacao === tom.gravacao && c.ini >= tom.ini - 0.01 && c.fim <= tom.fim + 0.01)).length;
    if (!meus.some((c) => c.aplicar)) continue;
    const peds = pedacos(tom.ini, tom.fim, meus);
    if (!peds.length) throw new Error(`frase ${f.n}: os cortes aprovados tiram a tomada inteira; desmarque algum no limpeza.json.`);
    tom.pedacos = peds;
    if (!livreModo) tom.palavras = palavrasNaLimpa(f.texto, gravs[tom.gravacao - 1].recs, peds);
  }
  if (fora) console.log(`aviso: ${fora} corte(s) do limpeza.json não cabem na tomada escolhida agora (o cortes.json mudou depois do limpar) e ficaram de fora; rode o limpar de novo.`);
  const n = cortesJ.frases.reduce((s, f) => s + (f.tomadas[f.escolhida - 1]?.pedacos?.length > 1 ? f.tomadas[f.escolhida - 1].pedacos.length - 1 : 0), 0);
  console.log(`limpeza: ${cortes.filter((c) => c.aplicar).length} cortes aprovados aplicados (${n} emendas novas dentro das tomadas).`);
  return textos;
}

async function montar(projeto, o) {
  const frases = lerFrases(projeto);
  const arqCortes = join(projeto, "gravacao", "cortes.json");
  if (!existsSync(arqCortes)) throw new Error("falta gravacao/cortes.json: rode o tomadas.mjs escolher.");
  const cortes = lerJ(arqCortes);
  const textosLivres = aplicarLimpeza(projeto, cortes);
  if (textosLivres) escreverFrasesLivres(projeto, textosLivres);
  const textos = textosLivres || frases.map((f) => f.texto);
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
  if (!cmd || !projeto || !["transcrever", "escolher", "limpar", "livre", "montar"].includes(cmd)) {
    console.log(USO);
    process.exitCode = cmd ? 1 : 0;
  } else {
    if (!existsSync(join(projeto, "captions", "frases.json"))) throw new Error(`${projeto} não parece um projeto do vídeo falado (falta captions/frases.json). Crie com o novo.mjs.`);
    if (cmd === "transcrever") {
      if (o._.length < 2) throw new Error("diga quais gravações transcrever.");
      transcrever(projeto, o._.slice(1), o);
    } else if (cmd === "escolher") escolher(projeto, o);
    else if (cmd === "limpar") limpar(projeto, o);
    else if (cmd === "livre") livre(projeto, o);
    else await montar(projeto, o);
  }
} catch (e) {
  console.error(`erro: ${e.message}`);
  process.exitCode = process.exitCode || 1;
}
