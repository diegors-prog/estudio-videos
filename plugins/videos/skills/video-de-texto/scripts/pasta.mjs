#!/usr/bin/env node
// Pasta onde ficam os projetos de vídeo animado (fora do plugin). Perguntada uma vez e guardada.
//
//   node pasta.mjs                                    mostra a pasta em uso e de onde ela veio
//   node pasta.mjs --definir "<pasta>" [--mesmo-assim] guarda a pasta escolhida (em ~/.estudio-videos.json, campo
//                                                     video_de_texto.pasta) e cria se faltar
//   node pasta.mjs --projeto <nome>                   cria a pasta de projetos se faltar, diz o caminho do projeto
//                                                     <slug> e o comando para criar o projeto HyperFrames nele
//
// Ordem: a pasta guardada por esta skill (video_de_texto.pasta), depois a pasta de trabalho guardada pela skill
// preparar (pastaTrabalho), depois o padrão ~/estudio-videos. As regras (recusar pasta na nuvem ou dentro do plugin,
// não estragar o arquivo de configuração) são as de antes-e-depois/scripts/lib/config.mjs, as mesmas da preparar.
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { slug } from "../../antes-e-depois/scripts/lib/cli.mjs";
import { CONFIG, PASTA_PADRAO, conferirDestino, conferirPastaNova, dentroDoPlugin, exigirPastaTrabalho, expandir, gravarConfig, lerConfig, nuvem } from "../../antes-e-depois/scripts/lib/config.mjs";

const HF = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "antes-e-depois", "scripts", "hf.mjs");

function pastaAtual() {
  const c = lerConfig();
  if (c.invalido) console.log(`aviso: ${CONFIG} não é um JSON válido; vou ignorar o que está nele até ele ser corrigido.`);
  const vt = c.dados.video_de_texto;
  const propria = vt && typeof vt === "object" && typeof vt.pasta === "string" ? vt.pasta.trim() : "";
  if (propria) return { pasta: expandir(propria), origem: "guardada por esta skill" };
  const trabalho = exigirPastaTrabalho(); // pasta guardada que sumiu: erro, nunca recriar vazia
  if (trabalho) return { pasta: trabalho, origem: "pasta de trabalho guardada pela skill preparar" };
  return { pasta: PASTA_PADRAO, origem: "padrão (nada guardado ainda: pergunte à pessoa e guarde com --definir)", padrao: true };
}

// pasta em uso que caiu na nuvem ou no plugin (guardada antes desta regra, ou com --mesmo-assim)
function avisarLugar(p) {
  const n = nuvem(p);
  if (n) console.log(`aviso: essa pasta está dentro de ${n}: a sincronização trava arquivos durante o render e enche a nuvem com vídeos. Prefira uma fora dela, ex.: ${PASTA_PADRAO}`);
  else if (dentroDoPlugin(p)) console.log("aviso: essa pasta fica dentro da pasta do plugin, que é trocada a cada atualização: escolha outra, separada.");
}

function definir(p, mesmoAssim) {
  const pasta = expandir(p);
  conferirPastaNova(pasta, mesmoAssim);
  mkdirSync(pasta, { recursive: true });
  gravarConfig((c) => ({ ...c, video_de_texto: { ...(c.video_de_texto && typeof c.video_de_texto === "object" ? c.video_de_texto : {}), pasta } }));
  console.log(`pasta de projetos guardada: ${pasta}`);
  avisarLugar(pasta);
}

function projeto(nome) {
  const s = slug(nome);
  if (!s) throw new Error("dê um nome com letras ou números para o projeto (ex.: --projeto \"duas manhas\").");
  const { pasta, origem } = pastaAtual();
  conferirDestino(pasta); // pasta própria dentro da pasta de trabalho que sumiu: não recria
  mkdirSync(pasta, { recursive: true });
  const dir = join(pasta, s);
  console.log(`pasta de projetos: ${pasta} (${origem})`);
  avisarLugar(pasta);
  console.log(`projeto: ${dir}`);
  if (existsSync(join(dir, "index.html"))) {
    console.log("esse projeto já existe (tem index.html): continue nele ou escolha outro nome.");
    return;
  }
  if (existsSync(dir)) {
    console.log("a pasta já existe mas não tem index.html: escolha outro nome ou apague a pasta vazia antes do init.");
    return;
  }
  console.log("para criar o projeto HyperFrames (1080x1920), rode:");
  console.log(`  node "${HF}" "${pasta}" init ${s} --skip-skills --resolution portrait --non-interactive`);
}

try {
  const a = process.argv.slice(2);
  const mesmoAssim = a.includes("--mesmo-assim");
  const resto = a.filter((x) => x !== "--mesmo-assim");
  if (resto[0] === "--definir" && resto[1]) definir(resto[1], mesmoAssim);
  else if (resto[0] === "--projeto" && resto[1]) projeto(resto.slice(1).join(" "));
  else if (!resto.length) {
    const { pasta, origem } = pastaAtual();
    console.log(`pasta de projetos: ${pasta}`);
    console.log(`origem: ${origem}`);
    avisarLugar(pasta);
  } else {
    console.log('Uso: node pasta.mjs | --definir "<pasta>" [--mesmo-assim] | --projeto <nome>');
    process.exitCode = 1;
  }
} catch (e) {
  console.error(`erro: ${e.message}`);
  process.exitCode = 1;
}
