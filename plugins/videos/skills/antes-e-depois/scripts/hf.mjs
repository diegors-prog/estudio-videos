#!/usr/bin/env node
// ÚNICA fonte da verdade da versão da CLI da HyperFrames no plugin. HF_VERSAO no ambiente sobrescreve (para testar outra).
export const VERSAO = process.env.HF_VERSAO || "0.10.15";

// Roda a CLI da HyperFrames nessa versão, com a pasta do vídeo como pasta de trabalho:
//   node hf.mjs <pasta-video> <comando...>
//   ex.: node hf.mjs "<projeto>/video" check
//        node hf.mjs "<projeto>/video" snapshot --at 1.5,4
//        node hf.mjs "<projeto>/video" browser ensure
// Outras skills usam pela pasta irmã: import { hf } from "../../antes-e-depois/scripts/hf.mjs";
// Precisa do Node 22.19+ (que traz o npx). Na primeira vez o npx baixa a CLI, o que pode levar alguns minutos.
import { spawnSync } from "node:child_process";
import { existsSync, realpathSync, statSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const WIN = process.platform === "win32";
const SEM_NPX = "não achei o npx (ele vem com o Node.js 22.19 ou mais novo). Se o Node acabou de ser instalado, feche e abra " +
  "o Claude Code; se continuar, peça ao Claude para rodar a skill preparar.";

// o npx está no PATH? (no Windows o cmd.exe responderia com uma mensagem em inglês e acentos quebrados)
function temNpx() {
  const dirs = (process.env.PATH || process.env.Path || "").split(delimiter).filter(Boolean);
  const exts = WIN ? (process.env.PATHEXT || ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean) : [""];
  return dirs.some((d) => exts.some((e) => existsSync(join(d.replace(/^"|"$/g, ""), `npx${e.toLowerCase()}`))));
}

// aspas para o cmd.exe (no Windows o npx é um .cmd e precisa de shell); regras de aspas do Node no Windows
function citar(a) {
  const s = String(a);
  if (s === "") return '""';
  if (!/[\s"&|<>^()%!,;=]/.test(s)) return s;
  return `"${s.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1")}"`;
}

// comando que será rodado, para mostrar ao usuário
export function comandoHf(args = []) {
  return ["npx", "-y", `hyperframes@${VERSAO}`, ...args].map(citar).join(" ");
}

function executar(pastaVideo, args, stdio) {
  const cwd = resolve(pastaVideo || ".");
  if (!existsSync(cwd) || !statSync(cwd).isDirectory()) {
    throw new Error(`a pasta do vídeo não existe: ${cwd}. Rode antes o build.mjs do projeto.`);
  }
  if (WIN && !temNpx()) throw new Error(SEM_NPX);
  const lista = ["-y", `hyperframes@${VERSAO}`, ...args.map(String)];
  const opcoes = { cwd, stdio, encoding: stdio === "pipe" ? "utf8" : undefined, maxBuffer: 64 * 1024 * 1024 };
  const r = WIN
    ? spawnSync(["npx", ...lista].map(citar).join(" "), { ...opcoes, shell: true, windowsHide: true })
    : spawnSync("npx", lista, opcoes);
  if (r.error) throw new Error(r.error.code === "ENOENT" ? SEM_NPX : r.error.message);
  return r;
}

// roda e devolve o código de saída (a saída da CLI aparece no terminal)
export function hf(pastaVideo, args = []) {
  const r = executar(pastaVideo, args, "inherit");
  return typeof r.status === "number" ? r.status : 1;
}

// roda e devolve { codigo, saida, erros } sem mostrar nada (útil com --json)
export function hfCapturar(pastaVideo, args = []) {
  const r = executar(pastaVideo, args, "pipe");
  return { codigo: typeof r.status === "number" ? r.status : 1, saida: r.stdout || "", erros: r.stderr || "" };
}

// rodado direto (node hf.mjs ...) ou importado por outro script? Compara os caminhos reais (links simbólicos no Mac)
function rodadoDireto() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  }
}

if (rodadoDireto()) {
  const [pasta, ...args] = process.argv.slice(2);
  if (!pasta || !args.length || pasta === "-h" || pasta === "--help") {
    console.log(`Uso: node hf.mjs <pasta-video> <comando...>   (HyperFrames ${VERSAO})
Exemplos: check | snapshot --at 1.5,4 | preview | render --quality draft -o renders/rascunho.mp4 | browser ensure`);
    process.exit(pasta ? 0 : 1);
  }
  try {
    process.exitCode = hf(pasta, args);
  } catch (e) {
    console.error(`erro: ${e.message}`);
    process.exitCode = 1;
  }
}
