// Testes dos médios do garimpo. Apify = fetch falso; sites = servidor local liberado só no teste. Nada sai da máquina.
// Variáveis: GARIMPO_SCRIPT, TESTE_BASE, USERPROFILE/HOME (casa falsa).
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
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
const pasta = join(BASE, "dados-medios");
beforeEach(() => {
  rmSync(pasta, { recursive: true, force: true });
  mkdirSync(pasta, { recursive: true });
  process.env.GARIMPO_PASTA = pasta;
  process.exitCode = 0;
});
after(() => { process.exitCode = 0; });

describe("quem pediu para sair e quem já foi abordado", () => {
  const leads = () => [
    { usuario: "loja_saiu", nota: 9, dm: "oi saiu", email: "a@loja-saiu.com.br", email_assunto: "x", email_corpo: "y" },
    { usuario: "loja_dm", nota: 8, dm: "oi dm" },
    { usuario: "loja_nova", nota: 7, dm: "oi nova", email: "contato@loja-nova.com.br", email_assunto: "x", email_corpo: "y" },
  ];
  beforeEach(() => {
    gravarJ(join(pasta, "contatos.json"), { usuarios: { loja_saiu: { canais: {}, saiu: true }, loja_dm: { canais: { dm: "2026-12-10" } } } });
    gravarJ(join(pasta, "leads.json"), leads());
  });
  test("fila: tira quem saiu e quem já foi abordado", async () => {
    const r = await capturar(() => g.COMANDOS.fila(["fila", join(pasta, "leads.json"), join(pasta, "fila.html")], {}));
    assert.equal(r.erro, null, r.erro?.message);
    const html = readFileSync(join(pasta, "fila.html"), "utf8");
    assert.match(html, /data-u="loja_nova"/);
    assert.doesNotMatch(html, /loja_saiu|loja-saiu/);
    assert.doesNotMatch(html, /data-u="loja_dm"/);
    assert.match(r.texto, /já abordados, fora da fila: 1/);
    assert.match(r.texto, /pediram para não ser contatados/);
  });
  test("planilha: tira quem saiu e mostra quem já foi abordado", async () => {
    await capturar(() => g.COMANDOS.planilha(["planilha", join(pasta, "leads.json"), join(pasta, "leads.csv")], {}));
    const csv = readFileSync(join(pasta, "leads.csv"), "utf8");
    assert.doesNotMatch(csv, /loja_saiu/);
    assert.match(csv, /;abordado\r\n/);
    assert.match(csv, /loja_dm.*dm 2026-12-10/);
  });
  test("emails: não procura e-mail de quem pediu para sair", async () => {
    gravarJ(join(pasta, "perfis.json"), [
      { username: "loja_saiu", biography: "saiu@loja-saiu.com.br" },
      { username: "loja_nova", biography: "fale: novo@loja-nova.com.br" },
    ]);
    gravarJ(join(pasta, "leads-e.json"), [{ usuario: "loja_saiu", nota: 9 }, { usuario: "loja_nova", nota: 9 }]);
    const r = await capturar(() => g.COMANDOS.emails(["emails", join(pasta, "perfis.json"), join(pasta, "leads-e.json")], { "sem-site": true }));
    assert.equal(r.erro, null, r.erro?.message);
    const l = lerJ(join(pasta, "leads-e.json"));
    assert.equal(l.find((x) => x.usuario === "loja_saiu").email, "");
    assert.equal(l.find((x) => x.usuario === "loja_nova").email, "novo@loja-nova.com.br");
    assert.match(r.texto, /pediram para não ser contatados: 1/);
  });
});

