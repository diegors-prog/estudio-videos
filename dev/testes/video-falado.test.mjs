// Testes da skill video-falado: escolha de tomadas (transcrições falsas), montagem, sincronia e linha do tempo.
// Nada de FFmpeg nem de Whisper: só a lógica pura. Uso: node dev/testes/rodar.mjs (ou node --test este arquivo).
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SKILL = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "plugins", "videos", "skills", "video-falado");
const T = await import(pathToFileURL(join(SKILL, "scripts", "lib", "tomadas.mjs")).href);
const TP = await import(pathToFileURL(join(SKILL, "scripts", "lib", "tempos.mjs")).href);
const LG = await import(pathToFileURL(join(SKILL, "scripts", "lib", "legenda.mjs")).href);
const SN = await import(pathToFileURL(join(SKILL, "scripts", "lib", "sons.mjs")).href);

// transcrição falsa: trechos [início, "texto falado"]; cada palavra dura 0,3 s, com 0,05 s entre elas
function falar(...trechos) {
  const out = [];
  for (const [ini, texto] of trechos) {
    let t = ini;
    for (const w of texto.split(/\s+/).filter(Boolean)) {
      out.push({ text: w, start: Math.round(t * 1000) / 1000, end: Math.round((t + 0.3) * 1000) / 1000 });
      t += 0.35;
    }
  }
  return out;
}

const F1 = "Você pede em português, e o vídeo sai pronto no seu computador.";
const F2 = "É de graça. O link está no post.";

describe("palavras e semelhança", () => {
  test("norm tira acento, pontuação e caixa", () => {
    assert.equal(T.norm("Você,"), "voce");
    assert.equal(T.norm("“Português”."), "portugues");
    assert.deepEqual(T.palavrasDoTexto("Olá — mundo!").map((w) => w.text), ["Olá", "mundo!"]);
  });
  test("palavras parecidas casam; curtas só iguais", () => {
    assert.ok(T.parecido("video", "vidio") >= T.LIMIAR);
    assert.ok(T.parecido("computador", "computadores") >= T.LIMIAR);
    assert.equal(T.parecido("em", "um"), 0);
    assert.equal(T.parecido("e", "e"), 1);
  });
});

