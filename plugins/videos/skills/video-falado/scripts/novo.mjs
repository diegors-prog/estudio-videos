#!/usr/bin/env node
// Cria o projeto de um vídeo falado (rosto + telas por cima) com o modelo desta skill.
//
//   node novo.mjs "<nome curto>"               cria o projeto na pasta de projetos (a mesma da skill video-de-texto:
//                                              pasta.mjs) com o init da HyperFrames e põe o modelo nele
//   node novo.mjs "<nome curto>" --em "<pasta>" o mesmo, dentro de outra pasta (ela precisa existir): <pasta>/<nome>
//   node novo.mjs --pasta "<projeto>"          põe o modelo num projeto HyperFrames recém-criado (só o index.html do init)
//   [--demo]                                   com o roteiro de demonstração (7 frases, uma cena de cada modelo, já no
//                                              tempo: dá para abrir a prévia na hora e ver o que cada modelo faz)
//   [--forcar]                                 troca o index.html mesmo que ele não seja o do init (perde o que houver)
//   [--serie "<projeto da série>"]             copia o visual da série (bloco serie do assets/theme.css) de outro projeto
//   [--perfil "<cliente>"]                     o mesmo, da versão atual do perfil guardado do cliente (perfil.mjs)
//
// Sem --demo, o projeto nasce limpo: uma frase de exemplo e o rosto na tela toda. Escreva captions/frases.json e
// timing.json do vídeo e rode o retime.mjs, que cria as cenas pelos modelos.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hf } from "../../antes-e-depois/scripts/hf.mjs";
import { slug } from "../../antes-e-depois/scripts/lib/cli.mjs";
import { retime } from "./retime.mjs";
import { aplicarSerie, temaDe } from "./lib/serie.mjs";
import { arquivoDoPerfil } from "./perfil.mjs";

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TEMPLATE = join(SKILL, "template");
const PASTA_MJS = join(SKILL, "..", "video-de-texto", "scripts", "pasta.mjs");

const LEIA_GRAVACAO = `Gravações do vídeo (os arquivos que saem do celular ou da câmera).
Pode ser um arquivo só com todas as frases, ou vários. Repita a frase quantas vezes quiser: fica a última inteira.
Depois: node "<skill>/scripts/tomadas.mjs" transcrever "<projeto>" gravacao/<arquivo>
`;

function initEm(pai, nome) {
  const dir = join(pai, nome);
  const codigo = hf(pai, ["init", nome, "--skip-skills", "--resolution", "portrait", "--non-interactive"]);
  if (codigo !== 0 || !existsSync(join(dir, "index.html"))) throw new Error(`o init da HyperFrames não criou ${join(dir, "index.html")} (código ${codigo}).`);
  return dir;
}

// projeto dentro de uma pasta escolhida na hora (fora da pasta de projetos guardada)
function criarEm(pai, nome) {
  const base = resolve(pai);
  if (!existsSync(base) || !statSync(base).isDirectory()) throw new Error(`a pasta ${base} não existe. Crie antes ou escolha outra.`);
  const s = slug(nome);
  if (!s) throw new Error(`"${nome}" não serve de nome de pasta: use letras ou números.`);
  if (existsSync(join(base, s))) throw new Error(`${join(base, s)} já existe. Continue nele ou escolha outro nome.`);
  console.log(`projeto: ${join(base, s)}`);
  return initEm(base, s);
}

