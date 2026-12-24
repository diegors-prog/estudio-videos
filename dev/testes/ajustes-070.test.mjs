// Testes da 0.7.0: trilha abaixando sob a voz, limpeza dentro da tomada, efeitos sonoros por regra, prova do trecho
// difícil, régua de movimento e verificador de roteiro. Sem navegador; o que precisa de FFmpeg pula se ele não existir.
// Uso: node dev/testes/rodar.mjs.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import vm from "node:vm";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SKILLS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "plugins", "videos", "skills");
const VF = join(SKILLS, "video-falado");
const importar = (...p) => import(pathToFileURL(join(...p)).href);
const TP = await importar(VF, "scripts", "lib", "tempos.mjs");

// nível da faixa no segundo t, como a HyperFrames lê os pontos (linear entre eles)
function nivelEm(auto, t) {
  const p = JSON.parse(auto).lanes[0].points;
  if (t <= p[0].t) return p[0].v;
  for (let i = 1; i < p.length; i++) if (t <= p[i].t) return p[i - 1].v + ((p[i].v - p[i - 1].v) * (t - p[i - 1].t)) / (p[i].t - p[i - 1].t || 1);
  return p[p.length - 1].v;
}
const fala = (...pares) => pares.map(([start, end]) => ({ start, end }));

describe("1. trilha abaixando sob a voz", () => {
  test("sem tempos de fala, a automação é a mesma de antes (entrada e saída)", () => {
    const pts = JSON.parse(TP.automacaoTrilha(10, 0.2)).lanes[0].points;
    assert.deepEqual(pts, [{ t: 0, v: 0 }, { t: 1, v: 0.2 }, { t: 7.5, v: 0.2 }, { t: 10, v: 0 }]);
  });

  test("sob a fala fica no nível; na pausa longa sobe ao livre; abaixa antes da palavra voltar", () => {
    const w = fala([1.5, 2], [2.1, 3], [5, 5.6], [5.7, 6.2]);
    const auto = TP.automacaoTrilha(12, 0.2, { falas: w, livre: 0.4 });
    for (const t of [1.5, 2.05, 2.9, 5.0, 5.65, 6.2]) assert.equal(nivelEm(auto, t), 0.2, `fala em ${t}`);
    assert.equal(nivelEm(auto, 4), 0.4, "pausa de 2 s");
    assert.equal(nivelEm(auto, 8), 0.4, "depois da última palavra");
    // ataque: chega ao nível 0,05 s antes da palavra e começa a descer 0,08 s antes disso
    assert.equal(nivelEm(auto, 5 - 0.05 - 0.08), 0.4);
    assert.ok(nivelEm(auto, 5 - 0.09) < 0.4 && nivelEm(auto, 5 - 0.09) > 0.2);
    // soltura: segura 0,1 s depois da fala e sobe em 0,35 s
    assert.equal(nivelEm(auto, 3.1), 0.2);
    assert.ok(nivelEm(auto, 3.3) > 0.2 && nivelEm(auto, 3.3) < 0.4);
    assert.equal(nivelEm(auto, 3.45), 0.4);
    // entrada e saída continuam valendo
    assert.equal(nivelEm(auto, 0), 0);
    assert.equal(nivelEm(auto, 12), 0);
  });

  test("respiro curto (menos de 0,6 s) não mexe na música", () => {
    const auto = TP.automacaoTrilha(8, 0.2, { falas: fala([1.5, 2], [2.5, 3], [3.4, 4]), livre: 0.4 });
    for (let t = 1.5; t <= 4; t += 0.05) assert.equal(nivelEm(auto, t), 0.2, `em ${t.toFixed(2)}`);
  });

  test("sem data-nivel-livre sobe a 1,8 vez o nível; livre igual ao nível desliga; livre fora de 0..1 é erro", () => {
    const auto = TP.automacaoTrilha(10, 0.2, { falas: fala([2, 3]) });
    assert.equal(nivelEm(auto, 6), 0.36);
    assert.equal(TP.automacaoTrilha(10, 0.2, { falas: fala([2, 3]), livre: "0.2" }), TP.automacaoTrilha(10, 0.2));
    assert.throws(() => TP.automacaoTrilha(10, 0.2, { falas: fala([2, 3]), livre: "2" }), /data-nivel-livre/);
  });

  test("fala picada demais: os pontos não passam de 512 (a HyperFrames corta)", () => {
    const w = [];
    for (let i = 0; i < 400; i++) w.push({ start: i * 1.2, end: i * 1.2 + 0.3 });
    const pts = JSON.parse(TP.automacaoTrilha(500, 0.2, { falas: w })).lanes[0].points;
    assert.ok(pts.length <= 512, `${pts.length} pontos`);
    for (let i = 1; i < pts.length; i++) assert.ok(pts[i].t > pts[i - 1].t, "tempos em ordem");
  });

  test("trechosDeFala junta palavras com pausa menor que 0,6 s", () => {
    assert.deepEqual(TP.trechosDeFala(fala([1, 1.4], [1.5, 2], [3, 3.5])), [{ ini: 1, fim: 2 }, { ini: 3, fim: 3.5 }]);
  });
});

