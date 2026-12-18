#!/usr/bin/env node
// Gera ou edita uma imagem com IA, em dois modos:
//   codex  : roda o Codex CLI logado na conta ChatGPT da pessoa (a imagem sai da cota do plano dela);
//   manual : imprime o passo a passo para gerar no ChatGPT do navegador (ou outra plataforma) e salvar o arquivo.
// E confere uma imagem pronta (existe, dimensões, proporção, tamanho).
//
// Uso:
//   node gerar.mjs --modo codex|manual --pasta <dir> --prompt <arquivo.txt> --saida <arquivo.png>
//                  [--refs a.jpg --refs b.png] [--formato retrato|paisagem|quadrada] [--esforco low|padrao] [--dry-run]
//   node gerar.mjs --conferir <arquivo> [--formato retrato|paisagem|quadrada]
//   node gerar.mjs --importar <arquivo baixado> --saida <arquivo.png> [--pasta <dir>]   (modo manual: copia/converte para PNG e confere)
//   node gerar.mjs --verificar                                                     (só o bloco "codex": instalado, logado...)
//
// --refs: uma imagem por opção, na ordem (imagem 1, imagem 2...). Um valor que não é um arquivo existente também é lido
// como lista separada por vírgula (a.jpg,b.png); nome com vírgula vai sempre numa --refs própria.
// Caminhos relativos de --prompt e --refs: primeiro dentro da --pasta, depois a partir da pasta atual.
// --saida relativa é sempre dentro da --pasta (é o que o prompt.mjs da skill antes-e-depois devolve).
//
// O texto que vai para a IA é o mesmo nos dois modos: a imagem 1 é o alvo da edição, e o prompt vai entre as linhas
// INÍCIO DO PEDIDO e FIM DO PEDIDO, para seguir fiel e completo (pode ser traduzido, não resumido nem enfeitado). O
// formato entra no pedido, porque a ferramenta de imagem do Codex não tem opção de tamanho.
//
// Modo codex: o Codex roda numa pasta temporária de nome neutro, que recebe só as referências (nos mesmos caminhos
// relativos à --pasta; as de fora vão para _refs/) e o lugar da saída. Ele não vê o resto do projeto (fotos sem
// borrão, projeto.json) nem o nome da pasta do cliente. Todas as referências vão em referenced_image_paths, na ordem.
// A resposta pedida: o caminho salvo na 1ª linha; depois, a linha "PROMPT USADO:" e o texto exato que ele passou ao
// image_gen, gravado em <pasta>/_codex/<nome>.prompt-usado.txt (campo prompt_usado do JSON). A imagem volta para a
// --saida; log e resposta ficam em <pasta>/_codex/ (sem resposta gravada, o campo resposta vem null e sai aviso). Se o
// Codex salvar com outro nome, vale só imagem nova desta geração (na pasta temporária, na pasta desta sessão em
// ~/.codex/generated_images ou citada na 1ª linha da resposta, nunca um .png citado dentro do prompt); com mais de uma
// imagem diferente, a 1ª linha da resposta desempata. Nada achado, ou mais de uma sem a 1ª linha apontar uma, é erro.
// Só biblioteca padrão do Node (>= 22.19). Funciona em Windows e macOS.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, delimiter, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { ffmpegBin, ffprobeBin } from "../../antes-e-depois/scripts/lib/projeto.mjs";

const PROPORCOES = { retrato: [2, 3], paisagem: [3, 2], quadrada: [1, 1] };
const TAMANHOS = { retrato: "1024x1536", paisagem: "1536x1024", quadrada: "1024x1024" };
const TOLERANCIA = 0.02; // 2% de folga na proporção
const TEMPO_MAX_MIN = 20; // Codex costuma levar de 2 a 4 min por imagem
const INICIO = "INÍCIO DO PEDIDO";
const FIM = "FIM DO PEDIDO";
const MARCA = "PROMPT USADO:";
const RESUMIDO = 0.6; // prompt usado menor que 60% do pedido: o Codex provavelmente resumiu

// ---------- utilidades ----------

function lerArgs(argv) {
  const valores = ["modo", "pasta", "prompt", "saida", "refs", "esforco", "formato", "conferir", "importar"];
  const flags = ["dry-run", "ajuda", "verificar"];
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") {
      out.ajuda = true;
      continue;
    }
    if (!a.startsWith("--")) throw new Error(`Argumento solto: '${a}'. Use as opções com nome (--pasta, --prompt, --saida...).`);
    const eq = a.indexOf("=");
    const nome = eq > 0 ? a.slice(2, eq) : a.slice(2);
    if (flags.includes(nome)) {
      out[nome] = true;
      continue;
    }
    if (!valores.includes(nome)) throw new Error(`Opção desconhecida: --${nome}`);
    const v = eq > 0 ? a.slice(eq + 1) : argv[++i];
    if (v === undefined || (eq < 0 && v.startsWith("--"))) throw new Error(`--${nome} precisa de um valor.`);
    if (nome === "refs") out.refs = (out.refs || []).concat(v); // --refs pode se repetir; cada valor fica inteiro
    else out[nome] = v;
  }
  return out;
}

