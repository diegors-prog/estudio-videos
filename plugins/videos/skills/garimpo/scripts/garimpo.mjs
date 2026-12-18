// Garimpo: clientes potenciais no Instagram para o negócio da pessoa (Node 22.19+, só biblioteca padrão).
// Quem lê os perfis públicos é a Apify, pela API dela, com o token da própria pessoa (variável APIFY_TOKEN ou
// ~/.config/apify/chave.txt; nunca é impresso). Este script não manda mensagem nenhuma: a DM vai para uma fila que a
// pessoa envia à mão, e o e-mail sai pelo Gmail dela, depois da aprovação.
//
// Dados em <pasta de trabalho>/clientes/ (GARIMPO_PASTA troca o lugar, só para testes: passa por fora da identidade):
//   config.json    { "teto_mensal_usd": 5, "limite_emails_dia": 20 } (criado com os padrões na primeira rodada; sem ele,
//                  valem os padrões)
//   gastos.json    { "AAAA-MM": { "total": US$, "execucoes": [ { id, ator, custo, estado, teto, data, ... } ] } }
//                  estado: pendente (contada pelo teto até o gastos --atualizar) | concluida | falhou
//   gastos.pendente-<id>.json   execução que não coube no gastos.json (arquivo preso): conta no teto e entra nele
//                  na próxima gravação
//   contatos.json  { "usuarios": { "<usuario>": { "canais": { "dm": "AAAA-MM-DD", "email": "..." }, "saiu": true } } }
//   rodadas/<AAAA-MM-DD>-<slug>/   uma busca completa: alvo.md, coletas, fichas, leads.json, leads.csv, fila.html
//
// Uso: node "<skill>/scripts/garimpo.mjs" <comando> ... (sem comando: a lista). Código de saída: 0 ok, 1 erro,
// 2 coleta pendente ou parcial (a mensagem diz o que fazer).
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { lookup as dnsLookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import {
  argumentos, chave, ehPrincipal, escreverArquivo, escreverJson, hoje, lerJson, pedirJson, rodar, sair, semSegredo, slug,
} from "../../espiao/scripts/lib.mjs";
import {
  CONFIG, SENTINELA_GARIMPO, conferirDestino, exigirPastaTrabalho, expandir, garantirSentinela, gravarConfig, lerConfig, lerSentinela, marcaGarimpo,
  mesmaPasta, temDadosDoGarimpo,
} from "../../antes-e-depois/scripts/lib/config.mjs";

const SCRIPT = fileURLToPath(import.meta.url);
const API = "https://api.apify.com/v2";
const ARQ_TOKEN = join(homedir(), ".config", "apify", "chave.txt");
const PADRAO = Object.freeze({ teto_mensal_usd: 5, limite_emails_dia: 20 });
const ESPERA_PADRAO_S = 480; // abaixo dos 10 min que um comando de terminal aguenta no Claude Code
const TERMINAIS = new Set(["SUCCEEDED", "FAILED", "TIMED-OUT", "ABORTED"]);
const PAGINA_ITENS = 1000, MAX_ITENS = 100_000;
const MAX_POSTS = 8, MAX_LEGENDA = 1000, MAX_COMENTARIOS = 5;
const UA = "Mozilla/5.0 (compatible; garimpo)";
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const comando = (resto) => `node "${SCRIPT}" ${resto}`;

const USO = {
  conta: "conta",
  ator: "ator <dono/nome>",
  rodada: "rodada [<nome>]",
  coletar: "coletar <ator> <entrada.json> <saida.json> --teto-usd X [--max-itens N] [--espera-max segundos] [--lista campo=arquivo.json]",
  baixar: "baixar <id da execução> <saida.json> [--espera-max segundos]",
  gastos: "gastos [--atualizar] [--rodada <pasta da rodada>]",
  nomes: "nomes <coleta.json>... <saida.json> [--excluir usuario1,usuario2]",
  contatos: "contatos checar <usuarios.json> <saida.json> | contatos marcar <usuario>... --canal dm|email|saiu | contatos listar",
  peneirar: "peneirar <perfis.json> <saida.json> [--min-seguidores N] [--max-seguidores N] [--dias-sem-postar N] [--so-comercial] [--comentarios <coleta.json>] [--lote N]",
  conferir: "conferir <leads.json>... <saida.json> --fichas <fichas.json>",
  emails: "emails <perfis.json> <saida.json> [--sem-site] [--nota-min N]",
  planilha: "planilha <leads.json> <saida.csv>",
  fila: "fila <leads.json> <saida.html>",
};
const OPCOES = {
  conta: [], ator: [], rodada: [], coletar: ["teto-usd", "max-itens", "espera-max", "lista"], baixar: ["espera-max"],
  gastos: ["atualizar", "rodada"], nomes: ["excluir"], contatos: ["canal"], conferir: ["fichas"], emails: ["sem-site", "nota-min"],
  peneirar: ["min-seguidores", "max-seguidores", "dias-sem-postar", "so-comercial", "comentarios", "lote"],
  planilha: [], fila: [],
};
const BOOLEANOS = ["sem-site", "so-comercial", "atualizar", "ajuda", "help"];

function ajuda() {
  return [`uso: node "${SCRIPT}" <comando>`, "", ...Object.values(USO).map((u) => `  ${u}`), "",
    "Dados em <pasta de trabalho>/clientes/; formato no começo deste arquivo."].join("\n");
}

// ---------- texto, números e arquivos ----------

const texto = (v) => (typeof v === "string" ? v.trim() : "");
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v) : null);
const arred = (n) => Math.round(n * 1e6) / 1e6;
const linhasCheias = (s) => texto(s).split(/\r?\n/).filter((l) => l.trim()).length;

export function usd(n) {
  const v = Number(n);
  if (n === null || n === undefined || !Number.isFinite(v)) return "?";
  return v !== 0 && Math.abs(v) < 0.01 ? v.toFixed(4) : v.toFixed(2);
}

function cortar(s, max) {
  const t = texto(s);
  return t.length <= max ? t : `${Array.from(t).slice(0, max).join("")} […]`;
}

function numero(v, nome, { minimo = 0, positivo = false } = {}) {
  if (v === undefined || v === true) throw new Error(`${nome} precisa de um número`);
  const s = String(v).trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(s)) throw new Error(`${nome} inválido: ${s} (use um número, como 0.5)`);
  const n = Number(s.replace(",", "."));
  if (n < minimo || (positivo && n <= 0)) throw new Error(`${nome} precisa ser ${positivo ? "maior que zero" : `${minimo} ou mais`}: ${s}`);
  return n;
}

// Inteiro só com dígitos: "10.000" seria lido como 10 e mudaria a peneira sem ninguém ver.
function inteiro(v, nome, minimo = 0) {
  if (v === undefined || v === true) throw new Error(`${nome} precisa de um número`);
  const s = String(v).trim();
  if (!/^\d+$/.test(s)) throw new Error(`${nome} precisa ser um número inteiro, só com os dígitos (ex.: 10000): ${s}`);
  const n = Number(s);
  if (n < minimo) throw new Error(`${nome} precisa ser ${minimo} ou mais: ${s}`);
  return n;
}

function valorOp(op, nome) {
  if (op[nome] === true) throw new Error(`--${nome} precisa de um valor`);
  return op[nome];
}

function ler(arq, oque) {
  if (!existsSync(arq)) throw new Error(`não achei ${oque}: ${arq}`);
  try {
    return lerJson(arq);
  } catch (e) {
    if (e.code) throw Object.assign(new Error(`não deu para ler ${arq} (${PRESO.has(e.code) ? "o arquivo está aberto em outro programa ou bloqueado" : e.code})`), { code: e.code });
    throw new Error(`${arq} não é um JSON válido (${e.message})`);
  }
}

function lista(arq, oque) {
  const j = ler(arq, oque);
  if (!Array.isArray(j)) throw new Error(`${arq} precisa ser uma lista JSON ([...]) de ${oque}`);
  return j;
}

// Gravação inteira ou nada (escreverJson/escreverArquivo trocam um temporário de nome), com a pasta criada antes.
function gravarCom(fn, arq, dado) {
  conferirDestino(dirname(arq)); // dentro da pasta de trabalho guardada que sumiu: recusa, não recria
  mkdirSync(dirname(arq), { recursive: true });
  try {
    fn(arq, dado);
    marcar(arq);
  } catch (e) {
    rmSync(`${arq}.tmp-${process.pid}`, { force: true }); // o temporário que a troca de nome deixou para trás
    if (PRESO.has(e.code)) {
      const err = new Error(`não deu para gravar ${arq}: o arquivo está aberto em outro programa (Excel?) ou bloqueado; feche e rode de novo`);
      err.code = e.code;
      throw err;
    }
    throw e;
  }
}
const PRESO = new Set(["EBUSY", "EPERM", "EACCES"]); // no Windows: antivírus, indexador, OneDrive ou Excel segurando o arquivo
// Motivo sem o "rode de novo": depois que uma coleta paga começou, nenhuma mensagem pode mandar repetir o coletar.
const motivo = (e) => (PRESO.has(e?.code) ? "o arquivo está aberto em outro programa ou bloqueado" : e?.message ?? String(e));
const gravarJson = (arq, obj) => gravarCom(escreverJson, arq, obj);
const gravarTexto = (arq, t) => gravarCom(escreverArquivo, arq, t);

// Trava entre comandos do garimpo que mexem no mesmo arquivo: duas coletas ao mesmo tempo não passam do teto nem
// apagam o registro uma da outra. Trava com mais de 2 min é de um comando que caiu e é desfeita.
export async function comTrava(arq, fn) {
  mkdirSync(dirname(arq), { recursive: true });
  const trava = `${arq}.trava`, limite = Date.now() + 60_000;
  const meu = `${process.pid} ${randomBytes(6).toString("hex")} ${new Date().toISOString()}`;
  for (;;) {
    try {
      writeFileSync(trava, `${meu}\n`, { flag: "wx" });
      break;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
    }
    const st = statSync(trava, { throwIfNoEntry: false });
    if (!st) continue; // o outro comando acabou de soltar
    const julgada = travaAbandonada(trava, st);
    if (julgada !== null) {
      try {
        if (readFileSync(trava, "utf8") === julgada) rmSync(trava, { force: true });
      } catch {
        // já sumiu
      }
      continue;
    }
    if (Date.now() > limite) throw new Error(`${basename(arq)} está em uso por outro comando do garimpo; espere ele terminar (se nenhum estiver rodando, apague ${trava})`);
    await espera(200);
  }
  // Uma coleta pode esperar a Apify por minutos dentro da trava: ela é renovada, e nenhum outro comando a toma de um
  // processo vivo.
  const renovar = setInterval(() => {
    try {
      const agora = new Date();
      utimesSync(trava, agora, agora);
    } catch {
      // trava sumiu ou preso: o finally confere de quem ela é
    }
  }, 20_000);
  renovar.unref();
  try {
    return await fn();
  } finally {
    clearInterval(renovar);
    try {
      if (readFileSync(trava, "utf8").trim() === meu) rmSync(trava, { force: true });
    } catch {
      // já não existe
    }
  }
}

// Trava de um comando que caiu: sem renovação há mais de 2 min e o processo dono não existe mais (ou sem renovação há
// mais de 30 min, para o caso de o número do processo ter sido reaproveitado).
// Devolve o conteúdo da trava julgada abandonada (para apagar só se ainda for ela), ou null.
function travaAbandonada(trava, st) {
  const parada = Date.now() - st.mtimeMs;
  if (parada <= 120_000) return null;
  let conteudo;
  try {
    conteudo = readFileSync(trava, "utf8");
  } catch {
    return null;
  }
  if (parada > 30 * 60_000) return conteudo;
  const pid = Number(conteudo.trim().split(/\s+/)[0]);
  if (!Number.isInteger(pid) || pid <= 0) return conteudo;
  try {
    process.kill(pid, 0);
    return null;
  } catch (e) {
    return e.code === "ESRCH" ? conteudo : null;
  }
}

// ---------- pasta de dados e configuração ----------

// Onde ficam os dados do garimpo. Recomeçar do zero calado esqueceria quem pediu para não ser contatado e o gasto do
// mês, então:
//   - pasta de trabalho guardada que sumiu: erro (exigirPastaTrabalho), nada é recriado;
//   - identidade: <clientes>/garimpo-id.txt tem um id que se repete em garimpo.id no ~/.estudio-videos.json. Com a marca
//     gravada, os dois precisam bater; pasta vazia, recriada, movida ou de outra pessoa não bate, e o garimpo para;
//   - sem marca: dados que já são do garimpo (versão anterior) ganham a identidade na hora, mesmo num comando de
//     leitura; pasta clientes/ com arquivos que não são do garimpo é recusada; pasta nova ganha a identidade na
//     primeira gravação (marcar).
const DEFINIR = () => join(dirname(SCRIPT), "..", "..", "preparar", "scripts", "pasta_trabalho.mjs");
function gravarMarca(atual, id) {
  gravarConfig((c) => ({ ...c, garimpo: { ...(c.garimpo && typeof c.garimpo === "object" ? c.garimpo : {}), pasta: atual, id } }));
}
export function pastaDados() {
  const bruta = process.env.GARIMPO_PASTA;
  if (bruta) {
    if (!isAbsolute(bruta) && !/^~(?=$|[\\/])/.test(bruta)) throw new Error(`GARIMPO_PASTA precisa ser um caminho completo (recebi "${bruta}")`);
    const v = expandir(bruta);
    if (!existsSync(v)) throw new Error(`GARIMPO_PASTA aponta para uma pasta que não existe: ${v}. Crie a pasta (ou corrija a variável); o garimpo não a cria sozinho.`);
    return v;
  }
  if (lerConfig().invalido) throw new Error(`${CONFIG} não é um JSON válido: corrija o arquivo (ou rode a skill preparar) antes de usar o garimpo.`);
  const p = exigirPastaTrabalho();
  if (!p) throw new Error("ainda não há pasta de trabalho: rode a skill preparar");
  const atual = join(p, "clientes"), marca = marcaGarimpo();
  const lugar = `Se ela mudou de lugar, ponha de volta (ou aponte a pasta de trabalho para onde ela está: node "${DEFINIR()}" --definir "<pasta>"); para começar do zero de propósito: --definir "${p}" --deixar.`;
  if (marca) {
    if (!mesmaPasta(marca.pasta, atual)) {
      throw new Error(`os dados do garimpo (quem pediu para não ser contatado e o gasto do mês) estão em ${marca.pasta}${existsSync(marca.pasta) ? "" : ", que não existe mais"}, e a pasta de trabalho agora é ${p}. O garimpo não recomeça do zero. ${lugar}`);
    }
    const id = lerSentinela(atual);
    if (marca.id ? id !== marca.id : !id && !temDadosDoGarimpo(atual)) {
      throw new Error(`os dados do garimpo não estão em ${atual} (${existsSync(atual) ? `a pasta existe, mas o ${SENTINELA_GARIMPO} ${id ? "é de outros dados" : "não está lá"}` : "a pasta sumiu"}). O garimpo não recomeça do zero, porque perderia quem pediu para não ser contatado e o gasto do mês. ${lugar}`);
    }
    if (!marca.id) gravarMarca(atual, garantirSentinela(atual)); // marca anterior, sem id: completa
    return atual;
  }
  if (existsSync(atual) && (lerSentinela(atual) || temDadosDoGarimpo(atual))) {
    gravarMarca(atual, garantirSentinela(atual)); // dados da versão anterior: ganham a identidade já
    return atual;
  }
  // arquivos do próprio garimpo (trava, temporário, avulso, rodadas/) não contam como "de outra pessoa"
  const ignorados = new Set(["rodadas", SENTINELA_GARIMPO, "config.json", "desktop.ini", "thumbs.db", ".ds_store"]);
  const estranhos = existsSync(atual) ? readdirSync(atual).filter((n) => !/\.trava$|\.tmp-\d+$|^gastos\.pendente-/.test(n) && !ignorados.has(n.toLowerCase())) : [];
  if (estranhos.length) {
    throw new Error(`a pasta ${atual} já existe e não é do garimpo (não tem o ${SENTINELA_GARIMPO} nem os arquivos dele). Para não misturar com os seus arquivos, renomeie essa pasta ou escolha outra pasta de trabalho.`);
  }
  return atual;
}
// Primeira gravação na pasta de dados (instalação nova): cria a identidade (sem GARIMPO_PASTA, escolha de quem roda).
function marcar(arq) {
  if (process.env.GARIMPO_PASTA || marcaGarimpo()) return;
  try {
    const atual = pastaDados(), rel = relative(atual, arq);
    if (rel.startsWith("..") || isAbsolute(rel)) return;
    gravarMarca(atual, garantirSentinela(atual));
  } catch {
    // configuração ilegível: o pastaDados() acusa no próximo comando
  }
}
const arquivo = (nome) => join(pastaDados(), nome);
const arqGastos = () => arquivo("gastos.json");
const arqContatos = () => arquivo("contatos.json");