const LP = await importar(VF, "scripts", "lib", "limpeza.mjs");
const TM = await importar(VF, "scripts", "lib", "tomadas.mjs");
// palavras reconhecidas a partir de "texto@ini-fim texto@ini-fim ..."
const rec = (s) => TM.prepararReconhecidas(s.split(" ").map((x) => { const [text, t] = x.split("@"); const [a, b] = t.split("-").map(Number); return { text, start: a, end: b }; }));
// envelope sintético: fala (0,2) onde há palavra, silêncio (0,001) no resto, a cada 10 ms
function envDe(ws, dur) {
  const rms = new Float32Array(Math.round(dur / 0.01));
  for (let i = 0; i < rms.length; i++) { const t = (i + 0.5) * 0.01; rms[i] = ws.some((w) => t >= w.start && t <= w.end) ? 0.2 : 0.001; }
  return { rms, passo: 0.01 };
}

describe("2. limpeza dentro da tomada e fala livre", () => {
  test("silêncio medido no áudio: pausa de 1 s vira corte que deixa 0,1 s de cada lado", () => {
    const ws = rec("a@0.5-0.8 gente@0.85-1.2 usa@2.2-2.5 isso@2.55-3");
    const p = LP.propor(ws, { ini: 0.4, fim: 3.2, env: envDe(ws, 4) });
    assert.equal(p.length, 1);
    assert.equal(p[0].motivo, "silêncio");
    assert.ok(Math.abs(p[0].ini - 1.3) < 0.02 && Math.abs(p[0].fim - 2.1) < 0.02, JSON.stringify(p[0]));
    assert.equal(p[0].aplicar, true);
  });

  test("pausa curta (0,3 s) fica; sem envelope, o vão entre as palavras decide", () => {
    const ws = rec("a@0.5-0.8 gente@1.1-1.4");
    assert.equal(LP.propor(ws, { ini: 0.4, fim: 1.6, env: envDe(ws, 2) }).length, 0);
    const p = LP.propor(rec("a@0.5-0.8 gente@1.8-2.1"), { ini: 0.4, fim: 2.3 });
    assert.equal(p.length, 1);
    assert.equal(p[0].motivo, "silêncio");
  });

  test("muleta de hesitação sai marcada; 'né' e 'tipo' só como sugestão; 'há' não é 'hã'", () => {
    const ws = rec("então@0.5-0.8 ééé@0.9-1.3 o@1.4-1.5 agente@1.55-2 há@2.05-2.2 tipo,@2.3-2.6 responde@2.8-3.3 né@3.35-3.5");
    const p = LP.propor(ws, { ini: 0.4, fim: 3.7, idioma: "pt" });
    const m = (t) => p.find((x) => x.ouvido.includes(t));
    assert.equal(m("ééé").motivo, "muleta");
    assert.equal(m("ééé").aplicar, true);
    assert.equal(m("tipo").aplicar, false);
    assert.equal(m("né").aplicar, false);
    assert.equal(m("há"), undefined);
    // o corte não come as palavras vizinhas
    assert.ok(m("ééé").ini >= 0.8 && m("ééé").fim <= 1.4);
  });

  test("palavra que o roteiro tem não é cortada como muleta", () => {
    const ws = rec("isso@0.5-0.8 é@0.85-0.95 tipo@1.2-1.5 assim@1.8-2.1");
    const p = LP.propor(ws, { ini: 0.4, fim: 2.3, roteiro: ["isso", "e", "tipo", "assim"] });
    assert.equal(p.filter((x) => x.motivo.startsWith("muleta")).length, 0);
  });

  test("espanhol: 'eh' sai marcado, 'o sea' e 'este' (com pausa) são sugestão", () => {
    const ws = rec("bueno@0.5-0.8 eh@1-1.2 o@1.3-1.4 sea@1.42-1.6 el@1.65-1.75 agente@1.8-2.2");
    const p = LP.propor(ws, { ini: 0.4, fim: 2.4, idioma: "es-AR" });
    assert.equal(p.find((x) => x.ouvido === "eh").aplicar, true);
    assert.equal(p.find((x) => x.ouvido === "o sea").aplicar, false);
  });

  test("palavra repetida: sai a primeira; dobra de propósito ('não não') é só sugestão", () => {
    const p = LP.propor(rec("o@0.5-0.6 o@0.9-1 sistema@1.05-1.6"), { ini: 0.4, fim: 1.8 });
    assert.equal(p.length, 1);
    assert.equal(p[0].motivo, "repetida");
    assert.ok(p[0].ini <= 0.5 && p[0].fim > 0.6 && p[0].fim <= 0.9, JSON.stringify(p[0]));
    const q = LP.propor(rec("não@0.5-0.7 não@0.75-0.95 faz@1-1.3"), { ini: 0.4, fim: 1.5 });
    assert.equal(q[0].aplicar, false);
  });

  test("frase recomeçada: sai a primeira tentativa (com a muleta do meio), fica a última", () => {
    const ws = rec("a@0.5-0.6 gente@0.65-0.9 usa@0.95-1.2 o@1.25-1.3 ãh@1.6-1.9 a@2.2-2.3 gente@2.35-2.6 usa@2.65-2.9 o@2.95-3 n8n@3.05-3.6");
    const p = LP.propor(ws, { ini: 0.4, fim: 3.8, env: envDe(ws, 4) });
    const r = p.find((x) => x.motivo.includes("recomeço"));
    assert.ok(r, JSON.stringify(p));
    assert.ok(r.ini <= 0.5 && r.fim >= 2.0 && r.fim <= 2.2, JSON.stringify(r));
    // "o agente lê o pedido e o agente responde" não é recomeço
    const q = LP.propor(rec("o@0.5-0.6 agente@0.65-1 lê@1.05-1.3 o@1.35-1.4 pedido@1.45-1.9 e@1.95-2 o@2.05-2.1 agente@2.15-2.5 responde@2.55-3"), { ini: 0.4, fim: 3.2 });
    assert.equal(q.filter((x) => x.motivo.includes("recomeço")).length, 0);
  });

  test("borda do corte cai no ponto mais quieto do áudio", () => {
    const ws = rec("vou@0.5-0.8 hum@0.86-1.1 mostrar@1.16-1.6");
    const env = envDe(ws, 2);
    env.rms[Math.round(0.83 / 0.01)] = 0.0001; // o ponto mais quieto entre "vou" e "hum"
    const p = LP.propor(ws, { ini: 0.4, fim: 1.8, env });
    assert.ok(Math.abs(p[0].ini - 0.835) < 0.011, JSON.stringify(p[0]));
  });

  test("pedaços: só cortes aprovados, em quadros inteiros; a montagem emenda e leva as palavras junto", () => {
    const peds = LP.pedacos(1, 4, [{ ini: 2, fim: 2.5, aplicar: true }, { ini: 3, fim: 3.2, aplicar: false }]);
    assert.deepEqual(peds, [[1, 2], [2.5, 4]]);
    for (const [a, b] of peds) assert.ok(Math.abs((b - a) * 30 - Math.round((b - a) * 30)) < 1e-6);
    const frases = [{ n: 1, texto: "um dois três", escolhida: 1, tomadas: [{ gravacao: 1, ini: 1, fim: 4, pedacos: peds, palavras: [[1.2, 1.6], [2.6, 3], [3.3, 3.8]] }] }];
    const m = TM.montagem(frases, ["um dois três"]);
    assert.equal(m.trechos.length, 2);
    assert.equal(m.total, 2.5);
    assert.deepEqual(m.palavras.map((w) => [w.start, w.end]), [[0.2, 0.6], [1.1, 1.5], [1.8, 2.3]]);
  });

  test("palavras do roteiro ficam com a tentativa que vai ao ar", () => {
    const ws = rec("a@0.5-0.6 gente@0.65-0.9 a@2.2-2.3 gente@2.35-2.6 usa@2.65-2.9");
    const t = LP.palavrasNaLimpa("a gente usa", ws, [[0.4, 0.45], [2.1, 3]]);
    assert.equal(t[0][0], 2.2);
    assert.equal(t[2][1], 2.9);
  });

  test("fala livre: frases fecham em pausa longa e ponto; frase comprida quebra na vírgula", () => {
    const ws = rec("Oi.@0.5-0.8 hoje@1-1.2 eu@1.25-1.3 mostro@1.35-1.7 isso@2.6-2.9 aqui@2.95-3.3");
    assert.deepEqual(LP.agruparFrases(ws), [{ j0: 0, j1: 0 }, { j0: 1, j1: 3 }, { j0: 4, j1: 5 }]);
    const longas = rec(Array.from({ length: 30 }, (_, i) => `p${i}${i === 11 ? "," : ""}@${i * 0.3}-${i * 0.3 + 0.25}`).join(" "));
    assert.equal(LP.agruparFrases(longas)[0].j1, 11);
  });
});