const USO = `Uso:
  node gerar.mjs --modo codex|manual --pasta <dir> --prompt <arquivo.txt> --saida <arquivo.png>
                 [--refs a.jpg --refs b.png] [--formato retrato|paisagem|quadrada] [--esforco low|padrao] [--dry-run]
  node gerar.mjs --conferir <arquivo> [--formato retrato|paisagem|quadrada]
  node gerar.mjs --importar <arquivo baixado> --saida <arquivo.png> [--pasta <dir>]
  node gerar.mjs --verificar`;

const barras = (p) => p.split(sep).join("/");
const relDe = (raiz, arq) => barras(relative(raiz, arq));
const dentro = (raiz, arq) => {
  const r = relative(raiz, arq);
  return r !== "" && !r.startsWith("..") && !isAbsolute(r);
};
const aviso = (m) => console.error(`Aviso: ${m}`);
const info = (m) => console.error(m);

// caminho de entrada: absoluto; senão dentro da pasta; senão a partir da pasta atual
function acharEntrada(arq, pasta) {
  if (isAbsolute(arq)) return resolve(arq);
  if (pasta) {
    const p = resolve(pasta, arq);
    if (existsSync(p)) return p;
  }
  return resolve(arq);
}

// cada --refs é uma imagem; o valor que não existe como arquivo é lido como lista separada por vírgula
function listaDeRefs(valores, pasta) {
  const out = [];
  for (const v of valores || []) {
    if (existsSync(acharEntrada(v, pasta))) out.push(v);
    else out.push(...v.split(",").map((s) => s.trim()).filter(Boolean));
  }
  return out;
}

// mostra um comando como se fosse digitado no terminal (só para leitura)
function citar(a) {
  const s = String(a);
  if (/^[A-Za-z0-9_@%+=:,./\\-]+$/.test(s)) return s;
  return `"${s.replace(/"/g, '\\"')}"`;
}

// ---------- conferir imagem ----------

function medir(arq) {
  const r = spawnSync(
    ffprobeBin(),
    ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,codec_name", "-of", "json", arq],
    { encoding: "utf8", windowsHide: true },
  );
  if (r.error) {
    const motivo = r.error.code === "ENOENT" ? "ffprobe não encontrado (instale o FFmpeg ou rode a skill preparar)" : r.error.message;
    throw new Error(`Não consegui medir a imagem: ${motivo}.`);
  }
  if (r.status !== 0) return null;
  try {
    const s = JSON.parse(r.stdout).streams?.[0];
    return s && s.width && s.height ? { largura: s.width, altura: s.height, codec: s.codec_name } : null;
  } catch {
    return null;
  }
}

function nomeProporcao(w, h) {
  for (const [nome, [a, b]] of Object.entries(PROPORCOES)) {
    if (Math.abs(w / h - a / b) / (a / b) <= TOLERANCIA) return nome;
  }
  return null;
}

function conferir(arq, formato) {
  const caminho = resolve(arq);
  const res = { arquivo: caminho, existe: existsSync(caminho) };
  if (!res.existe) return { ...res, status: "erro", problemas: ["o arquivo não existe"] };
  const st = statSync(caminho);
  res.bytes = st.size;
  res.kb = Math.round(st.size / 1024);
  let m = null;
  try {
    m = st.size > 0 ? medir(caminho) : null;
  } catch (e) {
    return { ...res, status: "aviso", problemas: [`o arquivo existe, mas não deu para conferir: ${e.message}`] };
  }
  if (!m) return { ...res, status: "erro", problemas: ["não é uma imagem que o ffprobe consiga ler (arquivo vazio ou corrompido?)"] };
  Object.assign(res, m);
  const prop = nomeProporcao(m.largura, m.altura);
  res.proporcao = prop ? `${PROPORCOES[prop].join(":")} (${prop})` : `${m.largura}:${m.altura} (fora de 2:3, 3:2 e 1:1)`;
  const problemas = [];
  if (!prop) problemas.push("proporção diferente de 2:3, 3:2 e 1:1");
  else if (formato && prop !== formato) problemas.push(`saiu ${prop}, mas o pedido era ${formato} (${PROPORCOES[formato].join(":")})`);
  if (Math.max(m.largura, m.altura) < 1000) problemas.push("imagem pequena (lado maior abaixo de 1000 px)");
  if (extname(caminho).toLowerCase() === ".png" && m.codec && m.codec !== "png") problemas.push(`o arquivo se chama .png mas é ${m.codec}`);
  res.status = problemas.length ? "aviso" : "ok";
  if (problemas.length) res.problemas = problemas;
  return res;
}

function linhaConferencia(c) {
  if (!c.existe) return `Não achei ${c.arquivo}.`;
  if (!c.largura) return `${c.arquivo}: ${c.problemas.join("; ")}.`;
  const base = `${c.arquivo}: ${c.largura}x${c.altura}, proporção ${c.proporcao}, ${c.kb} KB.`;
  return c.problemas ? `${base} Atenção: ${c.problemas.join("; ")}.` : `${base} Tudo certo.`;
}

// ---------- Codex ----------

