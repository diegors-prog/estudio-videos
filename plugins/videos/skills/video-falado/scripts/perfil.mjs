#!/usr/bin/env node
// Perfil visual de um cliente, com versões: o bloco serie do assets/theme.css (paleta, chão, luzes, grade, cores do
// código e da legenda) guardado em <pasta de trabalho>/conteudo/perfis/<cliente>/v1.css, v2.css... Nada é
// sobrescrito: guardar de novo cria a versão seguinte, e restaurar copia a antiga como versão nova. A versão atual é a
// de número maior. Guarde só depois que a pessoa disser que pode (o visual aprovado num vídeo).
//   node perfil.mjs ver <cliente>
//   node perfil.mjs guardar <cliente> <projeto> [--nota "o que mudou"]
//   node perfil.mjs restaurar <cliente> <vN> [--nota "por quê"]
//   node perfil.mjs aplicar <cliente> <projeto> [--versao vN]     (projeto que já existe; o novo.mjs tem --perfil)
// A variável CONTEUDO_PASTA troca o lugar da pasta conteudo (como no espião).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { exigirPastaTrabalho } from "../../antes-e-depois/scripts/lib/config.mjs";
import { aplicarSerie, FIM, INI, temaDe, variaveis } from "./lib/serie.mjs";

export function pastaPerfis() {
  if (process.env.CONTEUDO_PASTA) return join(resolve(process.env.CONTEUDO_PASTA), "perfis");
  const p = exigirPastaTrabalho();
  if (!p) throw new Error("ainda não há pasta de trabalho: rode a skill preparar (ou defina a variável CONTEUDO_PASTA).");
  return join(p, "conteudo", "perfis");
}

export const nomeDoCliente = (c) => {
  const s = String(c || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!s) throw new Error(`"${c}" não serve de nome de cliente: use letras ou números.`);
  return s;
};

// [{ n, arq }] em ordem
export function versoes(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((f) => f.match(/^v(\d+)\.css$/))
    .filter(Boolean)
    .map((m) => ({ n: Number(m[1]), arq: join(dir, m[0]) }))
    .sort((a, b) => a.n - b.n);
}

// o bloco serie de um theme.css (com os marcadores), ou erro
export function blocoSerie(css, de = "theme.css") {
  const a = css.indexOf(INI);
  const b = css.indexOf(FIM);
  if (a < 0 || b < a) throw new Error(`${de} não tem o bloco serie (/* serie:inicio ... serie:fim */): projeto de antes da 0.6.1? Crie um projeto novo com --serie apontando para ele e guarde o novo.`);
  return css.slice(a, b + FIM.length);
}

// o mesmo visual? (compara as variáveis, não os comentários nem os espaços)
export function mesmoVisual(a, b) {
  const x = variaveis(a);
  const y = variaveis(b);
  return x.size === y.size && [...x].every(([k, v]) => y.get(k) === v);
}