const RS = await importar(SKILLS, "video-de-texto", "scripts", "lib", "regras-som.mjs");

describe("3. efeitos sonoros por regra", () => {
  const pedidos = [1, 3, 5, 7, 9, 11].map((t) => ({ t, mov: "entra", forca: 2 }));

  test("movimento x força escolhe a família; mesma semente, mesmo sorteio; semente outra pode mudar", () => {
    assert.equal(RS.familiaDe("entra", 1).familia, "toque");
    assert.equal(RS.familiaDe("entra", 3).familia, "impacto");
    assert.equal(RS.familiaDe("desliza", 5).forca, 3);
    assert.throws(() => RS.familiaDe("explode"), /não existe/);
    const a = RS.resolver(pedidos, { semente: "video-x" }).lista.map((e) => e.som);
    assert.deepEqual(RS.resolver(pedidos, { semente: "video-x" }).lista.map((e) => e.som), a);
    const outras = ["a", "b", "c", "d", "e"].map((s) => RS.resolver(pedidos, { semente: s }).lista.map((e) => e.som).join());
    assert.ok(new Set(outras).size > 1, "sementes diferentes, sorteios diferentes");
  });

  test("não repete o mesmo arquivo seguido na família; volume varia até 1 dB", () => {
    const { lista } = RS.resolver(pedidos, { semente: 3 });
    for (let i = 1; i < lista.length; i++) assert.notEqual(lista[i].som, lista[i - 1].som);
    const base = RS.FAMILIAS.pop.vol;
    for (const e of lista) assert.ok(e.vol >= base * 10 ** (-1 / 20) - 1e-3 && e.vol <= base * 10 ** (1 / 20) + 1e-3, String(e.vol));
    assert.ok(new Set(lista.map((e) => e.vol)).size > 1);
  });

  test("som escolhido à mão passa direto; família sem arquivo instalado é calada com motivo", () => {
    const { lista, calados } = RS.resolver([{ t: 1, som: "pop", vol: 0.3 }, { t: 4, mov: "prepara" }], { disponiveis: new Set(["pop"]) });
    assert.deepEqual(lista, [{ t: 1, som: "pop", vol: 0.3 }]);
    assert.match(calados[0], /subida/);
  });

  test("densidade: colado no anterior cala o mais fraco; no máximo 3 em 2 s; pesado só a cada 3 s", () => {
    const { lista, calados } = RS.resolver(
      [{ t: 1, mov: "entra", forca: 1 }, { t: 1.1, mov: "entra", forca: 2 }, { t: 2, mov: "clique" }, { t: 2.4, mov: "clique" }, { t: 2.8, mov: "clique" }, { t: 5, mov: "revela", forca: 3 }, { t: 6, mov: "revela", forca: 3 }],
      { semente: 1 },
    );
    assert.deepEqual(lista.map((e) => e.t), [1.1, 2, 2.4, 5]);
    assert.equal(calados.length, 3);
  });

  test("golpe do arquivo: a primeira janela que chega a 90% do pico", () => {
    const rms = new Float32Array(100);
    for (let i = 0; i < 100; i++) rms[i] = i < 60 ? i / 60 : (100 - i) / 40;
    const g = RS.golpeDoEnvelope(rms, 0.005);
    assert.ok(g >= 0.27 && g <= 0.275, String(g));
    assert.equal(RS.golpeDoEnvelope(new Float32Array(10)), 0);
  });

  test("vídeo falado: as batidas das cenas vão por regra; o pulo da palavra grande fica com som fixo", async () => {
    const SN = await importar(VF, "scripts", "lib", "sons.mjs");
    const itens = [{ id: "a", ini: 0, layout: "split", efeitos: [["pop", 1], ["whoosh", 3]] }];
    const { lista } = SN.montarEfeitos({ itens, destaques: [{ frase: 1, ini: 5, fim: 6, pulos: [5.2] }], total: 10 });
    assert.equal(lista.find((e) => e.t === 1).mov, "entra");
    assert.equal(lista.find((e) => e.t === 3).mov, "desliza");
    assert.equal(lista.find((e) => e.t === 5.2).mov, undefined);
  });
});