describe("escolha de tomadas", () => {
  test("fica a última tomada inteira (a primeira cortada é ignorada)", () => {
    const rec = falar([1, "Você pede em português, e o vídeo"], [6, F1], [14, F1]);
    const [f] = T.analisar([F1], [{ palavras: rec, duracao: 30 }]);
    assert.equal(f.tomadas.length, 3);
    assert.equal(f.tomadas[0].completa, false);
    assert.equal(f.tomadas[1].completa, true);
    assert.equal(f.escolhida, 3);
    assert.ok(f.tomadas[2].ini >= 13.8 && f.tomadas[2].ini < 14, `ini ${f.tomadas[2].ini}`);
  });

  test("critério melhor: maior cobertura, empate fica a mais recente", () => {
    const rec = falar([0, F1], [6, "Você pede em português, e o vídeo sai pronto no computador."]);
    const [f] = T.analisar([F1], [{ palavras: rec, duracao: 20 }], { criterio: "melhor" });
    assert.equal(f.escolhida, 1);
  });

  test("recomeço colado: o corte começa no recomeço, não na largada falsa", () => {
    const rec = falar([2, "Você pede em"], [3.2, F1]);
    const [f] = T.analisar([F1], [{ palavras: rec, duracao: 20 }]);
    const t = f.tomadas[f.escolhida - 1];
    assert.equal(t.completa, true);
    assert.ok(t.ini >= 3.0, `o corte começou em ${t.ini}, dentro da largada falsa`);
    assert.match(t.ouvido, /^Você pede em português/);
  });

  test("reconhecimento com erros pequenos ainda casa", () => {
    const rec = falar([0, "voce pede em portugues e o vidio sai pronto no seu computador"]);
    const [f] = T.analisar([F1], [{ palavras: rec, duracao: 10 }]);
    assert.equal(f.escolhida, 1);
    assert.equal(f.tomadas[0].completa, true);
  });

  test("primeira palavra perdida: a âncora na segunda acha a tomada e o corte inclui a palavra colada", () => {
    const rec = falar([0, "Vocês pede em português, e o vídeo sai pronto no seu computador."]);
    rec[0].text = "Bossa"; // o Whisper errou a primeira palavra
    const [f] = T.analisar([F1], [{ palavras: rec, duracao: 10 }]);
    assert.equal(f.escolhida, 1);
    assert.ok(f.tomadas[0].ini <= 0.01, `corte começou em ${f.tomadas[0].ini}`);
  });

  test("fim embolado: a última palavra reconhecida logo depois fecha a tomada inteira", () => {
    const F = "Serve para mostrar uma ferramenta, explicar um código ou comparar caminhos.";
    const G = "Sem abrir editor de vídeo.";
    // reconhecimento real (Parakeet sobre voz sintética): "ou comparar" virou "de igual tom para ar"
    const rec = falar([0, "Serve para mostrar uma ferramenta, explicado um código de igual tom para ar caminhos."], [6, "Sem a vida editor de vídeo."]);
    const [f, g] = T.analisar([F, G], [{ palavras: rec, duracao: 10 }]);
    assert.equal(f.escolhida, 1);
    assert.equal(f.tomadas[0].completa, true);
    assert.match(f.tomadas[0].ouvido, /caminhos\.$/);
    assert.ok(f.tomadas[0].fim < 6, `fim ${f.tomadas[0].fim}`);
    assert.equal(g.escolhida, 1);
  });

  test("fim embolado não atravessa pausa longa até a palavra da frase seguinte", () => {
    const F = "Serve para mostrar uma ferramenta, explicar um código ou comparar caminhos.";
    const G = "Bons caminhos levam longe.";
    // tomada cortada em "código", pausa de 2 s, e a frase seguinte tem "caminhos" logo no começo
    const rec = falar([0, "Serve para mostrar uma ferramenta, explicado um código"], [4.8, G]);
    const [f, g] = T.analisar([F, G], [{ palavras: rec, duracao: 10 }]);
    assert.equal(f.escolhida, 0);
    assert.ok(f.tomadas.every((t) => !t.completa));
    assert.equal(g.escolhida, 1);
  });

  test("hesitação no meio da tomada: atravessa a pausa, fica inteira e avisa", () => {
    const rec = falar([0, "Você pede em português,"], [3.2, "e o vídeo sai pronto no seu computador."]);
    const [f] = T.analisar([F1], [{ palavras: rec, duracao: 8 }]);
    assert.equal(f.escolhida, 1);
    assert.equal(f.tomadas[0].completa, true);
    assert.equal(f.tomadas[0].pausa, true);
    assert.equal(f.tomadas[0].cobertura, 1);
  });

  test("hesitação antes da última palavra: a última entra no corte", () => {
    const rec = falar([0, "Você pede em português, e o vídeo sai pronto no seu"], [5.5, "computador."]);
    const [f] = T.analisar([F1], [{ palavras: rec, duracao: 8 }]);
    assert.equal(f.escolhida, 1);
    assert.equal(f.tomadas[0].cobertura, 1);
    assert.ok(f.tomadas[0].fim > 5.8, `fim ${f.tomadas[0].fim}`);
  });

  test("última tomada cortada: fica a anterior, inteira", () => {
    const rec = falar([0, F2], [5, "É de graça. O link"]);
    const [f] = T.analisar([F2], [{ palavras: rec, duracao: 10 }]);
    assert.equal(f.escolhida, 1);
  });

  test("frase não gravada: escolhida 0 e a montagem diz qual falta", () => {
    const rec = falar([0, F1]);
    const res = T.analisar([F1, F2], [{ palavras: rec, duracao: 10 }]);
    assert.equal(res[1].escolhida, 0);
    assert.throws(() => T.montagem(res, [F1, F2]), (e) => e.faltam && e.faltam[0] === 2);
  });

  test("tomadas em gravações diferentes: vale a ordem das gravações", () => {
    const g1 = falar([0, F1], [6, F2]);
    const g2 = falar([1, F2]);
    const res = T.analisar([F1, F2], [{ palavras: g1, duracao: 12 }, { palavras: g2, duracao: 6 }]);
    assert.equal(res[1].tomadas[res[1].escolhida - 1].gravacao, 2);
  });

  test("o corte não invade a palavra vizinha", () => {
    const rec = falar([0, F1 + " " + F2]);
    const res = T.analisar([F1, F2], [{ palavras: rec, duracao: 10 }]);
    const a = res[0].tomadas[0];
    const b = res[1].tomadas[0];
    assert.ok(a.fim <= b.ini + 1 / 30 + 1e-9, `frase 1 termina em ${a.fim} e a 2 começa em ${b.ini}`);
  });
});

