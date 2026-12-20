// Testes da skill efeitos-visuais: o catálogo (fonte única dos textos), os exemplos e as partes puras do tela-verde.
// Sem FFmpeg. Uso: node dev/testes/rodar.mjs (ou node --test este arquivo).
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SKILL = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "plugins", "videos", "skills", "efeitos-visuais");
const C = await import(pathToFileURL(join(SKILL, "scripts", "catalogo.mjs")).href);
const V = await import(pathToFileURL(join(SKILL, "scripts", "tela-verde.mjs")).href);
const TP = await import(pathToFileURL(join(SKILL, "..", "video-falado", "scripts", "lib", "tempos.mjs")).href);

describe("catálogo", () => {
  const efeitos = C.lerCatalogo();

  test("15 efeitos, em ordem, com todos os campos e ids únicos", () => {
    assert.equal(efeitos.length, 15);
    efeitos.forEach((e, i) => {
      assert.equal(e.n, i + 1);
      for (const k of ["id", "nome", "quando", "peca", "como", "vertical", "cuidado", "licenca"]) assert.ok(e[k] && e[k].length > 3, `${e.n} sem ${k}`);
      assert.ok(!/^"|"$/.test(e.peca), `${e.n}: peça assim sem aspas`);
    });
    assert.equal(new Set(efeitos.map((e) => e.id)).size, 15);
  });

  test("cada efeito tem um exemplo vertical que existe", () => {
    for (const e of efeitos) assert.ok(existsSync(join(C.SKILL, e.exemplo)), `${e.id}: ${e.exemplo}`);
  });

  test("tempo de leitura: 0,5 s + 0,3 s por palavra de nome, quando usar e peça assim", () => {
    const e = efeitos[0];
    const n = C.palavras(e.nome) + C.palavras(e.quando) + C.palavras(e.peca);
    assert.ok(Math.abs(e.leitura - (0.5 + 0.3 * n)) < 0.01);
    assert.equal(C.palavras("a — b, c"), 3);
  });

  test("catálogo fora do formato reprova com mensagem clara", () => {
    const d = mkdtempSync(join(tmpdir(), "catalogo-"));
    try {
      const arq = join(d, "c.md");
      writeFileSync(arq, "# x\n\n## 01 · Um\n\nid: um\n\n- **Quando usar:** a\n");
      assert.throws(() => C.lerCatalogo(arq), /Peça assim/);
      writeFileSync(arq, "# x\n\n## 02 · Um\n\nid: um\n\n" + ["Quando usar", "Peça assim", "Como", "No vertical", "Cuidado", "Licença"].map((c) => `- **${c}:** texto`).join("\n") + "\n");
      assert.throws(() => C.lerCatalogo(arq), /ordem/);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });
});

describe("exemplos", () => {
  const efeitos = C.lerCatalogo();
  test("formato de cena: raiz #root sem classe, prefixo CENA, bloco de tempos com SFX que avalia", () => {
    for (const e of efeitos) {
      const src = readFileSync(join(C.SKILL, e.exemplo), "utf8");
      assert.match(src, /data-composition-id="CENA"/, e.id);
      assert.match(src, /window\.__timelines\["CENA"\]/, e.id);
      assert.ok(!/<div\b(?=[^>]*\bid="root")[^>]*\bclass="/.test(src), `${e.id}: raiz com class`);
      const sfx = TP.efeitosDaCena(src.replace(/CENA(?=[-"'])/g, "x1"), e.id);
      assert.ok(sfx.length > 0, `${e.id}: sem SFX`);
      assert.ok(!/repeat:\s*-1/.test(src), `${e.id}: repetição infinita deixa a timeline sem fim`);
    }
  });
  test("mídia só por assets/efeitos/ (nada de gravação de pessoa no plugin)", () => {
    for (const e of efeitos) {
      const src = readFileSync(join(C.SKILL, e.exemplo), "utf8").replace(/<!--[\s\S]*?-->/g, "");
      for (const m of src.matchAll(/src="([^"]+)"/g)) assert.match(m[1], /^(assets\/efeitos\/|https:\/\/)/, `${e.id}: ${m[1]}`);
    }
  });
});

describe("tela verde (partes puras)", () => {
  test("cor do fundo: verde e azul passam, o resto não", () => {
    assert.equal(V.tipoDeFundo([9, 160, 63]), "verde");
    assert.equal(V.tipoDeFundo([20, 60, 220]), "azul");
    assert.equal(V.tipoDeFundo([200, 200, 200]), null);
    assert.equal(V.hex([0, 177, 64]), "00b140");
  });
  test("filtros: chromakey com a cor, despill do tipo certo e alfa no fim", () => {
    const f = V.filtros({ cor: "00b140", tipo: "verde", tolerancia: 0.13, suavidade: 0.06, despill: true });
    assert.match(f, /chromakey=color=0x00b140:similarity=0.13:blend=0.06/);
    assert.match(f, /despill=type=green/);
    assert.match(f, /format=yuva420p$/);
    assert.ok(!/despill/.test(V.filtros({ cor: "0000ff", tipo: "azul", tolerancia: 0.13, suavidade: 0.06, despill: false })));
  });
});