const PV = await importar(SKILLS, "antes-e-depois", "scripts", "lib", "prova.mjs");
const MV = await importar(SKILLS, "antes-e-depois", "scripts", "lib", "movimento.mjs");

describe("4. prova do trecho difícil", () => {
  const html = [
    '<div id="root" data-composition-id="main" data-start="0" data-duration="30">',
    '<div id="a" data-composition-src="compositions/a.html" data-start="0" data-duration="10"></div>',
    '<div id="b" data-composition-src="compositions/b.html" data-start="9.6" data-duration="8"></div>',
    '<div id="c" data-composition-src="compositions/c.html" data-start="17.6" data-duration="12.4"></div>',
    '<div id="legenda" data-composition-src="compositions/legenda.html" data-start="0" data-duration="30"></div>',
    '<audio id="sfx-01" data-start="9.8"></audio><audio id="sfx-02" data-start="10.4"></audio>',
    "<script>const ROSTO = [{\"t\":0,\"de\":null,\"para\":\"face\"},{\"t\":10.5,\"de\":\"face\",\"para\":\"split\",\"anima\":true}];</script>",
  ].join("\n");

  test("eventos: entrada de cena, transição (cenas que se cruzam), troca do rosto, efeitos; a legenda não conta", () => {
    const ev = PV.eventos(html, { cenas: { "compositions/c.html": "<canvas></canvas>" } });
    assert.ok(ev.some((e) => e.oque === "transição para b" && e.peso === 3));
    assert.ok(ev.some((e) => e.oque === "rosto face -> split"));
    assert.ok(ev.some((e) => e.pesada && e.pesada[0] === 17.6));
    assert.ok(!ev.some((e) => /legenda/.test(e.oque)));
  });

  test("a janela escolhida pega o miolo mais cheio, com folga dos dois lados", () => {
    const ev = PV.eventos(html, {});
    const j = PV.trechoDificil(ev, 30, { dur: 4 });
    assert.ok(j.ini <= 9.6 - PV.FOLGA.antes && j.fim >= 10.5 + PV.FOLGA.depois, JSON.stringify(j));
  });

  test("emendas da fala entram como evento (onde um trecho da gravação encosta no outro)", () => {
    const ev = PV.eventos('<div id="root" data-duration="5"></div>', { trechos: [{ ini: 3, fim: 4.5 }, { ini: 10, fim: 12 }] });
    assert.deepEqual(ev.map((e) => e.t), [1.5]);
  });

  test("quadros da emenda: 1, 2, 6 e 12 de cada lado; fora do clipe ficam de fora", () => {
    const q = PV.quadrosDaEmenda(11, 10, 30, 120);
    assert.deepEqual(q.map((x) => x.q), [18, 24, 28, 29, 30, 31, 35, 41]);
    assert.deepEqual(q.map((x) => x.rotulo), ["-12", "-6", "-2", "-1", "+1", "+2", "+6", "+12"]);
    assert.equal(PV.quadrosDaEmenda(10.1, 10, 30, 120).filter((x) => x.rotulo.startsWith("-")).length, 2);
  });
});

