// Testes do garimpo (node --test). Nada sai da máquina: a Apify é um fetch falso e os sites são servidores locais.
// Variáveis: GARIMPO_SCRIPT (caminho do garimpo.mjs), TESTE_BASE (pasta de rascunho), USERPROFILE/HOME (casa falsa).
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { gzipSync } from "node:zlib";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const BASE = process.env.TESTE_BASE;
const g = await import(pathToFileURL(process.env.GARIMPO_SCRIPT).href);
const lerJ = (arq) => JSON.parse(readFileSync(arq, "utf8"));
const gravarJ = (arq, obj) => writeFileSync(arq, JSON.stringify(obj));
const z = (n) => String(n).padStart(2, "0");
const hojeLocal = () => { const d = new Date(); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };

async function capturar(fn) {
  const linhas = [], log = console.log, err = console.error;
  console.log = (...a) => linhas.push(a.join(" "));
  console.error = (...a) => linhas.push(a.join(" "));
  try { await fn(); } finally { console.log = log; console.error = err; }
  return linhas.join("\n");
}

test("ipPublico: só endereço público passa", () => {
  const publicos = ["8.8.8.8", "1.1.1.1", "172.32.0.1", "100.128.0.1", "200.147.67.142", "2606:4700:4700::1111", "2001:4860:4860::8888", "2800:3f0:4001:80d::200e"];
  const internos = ["127.0.0.1", "127.255.255.254", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1",
    "0.0.0.0", "192.0.2.10", "198.18.0.1", "198.51.100.7", "203.0.113.9", "224.0.0.1", "255.255.255.255", "::1", "::", "fe80::1", "fe80::1%11",
    "fc00::1", "fd12:3456::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "64:ff9b::808:808", "2001:db8::1", "2002:7f00:1::1", "ff02::1", "localhost", "", "abc"];
  for (const ip of publicos) assert.equal(g.ipPublico(ip), true, ip);
  for (const ip of internos) assert.equal(g.ipPublico(ip), false, ip);
});

test("emailsDoTexto: acha o escrito e descarta os falsos", () => {
  assert.deepEqual(g.emailsDoTexto("Fale: Contato@Loja-Ficticia.COM.BR. Ou vendas@loja-ficticia.com.br!"), ["Contato@loja-ficticia.com.br", "vendas@loja-ficticia.com.br"]);
  const falsos = "logo@2x.png icon@3x.webp user@example.com seu@email.com nome@dominio.com.br noreply@loja.com.br 0123456789abcdef0123@o1.ingest.sentry.io a@b.c x@teste.invalid";
  assert.deepEqual(g.emailsDoTexto(falsos), []);
  assert.equal(g.emailValido("contato@loja.com.br"), "contato@loja.com.br");
  assert.equal(g.emailValido("contato@loja.com.br\"><script>"), null);
});

test("emailsDoTexto: texto enorme passa rápido (sem retrocesso de regex)", () => {
  const t0 = performance.now();
  g.emailsDoTexto("a".repeat(600 * 1024));
  g.emailsDoTexto(`@${"a".repeat(253)}`.repeat(2400));
  g.emailsDoTexto("a@".repeat(300_000));
  assert.ok(performance.now() - t0 < 1500, `demorou ${Math.round(performance.now() - t0)} ms`);
});

test("emailsDaPagina: mailto, Cloudflare e entidade; script, comentário e campo de formulário ficam de fora", () => {
  const chaveXor = 0x42;
  const cf = (e) => z(chaveXor.toString(16)) + [...e].map((c) => (c.charCodeAt(0) ^ chaveXor).toString(16).padStart(2, "0")).join("");
  const html = `<html><head><script>var x = "dev@script-ficticio.com.br";</script><style>.a{}</style></head><body>
<a href="mailto:contato%40loja-ficticia.com.br?subject=oi">Fale</a>
<span data-cfemail="${cf("cf@loja-ficticia.com.br")}">[email protected]</span>
<p>vendas&#64;loja-ficticia.com.br</p><!-- antigo@loja-ficticia.com.br --><input placeholder="seu@email.com"></body></html>`;
  assert.deepEqual(g.emailsDaPagina(html), ["contato@loja-ficticia.com.br", "cf@loja-ficticia.com.br", "vendas@loja-ficticia.com.br"]);
});

test("linksDeContato: até 2, do mesmo site, contato antes de sobre", () => {
  const html = `<a href="/">Início</a><a href="/sobre-nos">Sobre</a><a href="https://www.loja-ficticia.com.br/fale-conosco#form">Fale conosco</a>
<a href="https://outro-site.com.br/contato">Contato</a><a href="/contato">Contato</a><a href="javascript:alert(1)">contato</a>`;
  assert.deepEqual(g.linksDeContato(html, "https://loja-ficticia.com.br/", "loja-ficticia.com.br"),
    ["https://www.loja-ficticia.com.br/fale-conosco", "https://loja-ficticia.com.br/contato"]);
});

test("celula: CSV do Excel em português e sem fórmula vinda de terceiros", () => {
  assert.equal(g.celula("=SUM(A1)"), "'=SUM(A1)");
  assert.equal(g.celula("+cmd"), "'+cmd");
  assert.equal(g.celula("-2+3"), "'-2+3");
  assert.equal(g.celula("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(g.celula('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(g.celula("a;b"), '"a;b"');
  assert.equal(g.celula("linha 1\nlinha 2"), '"linha 1\nlinha 2"');
  assert.equal(g.celula(7.5), "7,5");
  assert.equal(g.celula(null), "");
});

test("usuarioValido: @, link do perfil e caixa; link de post e nome com espaço não", () => {
  assert.equal(g.usuarioValido("@Fulano.Silva"), "fulano.silva");
  assert.equal(g.usuarioValido("https://www.instagram.com/fulano_1/?hl=pt-br"), "fulano_1");
  assert.equal(g.usuarioValido("https://www.instagram.com/p/ABC123/"), null);
  assert.equal(g.usuarioValido("nome com espaço"), null);
  assert.equal(g.usuarioValido("a".repeat(31)), null);
  assert.equal(g.usuarioValido(42), null);
});

test("normalizarTexto e limparCitacao: emoji, aspas curvas e espaços não mudam palavra", () => {
  assert.equal(g.limparCitacao("  “Quero   muito” 🍔 "), "quero muito");
  assert.equal(g.normalizarTexto("Já pensando 😅 em\nmelhorar"), "já pensando em melhorar");
  assert.notEqual(g.normalizarTexto("Ja pensando"), g.normalizarTexto("Já pensando"));
});

test("fichaDoPerfil: post fixado antigo não vira o último post; link sem query; e-mail do campo público", () => {
  const f = g.fichaDoPerfil({
    username: "Loja.X", fullName: "Loja X", followersCount: 10, isBusinessAccount: true, publicEmail: "oi@lojax-ficticia.com.br",
    externalUrl: "https://lojax.example/", externalUrls: [{ url: "https://lojax.example/" }, { url: "javascript:alert(1)" }, { url: "https://wa.me/1" }],
    latestPosts: [
      { caption: "fixado", timestamp: "2020-01-01T12:00:00Z", url: "https://www.instagram.com/p/OLD/" },
      { caption: "novo", timestamp: "2026-11-30T12:00:00Z", url: "https://instagram.com/reels/NEW_1/?igsh=abc" },
      { caption: "sem url", timestamp: "2026-11-29T12:00:00Z", shortCode: "SC9" },
    ],
  });
  assert.equal(f.usuario, "loja.x");
  assert.equal(f.ultimo_post, "2026-11-30");
  assert.deepEqual(f.posts.map((p) => p.link), ["https://www.instagram.com/reel/NEW_1/", "https://www.instagram.com/p/SC9/", "https://www.instagram.com/p/OLD/"]);
  assert.deepEqual(f.sites, ["https://lojax.example/", "https://wa.me/1"]);
  assert.equal(f.email_publico, "oi@lojax-ficticia.com.br");
  assert.equal(g.fichaDoPerfil({ error: "not_found", username: "x" }), null);
});

test("motivoPeneira: primeiro motivo que vale; sem número ou sem data, fica", () => {
  const base = { privado: false, seguidores: 1000, publicacoes: 10, ultimo_post: "2026-12-01", comercial: true };
  const r = { min: 100, max: 50000, dias: 60, soComercial: true };
  assert.equal(g.motivoPeneira(base, r, "2026-12-09"), null);
  assert.equal(g.motivoPeneira({ ...base, privado: true, seguidores: 1 }, r, "2026-12-09"), "privado");
  assert.equal(g.motivoPeneira({ ...base, seguidores: 99 }, r, "2026-12-09"), "menos de 100 seguidores");
  assert.equal(g.motivoPeneira({ ...base, seguidores: null }, r, "2026-12-09"), null);
  assert.equal(g.motivoPeneira({ ...base, ultimo_post: "2026-10-09" }, r, "2026-12-09"), "parado há mais de 60 dias");
  assert.equal(g.motivoPeneira({ ...base, ultimo_post: "2026-10-10" }, r, "2026-12-09"), null);
  assert.equal(g.motivoPeneira({ ...base, ultimo_post: null }, r, "2026-12-09"), null);
  assert.equal(g.motivoPeneira({ ...base, comercial: false }, r, "2026-12-09"), "não comercial");
});

test("conferirLead: citação literal entra, abreviada sai, aspas em volta somem, erro de formato barra", () => {
  const ficha = g.fichaDoPerfil({ username: "loja", fullName: "Loja", followersCount: 5, biography: "Pedidos só pelo direct, a fila é enorme 😩",
    latestPosts: [{ caption: "Queremos um site novo este ano", timestamp: "2026-12-01T10:00:00Z", url: "https://www.instagram.com/p/P1/" }] });
  const fichas = new Map([["loja", ficha]]);
  const r = g.conferirLead({ usuario: "@Loja", nota: 8, motivo: "m", resumo: "r", sinais: [
    { tipo: "dor", texto: "t", citacao: "“Pedidos só pelo direct, a fila é enorme”", fonte: "legenda https://www.instagram.com/p/P1/" },
    { tipo: "desejo", texto: "t", citacao: "Queremos ... este ano", fonte: "legenda https://www.instagram.com/p/P1/" },
    { tipo: "desejo", texto: "t", citacao: "queremos um site novo", fonte: "bio" },
    { tipo: "outro", texto: "t", citacao: "Queremos um site novo" },
  ] }, fichas);
  assert.equal(r.erros, undefined);
  assert.deepEqual(r.lead.sinais.map((s) => [s.citacao, s.fonte]), [["Pedidos só pelo direct, a fila é enorme", "bio"], ["queremos um site novo", "legenda https://www.instagram.com/p/P1/"]]);
  assert.equal(r.lead.sinais_recusados.length, 2);
  assert.equal(r.lead.nome, "Loja");
  assert.deepEqual(g.conferirLead({ usuario: "loja", nota: 12, motivo: "", resumo: "r" }, fichas).erros, ["a nota precisa ser um número de 0 a 10", "falta o motivo (uma frase)"]);
});

test("paginaFila: o script da página é JavaScript válido e o nonce muda a cada geração", () => {
  const lead = { usuario: "x", nome: "<b>X</b>", link: "https://www.instagram.com/x/", seguidores: 10, nota: 7, motivo: "m", resumo: "r", sinais: [],
    email: "", email_fonte: "", dm: "oi\nlinha 2", email_assunto: "", email_corpo: "" };
  const a = g.paginaFila([lead], { titulo: "t", gerado: "hoje" }), b = g.paginaFila([lead], { titulo: "t", gerado: "hoje" });
  const js = /<script nonce="[^"]+">([\s\S]*)<\/script>/.exec(a)[1];
  assert.doesNotThrow(() => new Function(js)); // só compila; não roda
  const nonce = (h) => /script-src 'nonce-([^']+)'/.exec(h)[1];
  assert.notEqual(nonce(a), nonce(b));
  assert.ok(!a.includes("<b>X</b>") && a.includes("&#60;b&#62;X&#60;/b&#62;"));
});