describe("montagem", () => {
  test("blocos contíguos, palavras no tempo do vídeo, faltando interpoladas", () => {
    const rec = falar([10, "Você pede em XXXXXXX, e o vídeo sai pronto no seu computador."], [20, F2]);
    const res = T.analisar([F1, F2], [{ palavras: rec, duracao: 30 }]);
    const m = T.montagem(res, [F1, F2]);
    assert.equal(m.blocos[0].ini, 0);
    assert.equal(m.blocos[1].ini, m.blocos[0].fim);
    assert.equal(m.palavras.length, T.palavrasDoTexto(F1).length + T.palavrasDoTexto(F2).length);
    for (let i = 1; i < m.palavras.length; i++) assert.ok(m.palavras[i].start >= m.palavras[i - 1].start - 1e-9);
    // "português," não foi reconhecida: fica entre "em" e "e"
    const p = m.palavras[3];
    assert.equal(p.text, "português,");
    assert.ok(p.start >= m.palavras[2].end - 1e-9 && p.end <= m.palavras[4].start + 1e-9);
    assert.ok(Math.abs(m.total - (m.blocos[1].fim)) < 1e-6);
    // cortes alinhados aos quadros
    for (const t of m.trechos) assert.ok(Math.abs(t.ini * 30 - Math.round(t.ini * 30)) < 0.02);
  });

  test("a última frase segura um pouco no fim (cartão final)", () => {
    const rec = falar([0, F2]);
    const [f] = T.analisar([F2], [{ palavras: rec, duracao: 10 }]);
    const fala = rec[rec.length - 1].end;
    assert.ok(f.tomadas[0].fim >= fala + 1, `fim ${f.tomadas[0].fim}, fala acaba em ${fala}`);
  });
});

describe("sincronia do áudio externo", () => {
  test("acha o atraso pela palma", () => {
    const n = 1000;
    const v = new Float32Array(n);
    const x = new Float32Array(n);
    v[200] = 1; // palma em 2,00 s no som da câmera
    x[350] = 1; // e em 3,50 s no microfone
    v[600] = 0.5;
    x[750] = 0.5;
    assert.equal(T.atraso(v, x, 0.01, 5), 1.5);
  });
});