// Arquivo existente e quebrado é erro, nunca "volta ao padrão": um teto de US$ 2 não pode virar US$ 5 sem a pessoa ver.
// Sem o arquivo, valem os padrões; ele só é criado quando uma busca começa (rodada), para um comando de leitura não
// deixar uma pasta clientes/ que pareça ter dados.
export function configGarimpo({ criar = false } = {}) {
  const arq = arquivo("config.json");
  if (!existsSync(arq)) {
    if (criar) gravarJson(arq, PADRAO);
    return { ...PADRAO, arq };
  }
  const c = ler(arq, "a configuração do garimpo");
  if (!c || typeof c !== "object" || Array.isArray(c)) throw new Error(`${arq} precisa ser um objeto JSON, como ${JSON.stringify(PADRAO)}`);
  const teto = c.teto_mensal_usd ?? PADRAO.teto_mensal_usd, limite = c.limite_emails_dia ?? PADRAO.limite_emails_dia;
  if (typeof teto !== "number" || !Number.isFinite(teto) || teto < 0) throw new Error(`teto_mensal_usd em ${arq} precisa ser um número (dólares), 0 ou mais`);
  if (!Number.isInteger(limite) || limite < 0) throw new Error(`limite_emails_dia em ${arq} precisa ser um número inteiro, 0 ou mais`);
  return { teto_mensal_usd: teto, limite_emails_dia: limite, arq };
}

// ---------- gastos ----------

function lerGastos() {
  const arq = arqGastos();
  let g = {};
  if (existsSync(arq)) {
    g = ler(arq, "o registro de gastos");
    const ok = g && typeof g === "object" && !Array.isArray(g) && Object.values(g).every((m) => m && typeof m === "object" && Array.isArray(m.execucoes));
    if (!ok) throw new Error(`${arq} não está no formato do garimpo ({ "AAAA-MM": { "total": ..., "execucoes": [...] } }); corrija antes de coletar`);
  }
  for (const f of avulsos()) {
    const ex = lerAvulso(f);
    const atual = execucoes(g).find((x) => x.id === ex.id);
    if (!atual || String(ex.atualizado_em ?? "") > String(atual.atualizado_em ?? "")) registrar(g, ex);
  }
  return g;
}
const execucoes = (g) => Object.values(g).flatMap((m) => m.execucoes);
// Saída guardada numa execução que ficou para trás num --mover (a pasta antiga não existe mais): a mesma rodada na pasta
// de dados atual.
function saidaAtual(s) {
  const m = /[\\/]clientes[\\/](rodadas[\\/].+)$/.exec(String(s));
  if (!m || existsSync(dirname(s))) return s;
  try {
    return join(pastaDados(), m[1]);
  } catch {
    return s;
  }
}
// Depois da partida, uma leitura que falha não pode derrubar o comando: vale o registro lido antes do POST.
function lerOu(g) {
  try {
    return lerGastos();
  } catch {
    return g;
  }
}

// Execução que não coube no gastos.json (arquivo preso, disco cheio) fica num arquivo próprio ao lado,
// gastos.pendente-<id>.json: o lerGastos junta e ela segue contando no teto até o gastos.json voltar a gravar.
const AVULSO = /^gastos\.pendente-[A-Za-z0-9_]+\.json$/;
function avulsos() {
  let nomes;
  try {
    nomes = readdirSync(pastaDados());
  } catch {
    return [];
  }
  return nomes.filter((n) => AVULSO.test(n)).sort().map((n) => arquivo(n));
}
function lerAvulso(f) {
  const ex = ler(f, "a execução anotada à parte");
  if (!ex || typeof ex !== "object" || typeof ex.id !== "string" || !ex.id) throw new Error(`${f} não é uma execução do garimpo; corrija ou apague antes de coletar`);
  return ex;
}
function anotarAvulso(exec) {
  try {
    writeFileSync(arquivo(`gastos.pendente-${String(exec.id).replace(/[^A-Za-z0-9]/g, "_")}.json`), `${JSON.stringify(exec)}\n`);
    return true;
  } catch {
    return false;
  }
}

// Grava o registro, tentando de novo por alguns segundos quando o Windows segura o arquivo, e apaga os avulsos que já
// entraram nele.
async function gravarGastos(g) {
  for (let i = 1; ; i++) {
    try {
      gravarJson(arqGastos(), g);
      break;
    } catch (e) {
      if (!PRESO.has(e.code) || i >= 6) throw e;
      await espera(400 * i);
    }
  }
  const ids = new Set(execucoes(g).map((x) => x.id));
  for (const f of avulsos()) {
    try {
      if (ids.has(lerAvulso(f).id)) rmSync(f, { force: true });
    } catch {
      // avulso ilegível fica: o lerGastos acusa
    }
  }
}

// Depois da partida, o registro nunca falha calado nem manda repetir: grava no gastos.json ou num avulso, ou avisa com
// o id e o comando que acerta o registro depois (o baixar anota execução que ficou de fora).
async function anotarExecucoes(g, execs) {
  try {
    await gravarGastos(g);
    return [];
  } catch (e) {
    const fora = execs.filter((x) => !anotarAvulso(x));
    console.error(`aviso: não deu para gravar o registro de gastos (${motivo(e)}).`);
    if (!fora.length) {
      console.error("A coleta ficou anotada num arquivo ao lado (gastos.pendente-*.json) e continua contando no teto do mês.");
      return [];
    }
    for (const x of fora) {
      console.error(`ATENÇÃO: a execução ${x.id} já começou (pode custar até US$ ${usd(x.teto)}) e não ficou anotada. NÃO rode o coletar de novo. Quando o arquivo estiver livre, rode ${comando(`baixar ${x.id} "${x.saida}"`)}: ele baixa os itens e anota o custo.`);
    }
    return fora;
  }
}
const somar = (lista) => arred(lista.reduce((s, e) => s + (Number(e.custo) || 0), 0));

// Grava ou atualiza pela id da execução (repetir não duplica) e refaz os totais.
function registrar(g, exec) {
  exec.atualizado_em ??= new Date().toISOString(); // o avulso mais novo que o registro vale sobre ele (lerGastos)
  for (const m of Object.values(g)) {
    const i = m.execucoes.findIndex((e) => e.id === exec.id);
    if (i >= 0) {
      m.execucoes[i] = { ...m.execucoes[i], ...exec };
      m.total = somar(m.execucoes);
      return g;
    }
  }
  const mes = String(exec.data).slice(0, 7);
  if (!g[mes]) g[mes] = { total: 0, execucoes: [] };
  g[mes].execucoes.push(exec);
  g[mes].total = somar(g[mes].execucoes);
  return g;
}

function resumoMes(g, mes = hoje().slice(0, 7)) {
  const lista = g[mes]?.execucoes ?? [];
  return { mes, total: somar(lista), pendentes: lista.filter((e) => e.estado === "pendente").length, lista };
}

const estadoDe = (status) => (status === "SUCCEEDED" ? "concluida" : TERMINAIS.has(status) ? "falhou" : "pendente");

// usageTotalUsd é o que a Apify cobra da pessoa pela execução. Sem ele, vale o teto: o registro nunca conta a menos.
export function custoFinal(run, teto) {
  const c = run?.usageTotalUsd;
  return typeof c === "number" && Number.isFinite(c) ? { custo: arred(c), estimado: false } : { custo: teto ?? 0, estimado: true };
}

// ---------- Apify ----------

let TOKEN = null;
function tokenApify() {
  if (TOKEN) return TOKEN;
  if (!process.env.APIFY_TOKEN && !existsSync(ARQ_TOKEN)) {
    throw new Error([
      "Falta o token da Apify (é com ele que a Apify lê os perfis públicos para você).",
      "1. Crie uma conta grátis em https://apify.com",
      "2. No console da Apify, abra Settings > API & Integrations (https://console.apify.com/settings/integrations)",
      "   e, em Personal API tokens, crie um token. A Apify mostra o valor inteiro uma vez só: copie na hora.",
      `3. Cole o token, sozinho numa linha, no arquivo ${ARQ_TOKEN}`,
      "   (crie a pasta e o arquivo se faltarem). O token fica só nesse arquivo, fora do chat.",
      `Depois confira com: ${comando("conta")}`,
    ].join("\n"));
  }
  TOKEN = chave("apify", "APIFY_TOKEN");
  return TOKEN;
}
const autorizacao = () => ({ Authorization: `Bearer ${tokenApify()}` });
const apifyGet = (caminho, rotulo) => pedirJson(`${API}${caminho}`, { headers: autorizacao() }, rotulo);

const ID_ATOR = /^(?:[A-Za-z0-9][\w.-]{0,99}[\/~][A-Za-z0-9][\w.-]{0,99}|[A-Za-z0-9]{10,30})$/;
const ID_EXECUCAO = /^[A-Za-z0-9]{5,40}$/;

// "apify/instagram-profile-scraper" -> "apify~instagram-profile-scraper", como a API pede no caminho.
export function idApi(ator) {
  const a = String(ator ?? "").trim();
  if (!ID_ATOR.test(a)) throw new Error(`ator inválido: "${a}" (use dono/nome, como apify/instagram-profile-scraper)`);
  return a.replace("/", "~");
}

const dataLocal = (iso) => {
  const t = Date.parse(iso ?? "");
  return Number.isFinite(t) ? hoje(new Date(t)) : "?";
};

async function cmdConta() {
  tokenApify();
  const cfg = configGarimpo();
  const eu = await apifyGet("/users/me", "conta da Apify").catch((e) => {
    if (/erro 401/.test(e.message)) {
      throw new Error(`a Apify não aceitou o token (erro 401). Crie um novo em https://console.apify.com/settings/integrations e troque o conteúdo de ${process.env.APIFY_TOKEN ? "APIFY_TOKEN" : ARQ_TOKEN}.`);
    }
    throw e;
  });
  // Só campos escolhidos: a resposta também traz o e-mail e a senha do proxy da pessoa, que não saem daqui.
  const d = eu?.data ?? {}, plano = d.plan ?? {};
  console.log(`Apify: token aceito · usuário ${d.username ?? "?"} · plano ${plano.id ?? "?"}${plano.tier ? ` (nível ${plano.tier})` : ""}`);
  if (typeof plano.monthlyUsageCreditsUsd === "number") console.log(`crédito mensal do plano: US$ ${usd(plano.monthlyUsageCreditsUsd)}`);
  const lim = await apifyGet("/users/me/limits", "limites da conta").then((j) => j?.data ?? {}, (e) => ({ erro: e.message }));
  if (lim.erro) console.log(`uso na Apify: não deu para ler (${lim.erro})`);
  else console.log(`uso na Apify neste ciclo (${dataLocal(lim.monthlyUsageCycle?.startAt)} a ${dataLocal(lim.monthlyUsageCycle?.endAt)}): US$ ${usd(lim.current?.monthlyUsageUsd)} de US$ ${usd(lim.limits?.maxMonthlyUsageUsd)}`);
  const m = resumoMes(lerGastos());
  console.log(`garimpo em ${m.mes}: US$ ${usd(m.total)} de US$ ${usd(cfg.teto_mensal_usd)} (teto do mês)${m.pendentes ? ` · ${m.pendentes} coleta(s) pendente(s), contada(s) pelo teto` : ""}`);
  console.log(`dados: ${pastaDados()}`);
  console.log(`teto do mês e limite de e-mails por dia: ${cfg.arq}`);
}

// Preço vigente: o registro mais novo que já começou (a lista guarda o histórico e mudanças futuras).
function precoAtual(infos, agora = Date.now()) {
  const ms = (s) => Date.parse(s ?? "") || 0;
  const todos = (Array.isArray(infos) ? infos : []).filter((p) => p && typeof p === "object").sort((a, b) => ms(a.startedAt) - ms(b.startedAt));
  const valendo = todos.filter((p) => ms(p.startedAt) <= agora);
  return { atual: valendo.at(-1) ?? todos[0] ?? null, futuro: todos.find((p) => ms(p.startedAt) > agora) ?? null };
}

function valorDoNivel(fixo, porNivel, campo, nivel) {
  if (typeof fixo === "number") return { valor: fixo };
  if (porNivel && typeof porNivel === "object") {
    const n = nivel && Object.hasOwn(porNivel, nivel) ? porNivel[nivel] : null;
    if (typeof n?.[campo] === "number") return { valor: n[campo] };
    return { niveis: Object.entries(porNivel).filter(([, v]) => typeof v?.[campo] === "number").map(([k, v]) => `${k} US$ ${usd(v[campo])}`) };
  }
  return {};
}

