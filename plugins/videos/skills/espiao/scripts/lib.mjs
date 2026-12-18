// Funções comuns do espião (Node 22.19+, sem dependências).
// Os dados ficam em <pasta de trabalho>/conteudo/ (radar/, moldes/, posts/, relatorios/), fora do plugin: a pasta de
// trabalho é a que a skill preparar guardou em ~/.estudio-videos.json. A variável CONTEUDO_PASTA troca o lugar.
import { readFileSync, writeFileSync, renameSync, existsSync, readdirSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { exigirPastaTrabalho } from "../../antes-e-depois/scripts/lib/config.mjs";

export function raiz() {
  if (process.env.CONTEUDO_PASTA) return resolve(process.env.CONTEUDO_PASTA);
  const p = exigirPastaTrabalho(); // pasta guardada que sumiu: erro, nunca recriar vazia
  if (!p) throw new Error("ainda não há pasta de trabalho: rode a skill preparar (ou defina a variável CONTEUDO_PASTA)");
  return join(p, "conteudo");
}
export const pasta = (...partes) => join(raiz(), ...partes);

export function sair(msg) {
  console.error(semSegredo(msg));
  process.exit(1);
}

// Chave de API: variável de ambiente ou ~/.config/<servico>/chave.txt. Nunca aparece em saída, log ou relatório:
// chave com espaço ou quebra de linha é recusada antes de ir para um cabeçalho (o erro do fetch ecoaria o valor),
// e toda mensagem de erro passa por semSegredo().
const SEGREDOS = new Set();
export function chave(servico, variavel) {
  const f = join(homedir(), ".config", servico, "chave.txt");
  let k = process.env[variavel], origem = `a variável ${variavel}`;
  if (!k) {
    if (!existsSync(f)) throw new Error(`sem chave do ${servico}: salve em ${f} (ou na variável ${variavel}); o COMECE-AQUI do plugin explica como criar`);
    k = readFileSync(f, "utf8");
    origem = f;
  }
  k = k.replace(/^﻿/, "").trim();
  if (!k) throw new Error(`a chave do ${servico} (${origem}) está vazia`);
  if (/[^\x21-\x7e]/.test(k)) throw new Error(`a chave do ${servico} (${origem}) tem espaço, quebra de linha ou caractere invisível: deixe só a chave, numa linha`);
  SEGREDOS.add(k);
  return k;
}

export function semSegredo(s) {
  let t = String(s ?? "");
  for (const k of SEGREDOS) t = t.split(k).join("***");
  return t.replace(/([?&]key=)[^&\s"']+/gi, "$1***");
}

// Roda o comando de um script e troca o rastro de erro por uma linha legível (sem segredos).
export async function rodar(principal) {
  try {
    await principal();
  } catch (e) {
    sair(e?.message ?? e);
  }
}

// --nome valor | --nome=valor | --nome (booleano). As opções booleanas nunca engolem o argumento seguinte.
export function argumentos(argv = process.argv.slice(2), booleanos = ["refazer", "todos"]) {
  const pos = [], op = {}, bool = new Set(booleanos);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { pos.push(a); continue; }
    const [nome, igual] = a.slice(2).split(/=(.*)/s, 2);
    if (igual !== undefined) { op[nome] = igual; continue; }
    const v = argv[i + 1];
    if (bool.has(nome) || v === undefined || v.startsWith("--")) op[nome] = true;
    else { op[nome] = v; i++; }
  }
  return { pos, op };
}

// O script foi chamado direto? Compara caminhos reais (o Node resolve links simbólicos em import.meta.url).
export function ehPrincipal(metaUrl) {
  if (!process.argv[1]) return false;
  const real = (p) => { try { return realpathSync(p); } catch { return resolve(p); } };
  const a = real(fileURLToPath(metaUrl)), b = real(resolve(process.argv[1]));
  return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

// Caminho dado na linha de comando: a partir da pasta atual; senão, da pasta conteudo; senão, de conteudo/radar.
export function caminho(p) {
  if (existsSync(p)) return resolve(p);
  for (const base of [raiz(), pasta("radar")]) {
    for (const c of [resolve(base, p), resolve(base, `${p}.json`)]) if (existsSync(c)) return c;
  }
  return resolve(p);
}

export function lerJson(arq) {
  return JSON.parse(readFileSync(arq, "utf8").replace(/^﻿/, ""));
}

// Grava inteiro ou nada: arquivo temporário e troca de nome (uma queda no meio não deixa JSON truncado).
export function escreverArquivo(arq, texto) {
  const tmp = `${arq}.tmp-${process.pid}`;
  writeFileSync(tmp, texto);
  renameSync(tmp, arq);
}
export function escreverJson(arq, obj) {
  escreverArquivo(arq, JSON.stringify(obj, null, 2) + "\n");
}

const PASSAGEIRO = new Set([429, 500, 502, 503, 504]);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// fetch com JSON, até 3 tentativas para erro passageiro (rede, 429, 5xx); a mensagem nunca leva a chave.
export async function pedirJson(url, init = {}, rotulo = "pedido") {
  let ultimo;
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    let r;
    try {
      r = await fetch(url, init);
    } catch (e) {
      ultimo = new Error(`falha de rede em ${rotulo}: ${e?.cause?.code || e?.cause?.message || e?.message || e}`);
      if (tentativa < 3) { await espera(tentativa * 3000); continue; }
      throw new Error(semSegredo(ultimo.message));
    }
    const t = await r.text();
    let j = null;
    try { j = JSON.parse(t); } catch { /* não é JSON */ }
    if (r.ok && j) return j;
    if (r.ok) throw new Error(`resposta sem JSON em ${rotulo}: ${semSegredo(t).slice(0, 200)}`);
    ultimo = new Error(`erro ${r.status} em ${rotulo}: ${semSegredo(JSON.stringify(j?.error || j || t)).slice(0, 500)}`);
    if (PASSAGEIRO.has(r.status) && tentativa < 3) { await espera(tentativa * 5000); continue; }
    throw ultimo;
  }
  throw ultimo;
}

export function hoje(d = new Date()) {
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export function slug(s, max = 40) {
  return (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, max).replace(/-$/, "") || "sem-nome";
}

// Duração ISO 8601 da YouTube API (PT1M5S) em segundos.
export function segundosISO(d) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(d || "");
  if (!m) return 0;
  return +(m[1] || 0) * 86400 + +(m[2] || 0) * 3600 + +(m[3] || 0) * 60 + +(m[4] || 0);
}

export function idYoutube(s) {
  const m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(s || "");
  return m ? m[1] : null;
}

// Moldes da biblioteca: [{ id, pasta, molde }]. Um molde.json ilegível é avisado e pulado, sem derrubar o resto.
export function moldesSalvos() {
  const dir = pasta("moldes");
  if (!existsSync(dir)) return [];
  const lista = [];
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    const arq = join(dir, d.name, "molde.json");
    if (!d.isDirectory() || !existsSync(arq)) continue;
    try {
      lista.push({ id: d.name, pasta: join(dir, d.name), molde: lerJson(arq) });
    } catch (e) {
      console.error(`aviso: moldes/${d.name}/molde.json ilegível (${e.message}); pulado`);
    }
  }
  return lista;
}
