// Utilidades de linha de comando dos scripts da skill antes-e-depois:
// ler argumentos, avisar, sair com erro claro e gravar o projeto.json num formato fácil de ler.
// Só biblioteca padrão do Node (>= 22.19). Funciona em Windows e macOS.
import { existsSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

// Lê os argumentos: posicionais em `_`; `--nome valor` ou `--nome=valor` para `valores`;
// `flags` não levam valor; `multiplos` juntam valores até a próxima opção (ex.: --fotos a.jpg b.jpg).
export function lerArgs(argv, { valores = [], flags = [], multiplos = [] } = {}) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--") || a === "--") {
      out._.push(a);
      continue;
    }
    const eq = a.indexOf("=");
    const nome = eq > 0 ? a.slice(2, eq) : a.slice(2);
    const inline = eq > 0 ? a.slice(eq + 1) : undefined;
    if (flags.includes(nome)) {
      out[nome] = true;
      continue;
    }
    if (multiplos.includes(nome)) {
      const lista = inline !== undefined ? [inline] : [];
      while (inline === undefined && i + 1 < argv.length && !argv[i + 1].startsWith("--")) lista.push(argv[++i]);
      if (!lista.length) throw new Error(`--${nome} precisa de pelo menos um valor.`);
      out[nome] = (out[nome] || []).concat(lista);
      continue;
    }
    if (valores.includes(nome)) {
      const v = inline !== undefined ? inline : argv[i + 1];
      if (v === undefined || (inline === undefined && v.startsWith("--"))) throw new Error(`--${nome} precisa de um valor.`);
      if (inline === undefined) i++;
      out[nome] = v;
      continue;
    }
    throw new Error(`Opção desconhecida: --${nome}`);
  }
  return out;
}

// roda a função principal; qualquer erro vira uma mensagem curta em português e código de saída 1
export async function executar(principal) {
  try {
    await principal();
  } catch (e) {
    console.error(`Erro: ${e && e.message ? e.message : e}`);
    process.exitCode = 1;
  }
}

export function aviso(msg) {
  console.error(`Aviso: ${msg}`);
}

// caminho relativo com barras normais (para mostrar e para gravar no projeto.json)
export function rel(raiz, arq) {
  return relative(raiz, arq).split(sep).join("/");
}

// "Casa de Exemplo" -> "casa-de-exemplo"
export function slug(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// número com vírgula decimal (pt-BR)
export function num(x, casas = 1) {
  return Number(x).toFixed(casas).replace(".", ",");
}

// sobe as pastas a partir de um arquivo até achar um projeto.json (ou null)
export function acharRaizProjeto(arquivo) {
  let d = dirname(resolve(arquivo));
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(d, "projeto.json"))) return d;
    const pai = dirname(d);
    if (pai === d) break;
    d = pai;
  }
  return null;
}

// JSON legível e compacto: o que cabe numa linha fica numa linha ([880, 990, 125, 70], { "texto": ..., "size": 72 })
const LARGURA = 140;
function emLinha(v) {
  if (Array.isArray(v)) return `[${v.map(emLinha).join(", ")}]`;
  if (v && typeof v === "object") {
    const ents = Object.entries(v).filter(([, x]) => x !== undefined);
    return ents.length ? `{ ${ents.map(([k, x]) => `${JSON.stringify(k)}: ${emLinha(x)}`).join(", ")} }` : "{}";
  }
  return JSON.stringify(v);
}
function formatar(v, ind, prefixo) {
  const linha = emLinha(v);
  if (v === null || typeof v !== "object" || prefixo + linha.length <= LARGURA) return linha;
  const pad = " ".repeat(ind + 2);
  if (Array.isArray(v)) {
    return `[\n${v.map((x) => pad + formatar(x, ind + 2, ind + 2)).join(",\n")}\n${" ".repeat(ind)}]`;
  }
  const ents = Object.entries(v).filter(([, x]) => x !== undefined);
  const partes = ents.map(([k, x]) => {
    const cab = `${pad}${JSON.stringify(k)}: `;
    return cab + formatar(x, ind + 2, cab.length);
  });
  return `{\n${partes.join(",\n")}\n${" ".repeat(ind)}}`;
}
export function formatarJson(v) {
  return formatar(v, 0, 0);
}

// grava o projeto.json (sem o campo interno `raiz`), trocando o arquivo de uma vez
export function salvarProjeto(p, arquivo) {
  const { raiz, ...dados } = p;
  const destino = arquivo || join(raiz, "projeto.json");
  const tmp = `${destino}.tmp`;
  writeFileSync(tmp, `${formatarJson(dados)}\n`, "utf8");
  renameSync(tmp, destino);
  return destino;
}