function criarComInit(nome) {
  const r = spawnSync(process.execPath, [PASTA_MJS, "--projeto", nome], { encoding: "utf8" });
  const saida = `${r.stdout || ""}${r.stderr || ""}`;
  if (r.status !== 0) throw new Error(`pasta.mjs falhou:\n${saida.trim()}`);
  const m = saida.match(/^projeto: (.+)$/m);
  if (!m) throw new Error(`não entendi a saída do pasta.mjs:\n${saida.trim()}`);
  const dir = m[1].trim();
  if (/esse projeto já existe|a pasta já existe/.test(saida)) {
    throw new Error(`${dir} já existe. Continue nele (node novo.mjs --pasta "${dir}" só se ele ainda for o do init) ou escolha outro nome.`);
  }
  if (/origem: padrão|\(padrão \(nada guardado/.test(saida)) {
    console.log(saida.trim());
    console.log("\nA pasta de projetos ainda não foi escolhida: pergunte à pessoa e guarde com");
    console.log(`  node "${PASTA_MJS}" --definir "<pasta>"`);
    console.log("e rode o novo.mjs de novo.");
    return null;
  }
  console.log(saida.trim());
  return initEm(dirname(dir), basename(dir));
}

function aplicarModelo(projeto, forcar, demo) {
  const idx = join(projeto, "index.html");
  if (!existsSync(idx)) throw new Error(`não achei ${idx}. Crie o projeto antes (node novo.mjs "<nome>").`);
  const atual = readFileSync(idx, "utf8");
  if (atual.includes("<!-- cenas:inicio -->") && !forcar) throw new Error(`${projeto} já tem o modelo do vídeo falado. Rode o retime.mjs nele.`);
  const doInit = /<h1 id="title"[^>]*>Title<\/h1>/.test(atual);
  if (!doInit && !forcar) throw new Error(`${idx} não é o do init (tem conteúdo próprio). Use outra pasta ou --forcar (perde o index.html atual).`);
  copyFileSync(join(TEMPLATE, "index.html"), idx);
  mkdirSync(join(projeto, "assets"), { recursive: true });
  for (const a of ["motion.js", "theme.css"]) copyFileSync(join(TEMPLATE, "assets", a), join(projeto, "assets", a));
  for (const d of ["captions", "compositions", "gravacao", join("assets", "telas")]) mkdirSync(join(projeto, d), { recursive: true });
  const origem = demo ? TEMPLATE : join(TEMPLATE, "vazio");
  if (!existsSync(join(projeto, "timing.json"))) copyFileSync(join(origem, "timing.json"), join(projeto, "timing.json"));
  if (!existsSync(join(projeto, "captions", "frases.json"))) copyFileSync(join(origem, "captions", "frases.json"), join(projeto, "captions", "frases.json"));
  writeFileSync(join(projeto, "gravacao", "LEIA.txt"), LEIA_GRAVACAO.replace("<skill>", SKILL).replace("<projeto>", projeto));
}

try {
  const a = process.argv.slice(2);
  const forcar = a.includes("--forcar");
  const demo = a.includes("--demo");
  const resto = a.filter((x) => x !== "--forcar" && x !== "--demo");
  const iSerie = resto.indexOf("--serie");
  const serie = iSerie >= 0 ? resto[iSerie + 1] : null;
  if (iSerie >= 0 && !serie) throw new Error('--serie precisa do projeto: node novo.mjs "<nome>" --serie "<projeto da série>"');
  if (iSerie >= 0) resto.splice(iSerie, 2);
  const iPerfil = resto.indexOf("--perfil");
  const perfil = iPerfil >= 0 ? resto[iPerfil + 1] : null;
  if (iPerfil >= 0 && !perfil) throw new Error('--perfil precisa do cliente: node novo.mjs "<nome>" --perfil "<cliente>"');
  if (iPerfil >= 0) resto.splice(iPerfil, 2);
  if (serie && perfil) throw new Error("use --serie ou --perfil, não os dois.");
  const versaoPerfil = perfil ? arquivoDoPerfil(perfil) : null;
  const temaSerie = serie ? temaDe(resolve(serie)) : versaoPerfil ? versaoPerfil.arq : null;
  const iEm = resto.indexOf("--em");
  const em = iEm >= 0 ? resto[iEm + 1] : null;
  if (iEm >= 0) resto.splice(iEm, 2);
  let projeto = null;
  if (iEm >= 0 && !em) throw new Error('--em precisa da pasta: node novo.mjs "<nome>" --em "<pasta>"');
  if (resto[0] === "--pasta" && resto[1]) projeto = resolve(resto[1]);
  else if (resto.length && !resto[0].startsWith("--")) projeto = em ? criarEm(em, resto.join(" ")) : criarComInit(resto.join(" "));
  else {
    console.log('Uso: node novo.mjs "<nome curto>" [--em "<pasta>"] [--demo] [--serie "<projeto>" | --perfil "<cliente>"]  |  node novo.mjs --pasta "<projeto>" [--demo] [--forcar] [--serie "<projeto>" | --perfil "<cliente>"]');
    process.exitCode = 1;
  }
  if (projeto) {
    aplicarModelo(projeto, forcar, demo);
    if (temaSerie) {
      const arq = join(projeto, "assets", "theme.css");
      const r = aplicarSerie(readFileSync(arq, "utf8"), readFileSync(temaSerie, "utf8"));
      writeFileSync(arq, r.css);
      console.log(
        versaoPerfil
          ? `perfil ${perfil} v${versaoPerfil.n} aplicado (bloco serie do theme.css)`
          : r.modo === "bloco"
          ? `visual da série copiado de ${temaSerie} (bloco serie do theme.css)`
          : `visual da série: ${temaSerie} é de antes da 0.6.1 (sem o bloco serie); copiei as cores do :root dele. Fundo feito à mão no index.html de lá (grade, logo) não vem: ligue a grade com --grade: 1 no theme.css.`,
      );
    }
    console.log(`\nmodelo do vídeo falado em ${projeto}${demo ? " (com o roteiro de demonstração)" : ""}`);
    await retime(projeto);
    console.log(
      demo
        ? "\nPróximos passos: troque captions/frases.json pelo roteiro e timing.json pelas cenas do vídeo (apague as cenas de demonstração que o retime avisar), rode o retime.mjs,"
        : "\nPróximos passos: escreva captions/frases.json (o roteiro) e timing.json (as cenas, com o modelo de cada uma) e rode o retime.mjs,",
    );
    console.log("revise na prévia e mande a pessoa gravar (references/gravacao.md). As gravações vão em gravacao/.");
  }
} catch (e) {
  console.error(`erro: ${e.message}`);
  process.exitCode = 1;
}