describe("e-mail da agência que fez o site", () => {
  let servidor, porta;
  const paginas = {
    "/agencia": '<html><body><p>Hamburgueria do Zé</p><footer>Site feito por <a href="mailto:contato@agenciaweb.com.br">Agência Web</a></footer></body></html>',
    "/perfil": '<html><body><a href="mailto:hamburgueriadoze@gmail.com">fale conosco</a> · <a href="mailto:contato@agenciaweb.com.br">agência</a></body></html>',
  };
  before(async () => {
    servidor = createServer((req, res) => { res.writeHead(200, { "content-type": "text/html" }); res.end(paginas[req.url] ?? "<html></html>"); });
    await new Promise((r) => servidor.listen(0, "127.0.0.1", r));
    porta = servidor.address().port;
  });
  after(() => servidor.close());
  const so127 = (ip) => ip === "127.0.0.1";
  test("só e-mail de outro domínio: não escolhe, avisa para conferir", async () => {
    const f = { usuario: "hamburgueriadoze", nome: "Hamburgueria do Zé", bio: "", posts: [], sites: [`http://127.0.0.1:${porta}/agencia`] };
    const r = await g.buscarEmail(f, { permitir: so127 });
    assert.equal(r.email, "");
    assert.match(r.obs, /outro domínio.*agenciaweb/);
  });
  test("e-mail com o nome do perfil vale, mesmo de outro domínio", async () => {
    const f = { usuario: "hamburgueriadoze", nome: "Hamburgueria do Zé", bio: "", posts: [], sites: [`http://127.0.0.1:${porta}/perfil`] };
    const r = await g.buscarEmail(f, { permitir: so127 });
    assert.equal(r.email, "hamburgueriadoze@gmail.com");
  });
});

describe("rede caindo depois da partida", () => {
  const fetchOriginal = globalThis.fetch;
  let roteiro;
  const resp = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
  before(() => { process.env.APIFY_TOKEN = "tokenfalsodeteste123"; globalThis.fetch = async (url, init = {}) => roteiro(String(url), init); });
  after(() => { globalThis.fetch = fetchOriginal; });
  const coletar = (op) => g.COMANDOS.coletar(["coletar", "apify/instagram-profile-scraper", join(pasta, "entrada.json"), join(pasta, "itens.json")], op);
  test("rede cai na espera: tenta de novo e, no fim do prazo, código 2 com o baixar", async () => {
    gravarJ(join(pasta, "entrada.json"), { usernames: ["x"] });
    roteiro = (url, init) => {
      if (init.method === "POST") return resp(201, { data: { id: "RUNREDE1", status: "READY", defaultDatasetId: "DSR" } });
      throw new TypeError("fetch failed");
    };
    const t0 = Date.now();
    const r = await capturar(() => coletar({ "teto-usd": "0.5", "espera-max": "3" }));
    assert.equal(r.erro, null, r.erro?.message);
    assert.equal(process.exitCode, 2);
    assert.match(r.texto, /NÃO rode o coletar de novo/);
    assert.match(r.texto, /baixar RUNREDE1/);
    assert.ok(Date.now() - t0 < 30_000, "não pode passar muito do prazo");
  });
  test("execução terminou mas o download falha: código 2, custo anotado, pendente para o baixar", async () => {
    gravarJ(join(pasta, "entrada.json"), { usernames: ["x"] });
    roteiro = (url, init) => {
      if (init.method === "POST") return resp(201, { data: { id: "RUNDL1", status: "READY", defaultDatasetId: "DSDL" } });
      if (url.includes("/actor-runs/RUNDL1")) return resp(200, { data: { id: "RUNDL1", status: "SUCCEEDED", defaultDatasetId: "DSDL", usageTotalUsd: 0.2 } });
      if (url.includes("/datasets/DSDL/items")) return resp(403, { error: { message: "proibido" } });
      return resp(404, {});
    };
    const r = await capturar(() => coletar({ "teto-usd": "0.5", "espera-max": "5" }));
    assert.equal(r.erro, null, r.erro?.message);
    assert.equal(process.exitCode, 2);
    assert.match(r.texto, /os itens não baixaram/);
    assert.match(r.texto, /baixar RUNDL1/);
    const e = Object.values(lerJ(join(pasta, "gastos.json"))).flatMap((m) => m.execucoes).find((x) => x.id === "RUNDL1");
    assert.deepEqual([e.estado, e.custo], ["pendente", 0.2]);
  });
});