export function descreverPreco(info, nivel) {
  if (!info) return ["preço: o ator não informa preço (normalmente grátis; você paga só o uso da plataforma)"];
  const linhas = [];
  const m = info.pricingModel;
  if (m === "PAY_PER_EVENT") {
    linhas.push(`preço: por evento${nivel ? ` (seu nível de plano: ${nivel})` : ""}`);
    for (const [nome, ev] of Object.entries(info.pricingPerEvent?.actorChargeEvents ?? {})) {
      const p = valorDoNivel(ev?.eventPriceUsd, ev?.eventTieredPricingUsd, "tieredEventPriceUsd", nivel);
      const preco = p.valor !== undefined ? `US$ ${usd(p.valor)} cada (US$ ${usd(p.valor * 1000)} por 1.000)` : p.niveis?.length ? `por nível: ${p.niveis.join(" · ")}` : "sem preço informado";
      const marcas = [ev?.isPrimaryEvent ? "principal" : "", ev?.isOneTimeEvent ? "uma vez por execução" : ""].filter(Boolean).join(", ");
      linhas.push(`  - ${ev?.eventTitle || nome} [${nome}]: ${preco}${marcas ? ` (${marcas})` : ""}`);
    }
    if (typeof info.minimalMaxTotalChargeUsd === "number") linhas.push(`teto mínimo aceito por execução: US$ ${usd(info.minimalMaxTotalChargeUsd)} (o --teto-usd não pode ser menor)`);
    if (info.isPPEPlatformUsagePaidByUser === true) linhas.push("o uso da plataforma também é cobrado de você, além dos eventos");
  } else if (m === "PRICE_PER_DATASET_ITEM") {
    const p = valorDoNivel(info.pricePerUnitUsd, info.tieredPricing, "tieredPricePerUnitUsd", nivel);
    const un = info.unitName || "resultado";
    linhas.push(p.valor !== undefined ? `preço: US$ ${usd(p.valor)} por ${un} (US$ ${usd(p.valor * 1000)} por 1.000)` : `preço por ${un}, por nível: ${(p.niveis ?? []).join(" · ") || "não informado"}`);
  } else if (m === "FLAT_PRICE_PER_MONTH") {
    linhas.push(`preço: aluguel de US$ ${usd(info.pricePerUnitUsd)} por mês${info.trialMinutes ? ` (teste grátis de ${info.trialMinutes} min)` : ""}`);
  } else if (m === "FREE") {
    linhas.push("preço: grátis (você paga só o uso da plataforma)");
  } else {
    linhas.push(`preço: modelo ${m ?? "desconhecido"}; confira na página do ator antes de rodar`);
  }
  return linhas;
}

const textoLimpo = (s) => String(s ?? "").replace(/<[^>]{0,500}>/g, " ").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const curto = (v) => {
  const s = JSON.stringify(v) ?? String(v);
  return s.length > 80 ? `${s.slice(0, 77)}...` : s;
};

export function camposDeEntrada(schema) {
  const props = schema?.properties && typeof schema.properties === "object" ? schema.properties : {};
  const obrigatorios = new Set(Array.isArray(schema?.required) ? schema.required : []);
  return Object.entries(props).map(([nome, p]) => {
    const tipo = [p?.type, Array.isArray(p?.enum) ? p.enum.join("|") : ""].filter(Boolean).join(": ") || "?";
    const limites = [p?.minimum !== undefined ? `mín ${p.minimum}` : "", p?.maximum !== undefined ? `máx ${p.maximum}` : ""].filter(Boolean).join(", ");
    const desc = textoLimpo(p?.description).slice(0, 220);
    const extra = [p?.default !== undefined ? `padrão ${curto(p.default)}` : "", p?.prefill !== undefined ? `exemplo ${curto(p.prefill)}` : p?.example !== undefined ? `exemplo ${curto(p.example)}` : ""]
      .filter(Boolean).join("; ");
    return `${obrigatorios.has(nome) ? "*" : " "} ${nome} (${tipo}${limites ? `, ${limites}` : ""})${p?.title ? `: ${textoLimpo(p.title)}` : ""}${desc ? ` — ${desc}` : ""}${extra ? ` [${extra}]` : ""}`;
  });
}

async function cmdAtor(pos) {
  const id = pos[1];
  if (!id || pos.length > 2) throw new Error(`uso: ${USO.ator}`);
  const api = idApi(id);
  const ator = (await apifyGet(`/actors/${api}`, `ator ${id}`)).data ?? {};
  const build = (await apifyGet(`/actors/${api}/builds/default`, `build padrão de ${id}`)).data ?? {};
  const nivel = await apifyGet("/users/me", "conta da Apify").then((j) => j?.data?.plan?.tier ?? null, (e) => {
    console.error(`aviso: não deu para ler o nível do seu plano (${e.message}); mostro o preço de todos os níveis`);
    return null;
  });
  let schema = build.actorDefinition?.input ?? null;
  if (!schema && typeof build.inputSchema === "string") {
    try {
      schema = JSON.parse(build.inputSchema);
    } catch (e) {
      throw new Error(`o esquema de entrada de ${id} veio ilegível (${e.message})`);
    }
  }
  const { atual, futuro } = precoAtual(ator.pricingInfos);
  console.log(`${ator.title || ator.name || id} (${ator.username ?? "?"}/${ator.name ?? "?"})`);
  if (ator.description) console.log(textoLimpo(ator.description).slice(0, 300));
  for (const l of descreverPreco(atual, nivel)) console.log(l);
  if (futuro?.startedAt) console.log(`aviso: o preço muda em ${dataLocal(futuro.startedAt)}; confira de novo depois dessa data`);
  const op = ator.defaultRunOptions ?? {};
  if (op.timeoutSecs) console.log(`tempo máximo padrão por execução: ${Math.round(op.timeoutSecs / 60)} min`);
  const campos = camposDeEntrada(schema);
  if (!campos.length) {
    console.log(`o ator não publicou os campos de entrada; veja a página dele: https://apify.com/${api.replace("~", "/")}`);
    return;
  }
  console.log("\ncampos de entrada (* = obrigatório; a entrada é um JSON com estes nomes):");
  for (const c of campos) console.log(c);
}

const novaExecucao = (run, ator, teto, saida) => ({
  id: run.id, ator, custo: teto, teto, estado: "pendente", status_apify: run.status ?? null, data: hoje(),
  dataset: run.defaultDatasetId ?? null, saida,
});

// A partida é um pedido só: repetir depois de uma falha de rede pode criar (e cobrar) uma segunda execução. O 429 é
// recusa antes de criar, então esse pode repetir.
async function iniciarExecucao(ator, entrada, params) {
  const url = `${API}/actors/${idApi(ator)}/runs?${params}`;
  for (let tentativa = 1; ; tentativa++) {
    let r, corpo;
    try {
      r = await fetch(url, {
        method: "POST", headers: { ...autorizacao(), "Content-Type": "application/json" }, body: JSON.stringify(entrada),
        signal: AbortSignal.timeout(90_000),
      });
      corpo = await r.text();
    } catch (e) {
      return { duvida: `falha de rede (${e?.cause?.code || e?.name || e?.message || e})` };
    }
    let j = null;
    try {
      j = JSON.parse(corpo);
    } catch {
      // resposta sem JSON: o status abaixo decide
    }
    if (r.status === 429 && tentativa < 3) {
      await espera(tentativa * 5000);
      continue;
    }
    if (r.ok && j?.data?.id) return { run: j.data };
    if (r.ok || r.status >= 500) return { duvida: `resposta ${r.status} sem a execução` };
    throw new Error(`a Apify recusou a coleta (erro ${r.status}): ${semSegredo(j?.error?.message ?? corpo).slice(0, 300)}`);
  }
}

// Depois de uma resposta duvidosa: execuções deste ator que começaram há pouco e ainda não estão no registro.
async function execucoesPerdidas(ator, desde, conhecidas) {
  const info = (await apifyGet(`/actors/${idApi(ator)}`, `ator ${ator}`)).data ?? {};
  const p = new URLSearchParams({ desc: "1", limit: "20", startedAfter: new Date(desde).toISOString() });
  const itens = (await apifyGet(`/actor-runs?${p}`, "execuções recentes")).data?.items ?? [];
  return itens.filter((x) => x?.id && x.actId === info.id && !conhecidas.has(x.id) && (x.meta?.origin ?? "API") === "API");
}

// Um pedido só, com prazo. Falha de rede, tempo esgotado, 429 e 5xx são passageiros (e.passageiro): quem chama decide
// se tenta de novo. O prazo vale para a conexão inteira, então uma rede parada não segura o comando além da espera.
async function apifyGetPrazo(caminho, rotulo, prazoMs) {
  let r, corpo;
  try {
    r = await fetch(`${API}${caminho}`, { headers: autorizacao(), signal: AbortSignal.timeout(Math.max(1000, prazoMs)) });
    corpo = await r.text();
  } catch (e) {
    throw Object.assign(new Error(`falha de rede em ${rotulo} (${e?.cause?.code || e?.name || e?.message || e})`), { passageiro: true });
  }
  let j = null;
  try {
    j = JSON.parse(corpo);
  } catch {
    // o status decide
  }
  if (r.ok && j) return j;
  const err = new Error(`erro ${r.status} em ${rotulo}: ${semSegredo(JSON.stringify(j?.error ?? j ?? corpo)).slice(0, 400)}`);
  if (r.status === 429 || r.status >= 500 || r.ok) err.passageiro = true;
  throw err;
}
// Novas tentativas para erro passageiro; com `fim`, nenhuma tentativa (nem a espera entre elas) passa desse horário.
async function apifyGetTentando(caminho, rotulo, prazoMs, tentativas = 3, fim = Infinity) {
  for (let i = 1; ; i++) {
    const resta = fim - Date.now();
    if (resta <= 0) throw Object.assign(new Error(`o tempo para ${rotulo} acabou`), { passageiro: true });
    try {
      return await apifyGetPrazo(caminho, rotulo, Math.min(prazoMs, resta));
    } catch (e) {
      if (!e.passageiro || i >= tentativas || fim - Date.now() <= i * 3000) throw e;
      await espera(i * 3000);
    }
  }
}

// Acompanha até o fim da espera. Erro passageiro vira aviso e nova tentativa; no fim do prazo devolve o último estado
// conhecido, e o concluirExecucao cai no caminho de pendente (código 2, com o baixar).
async function acompanhar(id, esperaS) {
  const fim = Date.now() + esperaS * 1000;
  let aviso = Date.now(), ultimo = null;
  for (;;) {
    const antes = Date.now();
    const w = Math.max(0, Math.min(60, Math.ceil((fim - antes) / 1000)));
    let run;
    try {
      run = (await apifyGetPrazo(`/actor-runs/${encodeURIComponent(id)}?waitForFinish=${w}`, `execução ${id}`, Math.min((w + 20) * 1000, fim - antes + 20_000))).data;
    } catch (e) {
      if (!e.passageiro) throw e;
      if (Date.now() >= fim) return ultimo ?? { id, status: "SEM RESPOSTA", semResposta: true };
      console.error(`execução ${id}: ${e.message}; tento de novo (ela continua rodando na Apify)`);
      await espera(Math.min(5000, Math.max(0, fim - Date.now())));
      continue;
    }
    if (!run?.status) throw new Error(`a Apify respondeu sem o estado da execução ${id}`);
    ultimo = run;
    if (TERMINAIS.has(run.status) || w === 0 || Date.now() >= fim) return run;
    if (Date.now() - aviso >= 60_000) {
      console.error(`execução ${id}: ainda ${run.status}`);
      aviso = Date.now();
    }
    if (Date.now() - antes < 2000) await espera(2000); // a espera do servidor voltou cedo: não martela a API
  }
}

// Download com prazo total: passou dele, erro passageiro, e o concluirExecucao sai com código 2 e o baixar (o comando
// não pode passar dos 10 min do terminal sem ter dado o aviso).
async function baixarItens(datasetId, fim) {
  const itens = [];
  for (let offset = 0; ; offset += PAGINA_ITENS) {
    const p = new URLSearchParams({ format: "json", offset: String(offset), limit: String(PAGINA_ITENS) });
    const resta = fim - Date.now();
    if (resta <= 0) throw Object.assign(new Error("o tempo para baixar os itens acabou"), { passageiro: true });
    const pagina = await apifyGetTentando(`/datasets/${encodeURIComponent(datasetId)}/items?${p}`, "itens da coleta", 120_000, 3, fim);
    if (!Array.isArray(pagina)) throw new Error("a Apify devolveu os itens num formato inesperado (não é uma lista)");
    for (const it of pagina) itens.push(it);
    if (pagina.length < PAGINA_ITENS) return { itens, completo: true };
    if (itens.length >= MAX_ITENS) return { itens, completo: false };
  }
}