describe("5. régua de movimento", () => {
  test("tela sempre andando: 30 por segundo, nada parado", () => {
    const r = MV.regua(new Array(299).fill(0.05), 30);
    assert.equal(r.mudamPorSeg, 29.9);
    assert.equal(r.paradoTotal, 0);
  });

  test("parada de 2 s conta; parada de 0,3 s só entra na maior parada se for a maior", () => {
    const f = [...new Array(30).fill(0.05), ...new Array(60).fill(0), ...new Array(30).fill(0.05), ...new Array(9).fill(0), ...new Array(30).fill(0.05)];
    const r = MV.regua(f, 30);
    assert.equal(r.paradoTotal, 2);
    assert.equal(r.maiorParada, 2);
  });

  test("tranco: um quadro repetido no meio de um movimento; corte: salto isolado", () => {
    const f = new Array(600).fill(0.05);
    f[100] = 0;
    f[300] = 0;
    const r = MV.regua(f, 30);
    assert.ok(Math.abs(r.trancosPorMin - 2 / (601 / 30 / 60)) < 0.05, String(r.trancosPorMin));
    const g = new Array(600).fill(0.001);
    g[200] = 0.6;
    assert.ok(MV.regua(g, 30).cortesPorMin > 0);
  });

  test("comparação com a faixa dos aprovados", () => {
    const c = MV.comparar({ mudamPorSeg: 5, paradoPct: 8, maiorParada: 9, trancosPorMin: 2, cortesPorMin: 3 }, MV.FAIXAS);
    assert.deepEqual(c.map((x) => x.onde), ["abaixo", "dentro", "acima", "dentro", "dentro"]);
  });
});

const BT = await importar(SKILLS, "antes-e-depois", "scripts", "lib", "batidas.mjs");