describe("trava", () => {
  test("trava parada de processo morto é tomada; a dona só apaga a própria", async () => {
    const arq = join(pasta, "gastos.json"), trava = `${arq}.trava`;
    writeFileSync(trava, "999999 velha 2026-01-01T00:00:00Z\n");
    const velho = new Date(Date.now() - 5 * 60_000);
    utimesSync(trava, velho, velho);
    let dentro = false;
    await g.comTrava(arq, async () => {
      dentro = true;
      writeFileSync(trava, "outro-dono\n"); // outro comando tomou a trava (simulado)
    });
    assert.ok(dentro);
    assert.ok(existsSync(trava), "não pode apagar a trava que já é de outro");
    rmSync(trava);
  });
  test("trava parada de processo VIVO não é tomada", async () => {
    const arq = join(pasta, "gastos2.json"), trava = `${arq}.trava`;
    writeFileSync(trava, `${process.pid} viva 2026-01-01T00:00:00Z\n`);
    const velho = new Date(Date.now() - 5 * 60_000);
    utimesSync(trava, velho, velho);
    const corrida = Promise.race([
      g.comTrava(arq, async () => "entrou").then(() => "entrou", (e) => e.message),
      new Promise((r) => setTimeout(() => r("esperando"), 1500)),
    ]);
    assert.equal(await corrida, "esperando");
    rmSync(trava); // solta: o comTrava pendente entra e termina
  });
});

describe("pasta de trabalho, sem GARIMPO_PASTA (o caminho real)", () => {
  const casa = process.env.USERPROFILE || process.env.HOME;
  const config = join(casa, ".estudio-videos.json");
  const raiz = join(BASE, "pasta-real");
  const definir = (p) => writeFileSync(config, JSON.stringify({ pastaTrabalho: p }));
  beforeEach(() => {
    delete process.env.GARIMPO_PASTA;
    rmSync(raiz, { recursive: true, force: true });
    mkdirSync(join(raiz, "A"), { recursive: true });
    definir(join(raiz, "A"));
  });
  after(() => { rmSync(config, { force: true }); });
  test("instalação nova: a primeira gravação cria a identidade; pasta movida e recriada vazia é recusada", async () => {
    const r = await capturar(() => g.COMANDOS.contatos(["contatos", "marcar", "fulano"], { canal: "saiu" }));
    assert.equal(r.erro, null, r.erro?.message);
    assert.ok(existsSync(join(raiz, "A", "clientes", "garimpo-id.txt")), "devia criar a identidade");
    assert.ok(lerJ(config).garimpo?.id, "devia gravar a marca com o id");
    // move a pasta e recria vazia no lugar antigo
    const { renameSync } = await import("node:fs");
    renameSync(join(raiz, "A"), join(raiz, "B"));
    mkdirSync(join(raiz, "A", "clientes"), { recursive: true });
    const r2 = await capturar(() => g.COMANDOS.contatos(["contatos", "listar"], {}));
    assert.match(r2.erro?.message ?? "", /não recomeça do zero/);
  });
  test("clientes/ com arquivos da pessoa: recusa em vez de misturar", async () => {
    mkdirSync(join(raiz, "A", "clientes"), { recursive: true });
    writeFileSync(join(raiz, "A", "clientes", "contrato.docx"), "x");
    const r = await capturar(() => g.COMANDOS.contatos(["contatos", "marcar", "fulano"], { canal: "saiu" }));
    assert.match(r.erro?.message ?? "", /não é do garimpo/);
    assert.equal(existsSync(join(raiz, "A", "clientes", "contatos.json")), false);
  });
});