const cabecalho = (cliente, n, origem, nota) => `/* perfil ${cliente} v${n} · ${new Date().toISOString().slice(0, 10)} · ${origem}${nota ? ` · ${nota.replace(/\*\//g, "")}` : ""} */\n`;
const semCabecalho = (css) => css.replace(/^\/\* perfil [^\n]*\*\/\n/, "");

function anotar(dir, linha) {
  const h = join(dir, "historico.md");
  const antes = existsSync(h) ? readFileSync(h, "utf8") : "# Histórico do perfil visual\n\nUma linha por versão. A atual é a de número maior.\n\n";
  writeFileSync(h, antes + linha + "\n");
}

export function guardar(cliente, projeto, nota = "") {
  const nome = nomeDoCliente(cliente);
  const dir = join(pastaPerfis(), nome);
  const tema = temaDe(resolve(projeto));
  const bloco = blocoSerie(readFileSync(tema, "utf8"), tema);
  const vs = versoes(dir);
  const atual = vs[vs.length - 1];
  if (atual && mesmoVisual(semCabecalho(readFileSync(atual.arq, "utf8")), bloco)) return { nome, n: atual.n, arq: atual.arq, novo: false };
  mkdirSync(dir, { recursive: true });
  const n = (atual ? atual.n : 0) + 1;
  const arq = join(dir, `v${n}.css`);
  writeFileSync(arq, cabecalho(nome, n, `de ${resolve(projeto)}`, nota) + bloco + "\n");
  anotar(dir, `- v${n} · ${new Date().toISOString().slice(0, 10)} · de ${resolve(projeto)}${nota ? ` · ${nota}` : ""}`);
  return { nome, n, arq, novo: true };
}

export function restaurar(cliente, versao, nota = "") {
  const nome = nomeDoCliente(cliente);
  const dir = join(pastaPerfis(), nome);
  const vs = versoes(dir);
  const k = Number(String(versao).replace(/^v/i, ""));
  const alvo = vs.find((v) => v.n === k);
  if (!alvo) throw new Error(`o perfil ${nome} não tem a versão ${versao} (tem: ${vs.map((v) => `v${v.n}`).join(", ") || "nenhuma"}).`);
  const atual = vs[vs.length - 1];
  const bloco = semCabecalho(readFileSync(alvo.arq, "utf8")).trimEnd();
  if (mesmoVisual(semCabecalho(readFileSync(atual.arq, "utf8")), bloco)) return { nome, n: atual.n, arq: atual.arq, novo: false };
  const n = atual.n + 1;
  const arq = join(dir, `v${n}.css`);
  writeFileSync(arq, cabecalho(nome, n, `restaurado da v${k}`, nota) + bloco + "\n");
  anotar(dir, `- v${n} · ${new Date().toISOString().slice(0, 10)} · restaurado da v${k}${nota ? ` · ${nota}` : ""}`);
  return { nome, n, arq, novo: true };
}

// o arquivo da versão pedida (ou da atual) de um cliente
export function arquivoDoPerfil(cliente, versao = null) {
  const nome = nomeDoCliente(cliente);
  const vs = versoes(join(pastaPerfis(), nome));
  if (!vs.length) throw new Error(`não há perfil guardado para ${nome}. Guarde um depois que a pessoa aprovar o visual de um vídeo (perfil.mjs guardar).`);
  if (versao == null) return vs[vs.length - 1];
  const k = Number(String(versao).replace(/^v/i, ""));
  const v = vs.find((x) => x.n === k);
  if (!v) throw new Error(`o perfil ${nome} não tem a versão ${versao} (tem: ${vs.map((x) => `v${x.n}`).join(", ")}).`);
  return v;
}

export function aplicar(cliente, projeto, versao = null) {
  const v = arquivoDoPerfil(cliente, versao);
  const arq = join(resolve(projeto), "assets", "theme.css");
  if (!existsSync(arq)) throw new Error(`não achei ${arq}.`);
  const r = aplicarSerie(readFileSync(arq, "utf8"), semCabecalho(readFileSync(v.arq, "utf8")));
  writeFileSync(arq, r.css);
  return v;
}

function ver(cliente) {
  const nome = nomeDoCliente(cliente);
  const dir = join(pastaPerfis(), nome);
  const vs = versoes(dir);
  if (!vs.length) return console.log(`${nome}: nenhum perfil guardado (${dir}).`);
  const h = existsSync(join(dir, "historico.md")) ? readFileSync(join(dir, "historico.md"), "utf8").split("\n").filter((l) => l.startsWith("- ")) : [];
  console.log(`perfil ${nome} (${dir})`);
  for (const l of h) console.log(`  ${l.slice(2)}`);
  const atual = vs[vs.length - 1];
  const vars = variaveis(readFileSync(atual.arq, "utf8"));
  const cores = ["--bg", "--card", "--ink", "--gold"].filter((k) => vars.has(k)).map((k) => `${k} ${vars.get(k)}`);
  console.log(`atual: v${atual.n}${cores.length ? ` (${cores.join(", ")})` : ""}`);
}

const mesmo = (x, y) => (process.platform === "win32" ? x.toLowerCase() === y.toLowerCase() : x === y);
const ehCli = process.argv[1] && mesmo(resolve(process.argv[1]), fileURLToPath(import.meta.url));
if (ehCli) {
  const a = process.argv.slice(2);
  const valor = (k) => {
    const i = a.indexOf(k);
    return i >= 0 ? a[i + 1] : null;
  };
  const pos = a.filter((x, i) => !x.startsWith("--") && !["--nota", "--versao"].includes(a[i - 1]));
  try {
    const [cmd, cliente, alvo] = pos;
    if (cmd === "ver" && cliente) ver(cliente);
    else if (cmd === "guardar" && cliente && alvo) {
      const r = guardar(cliente, alvo, valor("--nota") || "");
      console.log(r.novo ? `perfil ${r.nome}: guardada a v${r.n} (${r.arq}).` : `perfil ${r.nome}: o visual é o mesmo da v${r.n}; nada novo guardado.`);
    } else if (cmd === "restaurar" && cliente && alvo) {
      const r = restaurar(cliente, alvo, valor("--nota") || "");
      console.log(r.novo ? `perfil ${r.nome}: a ${alvo} voltou como v${r.n} (a anterior continua guardada).` : `perfil ${r.nome}: a ${alvo} já é o visual atual (v${r.n}).`);
    } else if (cmd === "aplicar" && cliente && alvo) {
      const v = aplicar(cliente, alvo, valor("--versao"));
      console.log(`perfil v${v.n} aplicado em ${resolve(alvo)} (bloco serie do theme.css). Rode o retime.mjs para a legenda ler as cores.`);
    } else {
      console.log('Uso: node perfil.mjs ver <cliente> | guardar <cliente> <projeto> [--nota "..."] | restaurar <cliente> <vN> [--nota "..."] | aplicar <cliente> <projeto> [--versao vN]');
      process.exitCode = 1;
    }
  } catch (e) {
    console.error(`erro: ${e.message}`);
    process.exitCode = 1;
  }
}