// Espera a execução, baixa os itens e acerta o registro. Execução que ainda roda fica pendente (código 2).
async function concluirExecucao(id, saida, esperaS) {
  const inicio = Date.now();
  const run = await acompanhar(id, esperaS);
  if (!TERMINAIS.has(run.status)) {
    const como = run.semResposta ? "a Apify não respondeu até o fim da espera (rede)" : `ainda está rodando (${run.status})`;
    console.log(`a execução ${id}: ${como}. Ela continua na Apify e fica registrada como pendente, contada pelo teto. NÃO rode o coletar de novo.`);
    console.log(`Para pegar os itens quando terminar: ${comando(`baixar ${id} "${saida}"`)}`);
    process.exitCode = 2;
    return;
  }
  let itens = [], completo = true, erroBaixar = null;
  if (run.defaultDatasetId) {
    try {
      ({ itens, completo } = await baixarItens(run.defaultDatasetId, Math.max(inicio + esperaS * 1000, Date.now()) + 60_000));
    } catch (e) {
      erroBaixar = e;
    }
  }
  if (erroBaixar) {
    // terminou, mas os itens não vieram: o custo é anotado e a execução segue pendente (o baixar pega os itens depois)
    await comTrava(arqGastos(), async () => {
      const g = lerGastos();
      const atual = execucoes(g).find((e) => e.id === id);
      const tetoRun = Number(run.options?.maxTotalChargeUsd);
      const teto = atual?.teto ?? (Number.isFinite(tetoRun) ? tetoRun : null);
      const c = custoFinal(run, teto);
      registrar(g, { id, custo: c.custo, estimado: c.estimado, estado: "pendente", status_apify: run.status, ...(atual ? {} : { ator: run.actId ? `ator ${run.actId}` : "?", teto, data: hoje(), saida, anotada_depois: true }) });
      try {
        await gravarGastos(g);
      } catch {
        // o aviso abaixo manda o baixar, que anota de novo
      }
    }).catch(() => {});
    console.log(`a execução ${id} terminou (${run.status}), mas os itens não baixaram: ${erroBaixar.message}. NÃO rode o coletar de novo. Para pegar os itens: ${comando(`baixar ${id} "${saida}"`)}`);
    process.exitCode = 2;
    return;
  }
  const sucesso = run.status === "SUCCEEDED";
  // A execução já foi paga: falha ao gravar os itens ou o registro vira aviso com o baixar, nunca "rode de novo".
  let erroItens = null;
  if (sucesso || itens.length) {
    try {
      gravarJson(saida, itens);
    } catch (e) {
      erroItens = e;
    }
  }
  let custo = null, erroRegistro = null;
  try {
    custo = await comTrava(arqGastos(), async () => {
      const g = lerGastos();
      const atual = execucoes(g).find((e) => e.id === id);
      const tetoRun = Number(run.options?.maxTotalChargeUsd);
      const teto = atual?.teto ?? (Number.isFinite(tetoRun) ? tetoRun : null);
      const c = custoFinal(run, teto);
      const dados = { id, custo: c.custo, estimado: c.estimado, estado: estadoDe(run.status), status_apify: run.status, itens: itens.length };
      // Execução que ficou fora do registro (gravação que falhou na partida) entra agora, para contar no teto do mês.
      if (!atual) Object.assign(dados, { ator: run.actId ? `ator ${run.actId}` : "?", teto, data: hoje(Number.isNaN(new Date(run.startedAt ?? "").getTime()) ? new Date() : new Date(run.startedAt)), dataset: run.defaultDatasetId ?? null, saida, anotada_depois: true });
      registrar(g, dados);
      try {
        await gravarGastos(g);
      } catch (e) {
        if (!anotarAvulso({ ...(atual ?? {}), ...dados })) throw e;
        console.error(`aviso: não deu para gravar o registro de gastos (${motivo(e)}); o custo ficou anotado num arquivo ao lado e conta no teto do mês.`);
      }
      return { ...c, nova: !atual };
    });
  } catch (e) {
    erroRegistro = e;
  }
  const textoCusto = erroRegistro
    ? `o custo não foi anotado (${motivo(erroRegistro)})`
    : `custo US$ ${usd(custo.custo)}${custo.estimado ? " (a Apify não informou: contado pelo teto)" : ""}${custo.nova ? " · anotada agora no registro" : ""}`;
  const gravados = erroItens ? `os ${itens.length} itens NÃO foram gravados em ${saida} (${motivo(erroItens)})` : null;
  if (sucesso) {
    console.log(`${gravados ?? `itens gravados: ${itens.length} em ${saida}`} · ${textoCusto} · execução ${id}`);
  } else {
    const msg = run.statusMessage ? ` (${String(run.statusMessage).slice(0, 200)})` : "";
    console.log(`a execução ${id} terminou como ${run.status}${msg}: ${gravados ?? (itens.length ? `itens PARCIAIS gravados: ${itens.length} em ${saida}` : `nenhum item; ${saida} não foi gravado`)} · ${textoCusto}`);
    process.exitCode = itens.length ? 2 : 1;
  }
  if (erroItens || erroRegistro) {
    console.log(`A execução já foi paga: NÃO rode o coletar de novo. Feche o programa que está usando o arquivo e rode ${comando(`baixar ${id} "${saida}"`)}: ele baixa os itens de novo e acerta o registro, sem nova cobrança.`);
    process.exitCode = 2;
  }
  if (!completo) {
    console.log(`aviso: parei em ${itens.length} itens; o resto ficou na Apify`);
    process.exitCode = 2;
  }
  try {
    const cfg = configGarimpo(), m = resumoMes(lerGastos());
    console.log(`gasto do mês (${m.mes}): US$ ${usd(m.total)} de US$ ${usd(cfg.teto_mensal_usd)}`);
  } catch (e) {
    console.log(`(resumo do mês indisponível agora: ${motivo(e)})`);
  }
}

// Depois da partida, qualquer erro (rede, Apify, disco) sai com código 2, o aviso e o baixar: a execução já foi paga.
async function concluirOuAvisar(id, saida, esperaS) {
  try {
    await concluirExecucao(id, saida, esperaS);
  } catch (e) {
    console.log(`erro ao acompanhar a execução ${id}: ${semSegredo(e.message)}. Ela já começou e continua na Apify: NÃO rode o coletar de novo. Para pegar os itens e acertar o registro: ${comando(`baixar ${id} "${saida}"`)}`);
    process.exitCode = 2;
  }
}

function aplicarLista(entrada, valor) {
  const m = /^([A-Za-z][A-Za-z0-9_]*)=(.+)$/.exec(String(valor));
  if (!m) throw new Error(`--lista inválido: ${valor} (use campo=arquivo.json, como --lista usernames=novos.json)`);
  const itens = lista(resolve(m[2]), "textos").map((x) => (typeof x === "string" ? x : x?.usuario ?? x?.username));
  if (!itens.length) throw new Error(`${m[2]} está vazio: nada a coletar`);
  if (itens.some((x) => typeof x !== "string" || !x.trim())) throw new Error(`${m[2]} precisa ser uma lista de textos (nomes de usuário ou links)`);
  entrada[m[1]] = itens;
  console.error(`entrada: ${m[1]} com ${itens.length} itens de ${m[2]}`);
}

async function cmdColetar(pos, op) {
  const [, ator, entradaArq, saidaArq] = pos;
  if (!ator || !entradaArq || !saidaArq || pos.length > 4) throw new Error(`uso: ${USO.coletar}`);
  idApi(ator);
  const teto = numero(op["teto-usd"], "--teto-usd", { positivo: true });
  const maxItens = op["max-itens"] !== undefined ? inteiro(op["max-itens"], "--max-itens", 1) : null;
  const esperaS = op["espera-max"] !== undefined ? numero(op["espera-max"], "--espera-max", { positivo: true }) : ESPERA_PADRAO_S;
  const entrada = ler(resolve(entradaArq), "a entrada do ator");
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) throw new Error(`${entradaArq} precisa ser um objeto JSON com os campos de entrada do ator (veja: ${comando(`ator ${ator}`)})`);
  if (op.lista !== undefined) aplicarLista(entrada, valorOp(op, "lista"));
  const saida = resolve(saidaArq);
  const cfg = configGarimpo();
  const params = new URLSearchParams({ maxTotalChargeUsd: String(teto) });
  if (maxItens) params.set("maxItems", String(maxItens));

  // Conferir o teto, iniciar e registrar ficam sob a mesma trava: duas coletas juntas não passam do teto do mês.
  const run = await comTrava(arqGastos(), async () => {
    const g = lerGastos();
    const { mes, total } = resumoMes(g);
    if (total + teto > cfg.teto_mensal_usd + 1e-9) {
      throw new Error(`recusado antes de rodar: em ${mes} o garimpo já conta US$ ${usd(total)} e esta coleta pode custar até US$ ${usd(teto)}, o que passa do teto do mês (US$ ${usd(cfg.teto_mensal_usd)}). Para seguir, a pessoa aumenta teto_mensal_usd em ${cfg.arq}; coletas pendentes contam pelo teto até o ${comando("gastos --atualizar")}.`);
    }
    tokenApify();
    // Antes de gastar, confere que o registro grava: arquivo preso falha aqui, quando nada foi cobrado.
    try {
      await gravarGastos(g);
    } catch (e) {
      throw new Error(`${e.message} (nada foi cobrado: a coleta não começou)`);
    }
    console.error(`gasto do mês: US$ ${usd(total)} de US$ ${usd(cfg.teto_mensal_usd)} · esta coleta: até US$ ${usd(teto)}`);
    const t0 = Date.now();
    const r = await iniciarExecucao(ator, entrada, params);
    if (r.run) {
      const exec = novaExecucao(r.run, ator, teto, saida);
      const g2 = lerOu(g); // relê: nada de gravar por cima do que outro comando anotou
      registrar(g2, exec);
      await anotarExecucoes(g2, [exec]);
      return r.run;
    }
    let achadas;
    try {
      achadas = await execucoesPerdidas(ator, t0 - 10 * 60_000, new Set(execucoes(g).map((e) => e.id)));
    } catch (e) {
      throw new Error(`a Apify não confirmou a coleta (${r.duvida}) e não deu para conferir se ela começou (${e.message}). Antes de repetir, olhe em https://console.apify.com/actors/runs: repetir agora pode cobrar duas vezes.`);
    }
    if (!achadas.length) throw new Error(`a Apify não confirmou a coleta (${r.duvida}) e nenhuma execução nova apareceu na conta: pode repetir o comando.`);
    const novas = achadas.map((x) => novaExecucao(x, ator, teto, saida));
    const g2 = lerOu(g);
    for (const x of novas) registrar(g2, x);
    const fora = await anotarExecucoes(g2, novas);
    const estado = fora.length ? "uma ou mais NÃO ficaram anotadas (veja o aviso acima)" : "registradas como pendentes, contadas pelo teto";
    throw new Error(`a Apify não confirmou a coleta (${r.duvida}), mas ${achadas.length === 1 ? "esta execução começou" : "estas execuções começaram"}: ${achadas.map((x) => x.id).join(", ")} (${estado}). NÃO rode o coletar de novo. Para pegar os itens: ${comando(`baixar <id> "${saida}"`)}`);
  });
  console.error(`execução ${run.id} iniciada (teto US$ ${usd(teto)}); acompanho até ${Math.round(esperaS)} s`);
  console.error(`Se este comando for interrompido, a execução continua na Apify: NÃO rode o coletar de novo; os itens vêm com ${comando(`baixar ${run.id} "${saida}"`)}`);
  await concluirOuAvisar(run.id, saida, esperaS);
}

async function cmdBaixar(pos, op) {
  const [, id, saidaArq] = pos;
  if (!id || !saidaArq || pos.length > 3) throw new Error(`uso: ${USO.baixar}`);
  if (!ID_EXECUCAO.test(id)) throw new Error(`id de execução inválido: ${id}`);
  const esperaS = op["espera-max"] !== undefined ? numero(op["espera-max"], "--espera-max") : ESPERA_PADRAO_S;
  pastaDados(); // pasta e identidade dos dados conferidas antes de qualquer gravação ou pedido
  tokenApify();
  const saida = saidaAtual(resolve(saidaArq)); // caminho de antes de um --mover: a mesma rodada na pasta atual
  if (saida !== resolve(saidaArq)) console.error(`a rodada mudou de lugar: os itens vão para ${saida}`);
  await concluirOuAvisar(id, saida, esperaS);
}

async function cmdGastos(pos, op) {
  if (pos.length > 1) throw new Error(`uso: ${USO.gastos}`);
  const cfg = configGarimpo();
  if (op.atualizar) {
    const abertas = execucoes(lerGastos()).filter((e) => e.estado === "pendente" || e.estimado === true);
    if (!abertas.length) console.log("nenhuma execução pendente ou com custo estimado");
    const runs = new Map();
    for (const e of abertas) runs.set(e.id, (await apifyGet(`/actor-runs/${encodeURIComponent(e.id)}`, `execução ${e.id}`)).data);
    if (runs.size) {
      await comTrava(arqGastos(), async () => {
        const g = lerGastos();
        for (const [id, run] of runs) {
          const atual = execucoes(g).find((x) => x.id === id);
          if (!atual) continue;
          if (!TERMINAIS.has(run?.status)) {
            console.log(`${id} (${atual.ator}): ainda ${run?.status ?? "sem estado"}; segue contada pelo teto de US$ ${usd(atual.teto)}`);
            continue;
          }
          const estavaPendente = atual.estado === "pendente"; // pendente = os itens ainda não foram baixados
          const c = custoFinal(run, atual.teto);
          registrar(g, { id, custo: c.custo, estimado: c.estimado, estado: estadoDe(run.status), status_apify: run.status });
          const itens = estavaPendente && run.status === "SUCCEEDED" && atual.saida ? `; itens: ${comando(`baixar ${id} "${saidaAtual(atual.saida)}"`)}` : "";
          console.log(`${id} (${atual.ator}): ${run.status}, custo US$ ${usd(c.custo)}${c.estimado ? " (a Apify não informou: segue o teto)" : ""}${itens}`);
        }
        await gravarGastos(g);
      });
    }
  }
  const m = resumoMes(lerGastos());
  console.log(`${m.mes}: US$ ${usd(m.total)} de US$ ${usd(cfg.teto_mensal_usd)} (teto do mês, em ${cfg.arq})`);
  for (const e of m.lista) {
    const obs = e.estado === "pendente" ? " (contada pelo teto até o gastos --atualizar)" : e.estimado ? " (estimado pelo teto)" : "";
    console.log(`  ${e.data} ${e.id} ${e.ator}: US$ ${usd(e.custo)} · ${e.estado}${obs}`);
  }
  if (op.rodada !== undefined) {
    // Custo de uma rodada: as execuções cujos itens foram gravados dentro da pasta dela, em qualquer mês.
    const pasta = resolve(valorOp(op, "rodada"));
    const dentro = (arq) => {
      const rel = relative(pasta, arq);
      return !!rel && !rel.startsWith("..") && !isAbsolute(rel);
    };
    const daRodada = execucoes(lerGastos()).filter((e) => typeof e.saida === "string" && dentro(saidaAtual(e.saida)));
    const pendentes = daRodada.filter((e) => e.estado === "pendente").length;
    console.log(`rodada ${basename(pasta)}: US$ ${usd(somar(daRodada))} · coletas: ${daRodada.length}${pendentes ? ` · pendentes, contadas pelo teto: ${pendentes}` : ""}`);
  }
}

// ---------- rodada ----------

function cmdRodada(pos) {
  const base = join(pastaDados(), "rodadas");
  if (pos.length < 2) {
    const nomes = existsSync(base) ? readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort().reverse() : [];
    console.log(nomes.length ? nomes.map((n) => join(base, n)).join("\n") : `nenhuma rodada ainda em ${base}`);
    return;
  }
  configGarimpo({ criar: true }); // a primeira rodada cria o config.json com os padrões, para a pessoa ajustar o teto
  const pasta = join(base, `${hoje()}-${slug(pos.slice(1).join(" "))}`);
  const nova = !existsSync(pasta);
  mkdirSync(pasta, { recursive: true });
  console.log(pasta);
  console.error(nova ? "rodada criada" : "a rodada já existia: continua nela");
}

// ---------- nomes de usuário ----------

const USUARIO = /^[a-z0-9._]{1,30}$/;
const CAMINHOS_RESERVADOS = new Set(["p", "reel", "reels", "tv", "explore", "stories", "accounts", "direct"]);