describe("linha do tempo", () => {
  const frases = [{ texto: F1 }, { texto: F2, destaque: { area: "rosto", linhas: [{ texto: "de graça", fala: "de graça.", pilula: true }] } }];

  test("estimativa: blocos seguidos e a última frase com folga no fim", () => {
    const lt = TP.estimar(frases);
    assert.equal(lt.blocos[0].ini, 0);
    assert.equal(lt.blocos[1].ini, lt.blocos[0].fim);
    assert.ok(lt.total > lt.palavras[lt.palavras.length - 1].end + 1);
  });

  test("trecho preso a uma palavra começa um pouco antes dela; transição vira TAIL da cena anterior", () => {
    const lt = TP.estimar(frases);
    const itens = TP.itensNoTempo(
      [
        { id: "a", layout: "split", frase: 1 },
        { id: "b", layout: "split", frase: 1, palavra: "vídeo", transicao: "push" },
        { id: "c", layout: "face", frase: 2 },
      ],
      lt,
    );
    const video = lt.palavras.find((w) => w.text === "vídeo");
    assert.ok(Math.abs(itens[1].ini - (video.start - 0.1)) < 1e-6);
    assert.equal(itens[0].tail, 0.45);
    assert.equal(itens[0].sai, "push");
    assert.equal(itens[1].entra, "push");
    assert.equal(itens[1].tail, 0); // a próxima é rosto: sem transição
    assert.equal(itens[2].fim, lt.total);
  });

  test("erros claros: frase que não existe, palavra que não está na frase, ordem trocada", () => {
    const lt = TP.estimar(frases);
    assert.throws(() => TP.itensNoTempo([{ id: "a", layout: "face", frase: 3 }], lt), /frase/);
    assert.throws(() => TP.itensNoTempo([{ id: "a", layout: "face", frase: 1 }, { id: "b", layout: "split", frase: 1, palavra: "graça" }], lt), /graça/);
    assert.throws(() => TP.itensNoTempo([{ id: "a", layout: "face", frase: 2 }, { id: "b", layout: "split", frase: 1 }], lt), /antes/);
  });

  test("palavra grande esconde a legenda dessas palavras e dá um pop no pulo", () => {
    const lt = TP.estimar(frases);
    const itens = TP.itensNoTempo([{ id: "a", layout: "face", frase: 1 }], lt);
    const { palavras, grupos, kin } = LG.montarLegenda({ frases, lt, itens });
    assert.equal(kin.length, 1);
    const escondidas = palavras.filter((w) => w.oculta).map((w) => w.text);
    assert.ok(escondidas.includes("graça."));
    assert.ok(grupos.every((g) => g.ws.every((w) => !w.oculta)));
    assert.ok(grupos.every((g) => g.ws.length <= 3));
    const { lista } = SN.montarEfeitos({ itens, destaques: kin.map((k) => ({ frase: k.frase + 1, ini: k.ini, fim: k.fim, pulos: k.linhas.map((l) => l.ini) })), total: lt.total });
    assert.equal(lista.filter((e) => e.som === "pop").length, 1);
  });

  test("bloco de tempos de um modelo: o retime reescreve a linha e at() acha a palavra falada", () => {
    const src = readFileSync(join(SKILL, "template", "cenas", "link.html"), "utf8").replace(/CENA/g, "s09-fim");
    const it = { ini: 10, fim: 13, tail: 0, entra: "corte", sai: "corte" };
    const W = { modelo: [0.4], skill: [1.3] };
    const novo = TP.reescreverTempos(src, TP.linhaGerada(it, W), "s09-fim");
    assert.match(novo, /const D = 3, TAIL = 0, ENTRA = "corte", SAI = "corte", W = \{"modelo":\[0.4\],"skill":\[1.3\]\};/);
    const sfx = TP.efeitosDaCena(novo, "s09-fim");
    assert.deepEqual(sfx.map((s) => s[0]), ["pop", "pop"]);
    assert.ok(Math.abs(sfx[1][1] - (1.3 + 0.1 + 0.05)) < 1e-9, `pop dos arquivos em ${sfx[1][1]}`);
  });

  test("todos os modelos de cena avaliam o bloco de tempos sem erro", () => {
    for (const m of ["janela", "codigo", "numero", "lista", "link"]) {
      const src = readFileSync(join(SKILL, "template", "cenas", `${m}.html`), "utf8").replace(/CENA/g, "x1");
      assert.ok(!/CENA/.test(src));
      const sfx = TP.efeitosDaCena(src, m);
      assert.ok(sfx.length > 0, m);
    }
  });
});
