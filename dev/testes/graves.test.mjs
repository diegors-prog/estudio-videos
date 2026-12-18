// Testes dos graves do garimpo (cobrança dupla). Apify = fetch falso; nada sai da máquina.
// Variáveis: GARIMPO_SCRIPT, TESTE_BASE, USERPROFILE/HOME (casa falsa).
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const BASE = process.env.TESTE_BASE;
const g = await import(pathToFileURL(process.env.GARIMPO_SCRIPT).href);
const lerJ = (arq) => JSON.parse(readFileSync(arq, "utf8"));
const gravarJ = (arq, obj) => writeFileSync(arq, JSON.stringify(obj));

async function capturar(fn) {
  const linhas = [], log = console.log, err = console.error;
  console.log = (...a) => linhas.push(a.join(" "));
  console.error = (...a) => linhas.push(a.join(" "));
  let erro = null;
  try { await fn(); } catch (e) { erro = e; } finally { console.log = log; console.error = err; }
  return { texto: linhas.join("\n"), erro };
}

describe("cobrança dupla: depois da partida, nada manda rodar o coletar de novo", () => {
  const pasta = join(BASE, "dados-graves");
  const fetchOriginal = globalThis.fetch;
  let chamadas = [], roteiro;
  const resp = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
  const entrada = join(pasta, "entrada.json"), saida = join(pasta, "itens.json"), arqG = join(pasta, "gastos.json");
  const coletar = (op) => g.COMANDOS.coletar(["coletar", "apify/instagram-profile-scraper", entrada, saida], op);
  const baixar = (id, op = {}) => g.COMANDOS.baixar(["baixar", id, saida], op);
  const posts = () => chamadas.filter((c) => c.init.method === "POST").length;
  const todas = () => {
    const g0 = existsSync(arqG) ? lerJ(arqG) : {};
    return Object.values(g0).flatMap((m) => m.execucoes);
  };
  const avulsos = () => readdirSync(pasta).filter((n) => /^gastos\.pendente-/.test(n));
  // execução que termina na hora, com custo real
  const apifyOk = (id, aoIniciar = () => {}) => (url, init) => {
    if (init.method === "POST") { aoIniciar(); return resp(201, { data: { id, status: "READY", defaultDatasetId: `DS${id}` } }); }
    if (url.includes(`/actor-runs/${id}`)) return resp(200, { data: { id, actId: "ACTX", status: "SUCCEEDED", defaultDatasetId: `DS${id}`, usageTotalUsd: 0.3, startedAt: new Date().toISOString(), options: { maxTotalChargeUsd: 0.5 } } });
    if (url.includes(`/datasets/DS${id}/items?`)) return resp(200, [{ username: "a" }, { username: "b" }]);
    return resp(404, { error: { message: `rota inesperada: ${url}` } });
  };

  before(() => {
    process.env.APIFY_TOKEN = "tokenfalsodeteste123";
    globalThis.fetch = async (url, init = {}) => { chamadas.push({ url: String(url), init }); return roteiro(String(url), init); };
  });
  after(() => { globalThis.fetch = fetchOriginal; process.exitCode = 0; });
  beforeEach(() => {
    if (existsSync(pasta)) for (const n of readdirSync(pasta)) try { chmodSync(join(pasta, n), 0o666); } catch {}
    rmSync(pasta, { recursive: true, force: true });
    mkdirSync(pasta, { recursive: true });
    process.env.GARIMPO_PASTA = pasta;
    gravarJ(entrada, { usernames: ["x"] });
    chamadas = [];
    process.exitCode = 0;
  });

  test("registro preso ANTES da partida: recusa sem cobrar e diz que nada foi cobrado", async () => {
    gravarJ(arqG, {});
    chmodSync(arqG, 0o444); // somente leitura: a troca de nome falha com EPERM no Windows
    roteiro = apifyOk("RUNPRE1");
    const r = await capturar(() => coletar({ "teto-usd": "0.5", "espera-max": "5" }));
    chmodSync(arqG, 0o666);
    assert.ok(r.erro, "devia recusar");
    assert.match(r.erro.message, /nada foi cobrado/);
    assert.equal(posts(), 0);
  });

  test("registro preso DEPOIS da partida: anota num avulso, conta no teto e não manda repetir", async () => {
    gravarJ(arqG, {});
    roteiro = apifyOk("RUNPOS1", () => chmodSync(arqG, 0o444));
    const r = await capturar(() => coletar({ "teto-usd": "0.5", "espera-max": "5" }));
    assert.equal(r.erro, null, r.erro?.message);
    assert.equal(posts(), 1);
    assert.doesNotMatch(r.texto, /rode de novo/);
    assert.match(r.texto, /anotad/);
    assert.ok(avulsos().length >= 1, "devia existir gastos.pendente-*.json");
    // o teto do mês já conta a execução (lida do avulso), mesmo com o gastos.json preso
    const resumo = await capturar(() => g.COMANDOS.gastos(["gastos"], {}));
    assert.match(resumo.texto, /RUNPOS1/);
    // arquivo solto: a próxima gravação junta e apaga o avulso
    chmodSync(arqG, 0o666);
    await capturar(() => g.COMANDOS.gastos(["gastos"], { atualizar: true }));
    roteiro = apifyOk("RUNPOS2");
    await capturar(() => coletar({ "teto-usd": "0.5", "espera-max": "5" }));
    assert.ok(todas().some((e) => e.id === "RUNPOS1"), "RUNPOS1 devia entrar no gastos.json");
    assert.deepEqual(avulsos(), []);
  });

  test("registro e avulso impossíveis: aviso com o id e o baixar; o baixar anota a execução depois", async () => {
    gravarJ(arqG, {});
    // depois da partida: gastos.json somente leitura e uma pasta no lugar do avulso (gravar falha)
    roteiro = apifyOk("RUNSEM1", () => { chmodSync(arqG, 0o444); mkdirSync(join(pasta, "gastos.pendente-RUNSEM1.json")); });
    const r = await capturar(() => coletar({ "teto-usd": "0.5", "espera-max": "5" }));
    assert.doesNotMatch(r.texto + (r.erro?.message ?? ""), /rode de novo/);
    assert.match(r.texto, /NÃO rode o coletar de novo/);
    assert.match(r.texto, /baixar RUNSEM1/);
    assert.equal(posts(), 1);
    chmodSync(arqG, 0o666);
    rmSync(join(pasta, "gastos.pendente-RUNSEM1.json"), { recursive: true, force: true });
    const b = await capturar(() => baixar("RUNSEM1", { "espera-max": "5" }));
    assert.equal(b.erro, null, b.erro?.message);
    const e = todas().find((x) => x.id === "RUNSEM1");
    assert.ok(e, "o baixar devia anotar a execução que ficou fora");
    assert.equal(e.custo, 0.3);
    assert.equal(posts(), 1, "o baixar não inicia execução nova");
  });

  test("arquivo de itens preso: itens não gravados, registro acertado, aviso com o baixar e código 2", async () => {
    gravarJ(saida, []);
    chmodSync(saida, 0o444);
    roteiro = apifyOk("RUNITE1");
    const r = await capturar(() => coletar({ "teto-usd": "0.5", "espera-max": "5" }));
    chmodSync(saida, 0o666);
    assert.equal(r.erro, null, r.erro?.message);
    assert.match(r.texto, /NÃO foram gravados/);
    assert.match(r.texto, /NÃO rode o coletar de novo/);
    assert.doesNotMatch(r.texto, /rode de novo(?!.*coletar)/i);
    assert.equal(process.exitCode, 2);
    assert.equal(todas().find((x) => x.id === "RUNITE1")?.custo, 0.3);
    assert.equal(posts(), 1);
  });
});