// "@Fulano", "fulano" ou o link do perfil -> "fulano"; o resto é inválido (null).
export function usuarioValido(v) {
  if (typeof v !== "string") return null;
  let s = v.trim();
  const link = /^https?:\/\/(?:www\.)?instagram\.com\/([^/?#\s]+)/i.exec(s);
  if (link) {
    if (CAMINHOS_RESERVADOS.has(link[1].toLowerCase())) return null;
    s = link[1];
  }
  s = s.replace(/^@/, "").toLowerCase();
  return USUARIO.test(s) ? s : null;
}

// Quem aparece num item da coleta: o dono (perfil, busca), o autor (post, comentário) e quem respondeu ao comentário.
// Num item sem dono (resultado de busca por hashtag ou lugar), os autores dos posts que vêm dentro dele.
export function usuariosDoItem(item, saida = []) {
  if (typeof item === "string") {
    saida.push(item);
    return saida;
  }
  if (!item || typeof item !== "object") return saida;
  const proprios = [item.username, item.ownerUsername, item.owner?.username, item.user?.username].filter((v) => typeof v === "string" && v.trim());
  saida.push(...proprios);
  if (Array.isArray(item.replies)) for (const r of item.replies) usuariosDoItem(r, saida);
  if (!proprios.length) {
    for (const k of ["topPosts", "latestPosts", "posts"]) if (Array.isArray(item[k])) for (const p of item[k]) usuariosDoItem(p, saida);
  }
  return saida;
}

function cmdNomes(pos, op) {
  const arqs = pos.slice(1);
  if (arqs.length < 2) throw new Error(`uso: ${USO.nomes}`);
  const saida = resolve(arqs.pop());
  const excluir = new Set();
  if (op.excluir !== undefined) {
    for (const bruto of String(valorOp(op, "excluir")).split(",").filter((x) => x.trim())) {
      const u = usuarioValido(bruto);
      if (!u) throw new Error(`--excluir: nome de usuário inválido: ${bruto}`);
      excluir.add(u);
    }
  }
  const unicos = [], vistos = new Set(), excluidos = new Set();
  let itens = 0, repetidos = 0, invalidos = 0;
  for (const a of arqs) {
    for (const item of lista(resolve(a), "itens da coleta")) {
      itens++;
      for (const bruto of usuariosDoItem(item)) {
        const u = usuarioValido(bruto);
        if (!u) invalidos++;
        else if (excluir.has(u)) excluidos.add(u);
        else if (vistos.has(u)) repetidos++;
        else {
          vistos.add(u);
          unicos.push(u);
        }
      }
    }
  }
  gravarJson(saida, unicos);
  if (itens > 0 && !unicos.length && !excluidos.size) {
    console.log(`ATENÇÃO: nenhum nome de usuário reconhecido em ${itens} itens. O formato da saída do ator pode ter mudado: mostre ao Claude um item de ${arqs[0]}.`);
    process.exitCode = 2;
  }
  console.log(`nomes únicos: ${unicos.length} (de ${itens} itens, ${arqs.length} arquivo${arqs.length > 1 ? "s" : ""}) · repetições: ${repetidos} · inválidos: ${invalidos} · excluídos: ${excluidos.size} · salvo em ${saida}`);
}

// ---------- contatos ----------

// usuarios num objeto sem protótipo: um perfil chamado "constructor" ou "__proto__" vira só mais uma chave.
function lerContatos() {
  const arq = arqContatos();
  if (!existsSync(arq)) return { usuarios: Object.create(null) };
  const c = ler(arq, "o registro de contatos");
  if (!c || typeof c !== "object" || !c.usuarios || typeof c.usuarios !== "object" || Array.isArray(c.usuarios)) {
    throw new Error(`${arq} não está no formato do garimpo ({ "usuarios": { ... } }); corrija antes de seguir`);
  }
  return { ...c, usuarios: Object.assign(Object.create(null), c.usuarios) };
}

const jaAbordado = (r) => !!r && Object.values(r.canais ?? {}).some(Boolean);

function cmdContatosChecar(pos) {
  const [, , entradaArq, saidaArq] = pos;
  if (!entradaArq || !saidaArq || pos.length > 4) throw new Error(`uso: ${USO.contatos}`);
  const { usuarios } = lerContatos();
  const nomes = lista(resolve(entradaArq), "nomes de usuário");
  const seguem = [], vistos = new Set();
  let abordados = 0, sairam = 0, invalidos = 0, repetidos = 0;
  for (const x of nomes) {
    const u = usuarioValido(typeof x === "string" ? x : x?.usuario ?? x?.username);
    if (!u) invalidos++;
    else if (vistos.has(u)) repetidos++;
    else {
      vistos.add(u);
      if (usuarios[u]?.saiu) sairam++;
      else if (jaAbordado(usuarios[u])) abordados++;
      else seguem.push(u);
    }
  }
  gravarJson(resolve(saidaArq), seguem);
  console.log(`seguem: ${seguem.length} de ${nomes.length} · já abordados: ${abordados} · pediram para sair: ${sairam} · repetidos: ${repetidos} · inválidos: ${invalidos} · salvo em ${resolve(saidaArq)}`);
}

async function cmdContatosMarcar(pos, op) {
  const canal = op.canal;
  if (!["dm", "email", "saiu"].includes(canal)) throw new Error("use --canal dm, --canal email ou --canal saiu");
  const brutos = pos.slice(2);
  if (!brutos.length) throw new Error(`uso: ${USO.contatos}`);
  const nomes = brutos.map((b) => {
    const u = usuarioValido(b);
    if (!u) throw new Error(`nome de usuário inválido: ${b} (nada foi marcado)`);
    return u;
  });
  const data = hoje();
  await comTrava(arqContatos(), async () => {
    const c = lerContatos();
    for (const u of nomes) {
      const r = c.usuarios[u] ?? (c.usuarios[u] = { canais: {} });
      if (!r.canais || typeof r.canais !== "object") r.canais = {};
      if (canal === "saiu") {
        r.saiu = true;
        r.saiu_em = data;
        console.log(`@${u}: pediu para sair (${data}); não entra mais em rodada nenhuma`);
      } else {
        if (r.saiu) console.error(`atenção: @${u} pediu para sair em ${r.saiu_em ?? "?"}; nada mais deve ser mandado para essa pessoa`);
        r.canais[canal] = data;
        console.log(`@${u}: ${canal} em ${data}`);
      }
    }
    gravarJson(arqContatos(), c);
  });
}

function cmdContatosListar(pos) {
  if (pos.length > 2) throw new Error(`uso: ${USO.contatos}`);
  const cfg = configGarimpo();
  const todos = Object.entries(lerContatos().usuarios);
  const data = hoje();
  const por = (canal) => todos.filter(([, r]) => r?.canais?.[canal]).length;
  const hojeNo = (canal) => todos.filter(([, r]) => r?.canais?.[canal] === data).length;
  const sairam = todos.filter(([, r]) => r?.saiu);
  console.log(`no registro: ${todos.length} · abordadas por DM: ${por("dm")} · por e-mail: ${por("email")} · pediram para sair: ${sairam.length}`);
  console.log(`hoje (${data}): DMs ${hojeNo("dm")} (o ritmo é de 20 a 30 por dia) · e-mails ${hojeNo("email")} de ${cfg.limite_emails_dia} (limite_emails_dia)`);
  if (sairam.length) console.log(`pediram para sair: ${sairam.map(([u, r]) => `@${u} (${r.saiu_em ?? "?"})`).join(", ")}`);
}

async function cmdContatos(pos, op) {
  const sub = pos[1];
  if (sub === "checar") return cmdContatosChecar(pos);
  if (sub === "marcar") return cmdContatosMarcar(pos, op);
  if (sub === "listar") return cmdContatosListar(pos);
  throw new Error(`uso: ${USO.contatos}`);
}

// ---------- fichas e peneira ----------

const LINK_POST = /^https?:\/\/(?:www\.)?instagram\.com\/(?:[A-Za-z0-9._]+\/)?(p|reels?|tv)\/([A-Za-z0-9_-]+)/i;

// Link de post no formato https://www.instagram.com/<tipo>/<código>/ (o código fica como veio: maiúscula importa).
function linkPost(x) {
  const m = LINK_POST.exec(typeof x?.url === "string" ? x.url : "");
  if (m) return `https://www.instagram.com/${m[1].toLowerCase() === "reels" ? "reel" : m[1].toLowerCase()}/${m[2]}/`;
  return typeof x?.shortCode === "string" && /^[A-Za-z0-9_-]+$/.test(x.shortCode) ? `https://www.instagram.com/p/${x.shortCode}/` : null;
}

const comercial = (p) => [p.isBusinessAccount, p.is_business_account, p.isProfessionalAccount, p.is_professional_account, p.comercial].some((v) => v === true);

function sitesDoPerfil(p) {
  const brutos = [p.externalUrl, ...(Array.isArray(p.externalUrls) ? p.externalUrls.map((x) => (typeof x === "string" ? x : x?.url)) : [])];
  const saida = [];
  for (const b of brutos) {
    const u = typeof b === "string" ? URL.parse(b.trim()) : null;
    if (u && (u.protocol === "http:" || u.protocol === "https:") && !saida.includes(u.href)) saida.push(u.href);
  }
  return saida;
}

const CAMPOS_EMAIL = ["publicEmail", "public_email", "businessEmail", "business_email", "contactEmail", "email"];
function emailDoCampo(p) {
  for (const c of CAMPOS_EMAIL) {
    const e = typeof p?.[c] === "string" ? emailsDoTexto(p[c])[0] : null;
    if (e) return e;
  }
  return null;
}

// Perfil da Apify (ou ficha já pronta) -> ficha: o que a leitura e a busca de e-mail precisam, sem o resto.
export function fichaDoPerfil(p) {
  if (!p || typeof p !== "object" || p.error) return null;
  if (typeof p.usuario === "string" && Array.isArray(p.posts)) {
    const usuario = usuarioValido(p.usuario);
    return usuario ? { ...p, usuario, comentarios: Array.isArray(p.comentarios) ? p.comentarios : [] } : null;
  }
  const usuario = usuarioValido(p.username);
  if (!usuario) return null;
  const posts = (Array.isArray(p.latestPosts) ? p.latestPosts : [])
    .map((x) => ({ ts: Date.parse(x?.timestamp ?? ""), link: linkPost(x), legenda: cortar(x?.caption, MAX_LEGENDA) }))
    .filter((x) => Number.isFinite(x.ts) || x.legenda)
    .sort((a, b) => (Number.isFinite(b.ts) ? b.ts : 0) - (Number.isFinite(a.ts) ? a.ts : 0));
  const ultimo = posts.find((x) => Number.isFinite(x.ts)); // post fixado antigo no topo não engana: vale a data maior
  return {
    usuario,
    nome: texto(p.fullName),
    link: `https://www.instagram.com/${usuario}/`,
    seguidores: num(p.followersCount),
    seguindo: num(p.followsCount),
    publicacoes: num(p.postsCount),
    privado: p.private === true,
    verificado: p.verified === true,
    comercial: comercial(p),
    categoria: texto(p.businessCategoryName),
    bio: texto(p.biography),
    sites: sitesDoPerfil(p),
    email_publico: emailDoCampo(p),
    ultimo_post: ultimo ? hoje(new Date(ultimo.ts)) : null,
    posts: posts.slice(0, MAX_POSTS).map((x) => ({ data: Number.isFinite(x.ts) ? hoje(new Date(x.ts)) : null, link: x.link, legenda: x.legenda })),
    comentarios: [],
  };
}

function comentariosPorUsuario(itens) {
  const mapa = new Map();
  const somar = (c, post) => {
    const u = usuarioValido(c?.ownerUsername ?? c?.owner?.username ?? c?.username);
    const t = cortar(c?.text, MAX_LEGENDA);
    if (u && t) {
      if (!mapa.has(u)) mapa.set(u, []);
      mapa.get(u).push({ texto: t, post });
    }
    if (Array.isArray(c?.replies)) for (const r of c.replies) somar(r, post);
  };
  for (const c of itens) somar(c, linkPost({ url: c?.postUrl ?? c?.inputUrl ?? c?.url }));
  return mapa;
}

const diaUTC = (d) => {
  const [a, m, dia] = d.split("-").map(Number);
  return Date.UTC(a, m - 1, dia);
};
// Datas locais AAAA-MM-DD dos dois lados: a conta não depende de fuso.
const diasEntre = (de, ate) => Math.round((diaUTC(ate) - diaUTC(de)) / 86_400_000);

// Por que uma ficha sai da peneira (o primeiro motivo que vale), ou null se ela fica. Sem número de seguidores ou sem
// data de post, a ficha fica: a leitura decide.
export function motivoPeneira(f, { min = null, max = null, dias = null, soComercial = false } = {}, data = hoje()) {
  if (f.privado) return "privado";
  if (min !== null && f.seguidores !== null && f.seguidores < min) return `menos de ${min} seguidores`;
  if (max !== null && f.seguidores !== null && f.seguidores > max) return `mais de ${max} seguidores`;
  if (dias !== null && f.publicacoes === 0) return "sem publicações";
  if (dias !== null && f.ultimo_post && diasEntre(f.ultimo_post, data) > dias) return `parado há mais de ${dias} dias`;
  if (soComercial && !f.comercial) return "não comercial";
  return null;
}

function cmdPeneirar(pos, op) {
  const [, entradaArq, saidaArq] = pos;
  if (!entradaArq || !saidaArq || pos.length > 3) throw new Error(`uso: ${USO.peneirar}`);
  const min = op["min-seguidores"] !== undefined ? inteiro(op["min-seguidores"], "--min-seguidores") : null;
  const max = op["max-seguidores"] !== undefined ? inteiro(op["max-seguidores"], "--max-seguidores") : null;
  if (min !== null && max !== null && min > max) throw new Error("--min-seguidores maior que --max-seguidores");
  const dias = op["dias-sem-postar"] !== undefined ? inteiro(op["dias-sem-postar"], "--dias-sem-postar", 1) : null;
  const lote = op.lote !== undefined ? inteiro(op.lote, "--lote", 1) : null;
  const comentarios = op.comentarios !== undefined ? comentariosPorUsuario(lista(resolve(valorOp(op, "comentarios")), "comentários")) : null;
  const perfis = lista(resolve(entradaArq), "perfis");
  const saida = resolve(saidaArq);
  const regras = { min, max, dias, soComercial: op["so-comercial"] === true };
  const motivos = new Map(), ficam = [], vistos = new Set(), data = hoje();
  let semData = 0;
  for (const p of perfis) {
    const f = fichaDoPerfil(p);
    const motivo = !f ? "sem dados (erro da coleta ou perfil que não existe)" : vistos.has(f.usuario) ? "repetido" : motivoPeneira(f, regras, data);
    if (f) vistos.add(f.usuario);
    if (motivo) {
      motivos.set(motivo, (motivos.get(motivo) ?? 0) + 1);
      continue;
    }
    if (dias !== null && !f.ultimo_post) semData++;
    if (comentarios) f.comentarios = (comentarios.get(f.usuario) ?? []).slice(0, MAX_COMENTARIOS);
    ficam.push(f);
  }
  gravarJson(saida, ficam);
  const semDados = motivos.get("sem dados (erro da coleta ou perfil que não existe)") ?? 0;
  if (perfis.length > 0 && semDados === perfis.length) {
    console.log(`ATENÇÃO: nenhum dos ${perfis.length} perfis foi reconhecido. O formato da saída da Apify pode ter mudado: mostre ao Claude um item de ${entradaArq}.`);
    process.exitCode = 2;
  }
  const saiu = [...motivos].map(([m, n]) => `${m}: ${n}`).join(" · ");
  console.log(`ficaram: ${ficam.length} de ${perfis.length} perfis · salvo em ${saida}`);
  console.log(saiu ? `saíram: ${saiu}` : "nenhum saiu");
  if (semData) console.log(`sem data de post na coleta, mantidos (confira na leitura): ${semData}`);
  if (lote) {
    const base = saida.replace(/\.json$/i, "");
    const n = Math.ceil(ficam.length / lote);
    for (let i = 0; i < n; i++) gravarJson(`${base}-lote-${i + 1}.json`, ficam.slice(i * lote, (i + 1) * lote));
    for (let i = n + 1; existsSync(`${base}-lote-${i}.json`); i++) rmSync(`${base}-lote-${i}.json`); // lote velho de outra peneira
    if (n) console.log(`lotes de ${lote}: ${base}-lote-1.json a ${base}-lote-${n}.json`);
  }
}

// ---------- conferir: citação palavra por palavra ----------

// Para comparar: emoji fora (não é palavra), aspas e travessões num tipo só, espaços juntos, tudo minúsculo.
export function normalizarTexto(s) {
  return String(s ?? "").normalize("NFC")
    .replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}︎️‍]/gu, "")
    .replace(/[‘’‚‛´`]/g, "'")
    .replace(/[“”„‟«»]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/…/g, "...")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
export const limparCitacao = (c) => normalizarTexto(c).replace(/^["'\s.-]+|["'\s.]+$/g, "");

const TIPOS = new Map([["dor", "dor"], ["desejo", "desejo"], ["objecao", "objecao"], ["objeção", "objecao"]]);

function acharFonte(alvo, f, dica) {
  const candidatas = [];
  if (normalizarTexto(f.bio).includes(alvo)) candidatas.push("bio");
  for (const p of f.posts ?? []) if (normalizarTexto(p?.legenda).includes(alvo)) candidatas.push(p.link ? `legenda ${p.link}` : "legenda");
  if ((f.comentarios ?? []).some((c) => normalizarTexto(c?.texto).includes(alvo))) candidatas.push("comentario");
  return candidatas.find((c) => c === dica) ?? candidatas[0] ?? null;
}

function conferirSinal(s, f) {
  if (!s || typeof s !== "object" || Array.isArray(s)) return { motivo: "não é um objeto" };
  const tipo = TIPOS.get(texto(s.tipo).toLowerCase());
  if (!tipo) return { motivo: `tipo "${s.tipo ?? ""}" inválido (dor, desejo ou objecao)` };
  const textoSinal = texto(s.texto);
  if (!textoSinal) return { motivo: "falta o texto do sinal" };
  const citacao = texto(s.citacao).replace(/^["'“”‘’«»]+|["'“”‘’«»]+$/g, "").trim(); // as aspas em volta não são da frase
  if (!citacao) return { motivo: "sem citação" };
  const alvo = limparCitacao(citacao);
  if (alvo.length < 8) return { motivo: "citação curta demais para conferir" };
  const fonte = acharFonte(alvo, f, texto(s.fonte));
  if (!fonte) return { motivo: "a citação não está na bio, nas legendas nem nos comentários da ficha, palavra por palavra" };
  return { sinal: { tipo, texto: textoSinal, citacao, fonte } };
}

// Lead do Claude -> lead conferido. Erro de estrutura devolve erros (e nada é gravado); sinal sem citação literal vai
// para sinais_recusados, com o motivo. Nome, link e seguidores vêm da ficha, nunca do texto do lead.
export function conferirLead(bruto, fichas) {
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return { erros: ["não é um objeto"] };
  const usuario = usuarioValido(bruto.usuario);
  if (!usuario) return { erros: ["falta o usuario (ou ele é inválido)"] };
  const erros = [];
  const f = fichas.get(usuario);
  if (!f) erros.push("não está nas fichas (só entra perfil que passou pela peneira)");
  const nota = typeof bruto.nota === "string" && /^\d{1,2}(?:[.,]\d+)?$/.test(bruto.nota.trim()) ? Number(bruto.nota.trim().replace(",", ".")) : bruto.nota;
  if (typeof nota !== "number" || !Number.isFinite(nota) || nota < 0 || nota > 10) erros.push("a nota precisa ser um número de 0 a 10");
  if (!texto(bruto.motivo)) erros.push("falta o motivo (uma frase)");
  if (!texto(bruto.resumo)) erros.push("falta o resumo");
  if (bruto.sinais !== undefined && !Array.isArray(bruto.sinais)) erros.push("sinais precisa ser uma lista");
  if (erros.length) return { usuario, erros };
  const sinais = [], recusados = [];
  for (const s of bruto.sinais ?? []) {
    const r = conferirSinal(s, f);
    if (r.sinal) sinais.push(r.sinal);
    else recusados.push({ ...(s && typeof s === "object" && !Array.isArray(s) ? s : { texto: String(s) }), motivo_recusa: r.motivo });
  }
  const avisos = [];
  const dm = texto(bruto.dm);
  if (linhasCheias(dm) > 4) avisos.push(`a DM tem ${linhasCheias(dm)} linhas (o combinado é até 4)`);
  const anteriores = Array.isArray(bruto.sinais_recusados) ? bruto.sinais_recusados : [];
  const resto = Object.fromEntries(Object.entries(bruto).filter(([k]) => !CAMPOS_LEAD.has(k))); // campo extra do Claude fica
  const lead = {
    usuario, nome: f.nome, link: f.link, seguidores: f.seguidores, nota, motivo: texto(bruto.motivo), resumo: texto(bruto.resumo),
    sinais, email: texto(bruto.email), email_fonte: texto(bruto.email_fonte), dm, email_assunto: texto(bruto.email_assunto),
    email_corpo: texto(bruto.email_corpo),
    ...(anteriores.length || recusados.length ? { sinais_recusados: [...anteriores, ...recusados] } : {}),
    ...resto,
  };
  return { usuario, lead, recusados, avisos };
}
const CAMPOS_LEAD = new Set(["usuario", "nome", "link", "seguidores", "nota", "motivo", "resumo", "sinais", "email", "email_fonte", "dm",
  "email_assunto", "email_corpo", "sinais_recusados"]);

function cmdConferir(pos, op) {
  const arqs = pos.slice(1);
  if (arqs.length < 2) throw new Error(`uso: ${USO.conferir}`);
  const saida = resolve(arqs.pop());
  const fichasArq = op.fichas !== undefined ? valorOp(op, "fichas") : null;
  if (!fichasArq) throw new Error("falta --fichas <arquivo da peneira>: é contra ele que cada citação é conferida");
  const fichas = new Map();
  for (const p of lista(resolve(fichasArq), "fichas")) {
    const f = fichaDoPerfil(p);
    if (f && !fichas.has(f.usuario)) fichas.set(f.usuario, f);
  }
  const problemas = [], leads = [], vistos = new Set(), recusas = [], avisos = [];
  for (const a of arqs) {
    for (const [i, bruto] of lista(resolve(a), "leads").entries()) {
      const r = conferirLead(bruto, fichas);
      const onde = `${basename(a)}, item ${i + 1}${r.usuario ? ` (@${r.usuario})` : ""}`;
      if (r.erros) problemas.push(`${onde}: ${r.erros.join("; ")}`);
      else if (vistos.has(r.usuario)) problemas.push(`${onde}: o mesmo perfil aparece mais de uma vez`);
      else {
        vistos.add(r.usuario);
        leads.push(r.lead);
        for (const s of r.recusados) recusas.push(`@${r.usuario} (${s.tipo ?? "?"}): ${s.motivo_recusa}: "${cortar(s.citacao, 120)}"`);
        for (const x of r.avisos) avisos.push(`@${r.usuario}: ${x}`);
      }
    }
  }
  if (problemas.length) throw new Error(`nada foi gravado; corrija e rode de novo:\n- ${problemas.join("\n- ")}`);
  leads.sort((a, b) => b.nota - a.nota);
  gravarJson(saida, leads);
  const conferidos = leads.reduce((n, l) => n + l.sinais.length, 0);
  console.log(`leads: ${leads.length} (de ${arqs.length} arquivo${arqs.length > 1 ? "s" : ""}) · sinais conferidos: ${conferidos} · recusados nesta conferência: ${recusas.length} · salvo em ${saida} (nota maior primeiro)`);
  if (recusas.length) console.log(`recusados (ficam em sinais_recusados):\n  ${recusas.join("\n  ")}`);
  if (avisos.length) console.log(`avisos:\n  ${avisos.join("\n  ")}`);
  const semLead = [...fichas.keys()].filter((u) => !vistos.has(u));
  if (semLead.length) console.log(`fichas sem lead (${semLead.length}): ${semLead.slice(0, 30).map((u) => `@${u}`).join(", ")}${semLead.length > 30 ? ", ..." : ""}`);
}

// ---------- e-mails públicos ----------

const EXTENSOES = /\.(?:png|jpe?g|gif|webp|svg|bmp|ico|tiff?|avif|heic|css|js|mjs|json|xml|pdf|mp4|mov|webm|mp3|wav|woff2?|ttf|otf|eot|zip|rar|php|html?|aspx?)$/;
const TLDS_FALSOS = /\.(?:example|test|invalid|localhost|local|internal)$/;
const DOMINIOS_FALSOS = [
  "example.com", "example.org", "example.net", "exemplo.com", "exemplo.com.br", "domain.com", "dominio.com", "dominio.com.br",
  "seudominio.com", "seudominio.com.br", "yourdomain.com", "mydomain.com", "seusite.com", "seusite.com.br", "meusite.com",
  "meusite.com.br", "site.com", "site.com.br", "email.com", "seuemail.com", "test.com", "teste.com", "teste.com.br",
  "sentry.io", "wixpress.com", "w3.org", "schema.org",
];
const LOCAIS_FALSOS = new Set([
  "seu", "seuemail", "seu.email", "seunome", "seu.nome", "nome", "name", "yourname", "youremail", "your", "email", "e-mail",
  "user", "username", "usuario", "exemplo", "example", "teste", "test", "fulano", "johndoe", "john.doe", "janedoe",
  "noreply", "no-reply", "donotreply", "do-not-reply", "nao-responda", "naoresponda", "mailer-daemon",
]);

// E-mail de verdade: domínio com extensão de letras, que não é arquivo (logo@2x.png), exemplo nem serviço.
export function emailBom(local, dominio) {
  if (!local || local.length > 64 || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}$/.test(dominio)) return false;
  if (EXTENSOES.test(dominio) || TLDS_FALSOS.test(dominio)) return false;
  if (DOMINIOS_FALSOS.some((d) => dominio === d || dominio.endsWith(`.${d}`))) return false;
  const l = local.toLowerCase();
  return !LOCAIS_FALSOS.has(l) && !/^[0-9a-f]{20,}$/.test(l);
}

export function emailValido(e) {
  const m = /^([A-Za-z0-9._%+-]{1,64})@([A-Za-z0-9.-]{1,253})$/.exec(texto(e));
  if (!m) return null;
  const dominio = m[2].toLowerCase();
  return emailBom(m[1], dominio) ? `${m[1]}@${dominio}` : null;
}

const CHAR_LOCAL = /[A-Za-z0-9._%+-]/, CHAR_DOMINIO = /[A-Za-z0-9.-]/;

// E-mails escritos num texto, na ordem. Varre a partir de cada "@" com limite de tamanho: uma página de 600 KB sem
// "@" passa direto, sem o retrocesso que uma regex solta faria.
export function emailsDoTexto(t) {
  const s = String(t ?? ""), achados = [];
  for (let i = s.indexOf("@"); i !== -1; i = s.indexOf("@", i + 1)) {
    let a = i;
    while (a > 0 && i - a < 64 && CHAR_LOCAL.test(s[a - 1])) a--;
    let b = i + 1;
    while (b < s.length && b - i <= 253 && CHAR_DOMINIO.test(s[b])) b++;
    const local = s.slice(a, i).replace(/^[.]+|[.]+$/g, ""), dominio = s.slice(i + 1, b).replace(/[.-]+$/, "").toLowerCase();
    if (!emailBom(local, dominio)) continue;
    const e = `${local}@${dominio}`;
    if (!achados.some((x) => x.toLowerCase() === e.toLowerCase())) achados.push(e);
  }
  return achados;
}

// Trechos <tag>...</tag> fora, em passada única (sem fechamento, o resto é do bloco).
function semBlocos(html, tag) {
  const abre = new RegExp(`<${tag}\\b`, "gi"), fecha = new RegExp(`</${tag}\\s*>`, "gi");
  let saida = "", i = 0;
  for (;;) {
    abre.lastIndex = i;
    const a = abre.exec(html);
    if (!a) return saida + html.slice(i);
    saida += `${html.slice(i, a.index)} `;
    fecha.lastIndex = a.index;
    const b = fecha.exec(html);
    if (!b) return saida;
    i = b.index + b[0].length;
  }
}

function semEntre(html, abre, fecha) {
  let saida = "", i = 0;
  for (;;) {
    const a = html.indexOf(abre, i);
    if (a === -1) return saida + html.slice(i);
    saida += `${html.slice(i, a)} `;
    const b = html.indexOf(fecha, a + abre.length);
    if (b === -1) return saida;
    i = b + fecha.length;
  }
}
const semTags = (html) => semEntre(semEntre(html, "<!--", "-->"), "<", ">");

const ENTIDADES = new Map([["amp", "&"], ["lt", "<"], ["gt", ">"], ["quot", '"'], ["apos", "'"], ["nbsp", " "], ["commat", "@"], ["period", "."]]);
function decodificarEntidades(s) {
  return s.replace(/&(#\d{1,7}|#x[0-9a-f]{1,6}|[a-z]{2,8});/gi, (m, c) => {
    if (c[0] !== "#") return ENTIDADES.get(c.toLowerCase()) ?? m;
    const n = c[1] === "x" || c[1] === "X" ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
  });
}

// Proteção de e-mail da Cloudflare: o navegador mostra o endereço decifrando data-cfemail; aqui, o mesmo cálculo.
function cfemail(hex) {
  const chaveXor = parseInt(hex.slice(0, 2), 16);
  let s = "";
  for (let i = 2; i + 1 < hex.length; i += 2) s += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ chaveXor);
  return s;
}

export function emailsDaPagina(html) {
  const achados = [];
  const somar = (lista) => {
    for (const e of lista) if (!achados.some((x) => x.toLowerCase() === e.toLowerCase())) achados.push(e);
  };
  for (const m of html.matchAll(/mailto:([^"'<>\s]{3,400})/gi)) {
    let alvo = decodificarEntidades(m[1].split("?")[0]);
    try {
      alvo = decodeURIComponent(alvo);
    } catch {
      continue; // escape quebrado no link: esse endereço não é lido
    }
    somar(emailsDoTexto(alvo));
  }
  for (const m of html.matchAll(/data-cfemail\s*=\s*["']?([0-9a-fA-F]{4,400})/g)) somar(emailsDoTexto(cfemail(m[1])));
  const visivel = ["script", "style", "template", "svg"].reduce((h, tag) => semBlocos(h, tag), html);
  somar(emailsDoTexto(decodificarEntidades(semTags(visivel))));
  return achados;
}

const semWww = (h) => String(h).toLowerCase().replace(/^\[|\]$/g, "").replace(/^www\./, "");
const CONTATO = /contat|contact|fale|atendimento|or(?:c|ç|%c3%a7)amento/i, SOBRE = /sobre|about|quem-?somos|nossa-?historia/i;

// Até 2 páginas de contato do mesmo site (contato antes de "sobre").
export function linksDeContato(html, base, host) {
  const fortes = [], fracos = [];
  const inicio = URL.parse(base);
  if (inicio) inicio.hash = "";
  const vistos = new Set(inicio ? [inicio.href] : []);
  for (const m of html.matchAll(/<a\b([^>]{0,2000})>([\s\S]{0,300}?)<\/a\s*>/gi)) {
    const h = /\bhref\s*=\s*(?:"([^"]{1,2000})"|'([^']{1,2000})'|([^\s"'>]{1,2000}))/i.exec(m[1]);
    if (!h) continue;
    const url = URL.parse(decodificarEntidades(h[1] ?? h[2] ?? h[3]), base);
    if (!url || (url.protocol !== "http:" && url.protocol !== "https:") || semWww(url.hostname) !== host) continue;
    url.hash = "";
    if (vistos.has(url.href)) continue;
    const alvo = `${url.pathname} ${decodificarEntidades(semTags(m[2]))}`;
    if (CONTATO.test(alvo)) fortes.push(url.href);
    else if (SOBRE.test(alvo)) fracos.push(url.href);
    else continue;
    vistos.add(url.href);
  }
  return [...fortes, ...fracos].slice(0, 2);
}

const REDES = ["instagram.com", "facebook.com", "fb.com", "fb.me", "m.me", "wa.me", "whatsapp.com", "tiktok.com", "youtube.com", "youtu.be",
  "twitter.com", "x.com", "t.me", "telegram.me", "threads.net", "linkedin.com", "pinterest.com", "spotify.com", "g.page", "goo.gl", "forms.gle"];
function siteDeVerdade(s) {
  const u = URL.parse(s);
  if (!u) return false;
  const h = u.hostname.toLowerCase();
  return !REDES.some((d) => h === d || h.endsWith(`.${d}`));
}

// ---------- abrir site: só endereço público ----------

const BLOQUEADOS_V4 = new BlockList();
for (const [rede, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
]) BLOQUEADOS_V4.addSubnet(rede, bits, "ipv4");
const GLOBAL_V6 = new BlockList();
GLOBAL_V6.addSubnet("2000::", 3, "ipv6");
const ESPECIAIS_V6 = new BlockList();
for (const [rede, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]]) ESPECIAIS_V6.addSubnet(rede, bits, "ipv6");

// Público: IPv4 fora das faixas privadas, de loopback, link-local e reservadas; IPv6 só unicast global (2000::/3),
// fora das faixas especiais. Todo o resto (::1, fe80::, fc00::, ::ffff:127.0.0.1...) é recusado.
export function ipPublico(ip) {
  const limpo = String(ip ?? "").replace(/^\[|\]$/g, "").split("%")[0];
  const v = isIP(limpo);
  if (v === 4) return !BLOQUEADOS_V4.check(limpo, "ipv4");
  if (v === 6) return GLOBAL_V6.check(limpo, "ipv6") && !ESPECIAIS_V6.check(limpo, "ipv6");
  return false;
}

const recusa = (msg) => Object.assign(new Error(msg), { recusado: true });

function destino(endereco, { permitir, mesmoHost }) {
  const url = URL.parse(String(endereco));
  if (!url) throw recusa(`endereço inválido: ${String(endereco).slice(0, 120)}`);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw recusa(`só http e https (${url.protocol})`);
  if (url.username || url.password) throw recusa("endereço com usuário e senha");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (mesmoHost && semWww(host) !== mesmoHost) throw recusa(`fora do domínio do site (${host})`);
  if (isIP(host) && !permitir(host)) throw recusa(`${host} é endereço interno (rede local, loopback ou reservado)`);
  return url;
}

// A conferência do endereço acontece na resolução que a própria conexão usa: o IP checado é o IP conectado.
function lookupSeguro(permitir) {
  return (host, opcoes, cb) => {
    if (typeof opcoes === "function") [cb, opcoes] = [opcoes, {}];
    dnsLookup(host, { all: true, verbatim: true }, (erro, enderecos) => {
      if (erro) return cb(erro);
      const interno = enderecos.find((a) => !permitir(a.address));
      if (interno) return cb(recusa(`${host} aponta para ${interno.address}, endereço interno (rede local, loopback ou reservado)`));
      const familia = opcoes?.family === 4 || opcoes?.family === 6 ? opcoes.family : 0;
      const ok = familia ? enderecos.filter((a) => a.family === familia) : enderecos;
      if (!ok.length) return cb(Object.assign(new Error(`${host} sem endereço IPv${familia}`), { code: "ENOTFOUND" }));
      return opcoes?.all ? cb(null, ok) : cb(null, ok[0].address, ok[0].family);
    });
  };
}

const DESCOMPRESSORES = new Map([["gzip", zlib.createGunzip], ["x-gzip", zlib.createGunzip], ["deflate", zlib.createInflate], ["br", zlib.createBrotliDecompress]]);

function umPedido(endereco, { permitir, prazo, prazoMs, maxBytes, mesmoHost }) {
  const url = destino(endereco, { permitir, mesmoHost });
  const restante = prazo - Date.now();
  if (restante <= 0) return Promise.reject(new Error(`tempo esgotado (${prazoMs / 1000} s)`));
  const modulo = url.protocol === "https:" ? https : http;
  return new Promise((resolver, rejeitar) => {
    let feito = false, relogio = null, req = null, fluxo = null;
    const fim = (erro, valor) => {
      if (feito) return;
      feito = true;
      clearTimeout(relogio);
      if (erro) rejeitar(erro);
      else resolver(valor);
      fluxo?.destroy();
      req?.destroy();
    };
    relogio = setTimeout(() => fim(new Error(`tempo esgotado (${prazoMs / 1000} s)`)), restante);
    req = modulo.request(url, {
      method: "GET", agent: false, lookup: lookupSeguro(permitir),
      headers: { "User-Agent": UA, Accept: "text/html", "Accept-Encoding": "gzip, deflate, br" },
    }, (res) => {
      res.on("error", (e) => fim(new Error(`a conexão caiu (${e.code ?? e.message})`)));
      const status = res.statusCode ?? 0;
      if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
        const proximo = URL.parse(res.headers.location, url);
        res.resume();
        return proximo ? fim(null, { redirecionar: proximo.href }) : fim(new Error("redirecionamento para endereço inválido"));
      }
      if (status < 200 || status > 299) {
        res.resume();
        return fim(new Error(`a página respondeu ${status}`));
      }
      const tipo = String(res.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
      if (tipo !== "text/html") return fim(new Error(`não é página HTML (${tipo || "sem tipo"})`));
      const cod = String(res.headers["content-encoding"] ?? "").trim().toLowerCase();
      let corpo = res;
      if (cod && cod !== "identity") {
        const criar = DESCOMPRESSORES.get(cod);
        if (!criar) return fim(new Error(`compressão ${cod} não suportada`));
        fluxo = corpo = res.pipe(criar());
        corpo.on("error", () => fim(new Error("conteúdo comprimido inválido")));
      }
      const partes = [];
      let total = 0;
      corpo.on("data", (pedaco) => {
        if (feito) return;
        const cabe = maxBytes - total;
        if (pedaco.length > cabe) {
          partes.push(pedaco.subarray(0, cabe));
          return fim(null, { url: url.href, html: Buffer.concat(partes).toString("utf8"), cortada: true });
        }
        partes.push(pedaco);
        total += pedaco.length;
      });
      corpo.on("end", () => fim(null, { url: url.href, html: Buffer.concat(partes).toString("utf8"), cortada: false }));
    });
    req.on("error", (e) => fim(e?.recusado ? e : new Error(`não abriu (${e?.code ?? e?.message ?? e})`)));
    req.end();
  });
}

// Uma página: só http e https, só endereço público (conferido de novo a cada redirecionamento), 10 s no total,
// até 600 KB, só text/html. `permitir` existe para os testes; o script usa sempre ipPublico.
export async function abrirPagina(endereco, { permitir = ipPublico, prazoMs = 10_000, maxBytes = 600 * 1024, mesmoHost = null } = {}) {
  const prazo = Date.now() + prazoMs;
  let atual = endereco;
  for (let salto = 0; salto <= 3; salto++) {
    const r = await umPedido(atual, { permitir, prazo, prazoMs, maxBytes, mesmoHost });
    if (!r.redirecionar) return r;
    atual = r.redirecionar;
  }
  throw new Error("redirecionamentos demais");
}

// E-mail do domínio do site, ou com o @ ou o nome do perfil no endereço. Os outros podem ser de quem fez o site
// (agência, freelancer): não são escolhidos, só anotados para a pessoa conferir.
function escolherEmail(lista, host, f) {
  const doSite = lista.find((e) => {
    const d = e.split("@")[1];
    return !!host && (d === host || d.endsWith(`.${host}`));
  });
  if (doSite) return { email: doSite, outros: [] };
  const limpo = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  // o @ inteiro ou o nome inteiro, sem espaços (palavra solta, como "odonto", também está no e-mail de quem atende o nicho)
  const chaves = [f?.usuario, String(f?.nome ?? "")].map(limpo).filter((c) => c.length >= 5);
  const doPerfil = lista.find((e) => chaves.some((c) => limpo(e.split("@")[0]).includes(c) || limpo(e.split("@")[1]?.split(".")[0]) === c));
  if (doPerfil) return { email: doPerfil, outros: [] };
  return { email: null, outros: lista };
}

async function emailNoSite(site, { permitir, f }) {
  const falhas = [], outros = new Set();
  const casa = await abrirPagina(site, { permitir });
  const host = semWww(new URL(casa.url).hostname);
  const daCasa = escolherEmail(emailsDaPagina(casa.html), host, f);
  if (daCasa.email) return { email: daCasa.email, fonte: `site ${casa.url}` };
  daCasa.outros.forEach((e) => outros.add(e));
  for (const link of linksDeContato(casa.html, casa.url, host)) {
    const pagina = await abrirPagina(link, { permitir, mesmoHost: host }).catch((e) => ({ erro: e }));
    if (pagina.erro) {
      falhas.push(`${link}: ${pagina.erro.message}`);
      continue;
    }
    const achado = escolherEmail(emailsDaPagina(pagina.html), host, f);
    if (achado.email) return { email: achado.email, fonte: `site ${pagina.url}` };
    achado.outros.forEach((e) => outros.add(e));
  }
  if (outros.size) {
    const lista = [...outros].slice(0, 3).join(", ");
    return { email: "", fonte: "", obs: `só e-mail de outro domínio no site ${casa.url} (${lista}): pode ser de quem fez o site; confira antes de usar`, outros: [...outros] };
  }
  return { email: "", fonte: "", obs: `nada no site ${casa.url}${falhas.length ? ` (${falhas.join("; ")})` : ""}` };
}

// Ordem: campo de e-mail público do perfil, bio, legendas e, por último, o site do link da bio. Só vale o que está
// escrito; nenhum endereço é montado a partir do domínio.
export async function buscarEmail(f, { semSite = false, permitir = ipPublico } = {}) {
  if (!f) return { email: "", fonte: "", obs: "perfil fora do arquivo de perfis" };
  if (f.email_publico) {
    const e = emailValido(f.email_publico);
    if (e) return { email: e, fonte: "perfil (e-mail público)" };
  }
  const daBio = emailsDoTexto(f.bio)[0];
  if (daBio) return { email: daBio, fonte: "bio" };
  const deLegenda = [];
  for (const p of f.posts ?? []) {
    const lista = emailsDoTexto(p?.legenda);
    const e = escolherEmail(lista, null, f).email;
    if (e) return { email: e, fonte: p.link ? `legenda ${p.link}` : "legenda" };
    deLegenda.push(...lista);
  }
  // e-mail de legenda que não é do perfil (parceiro, fornecedor) não é escolhido: vai junto no aviso, para conferir
  const comLegenda = (r) => {
    if (r.email || !deLegenda.length) return r;
    const lista = [...new Set(deLegenda)];
    return { ...r, obs: `${r.obs}; e-mail de terceiro em legenda (${lista.slice(0, 3).join(", ")}): confira antes de usar`, outros: [...(r.outros ?? []), ...lista] };
  };
  if (semSite) return comLegenda({ email: "", fonte: "", obs: "sem e-mail no perfil (site não consultado)" });
  const site = (f.sites ?? []).find(siteDeVerdade);
  if (!site) return comLegenda({ email: "", fonte: "", obs: f.sites?.length ? "só link de rede social ou de mensagem" : "sem link na bio" });
  try {
    return comLegenda(await emailNoSite(site, { permitir, f }));
  } catch (e) {
    return comLegenda({ email: "", fonte: "", obs: `${e.recusado ? "recusado" : "falhou"}: ${e.message}`, recusado: e.recusado === true, falhou: e.recusado !== true });
  }
}

// I/O com concorrência limitada: no máximo `limite` sites abertos ao mesmo tempo.
async function emParalelo(itens, limite, fn) {
  const resultados = new Array(itens.length);
  let proximo = 0;
  const trabalhador = async () => {
    while (proximo < itens.length) {
      const i = proximo++;
      resultados[i] = await fn(itens[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, trabalhador));
  return resultados;
}

async function cmdEmails(pos, op) {
  const [, perfisArq, saidaArq] = pos;
  if (!perfisArq || !saidaArq || pos.length > 3) throw new Error(`uso: ${USO.emails}`);
  const semSite = op["sem-site"] === true;
  const notaMin = op["nota-min"] !== undefined ? numero(op["nota-min"], "--nota-min") : null;
  const perfis = new Map();
  for (const p of lista(resolve(perfisArq), "perfis")) {
    const f = fichaDoPerfil(p);
    if (f && !perfis.has(f.usuario)) perfis.set(f.usuario, f);
  }
  const saida = resolve(saidaArq);
  // Saída que já existe é o leads.json da rodada: cada lead ganha email e email_fonte. Senão, uma lista nova.
  const alvos = existsSync(saida) ? lista(saida, "leads") : [...perfis.values()].map((f) => ({ usuario: f.usuario, email: "", email_fonte: "" }));
  for (const [i, l] of alvos.entries()) {
    if (!l || typeof l !== "object" || Array.isArray(l) || !usuarioValido(l.usuario)) throw new Error(`${saida}, item ${i + 1}: sem usuario válido; nada foi gravado`);
  }
  const contatos = lerContatos().usuarios;
  const sairam = alvos.filter((l) => contatos[usuarioValido(l.usuario)]?.saiu).length;
  const buscar = alvos.filter((l) => !texto(l.email) && !contatos[usuarioValido(l.usuario)]?.saiu && (notaMin === null || (typeof l.nota === "number" && l.nota >= notaMin)));
  console.error(`perfis para procurar: ${buscar.length}${semSite ? " (sem abrir sites)" : ""}${sairam ? ` · fora, porque pediram para não ser contatados: ${sairam}` : ""}`);
  const resultados = await emParalelo(buscar, 6, async (l) => {
    const u = usuarioValido(l.usuario);
    const r = await buscarEmail(perfis.get(u), { semSite });
    console.error(`@${u}: ${r.email ? `${r.email} (${r.fonte})` : `nenhum (${r.obs})`}`);
    return r;
  });
  const conta = { perfil: 0, bio: 0, legenda: 0, site: 0, sem: 0, recusados: 0, falhas: 0 };
  buscar.forEach((l, i) => {
    const r = resultados[i];
    l.email = r.email;
    l.email_fonte = r.fonte;
    if (r.outros?.length) l.email_obs = r.obs;
    else delete l.email_obs;
    if (!r.email) conta.sem++;
    else conta[r.fonte.split(" ")[0]]++;
    if (r.recusado) conta.recusados++;
    if (r.falhou) conta.falhas++;
  });
  for (const l of alvos) {
    l.email = texto(l.email);
    l.email_fonte = texto(l.email_fonte);
  }
  gravarJson(saida, alvos);
  console.log(`procurados: ${buscar.length} · com e-mail: ${buscar.length - conta.sem} (perfil ${conta.perfil}, bio ${conta.bio}, legenda ${conta.legenda}, site ${conta.site}) · sem: ${conta.sem} · sites recusados: ${conta.recusados} · sites com falha: ${conta.falhas} · salvo em ${saida}`);
}

// ---------- leads para a planilha e a fila ----------

// Quem pediu para não ser contatado (contatos.json) nunca entra; quem já foi abordado vem com o canal e a data.
function lerLeads(arq) {
  const contatos = lerContatos().usuarios;
  const saida = [], sairam = [];
  for (const [i, l] of lista(arq, "leads").entries()) {
    const usuario = usuarioValido(l?.usuario);
    if (!usuario) {
      console.error(`aviso: item ${i + 1} sem usuario válido; ficou de fora`);
      continue;
    }
    if (contatos[usuario]?.saiu) {
      sairam.push(usuario);
      continue;
    }
    const canais = Object.entries(contatos[usuario]?.canais ?? {}).filter(([, d]) => d);
    const email = texto(l.email) ? emailValido(l.email) : "";
    if (email === null) console.error(`aviso: @${usuario}: e-mail "${texto(l.email)}" não parece um endereço de verdade; ficou de fora`);
    saida.push({
      usuario, nome: texto(l.nome), link: `https://www.instagram.com/${usuario}/`, seguidores: num(l.seguidores),
      nota: typeof l.nota === "number" && Number.isFinite(l.nota) ? l.nota : null, motivo: texto(l.motivo), resumo: texto(l.resumo),
      sinais: (Array.isArray(l.sinais) ? l.sinais : []).filter((s) => s && typeof s === "object")
        .map((s) => ({ tipo: texto(s.tipo), texto: texto(s.texto), citacao: texto(s.citacao), fonte: texto(s.fonte) })),
      email: email ?? "", email_fonte: email ? texto(l.email_fonte) : "", dm: texto(l.dm),
      email_assunto: texto(l.email_assunto), email_corpo: texto(l.email_corpo),
      abordado: canais.map(([c, d]) => `${c} ${d}`).join("; "),
    });
  }
  if (sairam.length) console.error(`fora: ${sairam.length} pediram para não ser contatados (${sairam.slice(0, 10).map((u) => `@${u}`).join(", ")}${sairam.length > 10 ? ", ..." : ""})`);
  return saida.sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1));
}