// acha o Codex. No Windows o "codex" do npm é um .cmd que não sobe sem shell: chama o codex.js pelo node, sem shell
// (assim o prompt não passa por cmd.exe). Variável CODEX_BIN aceita o caminho do executável ou do codex.js.
function acharCodex() {
  const env = process.env.CODEX_BIN;
  if (env) {
    return /\.(c|m)?js$/i.test(env) ? { cmd: process.execPath, pre: [env], via: env } : { cmd: env, pre: [], via: env };
  }
  if (process.platform !== "win32") return { cmd: "codex", pre: [], via: "codex (PATH)" };
  const dirs = (process.env.PATH || process.env.Path || "").split(delimiter).filter(Boolean);
  for (const d of dirs) {
    const js = join(d, "node_modules", "@openai", "codex", "bin", "codex.js");
    if ((existsSync(join(d, "codex.cmd")) || existsSync(join(d, "codex"))) && existsSync(js)) {
      return { cmd: process.execPath, pre: [js], via: js };
    }
  }
  for (const d of dirs) {
    const exe = join(d, "codex.exe");
    if (existsSync(exe)) return { cmd: exe, pre: [], via: exe };
  }
  // último recurso: pelo shell (cmd.exe). O prompt vai pela entrada padrão, nunca na linha de comando.
  return { cmd: "codex", pre: [], via: "codex (pelo shell)", shell: true };
}