test("comTrava: dois comandos no mesmo arquivo não se sobrepõem e a trava some", async () => {
  const arq = join(BASE, "trava", "x.json");
  let dentro = 0, maximo = 0;
  const tarefa = () => g.comTrava(arq, async () => {
    dentro++;
    maximo = Math.max(maximo, dentro);
    await new Promise((r) => setTimeout(r, 60));
    dentro--;
  });
  await Promise.all([tarefa(), tarefa(), tarefa()]);
  assert.equal(maximo, 1);
  assert.equal(existsSync(`${arq}.trava`), false);
});

describe("abrirPagina com servidores locais", () => {
  let sA, sB, pA, pB, conexoesB = 0, pulou = null;
  const so127_0_0_2 = (ip) => ip === "127.0.0.2";
  before(async () => {
    const rotas = {
      "/redir-ip": (res) => { res.writeHead(302, { location: `http://127.0.0.1:${pB}/` }); res.end(); },
      "/redir-host": (res) => { res.writeHead(302, { location: `http://localhost:${pB}/` }); res.end(); },
      "/redir-ok": (res) => { res.writeHead(301, { location: "/ok" }); res.end(); },
      "/redir-externo": (res) => { res.writeHead(302, { location: "http://outro.example/" }); res.end(); },
      "/loop": (res) => { res.writeHead(302, { location: "/loop" }); res.end(); },
      "/ok": (res) => { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end("<p>ok</p>"); },
      "/sem-email": (res) => { res.writeHead(200, { "content-type": "text/html" }); res.end('<a href="/contato">Contato</a>'); },
      "/contato": (res) => { res.writeHead(200, { "content-type": "text/html" }); res.end("<p>Escreva para contato@loja-ficticia.com.br</p>"); },
      "/pdf": (res) => { res.writeHead(200, { "content-type": "application/pdf" }); res.end("%PDF"); },
      "/grande": (res) => { res.writeHead(200, { "content-type": "text/html" }); res.end(`<p>${"x".repeat(2 * 1024 * 1024)}</p>`); },
      "/gzip": (res) => { res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" }); res.end(gzipSync("<p>comprimido</p>")); },
      "/lento": () => {},
    };
    sA = createServer((req, res) => (rotas[req.url] ?? ((r) => { r.writeHead(404); r.end(); }))(res));
    sB = createServer((_req, res) => res.end("<p>vazou@interno-ficticio.com.br</p>"));
    sB.on("connection", () => conexoesB++);
    try {
      await new Promise((ok, falha) => { sA.once("error", falha); sA.listen(0, "127.0.0.2", ok); });
    } catch (e) {
      pulou = `não deu para ouvir em 127.0.0.2 (${e.code})`;
      return;
    }
    await new Promise((ok) => sB.listen(0, "127.0.0.1", ok));
    pA = sA.address().port;
    pB = sB.address().port;
  });
  after(() => { sA?.closeAllConnections(); sB?.closeAllConnections(); sA?.close(); sB?.close(); });
  const url = (caminho) => `http://127.0.0.2:${pA}${caminho}`;

  test("redirecionamento para IP interno é recusado e o destino não recebe conexão", async (t) => {
    if (pulou) return t.skip(pulou);
    await assert.rejects(g.abrirPagina(url("/redir-ip"), { permitir: so127_0_0_2 }), (e) => e.recusado === true && /127\.0\.0\.1 é endereço interno/.test(e.message));
    await assert.rejects(g.abrirPagina(url("/redir-host"), { permitir: so127_0_0_2 }), (e) => e.recusado === true && /localhost aponta para/.test(e.message));
    assert.equal(conexoesB, 0);
  });
  test("sem o permitir do teste, o próprio 127.0.0.2 é recusado", async (t) => {
    if (pulou) return t.skip(pulou);
    await assert.rejects(g.abrirPagina(url("/ok")), (e) => e.recusado === true);
  });
  test("redirecionamento normal, laço, fora do domínio, tipo errado, tamanho, tempo e gzip", async (t) => {
    if (pulou) return t.skip(pulou);
    const op = { permitir: so127_0_0_2 };
    assert.equal((await g.abrirPagina(url("/redir-ok"), op)).url, url("/ok"));
    await assert.rejects(g.abrirPagina(url("/loop"), op), /redirecionamentos demais/);
    await assert.rejects(g.abrirPagina(url("/redir-externo"), { ...op, mesmoHost: "127.0.0.2" }), /fora do domínio/);
    await assert.rejects(g.abrirPagina(url("/pdf"), op), /não é página HTML \(application\/pdf\)/);
    const grande = await g.abrirPagina(url("/grande"), op);
    assert.equal(grande.cortada, true);
    assert.ok(Buffer.byteLength(grande.html) <= 600 * 1024);
    const t0 = Date.now();
    await assert.rejects(g.abrirPagina(url("/lento"), { ...op, prazoMs: 700 }), /tempo esgotado/);
    assert.ok(Date.now() - t0 < 3000);
    assert.match((await g.abrirPagina(url("/gzip"), op)).html, /comprimido/);
  });
  test("buscarEmail acha o e-mail na página de contato do mesmo site e diz a fonte", async (t) => {
    if (pulou) return t.skip(pulou);
    // o site de teste é um IP, sem domínio: o e-mail vale porque o domínio dele é o nome do perfil (regra contra o e-mail
    // da agência que fez o site)
    const ficha = { usuario: "loja_ficticia", bio: "", posts: [], sites: [url("/sem-email")] };
    assert.deepEqual(await g.buscarEmail(ficha, { permitir: so127_0_0_2 }), { email: "contato@loja-ficticia.com.br", fonte: `site ${url("/contato")}` });
  });
});

describe("coleta com a Apify simulada (fetch falso; nada sai da máquina)", () => {
  const TOKEN_FALSO = "tokenfalsodeteste123";
  const pasta = join(BASE, "dados-mock");
  const fetchOriginal = globalThis.fetch;
  let chamadas = [], roteiro = () => { throw new Error("sem roteiro"); };
  const resp = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
  const entrada = join(pasta, "entrada.json"), novos = join(pasta, "novos.json"), saida = join(pasta, "itens.json");
  const gastos = () => lerJ(join(pasta, "gastos.json"));
  const execucao = (id) => Object.values(gastos()).flatMap((m) => m.execucoes).find((e) => e.id === id);
  const coletar = (op) => g.COMANDOS.coletar(["coletar", "apify/instagram-profile-scraper", entrada, saida], op);

  before(() => {
    process.env.APIFY_TOKEN = TOKEN_FALSO;
    globalThis.fetch = async (url, init = {}) => {
      chamadas.push({ url: String(url), init });
      return roteiro(String(url), init);
    };
  });
  after(() => {
    globalThis.fetch = fetchOriginal;
    process.exitCode = 0;
  });
  beforeEach(() => {
    rmSync(pasta, { recursive: true, force: true });
    mkdirSync(pasta, { recursive: true });
    process.env.GARIMPO_PASTA = pasta;
    gravarJ(entrada, { includeAboutSection: false });
    gravarJ(novos, ["fulano", "beltrano"]);
    chamadas = [];
    process.exitCode = 0;
  });

  test("caminho feliz: teto e max na URL, lista no campo, espera, páginas de itens e custo real no registro", async () => {
    let consultas = 0;
    roteiro = (url, init) => {
      if (init.method === "POST" && url.includes("/actors/apify~instagram-profile-scraper/runs?")) return resp(201, { data: { id: "RUNAAA1", status: "READY", defaultDatasetId: "DSAAA1" } });
      if (url.includes("/actor-runs/RUNAAA1?waitForFinish=")) return resp(200, { data: { id: "RUNAAA1", status: ++consultas === 1 ? "RUNNING" : "SUCCEEDED", defaultDatasetId: "DSAAA1", usageTotalUsd: 0.0123 } });
      if (url.includes("/datasets/DSAAA1/items?")) {
        const offset = Number(new URL(url).searchParams.get("offset"));
        return resp(200, offset === 0 ? Array.from({ length: 1000 }, (_, i) => ({ username: `p${i}` })) : [{ username: "ultimo" }]);
      }
      return resp(404, { error: { message: `rota inesperada: ${url}` } });
    };
    await capturar(() => coletar({ "teto-usd": "0.5", "max-itens": "100", "espera-max": "30", lista: `usernames=${novos}` }));
    const posts = chamadas.filter((c) => c.init.method === "POST");
    assert.equal(posts.length, 1);
    const u = new URL(posts[0].url);
    assert.equal(u.pathname, "/v2/actors/apify~instagram-profile-scraper/runs");
    assert.equal(u.searchParams.get("maxTotalChargeUsd"), "0.5");
    assert.equal(u.searchParams.get("maxItems"), "100");
    assert.equal(posts[0].init.headers.Authorization, `Bearer ${TOKEN_FALSO}`);
    assert.deepEqual(JSON.parse(posts[0].init.body), { includeAboutSection: false, usernames: ["fulano", "beltrano"] });
    assert.equal(lerJ(saida).length, 1001);
    const e = execucao("RUNAAA1");
    assert.deepEqual([e.estado, e.custo, e.estimado, e.itens, e.ator], ["concluida", 0.0123, false, 1001, "apify/instagram-profile-scraper"]);
    assert.equal(process.exitCode, 0);
    const daRodada = await capturar(() => g.COMANDOS.gastos(["gastos"], { rodada: pasta }));
    assert.match(daRodada, /rodada dados-mock: US\$ 0\.01 · coletas: 1/); // usd(): 2 casas a partir de 1 centavo
    const outra = await capturar(() => g.COMANDOS.gastos(["gastos"], { rodada: join(BASE, "outra-rodada") }));
    assert.match(outra, /rodada outra-rodada: US\$ 0\.00 · coletas: 0/);
  });

  test("teto do mês: recusa antes de qualquer pedido à Apify", async () => {
    gravarJ(join(pasta, "gastos.json"), { [hojeLocal().slice(0, 7)]: { total: 4.8, execucoes: [{ id: "OLD1", ator: "x/y", custo: 4.8, estado: "concluida", data: hojeLocal() }] } });
    await assert.rejects(coletar({ "teto-usd": "0.5" }), /recusado antes de rodar/);
    assert.equal(chamadas.length, 0);
  });

  test("registro de gastos ilegível: não coleta (não dá para saber o gasto do mês)", async () => {
    writeFileSync(join(pasta, "gastos.json"), "{ quebrado");
    await assert.rejects(coletar({ "teto-usd": "0.5" }), /não é um JSON válido/);
    assert.equal(chamadas.length, 0);
  });

  test("resposta duvidosa na partida: não repete o POST, acha a execução que começou e registra pelo teto", async () => {
    roteiro = (url, init) => {
      if (init.method === "POST") throw new TypeError("fetch failed");
      if (url.endsWith("/actors/apify~instagram-profile-scraper")) return resp(200, { data: { id: "ACT1" } });
      if (url.includes("/actor-runs?")) {
        assert.ok(new URL(url).searchParams.get("startedAfter"));
        return resp(200, { data: { items: [
          { id: "RUN9", actId: "ACT1", status: "RUNNING", meta: { origin: "API" } },
          { id: "RUN8", actId: "OUTRO", status: "RUNNING", meta: { origin: "API" } },
          { id: "RUN7", actId: "ACT1", status: "RUNNING", meta: { origin: "WEB" } },
        ] } });
      }
      return resp(404, { error: { message: `rota inesperada: ${url}` } });
    };
    await assert.rejects(capturar(() => coletar({ "teto-usd": "0.5" })), /esta execução começou: RUN9/);
    assert.equal(chamadas.filter((c) => c.init.method === "POST").length, 1);
    const e = execucao("RUN9");
    assert.deepEqual([e.estado, e.custo], ["pendente", 0.5]);
    assert.equal(execucao("RUN8"), undefined);
    assert.equal(execucao("RUN7"), undefined);
  });

  test("resposta duvidosa e nenhuma execução nova: avisa que pode repetir e não registra nada", async () => {
    roteiro = (url, init) => {
      if (init.method === "POST") return new Response("Bad Gateway", { status: 502 });
      if (url.endsWith("/actors/apify~instagram-profile-scraper")) return resp(200, { data: { id: "ACT1" } });
      if (url.includes("/actor-runs?")) return resp(200, { data: { items: [] } });
      return resp(404, {});
    };
    await assert.rejects(capturar(() => coletar({ "teto-usd": "0.5" })), /nenhuma execução nova apareceu na conta: pode repetir/);
    assert.equal(chamadas.filter((c) => c.init.method === "POST").length, 1);
    assert.equal(existsSync(join(pasta, "gastos.json")) ? Object.values(gastos()).flatMap((m) => m.execucoes).length : 0, 0);
  });

  test("espera estourada: pendente pelo teto, código 2; depois gastos --atualizar e baixar acertam tudo", async () => {
    let terminou = false;
    roteiro = (url, init) => {
      if (init.method === "POST") return resp(201, { data: { id: "RUNBBB1", status: "READY", defaultDatasetId: "DSB" } });
      if (url.includes("/actor-runs/RUNBBB1")) return resp(200, { data: { id: "RUNBBB1", status: terminou ? "SUCCEEDED" : "RUNNING", defaultDatasetId: "DSB", usageTotalUsd: terminou ? 0.21 : null } });
      if (url.includes("/datasets/DSB/items?")) return resp(200, [{ username: "a" }]);
      return resp(404, {});
    };
    const saidaTexto = await capturar(() => coletar({ "teto-usd": "0.4", "espera-max": "1" }));
    assert.equal(process.exitCode, 2);
    assert.match(saidaTexto, /baixar RUNBBB1/);
    assert.deepEqual([execucao("RUNBBB1").estado, execucao("RUNBBB1").custo], ["pendente", 0.4]);
    assert.equal(existsSync(saida), false);
    process.exitCode = 0;
    terminou = true;
    await capturar(() => g.COMANDOS.gastos(["gastos"], { atualizar: true }));
    assert.deepEqual([execucao("RUNBBB1").estado, execucao("RUNBBB1").custo, execucao("RUNBBB1").estimado], ["concluida", 0.21, false]);
    await capturar(() => g.COMANDOS.baixar(["baixar", "RUNBBB1", saida], { "espera-max": "5" }));
    assert.deepEqual(lerJ(saida), [{ username: "a" }]);
    assert.equal(execucao("RUNBBB1").itens, 1);
  });

  test("recusa da Apify (402): erro claro, sem registro e sem o token na mensagem", async () => {
    roteiro = (url, init) => (init.method === "POST"
      ? resp(402, { error: { type: "not-enough-usage", message: `Saldo insuficiente para ${TOKEN_FALSO}` } })
      : resp(404, {}));
    await assert.rejects(capturar(() => coletar({ "teto-usd": "0.5" })), (e) => /a Apify recusou a coleta \(erro 402\)/.test(e.message) && !e.message.includes(TOKEN_FALSO) && e.message.includes("***"));
    assert.equal(existsSync(join(pasta, "gastos.json")) ? Object.values(gastos()).flatMap((m) => m.execucoes).length : 0, 0);
  });

  test("conta: mostra usuário e plano, nunca a senha do proxy nem o e-mail; token recusado vira explicação", async () => {
    roteiro = (url) => {
      if (url.endsWith("/users/me")) return resp(200, { data: { username: "pessoa_teste", email: "pessoa@exemplo-ficticio.com.br", plan: { id: "FREE", tier: "FREE", monthlyUsageCreditsUsd: 5 }, proxy: { password: "SENHA-PROXY-SECRETA" } } });
      if (url.endsWith("/users/me/limits")) return resp(200, { data: { monthlyUsageCycle: { startAt: "2026-12-01T00:00:00Z", endAt: "2026-12-31T23:59:59Z" }, limits: { maxMonthlyUsageUsd: 5 }, current: { monthlyUsageUsd: 0.42 } } });
      return resp(404, {});
    };
    const texto = await capturar(() => g.COMANDOS.conta(["conta"], {}));
    assert.match(texto, /usuário pessoa_teste · plano FREE/);
    assert.match(texto, /US\$ 0\.42 de US\$ 5\.00/);
    assert.ok(!texto.includes("SENHA-PROXY-SECRETA") && !texto.includes("pessoa@exemplo"));
    roteiro = () => resp(401, { error: { message: `token inválido: ${TOKEN_FALSO}` } });
    await assert.rejects(g.COMANDOS.conta(["conta"], {}), (e) => /não aceitou o token \(erro 401\)/.test(e.message) && !e.message.includes(TOKEN_FALSO));
  });

  test("ator: preço do nível do plano, teto mínimo e campos de entrada", async () => {
    roteiro = (url) => {
      if (url.endsWith("/actors/apify~instagram-hashtag-scraper")) {
        return resp(200, { data: { name: "instagram-hashtag-scraper", username: "apify", title: "Instagram Hashtag Scraper", pricingInfos: [
          { pricingModel: "PRICE_PER_DATASET_ITEM", startedAt: "2023-01-01T00:00:00Z", pricePerUnitUsd: 0.0023, unitName: "result" },
          { pricingModel: "PAY_PER_EVENT", startedAt: "2025-01-01T00:00:00Z", minimalMaxTotalChargeUsd: 0.5, pricingPerEvent: { actorChargeEvents: {
            "result-item": { eventTitle: "Resultado", eventTieredPricingUsd: { FREE: { tieredEventPriceUsd: 0.0026 }, BRONZE: { tieredEventPriceUsd: 0.0023 } }, isPrimaryEvent: true },
            "actor-start": { eventTitle: "Início", eventPriceUsd: 0.005, isOneTimeEvent: true },
          } } },
        ] } });
      }
      if (url.endsWith("/builds/default")) {
        return resp(200, { data: { actorDefinition: { input: { required: ["hashtags"], properties: {
          hashtags: { type: "array", title: "Hashtags", description: "<b>Hashtags</b> para buscar", prefill: ["casamento"] },
          resultsLimit: { type: "integer", title: "Limite", minimum: 1, default: 20 },
        } } } } });
      }
      if (url.endsWith("/users/me")) return resp(200, { data: { username: "p", plan: { tier: "FREE" } } });
      return resp(404, {});
    };
    const texto = await capturar(() => g.COMANDOS.ator(["ator", "apify/instagram-hashtag-scraper"], {}));
    assert.match(texto, /Resultado \[result-item\]: US\$ 0\.0026 cada \(US\$ 2\.60 por 1\.000\) \(principal\)/);
    assert.match(texto, /Início \[actor-start\]: US\$ 0\.0050 cada .*uma vez por execução/);
    assert.match(texto, /teto mínimo aceito por execução: US\$ 0\.50/);
    assert.match(texto, /\* hashtags \(array\): Hashtags — Hashtags para buscar \[exemplo \["casamento"\]\]/);
    assert.match(texto, / {2}resultsLimit \(integer, mín 1\): Limite \[padrão 20\]/);
  });

  test("contatos: nomes como __proto__ e constructor são só chaves comuns", async () => {
    await capturar(() => g.COMANDOS.contatos(["contatos", "marcar", "__proto__", "constructor"], { canal: "dm" }));
    const c = lerJ(join(pasta, "contatos.json"));
    assert.ok(Object.hasOwn(c.usuarios, "__proto__") && Object.hasOwn(c.usuarios, "constructor"));
    gravarJ(join(pasta, "nomes.json"), ["constructor", "__proto__", "tostring", "valueof"]);
    await capturar(() => g.COMANDOS.contatos(["contatos", "checar", join(pasta, "nomes.json"), join(pasta, "novos2.json")], {}));
    assert.deepEqual(lerJ(join(pasta, "novos2.json")), ["tostring", "valueof"]);
  });
});