describe("6. música em alta pelo app (modo plataforma)", () => {
  // trilha de cliques a 120 BPM, mais alta a partir de 12 s (a virada), em RMS de 10 ms
  const rms = new Float32Array(2000);
  for (let i = 0; i < rms.length; i++) rms[i] = (i % 50 < 5 ? 1 : 0.05) * (i >= 1200 ? 1 : 0.3);

  test("pulso: 120 BPM, batida a cada 0,5 s começando no 0", () => {
    const p = BT.pulso(rms);
    assert.equal(p.bpm, 120);
    assert.equal(p.fase, 0);
  });

  test("virada no segundo 12; encaixe diz onde começar a música no app", () => {
    assert.equal(BT.virada(rms), 12);
    assert.deepEqual(BT.encaixe({ viradaMusica: 12, momentoVideo: 5 }), { inicioNaMusica: 7, sobra: 0 });
    assert.deepEqual(BT.encaixe({ viradaMusica: 3, momentoVideo: 5 }), { inicioNaMusica: 0, sobra: 2 });
  });

  test("silêncio não tem pulso", () => {
    assert.equal(BT.pulso(new Float32Array(2000)), null);
  });

  test("som.md tem o modo plataforma e a regra de que busca não é licença", async () => {
    const { readFileSync } = await import("node:fs");
    const som = readFileSync(join(SKILLS, "video-de-texto", "references", "som.md"), "utf8");
    assert.match(som, /## Música em alta \(modo plataforma\)/);
    assert.match(som, /Busca não é licença/);
  });
});

const SI = await importar(SKILLS, "roteiro", "scripts", "lib", "sinais.mjs");

describe("8. verificador de cara de IA (roteiro)", () => {
  const regras = (txt) => SI.suspeitas(SI.linhasDeFala(txt)).map((s) => s.regra);

  test("cada regra acha o seu caso", () => {
    assert.ok(regras("Isso ajuda — e muito.").includes("travessão"));
    assert.ok(regras("Não é o modelo, é a integração.").includes("gangorra"));
    assert.ok(regras("O agente não foi feito pra isso, mas sim pra vender.").includes("gangorra"));
    assert.ok(regras("Ele é rápido, simples e barato.").includes("trio de efeito"));
    assert.ok(regras("Rápido. Simples. Barato.").includes("trio de efeito"));
    assert.ok(regras("Portanto o cliente espera.").includes("palavra de redação"));
    assert.ok(regras("Ferramentas robustas ajudam.").includes("palavra de redação"));
    assert.ok(regras("O agente lê o pedido do cliente e confere o estoque antes de responder qualquer coisa pra ele no WhatsApp.").includes("frase longa"));
    assert.ok(regras("O agente lê o pedido, confere o estoque, responde o cliente, registra a venda no CRM, avisa o financeiro na hora e ainda manda o recibo por e-mail pro cliente.").includes("tomada longa"));
    assert.ok(regras("Ele marca.\nEle registra.\nEle avisa o financeiro quando o boleto vence.").includes("mesmo começo"));
    assert.ok(regras("O agente marca a consulta.\nE isso muda tudo.").includes("fecho de efeito"));
    assert.ok(regras("O resultado? Clientes perdidos.").includes("pergunta encenada"));
  });

  test("fala natural passa limpa (e 'é' acentuado não confunde a borda da palavra)", () => {
    const txt = "Tá, deixa eu te mostrar uma coisa.\nQuando o pedido chega, o agente olha a agenda e marca.\nSe der erro, ele avisa a recepção por mensagem.\nO código está no GitHub, link aqui embaixo.";
    assert.deepEqual(SI.suspeitas(SI.linhasDeFala(txt)), []);
  });

  test("vírgula e dois-pontos contam como pausa para a respiração; título, tabela e código ficam de fora", () => {
    assert.ok(!regras("No Google ADK, a primeira decisão é essa: um agente só, com várias ferramentas, ou vários agentes.").includes("frase longa"));
    const comVirgulas = regras("Tu fala solto, ele aponta silêncio, hum e frase recomeçada, e só corta o que tu aprovar.");
    assert.ok(!comVirgulas.includes("frase longa") && !comVirgulas.includes("tomada longa"));
    assert.deepEqual(SI.linhasDeFala("# Título — com travessão\n| a | b |\n```\nx — y\n```\nfala").map((l) => l.texto), ["fala"]);
  });

  test("duração é só informação, a 2,5 palavras por segundo", () => {
    assert.deepEqual(SI.duracao([{ n: 1, texto: "um dois três quatro cinco" }]), { palavras: 5, segundos: 2 });
    assert.ok(!SI.suspeitas(SI.linhasDeFala(Array(200).fill("O agente marca a consulta.").join("\n"))).some((s) => /dura|tempo/.test(s.regra)));
  });
});

describe("10. catálogo de texto animado", () => {
  const EV = join(SKILLS, "efeitos-visuais");
  test("referência com 12 entradas numeradas, cada uma com quadros e curva", () => {
    const md = readFileSync(join(EV, "references", "texto-animado.md"), "utf8");
    const linhas = md.split("\n").filter((l) => /^\| \d{2} \|/.test(l));
    assert.equal(linhas.length, 12);
    linhas.forEach((l, i) => {
      const c = l.split("|").map((x) => x.trim());
      assert.equal(c[1], String(i + 1).padStart(2, "0"));
      assert.match(c[3], /\d/, `${c[2]}: quadros`);
      assert.ok(c[4] && c[5] && c[6], `${c[2]}: curva, uso e cuidado`);
    });
  });
  test("mostruário no formato de cena, 12 vagas, sem sorteio nem repetição infinita", () => {
    const src = readFileSync(join(EV, "exemplos", "texto-animado.html"), "utf8");
    assert.match(src, /data-composition-id="CENA"/);
    assert.match(src, /window\.__timelines\["CENA"\]/);
    assert.equal((src.match(/class="CENA-slot"/g) || []).length, 12);
    const codigo = src.replace(/<!--[\s\S]*?-->/g, "").replace(/\/\/.*$/gm, "");
    assert.ok(!/Math\.random|onUpdate|tl\.call|repeat:\s*-1|toLocaleString/.test(codigo));
    assert.ok(TP.efeitosDaCena(src.replace(/CENA(?=[-"'])/g, "x1"), "texto-animado").length > 0);
  });
});

describe("15. escrita para o ouvido (narração)", () => {
  const RT = join(SKILLS, "roteiro");
  test("número por extenso, com o 'e' no lugar certo e o gênero pedido", async () => {
    const N = await importar(RT, "scripts", "lib", "narracao.mjs");
    const casos = { 0: "zero", 21: "vinte e um", 100: "cem", 101: "cento e um", 1000: "mil", 1020: "mil e vinte", 1100: "mil e cem", 1121: "mil cento e vinte e um", 2026: "dois mil e vinte e seis", 2340: "dois mil trezentos e quarenta", 1500000: "um milhão e quinhentos mil", 1200300: "um milhão duzentos mil e trezentos", 2000000: "dois milhões" };
    for (const [n, txt] of Object.entries(casos)) assert.equal(N.porExtenso(Number(n)), txt, n);
    assert.equal(N.porExtenso(2, { fem: true }), "duas");
    assert.equal(N.porExtenso(2200, { fem: true }), "duas mil e duzentas");
    assert.ok(N.eFeminina("pessoas") && N.eFeminina("mensagens") && N.eFeminina("vezes") && !N.eFeminina("dias") && !N.eFeminina("agentes"));
  });
  test("narração: dinheiro, porcentagem, hora e ordinal falados; siglas listadas ou trocadas", async () => {
    const N = await importar(RT, "scripts", "lib", "narracao.mjs");
    const r = N.narracao(["O ADK custa R$ 1.500,50 e 30% usam 2 agentes.", "São 2 pessoas às 14h30 do 1º dia, R$ 0,50 cada, R$ 2 milhões no total."], { formas: N.lerFormas("ADK=a dê cá") });
    assert.equal(r.linhas[0], "O a dê cá custa mil e quinhentos reais e cinquenta centavos e trinta por cento usam dois agentes.");
    assert.equal(r.linhas[1], "São duas pessoas às catorze e trinta do primeiro dia, cinquenta centavos cada, dois milhões de reais no total.");
    assert.deepEqual(r.siglas, []);
    assert.ok(r.generos.some((g) => /2 pessoas: feminino/.test(g)));
    assert.deepEqual(N.narracao(["O CRM e a API, no B2B."]).siglas, ["CRM", "API", "B2B"]);
    assert.equal(N.soletrar("CRM"), "cê-érre-ême");
  });
  test("a fala do arquivo: o JSON conta por frase, o texto por linha, sem título", async () => {
    const SI2 = await importar(RT, "scripts", "lib", "sinais.mjs");
    assert.deepEqual(SI2.lerFala('{"frases":[{"id":"f01","texto":"Um."},{"texto":" "},"Dois."]}', true).map((l) => [l.n, l.texto]), [[1, "Um."], [3, "Dois."]]);
    assert.deepEqual(SI2.lerFala("﻿# Título\nUm.\n\nDois.", false).map((l) => [l.n, l.texto]), [[2, "Um."], [4, "Dois."]]);
  });
  test("narracao.mjs grava ao lado do roteiro, sem mexer nele", () => {
    const d = mkdtempSync(join(tmpdir(), "narr-"));
    try {
      const arq = join(d, "roteiro.json");
      const orig = JSON.stringify({ frases: [{ id: "f01", texto: "São 3 agentes e 1 coordenador." }] });
      writeFileSync(arq, orig);
      const r = spawnSync(process.execPath, [join(RT, "scripts", "narracao.mjs"), arq], { encoding: "utf8" });
      assert.equal(r.status, 0, r.stderr);
      assert.equal(readFileSync(join(d, "roteiro-narracao.txt"), "utf8"), "São três agentes e um coordenador.\n");
      assert.equal(readFileSync(arq, "utf8"), orig);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });
});

describe("11. passagens entre cenas (íris e fenda)", () => {
  const frases = [{ texto: "Primeira frase do vídeo com várias palavras para dar tempo." }, { texto: "Segunda frase que fecha a ideia com calma e sem pressa." }];
  test("timing: íris leva o ponto no ENTRA e no SAI; fenda vai pura; ponto fora da íris dá erro", () => {
    const lt = TP.estimar(frases);
    const itens = TP.itensNoTempo(
      [
        { id: "a", layout: "split", frase: 1 },
        { id: "b", layout: "split", frase: 2, transicao: "iris", ponto: "30% 60%" },
        { id: "c", layout: "split", frase: 2, palavra: "calma", transicao: "fenda" },
      ],
      lt,
    );
    assert.equal(itens[0].tail, 0.5);
    assert.equal(itens[0].sai, "iris 30% 60%");
    assert.equal(itens[1].entra, "iris 30% 60%");
    assert.equal(itens[1].tail, 0.4);
    assert.equal(itens[1].sai, "fenda");
    assert.equal(itens[2].entra, "fenda");
    const sem = TP.itensNoTempo([{ id: "a", layout: "split", frase: 1 }, { id: "b", layout: "split", frase: 2, transicao: "iris" }], lt);
    assert.equal(sem[1].entra, `iris ${TP.PONTO_IRIS}`);
    assert.throws(() => TP.itensNoTempo([{ id: "a", layout: "split", frase: 1 }, { id: "b", layout: "split", frase: 2, transicao: "push", ponto: "1% 1%" }], lt), /ponto/);
    assert.throws(() => TP.itensNoTempo([{ id: "a", layout: "split", frase: 1 }, { id: "b", layout: "split", frase: 2, transicao: "iris", ponto: "meio" }], lt), /ponto/);
    assert.throws(() => TP.itensNoTempo([{ id: "a", layout: "split", frase: 1 }, { id: "b", layout: "split", frase: 2, transicao: "zoom" }], lt), /iris, fenda/);
  });
  test("motion.js: a que entra recorta e a que sai fura, pela mesma variável, até cobrir o canto mais longe", () => {
    const ctx = { window: {}, document: { querySelector: () => ({ offsetWidth: 1080, offsetHeight: 1180 }) } };
    vm.runInNewContext(readFileSync(join(VF, "template", "assets", "motion.js"), "utf8"), ctx);
    const M = ctx.window.MOV;
    const chamadas = [];
    const tl = new Proxy({}, { get: (_, k) => (...a) => chamadas.push([k, ...a]) });
    M.entra_cena(tl, "b", "iris 0% 0%");
    M.sai_cena(tl, "a", "iris 0% 0%", 4);
    const raios = chamadas.filter((c) => c[0] !== "set").map((c) => parseFloat((c[0] === "fromTo" ? c[3] : c[2])["--iris"]));
    assert.equal(raios.length, 2);
    assert.equal(raios[0], raios[1]);
    assert.ok(raios[0] >= Math.hypot(1080, 1180), `${raios[0]}`);
    assert.ok(chamadas.some((c) => c[0] === "set" && /circle\(var\(--iris\) at 0% 0%\)/.test(c[2].clipPath || "")));
    assert.ok(chamadas.some((c) => c[0] === "set" && /radial-gradient\(circle at 0% 0%, transparent var\(--iris\)/.test(c[2].maskImage || "") && c[3] === 4));
    chamadas.length = 0;
    M.entra_cena(tl, "c", "fenda");
    M.sai_cena(tl, "b", "fenda", 3);
    assert.ok(chamadas.some((c) => c[0] === "set" && /inset\(calc\(50% - var\(--fenda\)\)/.test(c[2].clipPath || "")));
    assert.ok(chamadas.some((c) => c[0] === "set" && /var\(--fenda\)/.test(c[2].maskImage || "") && c[3] === 3));
    assert.ok(chamadas.some((c) => c[0] === "set" && c[2].clipPath === "none"), "o recorte sai no fim da passagem");
  });
});

describe("13. perfil visual por cliente, com versões", () => {
  test("guardar cria v1, o mesmo visual não duplica, mudança vira v2, restaurar copia como v3, aplicar leva ao projeto", async () => {
    const base = mkdtempSync(join(tmpdir(), "perfil-"));
    const antes = process.env.CONTEUDO_PASTA;
    process.env.CONTEUDO_PASTA = join(base, "conteudo");
    try {
      const P = await importar(VF, "scripts", "perfil.mjs");
      const tema = readFileSync(join(VF, "template", "assets", "theme.css"), "utf8");
      const proj = (nome, css) => {
        const d = join(base, nome, "assets");
        mkdirSync(d, { recursive: true });
        writeFileSync(join(d, "theme.css"), css);
        return join(base, nome);
      };
      const a = proj("a", tema);
      const r1 = P.guardar("Clínica Sorriso", a, "aprovado no vídeo 1");
      assert.equal(r1.nome, "clinica-sorriso");
      assert.equal(r1.n, 1);
      assert.equal(P.guardar("Clínica Sorriso", a).novo, false);
      const gold = tema.match(/--gold:\s*([^;]+);/)[1];
      const b = proj("b", tema.replace(/--gold:\s*[^;]+;/, "--gold: #12ab34;"));
      assert.equal(P.guardar("clinica sorriso", b).n, 2);
      const r3 = P.restaurar("clinica-sorriso", "v1", "a cliente preferiu o antigo");
      assert.equal(r3.n, 3);
      assert.ok(readFileSync(r3.arq, "utf8").includes(`--gold: ${gold};`));
      assert.equal(P.versoes(join(base, "conteudo", "perfis", "clinica-sorriso")).length, 3);
      const c = proj("c", tema.replace(/--gold:\s*[^;]+;/, "--gold: #000000;"));
      assert.equal(P.aplicar("clinica-sorriso", c, "v2").n, 2);
      assert.match(readFileSync(join(c, "assets", "theme.css"), "utf8"), /--gold: #12ab34;/);
      assert.match(readFileSync(join(base, "conteudo", "perfis", "clinica-sorriso", "historico.md"), "utf8"), /restaurado da v1/);
      assert.throws(() => P.arquivoDoPerfil("outro"), /não há perfil/);
      assert.throws(() => P.guardar("x", proj("velho", ":root { --gold: red; }")), /bloco serie/);
    } finally {
      if (antes == null) delete process.env.CONTEUDO_PASTA;
      else process.env.CONTEUDO_PASTA = antes;
      rmSync(base, { recursive: true, force: true });
    }
  });
});