// pelo shell (cmd.exe), monta uma linha só; os argumentos aqui são opções e caminhos, nunca o prompt
function linhaShell(cmd, lista) {
  return [cmd, ...lista.map((a) => (/[\s"&|<>^()%!]/.test(a) ? `"${a.replace(/"/g, '""')}"` : a))].join(" ");
}

function iniciar(cx, args, opcoes, sincrono) {
  const lista = [...cx.pre, ...args];
  const fn = sincrono ? spawnSync : spawn;
  if (cx.shell) return fn(linhaShell(cx.cmd, lista), { windowsHide: true, ...opcoes, shell: true });
  return fn(cx.cmd, lista, { windowsHide: true, ...opcoes });
}

function rodarCodex(cx, args) {
  return iniciar(cx, args, { encoding: "utf8", timeout: 60000 }, true);
}

// verificações sem expor segredo: nunca imprime a saída crua do login status
function verificarCodex(cx) {
  const v = { instalado: false, versao: null, logado: false, conta: null, image_generation: null, aceita_config: false };
  const ver = rodarCodex(cx, ["--version"]);
  if (ver.error || ver.status !== 0) return v;
  v.instalado = true;
  v.versao = (ver.stdout || "").trim().split(/\s+/).pop() || null;
  const lg = rodarCodex(cx, ["login", "status"]);
  const txt = `${lg.stdout || ""}\n${lg.stderr || ""}`;
  v.logado = lg.status === 0 && !/not logged in/i.test(txt);
  if (v.logado) v.conta = /chatgpt/i.test(txt) ? "chatgpt" : /api key/i.test(txt) ? "chave de API (pago por uso)" : "desconhecida";
  const ft = rodarCodex(cx, ["features", "list"]);
  if (ft.status === 0) {
    const linha = (ft.stdout || "").split(/\r?\n/).find((l) => /^\s*image_generation\s/.test(l));
    // Sem a linha (o recurso saiu da lista ao deixar de ser experimental, ou o formato mudou): desconhecido, não
    // desligado. O script tenta, e a própria geração diz se não deu.
    v.image_generation = !linha ? null : /\btrue\s*$/.test(linha.trim()) ? true : /\bfalse\s*$/.test(linha.trim()) ? false : null;
  }
  const hp = rodarCodex(cx, ["exec", "--help"]);
  v.aceita_config = hp.status === 0 && /--config\b/.test(hp.stdout || "");
  return v;
}

function codexHome() {
  return process.env.CODEX_HOME || join(homedir(), ".codex");
}

// PNGs gravados desde `desde`, até 'nivel' pastas abaixo
function pngsDesde(raiz, desde, nivelMax = 4) {
  const achados = [];
  const andar = (d, nivel) => {
    let ents = [];
    try {
      ents = readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of ents) {
      const p = join(d, e.name);
      if (e.isDirectory() && nivel < nivelMax) andar(p, nivel + 1);
      else if (e.isFile() && /\.png$/i.test(e.name)) {
        const st = statSync(p);
        if (st.size > 0 && Math.max(st.mtimeMs, st.birthtimeMs || 0) >= desde) achados.push(resolve(p));
      }
    }
  };
  andar(raiz, 0);
  return achados;
}

// a pasta desta sessão em <CODEX_HOME>/generated_images (o Codex escreve "session id: <id>" no começo do log)
function geradasDaSessao(log, desde) {
  const m = /session id:\s*([0-9a-z][0-9a-z-]{7,})/i.exec(log || "");
  if (!m) return [];
  const raiz = join(codexHome(), "generated_images");
  let pastas = [];
  try {
    pastas = readdirSync(raiz, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name.includes(m[1])).map((e) => join(raiz, e.name));
  } catch {
    return [];
  }
  return pastas.flatMap((d) => pngsDesde(d, desde, 2));
}

const hash = (arq) => createHash("sha1").update(readFileSync(arq)).digest("hex");

// as referências na pasta temporária: dentro da --pasta, o mesmo caminho relativo; fora dela, _refs/<nome>.
// Nenhuma ocupa o lugar da saída.
function planejarRefs(lista, pasta, saidaRel) {
  const refs = [];
  const usados = new Set([saidaRel.toLowerCase()]);
  for (const item of lista) {
    const orig = acharEntrada(item, pasta);
    if (!existsSync(orig)) throw new Error(`Imagem de referência não encontrada: ${item}`);
    let nome = dentro(pasta, orig) ? relDe(pasta, orig) : null;
    if (!nome || usados.has(nome.toLowerCase())) {
      const ext = extname(orig);
      const raiz = basename(orig, ext);
      nome = `_refs/${raiz}${ext}`;
      for (let n = 2; usados.has(nome.toLowerCase()); n++) nome = `_refs/${raiz}-${n}${ext}`;
    }
    usados.add(nome.toLowerCase());
    refs.push({ origem: orig, nome, fora: !dentro(pasta, orig) });
  }
  return refs;
}

// O texto que vai para a IA, igual nos dois modos: a imagem 1 é o alvo da edição; o pedido vai entre as marcas, fiel
// e completo; o formato entra no pedido. Modo codex (saidaRel preenchida): as imagens em referenced_image_paths, uma
// chamada só, onde salvar e a resposta com o caminho e o PROMPT USADO. Modo manual (saidaRel null): as imagens
// anexadas, sem pedido de resposta.
function textoParaIA(prompt, nomes, formato, saidaRel) {
  const codex = !!saidaRel;
  const n = nomes.length;
  const partes = [];
  if (codex) {
    partes.push(
      n
        ? "Use a ferramenta de imagem (image_gen) para EDITAR a imagem 1: ela é o alvo da edição (edit target), não uma " +
            "referência de estilo. " +
            (n > 1
              ? `Passe todas as ${n} imagens abaixo em referenced_image_paths, nesta ordem, com a imagem 1 primeiro (o caminho completo de cada arquivo).`
              : "Passe a imagem abaixo em referenced_image_paths (o caminho completo do arquivo).")
        : "Use a ferramenta de imagem (image_gen) para criar UMA imagem a partir do pedido abaixo.",
    );
    if (n) {
      partes.push(`Imagens, todas dentro desta pasta, na ordem:\n${nomes.map((r, i) => `- imagem ${i + 1}: ${r}${i === 0 ? " (alvo da edição)" : ""}`).join("\n")}`);
    }
    partes.push("Chame o image_gen uma vez só (repita só se a chamada falhar sem gerar imagem) e não gere variações.");
  } else if (n) {
    partes.push(
      n > 1
        ? `As imagens anexadas, na ordem em que foram anexadas: ${nomes.map((_, i) => `imagem ${i + 1}`).join(", ")}. ` +
            "A imagem 1 é o alvo da edição: é ela que você edita."
        : "A imagem anexada é a imagem 1, o alvo da edição: é ela que você edita.",
    );
  }
  partes.push(
    `O texto entre as linhas ${INICIO} e ${FIM} é o pedido para a ferramenta de imagem e vai fiel e completo: pode ser ` +
      "traduzido para o inglês, mas não resuma, não corte nem junte itens, não mude a ordem e não acrescente adjetivos " +
      'de estilo (como "high quality", "stunning", "professional" ou "cinematic").',
  );
  const pedido = [prompt.trim()];
  if (formato) pedido.push(`Formato: ${formato} ${PROPORCOES[formato].join(":")} (${TAMANHOS[formato]}).`);
  partes.push(`${INICIO}\n${pedido.join("\n\n")}\n${FIM}`);
  if (!codex) {
    partes.push("Gere uma única imagem.");
    return partes.join("\n\n");
  }
  partes.push(
    `Salve o PNG final exatamente em ${saidaRel} (caminho relativo a esta pasta; crie a subpasta se faltar). ` +
      "Não crie nem altere nenhum outro arquivo.",
  );
  partes.push(
    `Responda assim: na 1ª linha, só o caminho do arquivo salvo. Depois, numa linha que começa com "${MARCA}", o ` +
      "texto exato que você passou no campo prompt do image_gen, inteiro, sem resumir.",
  );
  return partes.join("\n\n");
}

// a resposta do Codex: a 1ª linha (o caminho salvo) e o prompt depois da linha "PROMPT USADO:" (sem cercas de código).
// O caminho da imagem só sai da 1ª linha, para nunca pegar um .png citado dentro do prompt.
function lerResposta(texto) {
  const linhas = String(texto || "").replace(/\r\n?/g, "\n").split("\n");
  const marca = /^[\s>*_#`-]*PROMPT\s+(?:USADO|USED)\s*[*_`]*\s*:/i;
  const i = linhas.findIndex((l) => marca.test(l));
  const primeira = (i < 0 ? linhas : linhas.slice(0, i)).map((l) => l.trim()).find(Boolean) || "";
  if (i < 0) return { primeira, prompt: null };
  let resto = linhas[i].replace(marca, "");
  if (!/^\s*```/.test(resto)) resto = resto.replace(/^[\s*_`]+/, "");
  let corpo = [resto, ...linhas.slice(i + 1)];
  while (corpo.length && !corpo[0].trim()) corpo.shift();
  while (corpo.length && !corpo[corpo.length - 1].trim()) corpo.pop();
  if (corpo.length && /^\s*```/.test(corpo[0])) {
    corpo.shift();
    const fecha = corpo.findLastIndex((l) => /^\s*```\s*$/.test(l));
    if (fecha >= 0) corpo = corpo.slice(0, fecha);
  }
  return { primeira, prompt: corpo.join("\n").trim() || null };
}

function extrairCaminhos(texto) {
  const achados = new Set();
  // linha inteira (o caminho pode ter espaço: "responda só com o caminho"), sem aspas, crases ou link markdown
  for (const linha of String(texto || "").split(/\r?\n/)) {
    const l = linha.trim().replace(/^\[.*?\]\((.*)\)$/, "$1").replace(/^[`"'<]+|[`"'>.]+$/g, "").trim();
    if (/\.png$/i.test(l)) achados.add(l);
  }
  const re = /([A-Za-z]:[\\/][^\s"'<>|]+?\.png|\/[^\s"'<>|]+?\.png|[^\s"'<>|]+?\.png)/gi;
  for (const m of String(texto || "").matchAll(re)) achados.add(m[1]);
  return [...achados];
}

// a imagem desta geração quando o Codex não salvou no lugar pedido: PNG novo na pasta temporária (fora as cópias das
// referências), citado na resposta ou gravado na pasta desta sessão em generated_images. Só vale um conteúdo.
function acharImagemNova(trabalho, refs, resposta, log, desde) {
  const copias = new Set(refs.map((r) => resolve(trabalho, r.nome).toLowerCase()));
  const sessao = geradasDaSessao(log, desde);
  const daSessao = new Set(sessao.map((c) => c.toLowerCase()));
  const cands = new Set(pngsDesde(trabalho, desde).filter((c) => !copias.has(c.toLowerCase())));
  for (const c of sessao) cands.add(c);
  for (const c of extrairCaminhos(resposta)) {
    const p = acharEntrada(c, trabalho);
    if (existsSync(p) && !copias.has(p.toLowerCase()) && (dentro(trabalho, p) || daSessao.has(p.toLowerCase()))) cands.add(p);
  }
  const porConteudo = new Map();
  for (const c of cands) {
    try {
      const h = hash(c);
      if (!porConteudo.has(h)) porConteudo.set(h, c);
    } catch {
      // sumiu no meio: ignora
    }
  }
  return [...porConteudo.values()];
}

// entre as imagens novas, a que a 1ª linha da resposta aponta (pelo conteúdo; só arquivo da pasta temporária ou de
// generated_images), ou null
function daPrimeiraLinha(primeira, trabalho, cands) {
  const sessoes = join(codexHome(), "generated_images");
  const hs = new Set();
  for (const c of extrairCaminhos(primeira)) {
    const p = acharEntrada(c, trabalho);
    if (!existsSync(p) || !(dentro(trabalho, p) || dentro(sessoes, p))) continue;
    try {
      hs.add(hash(p));
    } catch {
      // sumiu no meio: ignora
    }
  }
  const achadas = cands.filter((c) => {
    try {
      return hs.has(hash(c));
    } catch {
      return false;
    }
  });
  return achadas.length === 1 ? achadas[0] : null;
}

async function modoCodex(a, base) {
  const { pasta, promptArq, saida, saidaRel, refsLista, formato } = base;
  const simular = !!a["dry-run"];
  const refs = planejarRefs(refsLista, pasta, saidaRel);
  const pedido = readFileSync(promptArq, "utf8").trim();
  const texto = textoParaIA(pedido, refs.map((r) => r.nome), formato, saidaRel);

  const nome = basename(saida, extname(saida));
  const pastaLog = join(pasta, "_codex");
  const resposta = join(pastaLog, `${nome}.resposta.txt`);
  const promptUsado = join(pastaLog, `${nome}.prompt-usado.txt`);
  const log = join(pastaLog, `${nome}.log`);

  const cx = acharCodex();
  const ver = verificarCodex(cx);
  const esforco = (a.esforco || "low").trim().toLowerCase();
  if (!/^[a-z]+$/.test(esforco)) throw new Error(`--esforco deve ser uma palavra (low, medium, high) ou padrao; veio '${a.esforco}'.`);
  const usarEsforco = esforco !== "padrao" && ver.aceita_config;
  if (esforco !== "padrao" && ver.instalado && !ver.aceita_config) aviso("esta versão do Codex não aceita -c chave=valor; vai com o esforço padrão da configuração.");

  const montarArgs = (trabalho, respostaTmp) => {
    const args = ["exec", "--skip-git-repo-check", "--ephemeral", "-s", "workspace-write"];
    if (usarEsforco || (simular && !ver.instalado && esforco !== "padrao")) args.push("-c", `model_reasoning_effort=${esforco}`);
    args.push("-C", trabalho, "-o", respostaTmp);
    return args;
  };
  const longo = texto.length > 24000;
  const porEntrada = !!cx.shell || longo;

  if (simular) {
    const args = montarArgs("<pasta temporária>", "<pasta temporária>/.resposta.txt");
    const mostrado = ["codex", ...args.map(citar), porEntrada ? "-  (prompt pela entrada padrão)" : "<texto abaixo>"].join(" ");
    const resumo = {
      status: "simulado",
      modo: "codex",
      codex: { ...ver, como_roda: cx.via },
      comando: mostrado,
      pasta,
      pasta_do_codex: "temporária, de nome neutro, só com as referências abaixo (apagada no fim)",
      refs: refs.map((r) => r.nome),
      saida: saidaRel,
      resposta: relDe(pasta, resposta),
      prompt_usado: relDe(pasta, promptUsado),
      log: relDe(pasta, log),
      texto,
    };
    console.log(`Comando (não executado, --dry-run):\n  ${mostrado}\n\nTexto enviado ao Codex:\n${"-".repeat(60)}\n${texto}\n${"-".repeat(60)}`);
    console.log(
      `A resposta do Codex fica em ${relDe(pasta, resposta)}; o texto depois de "${MARCA}" (o prompt que ele passou ao ` +
        `gerador) fica em ${relDe(pasta, promptUsado)}.\n`,
    );
    if (!ver.instalado) aviso("Codex não encontrado neste computador: para gerar de verdade, use o modo manual ou instale o Codex.");
    else if (!ver.logado) aviso("Codex instalado mas não logado: a pessoa precisa rodar 'codex login' no terminal dela.");
    else if (ver.image_generation === false) aviso("o recurso image_generation está desligado: 'codex features enable image_generation'.");
    console.log(JSON.stringify(resumo, null, 2));
    return;
  }

  if (!ver.instalado) throw new Error("Codex não encontrado. Use --modo manual, ou instale com 'npm i -g @openai/codex' e faça 'codex login'.");
  if (!ver.logado) throw new Error("O Codex não está logado. A pessoa precisa rodar 'codex login' no terminal dela (entra com a conta do ChatGPT).");
  if (ver.image_generation === false) throw new Error("O recurso image_generation do Codex está desligado. Rode 'codex features enable image_generation' e tente de novo.");
  if (ver.conta && ver.conta !== "chatgpt") aviso(`o Codex está logado com ${ver.conta}: cada imagem pode ser cobrada à parte.`);

  // pasta temporária neutra com as cópias das referências e a subpasta da saída
  const trabalho = mkdtempSync(join(tmpdir(), "estudio-videos-codex-"));
  try {
    for (const r of refs) {
      const destino = join(trabalho, ...r.nome.split("/"));
      mkdirSync(dirname(destino), { recursive: true });
      copyFileSync(r.origem, destino);
      if (r.fora) info(`${r.origem} estava fora da pasta: foi como ${r.nome}.`);
    }
    const saidaTmp = join(trabalho, ...saidaRel.split("/"));
    mkdirSync(dirname(saidaTmp), { recursive: true });
    const respostaTmp = join(trabalho, ".resposta.txt");
    const args = montarArgs(trabalho, respostaTmp);
    args.push(porEntrada ? "-" : texto);

    mkdirSync(pastaLog, { recursive: true });
    mkdirSync(dirname(saida), { recursive: true });
    // a versão anterior da saída (se houver) vai para _codex/<nome>.anterior.png e volta para o lugar se a geração falhar
    const anterior = join(pastaLog, `${nome}.anterior.png`);
    if (existsSync(saida)) renameSync(saida, anterior);
    else rmSync(anterior, { force: true });
    rmSync(resposta, { force: true });
    rmSync(promptUsado, { force: true });
    const inicio = Date.now();
    info(`Gerando ${saidaRel} pelo Codex (costuma levar de 2 a 4 minutos)...`);

    const codigo = await new Promise((ok) => {
      const p = iniciar(cx, args, { stdio: [porEntrada ? "pipe" : "ignore", "pipe", "pipe"] }, false);
      const out = createWriteStream(log);
      p.stdout.pipe(out, { end: false });
      p.stderr.pipe(out, { end: false });
      if (porEntrada) p.stdin.end(texto);
      const pulso = setInterval(() => info(`  ainda gerando... ${Math.round((Date.now() - inicio) / 60000)} min`), 60000);
      const limite = setTimeout(() => {
        aviso(`passou de ${TEMPO_MAX_MIN} min; encerrando o Codex.`);
        p.kill();
      }, TEMPO_MAX_MIN * 60000);
      const fim = (c) => {
        clearInterval(pulso);
        clearTimeout(limite);
        out.end(() => ok(c));
      };
      p.on("error", (e) => {
        out.write(`\n[erro ao iniciar: ${e.message}]\n`);
        fim(-1);
      });
      p.on("close", fim);
    });
    const segundos = Math.round((Date.now() - inicio) / 1000);
    if (existsSync(respostaTmp)) copyFileSync(respostaTmp, resposta);
    const respTxt = existsSync(respostaTmp) ? readFileSync(respostaTmp, "utf8") : "";
    const logTxt = existsSync(log) ? readFileSync(log, "utf8") : "";

    // o prompt que o Codex passou ao gerador (depois de "PROMPT USADO:"), para conferir se o pedido chegou inteiro
    const lida = lerResposta(respTxt);
    let proporcao = null;
    if (lida.prompt) {
      writeFileSync(promptUsado, `${lida.prompt}\n`, "utf8");
      proporcao = Math.round((lida.prompt.length / Math.max(1, pedido.length)) * 100) / 100;
      info(`Prompt que o Codex passou ao gerador: ${relDe(pasta, promptUsado)}.`);
      if (proporcao < RESUMIDO) {
        aviso(
          `o prompt usado tem ${Math.round(proporcao * 100)}% do tamanho do pedido: o Codex pode ter resumido. Compare ` +
            `${relDe(pasta, promptUsado)} com ${relDe(pasta, promptArq)}.`,
        );
      }
    } else if (respTxt.trim()) {
      aviso(`o Codex não devolveu o "${MARCA}" (veja ${relDe(pasta, resposta)}): não dá para conferir o que chegou ao gerador.`);
    }

    // salvou no lugar pedido? senão, só imagem nova desta geração (da resposta, só a 1ª linha)
    let origemFinal = null;
    let problema = null;
    if (existsSync(saidaTmp) && statSync(saidaTmp).size > 0) {
      origemFinal = saidaTmp;
    } else {
      const cands = acharImagemNova(trabalho, refs, lida.primeira, logTxt, inicio - 1000);
      const citada = cands.length > 1 ? daPrimeiraLinha(lida.primeira, trabalho, cands) : null;
      if (cands.length === 1) {
        origemFinal = cands[0];
        aviso(`o Codex não salvou no lugar pedido; usei a imagem nova desta geração (${basename(cands[0])}).`);
      } else if (citada) {
        origemFinal = citada;
        aviso(
          `o Codex não salvou no lugar pedido e deixou ${cands.length} imagens diferentes; usei a que a 1ª linha da resposta ` +
            `aponta (${basename(citada)}). Olhe a imagem antes de seguir.`,
        );
      } else if (cands.length > 1) {
        problema = `o Codex não salvou no lugar pedido e deixou ${cands.length} imagens diferentes, sem dizer qual é a certa`;
      }
    }
    if (!origemFinal) {
      const voltou = existsSync(anterior);
      if (voltou) renameSync(anterior, saida);
      throw new Error(
        `O Codex terminou (código ${codigo}, ${segundos} s) sem gerar ${saidaRel}${problema ? ` (${problema})` : ""}` +
          `${voltou ? "; a versão anterior continua no lugar" : ""}. Veja o log em ${relDe(pasta, log)}. ` +
          "Causas comuns: cota de imagens do plano esgotada (espere a renovação ou use o modo manual), conta Free, " +
          "ou o recurso image_generation desligado. Gere de novo.",
      );
    }
    copyFileSync(origemFinal, saida);
    if (!respTxt.trim()) {
      aviso(`o Codex não gravou a resposta (ou ela veio vazia): sem o "${MARCA}", não dá para conferir o que chegou ao gerador.`);
    }
    const c = conferir(saida, formato);
    console.log(linhaConferencia(c));
    if (existsSync(anterior)) info(`A versão anterior ficou guardada em ${relDe(pasta, anterior)}.`);
    const extra = {
      resposta: existsSync(resposta) ? relDe(pasta, resposta) : null,
      prompt_usado: existsSync(promptUsado) ? relDe(pasta, promptUsado) : null,
      prompt_usado_proporcao: proporcao,
      log: relDe(pasta, log),
      anterior: existsSync(anterior) ? relDe(pasta, anterior) : null,
      codigo_codex: codigo,
    };
    console.log(JSON.stringify({ status: c.status, modo: "codex", segundos, saida: saidaRel, ...c, ...extra }, null, 2));
    if (c.status === "erro") process.exitCode = 1;
  } finally {
    rmSync(trabalho, { recursive: true, force: true });
  }
}

// ---------- manual ----------

function modoManual(a, base) {
  const { pasta, promptArq, saida, saidaRel, refsLista, formato } = base;
  const refs = refsLista.map((r) => {
    const p = acharEntrada(r, pasta);
    if (!existsSync(p)) throw new Error(`Imagem de referência não encontrada: ${r}`);
    return p;
  });
  // o mesmo texto do modo codex, sem as partes do Codex (referenced_image_paths, onde salvar, PROMPT USADO)
  const texto = textoParaIA(readFileSync(promptArq, "utf8"), refs, formato, null);

  const passos = [];
  passos.push("Abra o ChatGPT no navegador (chatgpt.com), numa conversa nova. Serve outra plataforma de imagem, se preferir.");
  if (refs.length) {
    passos.push(`Anexe ${refs.length > 1 ? `as ${refs.length} imagens, nesta ordem` : "a imagem"} (clipe ou arrastar):\n${refs.map((r, i) => `     imagem ${i + 1}: ${r}`).join("\n")}`);
  }
  passos.push("Cole o texto abaixo, entre as linhas, e envie.");
  passos.push("Quando a imagem aparecer, clique nela e baixe.");
  passos.push(`Salve com este nome, nesta pasta:\n     ${saida}\n   (se baixou em outro lugar ou em outro formato, me diga onde está que eu copio e converto)`);
  passos.push("Me avise; eu confiro o tamanho e a proporção e olho a imagem antes de seguir.");

  console.log("Modo manual: gere a imagem você mesmo e salve no lugar indicado.\n");
  passos.forEach((p, i) => console.log(`${i + 1}. ${p}`));
  console.log(`\nTexto para colar:\n${"-".repeat(60)}\n${texto}\n${"-".repeat(60)}\n`);
  const pastasDosAnexos = [...new Set(refs.map((r) => dirname(r)))];
  console.log(
    JSON.stringify(
      { status: "aguardando", modo: "manual", pasta, saida: saidaRel, saida_completa: saida, anexos: refs, pastas_dos_anexos: pastasDosAnexos, formato: formato || null, texto },
      null,
      2,
    ),
  );
}

// ---------- importar (manual) ----------

function importar(a) {
  if (!a.saida) throw new Error("--importar precisa de --saida <arquivo.png>.");
  const origem = resolve(a.importar);
  if (!existsSync(origem)) throw new Error(`Não achei o arquivo baixado: ${origem}`);
  const saida = a.pasta && !isAbsolute(a.saida) ? resolve(a.pasta, a.saida) : resolve(a.saida);
  mkdirSync(dirname(saida), { recursive: true });
  const m = medir(origem);
  if (!m) throw new Error(`${origem} não parece uma imagem.`);
  if (m.codec === "png" && extname(saida).toLowerCase() === ".png") {
    copyFileSync(origem, saida);
  } else {
    // -update 1: o nome da saída vale como está (sem ele, um "%d" no caminho vira padrão de sequência)
    const r = spawnSync(ffmpegBin(), ["-v", "error", "-y", "-i", origem, "-frames:v", "1", "-update", "1", saida], { encoding: "utf8", windowsHide: true });
    if (r.error || r.status !== 0) throw new Error(`Não consegui converter para PNG com o ffmpeg: ${(r.stderr || r.error?.message || "").trim()}`);
  }
  const c = conferir(saida, a.formato);
  console.log(linhaConferencia(c));
  console.log(JSON.stringify({ ...c, importado_de: origem }, null, 2));
  if (c.status === "erro") process.exitCode = 1;
}

// ---------- principal ----------

async function principal() {
  const a = lerArgs(process.argv.slice(2));
  if (a.ajuda || process.argv.length <= 2) {
    console.log(USO);
    return;
  }
  if (a.verificar) {
    const cx = acharCodex();
    const v = verificarCodex(cx);
    const resumo = !v.instalado ? "Codex não instalado" : !v.logado ? "Codex instalado, sem login" : `Codex instalado e logado (${v.conta})`;
    console.log(`${resumo}${v.instalado && v.image_generation === false ? "; image_generation desligado" : ""}.`);
    console.log(JSON.stringify({ codex: { ...v, como_roda: cx.via } }, null, 2));
    return;
  }
  if (a.formato && !PROPORCOES[a.formato]) throw new Error(`--formato deve ser retrato, paisagem ou quadrada (veio '${a.formato}').`);

  if (a.conferir) {
    const c = conferir(a.conferir, a.formato);
    console.log(linhaConferencia(c));
    console.log(JSON.stringify(c, null, 2));
    if (c.status === "erro") process.exitCode = 1;
    return;
  }
  if (a.importar) return importar(a);

  if (!a.modo) throw new Error(`Falta --modo codex ou --modo manual.\n${USO}`);
  if (!["codex", "manual"].includes(a.modo)) throw new Error(`--modo deve ser codex ou manual (veio '${a.modo}').`);
  for (const k of ["pasta", "prompt", "saida"]) if (!a[k]) throw new Error(`Falta --${k}.\n${USO}`);

  const pasta = resolve(a.pasta);
  if (!existsSync(pasta) || !statSync(pasta).isDirectory()) throw new Error(`A pasta não existe: ${pasta}`);
  const promptArq = acharEntrada(a.prompt, pasta);
  if (!existsSync(promptArq)) throw new Error(`Arquivo de prompt não encontrado: ${a.prompt}`);
  if (!readFileSync(promptArq, "utf8").trim()) throw new Error(`O arquivo de prompt está vazio: ${promptArq}`);
  const saida = isAbsolute(a.saida) ? a.saida : resolve(pasta, a.saida);
  if (extname(saida).toLowerCase() !== ".png") throw new Error("--saida precisa terminar em .png.");
  if (a.modo === "codex" && !dentro(pasta, saida)) {
    throw new Error(`--saida precisa ficar dentro da --pasta. Veio: ${saida}`);
  }
  const refsLista = listaDeRefs(a.refs, pasta);
  const base = { pasta, promptArq, saida, saidaRel: dentro(pasta, saida) ? relDe(pasta, saida) : saida, refsLista, formato: a.formato };

  if (a.modo === "codex") await modoCodex(a, base);
  else modoManual(a, base);
}

principal().catch((e) => {
  console.error(`Erro: ${e && e.message ? e.message : e}`);
  process.exitCode = 1;
});