const formatoNota = (n) => (n === null ? "?" : String(n).replace(".", ","));
const sinalEmTexto = (s) => `${s.tipo}: ${s.texto} — "${s.citacao}" (${s.fonte})`;

// Célula do CSV para o Excel em português: ponto e vírgula, aspas quando precisa, número com vírgula decimal, e texto
// de terceiros começando com = + - @ vira texto (senão o Excel executaria como fórmula).
export function celula(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(v).replace(".", ",") : "";
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function cmdPlanilha(pos) {
  const [, leadsArq, saidaArq] = pos;
  if (!leadsArq || !saidaArq || pos.length > 3) throw new Error(`uso: ${USO.planilha}`);
  const leads = lerLeads(resolve(leadsArq));
  const cabecalho = ["nota", "usuario", "nome", "link", "seguidores", "motivo", "resumo", "sinais", "email", "email_fonte", "dm", "email_assunto", "email_corpo", "abordado"];
  const linhas = [cabecalho.join(";")];
  for (const l of leads) {
    linhas.push([l.nota, l.usuario, l.nome, l.link, l.seguidores, l.motivo, l.resumo, l.sinais.map(sinalEmTexto).join(" | "), l.email,
      l.email_fonte, l.dm, l.email_assunto, l.email_corpo, l.abordado].map(celula).join(";"));
  }
  const saida = resolve(saidaArq);
  gravarTexto(saida, `﻿${linhas.join("\r\n")}\r\n`);
  console.log(`leads: ${leads.length} em ${saida} (abre no Excel)`);
}

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ROTULO_TIPO = new Map([["dor", "Dor"], ["desejo", "Desejo"], ["objecao", "Objeção"]]);
const LINK_POST_LIMPO = /^legenda (https:\/\/www\.instagram\.com\/(?:p|reel|tv)\/[A-Za-z0-9_-]+\/)$/;

function fonteHtml(f) {
  const m = LINK_POST_LIMPO.exec(f);
  return m ? `legenda de <a href="${esc(m[1])}" target="_blank" rel="noopener noreferrer">um post</a>` : esc(f);
}

function mailto(l) {
  const [local, dominio] = l.email.split("@");
  const partes = [];
  if (l.email_assunto) partes.push(`subject=${encodeURIComponent(l.email_assunto)}`);
  if (l.email_corpo) partes.push(`body=${encodeURIComponent(l.email_corpo.replace(/\r?\n/g, "\r\n"))}`);
  return `mailto:${encodeURIComponent(local)}@${dominio}${partes.length ? `?${partes.join("&")}` : ""}`;
}

function cartao(l, i) {
  const sinais = l.sinais.map((s) => `<li><b>${esc(ROTULO_TIPO.get(s.tipo) ?? s.tipo)}:</b> ${esc(s.texto)}<blockquote>${esc(s.citacao)}</blockquote><small>${fonteHtml(s.fonte)}</small></li>`).join("");
  const seguidores = l.seguidores !== null ? ` · ${esc(l.seguidores.toLocaleString("pt-BR"))} seguidores` : "";
  return `<article class="cartao" data-u="${esc(l.usuario)}">
<header><h2>${esc(l.nome || `@${l.usuario}`)}</h2><span class="nota">nota ${esc(formatoNota(l.nota))}</span></header>
<p class="quem">@${esc(l.usuario)}${seguidores}</p>
${l.resumo ? `<p>${esc(l.resumo)}</p>` : ""}
${l.motivo ? `<p class="motivo">${esc(l.motivo)}</p>` : ""}
${sinais ? `<ul class="sinais">${sinais}</ul>` : ""}
<div class="dm" id="dm-${i}">${esc(l.dm)}</div>
<div class="acoes">
<button type="button" class="copiar" data-alvo="dm-${i}">Copiar a DM</button>
<a class="botao" href="${esc(l.link)}" target="_blank" rel="noopener noreferrer">Abrir o perfil</a>
${l.email ? `<a class="botao" href="${esc(mailto(l))}">E-mail para ${esc(l.email)}</a>` : ""}
<label><input type="checkbox" class="enviado"> enviado</label>
</div>
</article>`;
}

const CSS_FILA = `
:root { color-scheme: light dark; --borda: #8888; }
body { font: 16px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 16px; }
.topo, main { max-width: 760px; margin: 0 auto; }
h1 { font-size: 1.4rem; margin: 0 0 6px; }
.cartao { border: 1px solid var(--borda); border-radius: 12px; padding: 14px 16px; margin: 14px 0; }
.cartao.feito { opacity: .55; }
.cartao header { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; }
.cartao h2 { font-size: 1.15rem; margin: 0; }
.nota { font-weight: 700; white-space: nowrap; }
.quem, .motivo, small { opacity: .8; }
.sinais { padding-left: 18px; }
blockquote { margin: 4px 0; padding-left: 10px; border-left: 3px solid var(--borda); font-style: italic; }
.dm { white-space: pre-wrap; border: 1px dashed var(--borda); border-radius: 8px; padding: 10px; margin: 10px 0; }
.acoes { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
button, .botao { font: inherit; padding: 6px 12px; border: 1px solid var(--borda); border-radius: 8px; background: transparent; color: inherit; text-decoration: none; cursor: pointer; }
label { cursor: pointer; }
`;

const JS_FILA = `(function () {
  var CHAVE = "garimpo-enviado:";
  var guarda = true;
  try { localStorage.setItem(CHAVE + "?", "1"); localStorage.removeItem(CHAVE + "?"); } catch (e) { guarda = false; }
  if (!guarda) document.getElementById("aviso-armazenamento").hidden = false;
  var cartoes = Array.prototype.slice.call(document.querySelectorAll(".cartao"));
  function caixa(c) { return c.querySelector(".enviado"); }
  function marcados() { return cartoes.filter(function (c) { return caixa(c).checked; }); }
  function contar() { document.getElementById("contagem").textContent = marcados().length + " de " + cartoes.length + " enviados"; }
  cartoes.forEach(function (c) {
    var u = c.getAttribute("data-u"), cx = caixa(c);
    if (guarda) cx.checked = localStorage.getItem(CHAVE + u) === "1";
    c.classList.toggle("feito", cx.checked);
    cx.addEventListener("change", function () {
      if (guarda) { if (cx.checked) localStorage.setItem(CHAVE + u, "1"); else localStorage.removeItem(CHAVE + u); }
      c.classList.toggle("feito", cx.checked);
      contar();
    });
  });
  function avisar(botao, msg) { var antes = botao.textContent; botao.textContent = msg; setTimeout(function () { botao.textContent = antes; }, 1500); }
  function copiar(texto, botao) {
    function manual() {
      var t = document.createElement("textarea");
      t.value = texto; document.body.appendChild(t); t.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      t.remove();
      avisar(botao, ok ? "Copiado" : "Copie à mão");
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(texto).then(function () { avisar(botao, "Copiado"); }, manual);
    else manual();
  }
  document.querySelectorAll(".copiar").forEach(function (b) {
    b.addEventListener("click", function () { copiar(document.getElementById(b.getAttribute("data-alvo")).textContent, b); });
  });
  document.getElementById("copiar-enviados").addEventListener("click", function (ev) {
    var lista = marcados().map(function (c) { return "@" + c.getAttribute("data-u"); });
    if (!lista.length) { avisar(ev.currentTarget, "Nenhum marcado ainda"); return; }
    copiar(lista.join(" "), ev.currentTarget);
  });
  contar();
})();`;

// Página única, sem nada de fora. Todo texto passa por esc() e a política de segurança só roda o script com o nonce
// desta geração: mesmo um texto de perfil que escapasse do esc() não executaria.
export function paginaFila(leads, { titulo, gerado }) {
  const nonce = randomBytes(16).toString("base64");
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>${esc(titulo)}</title>
<style nonce="${nonce}">${CSS_FILA}</style>
</head>
<body>
<header class="topo">
<h1>${esc(titulo)}</h1>
<p>${leads.length} contatos · gerada em ${esc(gerado)} · mande de 20 a 30 por dia, à mão, pelo app do Instagram, e marque "enviado" em cada um.</p>
<p><span id="contagem"></span> · <button type="button" id="copiar-enviados">Copiar os enviados</button> (cole para o Claude registrar)</p>
<p id="aviso-armazenamento" hidden>Este navegador não guarda as marcações desta página: anote os enviados à parte.</p>
</header>
<main>
${leads.map(cartao).join("\n") || "<p>Nenhum lead com DM escrita.</p>"}
</main>
<script nonce="${nonce}">${JS_FILA}</script>
</body>
</html>
`;
}

function cmdFila(pos) {
  const [, leadsArq, saidaArq] = pos;
  if (!leadsArq || !saidaArq || pos.length > 3) throw new Error(`uso: ${USO.fila}`);
  const todos = lerLeads(resolve(leadsArq));
  // A DM promete "não volto a escrever": quem já foi abordado, por qualquer canal, sai da fila.
  const abordados = todos.filter((l) => l.abordado);
  const comDm = todos.filter((l) => l.dm && !l.abordado);
  const semDm = todos.filter((l) => !l.dm && !l.abordado).length;
  const saida = resolve(saidaArq);
  gravarTexto(saida, paginaFila(comDm, { titulo: `Fila de abordagem: ${basename(dirname(saida))}`, gerado: hoje() }));
  console.log(`cartões: ${comDm.length} em ${saida} (abre no navegador)${semDm ? ` · leads sem DM, fora da fila: ${semDm}` : ""}${abordados.length ? ` · já abordados, fora da fila: ${abordados.length}` : ""}`);
}

// ---------- comandos ----------

export const COMANDOS = {
  conta: cmdConta, ator: cmdAtor, rodada: cmdRodada, coletar: cmdColetar, baixar: cmdBaixar, gastos: cmdGastos, nomes: cmdNomes,
  contatos: cmdContatos, peneirar: cmdPeneirar, conferir: cmdConferir, emails: cmdEmails, planilha: cmdPlanilha, fila: cmdFila,
};

if (ehPrincipal(import.meta.url)) await rodar(async () => {
  const { pos, op } = argumentos(process.argv.slice(2), BOOLEANOS);
  const nome = pos[0];
  if (!nome || nome === "ajuda" || op.ajuda || op.help) {
    console.log(ajuda());
    return;
  }
  if (!Object.hasOwn(COMANDOS, nome)) sair(`comando desconhecido: ${nome}\n${ajuda()}`);
  const fora = Object.keys(op).filter((k) => !OPCOES[nome].includes(k));
  if (fora.length) throw new Error(`opção desconhecida para ${nome}: ${fora.map((k) => `--${k}`).join(", ")}\nuso: ${USO[nome]}`);
  await COMANDOS[nome](pos, op);
});
