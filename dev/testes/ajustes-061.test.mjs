// Testes dos ajustes da 0.6.1: traço SVG que se desenha, efeitos sonoros sem a trilha e CREDITS.md preservado, bloco
// da série no theme.css, realce de sintaxe, zona segura do empurrão de câmera, espaço das palavras grandes, rabisco
// em código e folga do marca-texto. Sem FFmpeg e sem navegador. Uso: node dev/testes/rodar.mjs.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";

const SKILLS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "plugins", "videos", "skills");
const VF = join(SKILLS, "video-falado");
const ler = (...p) => readFileSync(join(...p), "utf8");
const SR = await import(pathToFileURL(join(VF, "scripts", "lib", "serie.mjs")).href);
const LG = await import(pathToFileURL(join(VF, "scripts", "lib", "legenda.mjs")).href);

// motion.js roda no navegador: aqui, num contexto com window e document falsos (só as contas puras são testadas)
function motion() {
  const ctx = { window: {}, document: { querySelector: () => null } };
  vm.runInNewContext(ler(VF, "template", "assets", "motion.js"), ctx);
  return ctx.window.MOV;
}

describe("1. traço SVG que se desenha", () => {
  test("nenhum traço com comprimento 1 (pathLength e tracejado) no código do plugin", () => {
    const arquivos = [join(SKILLS, "antes-e-depois", "scripts", "build.mjs")];
    for (const d of [join(SKILLS, "efeitos-visuais", "exemplos"), join(VF, "template", "cenas")]) {
      for (const f of readdirSync(d)) if (f.endsWith(".html")) arquivos.push(join(d, f));
    }
    for (const a of arquivos) {
      const src = readFileSync(a, "utf8");
      assert.ok(!/pathLength="1"/.test(src), `${a}: pathLength="1"`);
      assert.ok(!/stroke-dasharray:\s*1\s*;|strokeDasharray:\s*1\s*[,}]/.test(src), `${a}: tracejado 1`);
    }
  });

  test("antes-e-depois: as setas e o sublinhado saem com pathLength 1000 e tracejado 1000", () => {
    const base = mkdtempSync(join(tmpdir(), "traco-"));
    try {
      const proj = join(base, "teste-rapido");
      cpSync(join(SKILLS, "antes-e-depois", "exemplos", "teste-rapido"), proj, { recursive: true });
      const r = spawnSync(process.execPath, [join(SKILLS, "antes-e-depois", "scripts", "build.mjs"), proj], { encoding: "utf8" });
      assert.equal(r.status, 0, r.stderr || r.stdout);
      const comp = join(proj, "video", "compositions");
      const html = readdirSync(comp).map((f) => readFileSync(join(comp, f), "utf8")).join("\n");
      assert.match(html, /pathLength="1000"/);
      assert.match(html, /stroke-dasharray:1000;stroke-dashoffset:1000/);
      assert.ok(!/pathLength="1"/.test(html));
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});

describe("2 e 3. efeitos.mjs", () => {
  // media-use falsa (SKILL_MEDIA_USE_DIR) com duração no manifesto, para não precisar do ffprobe
  function mediaUse(base) {
    const mu = join(base, "media-use");
    const sfx = join(mu, "audio", "assets", "sfx");
    mkdirSync(sfx, { recursive: true });
    writeFileSync(join(mu, "SKILL.md"), "---\nname: media-use\n---\n");
    writeFileSync(join(sfx, "manifest.json"), JSON.stringify({ pop: { file: "pop.mp3", duration: 0.72 }, whoosh: { file: "whoosh.mp3", duration: 0.57 } }));
    writeFileSync(join(sfx, "pop.mp3"), "pop-original");
    writeFileSync(join(sfx, "whoosh.mp3"), "whoosh-original");
    writeFileSync(join(sfx, "CREDITS.md"), "# SFX Credits\n\n- `pop.mp3`\n- `whoosh.mp3`\n");
    return mu;
  }
  function projeto(base) {
    const p = join(base, "proj");
    mkdirSync(p, { recursive: true });
    writeFileSync(
      join(p, "index.html"),
      '<div id="root" data-composition-id="main" data-start="0" data-duration="10">\n' +
        '      <audio id="trilha" class="clip" src="assets/audio/trilha.mp3" data-start="0" data-duration="10" data-track-index="10"></audio>\n' +
        "      <!-- efeitos:inicio -->\n      <!-- efeitos:fim -->\n</div>\n",
    );
    writeFileSync(join(p, "efeitos.json"), JSON.stringify({ efeitos: [{ t: 1, som: "pop" }, { t: 2, som: "whoosh" }] }));
    return p;
  }
  const EF = join(SKILLS, "video-de-texto", "scripts", "efeitos.mjs");
  const rodar = (base, p) =>
    spawnSync(process.execPath, [EF, p, join(p, "efeitos.json")], { encoding: "utf8", env: { ...process.env, SKILL_MEDIA_USE_DIR: mediaUse(base) } });

  test("sem a trilha na pasta: os efeitos são escritos, a falta da trilha só avisa e a saída é 0", () => {
    const base = mkdtempSync(join(tmpdir(), "efeitos-"));
    try {
      const p = projeto(base);
      const r = rodar(base, p);
      assert.equal(r.status, 0, r.stdout + r.stderr);
      const html = readFileSync(join(p, "index.html"), "utf8");
      assert.equal((html.match(/<audio id="sfx-/g) || []).length, 2);
      assert.match(r.stdout, /aviso \(não é dos efeitos, que foram escritos\): trilha: arquivo assets\/audio\/trilha\.mp3 não existe/);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  test("problema num dos efeitos sai com 2 (escritos, mas precisam de ajuste)", () => {
    const base = mkdtempSync(join(tmpdir(), "efeitos-"));
    try {
      const p = projeto(base);
      writeFileSync(join(p, "efeitos.json"), JSON.stringify({ efeitos: [{ t: 1, som: "pop" }] }));
      const r = rodar(base, p);
      assert.equal(r.status, 0);
      // um áudio à mão que encosta no efeito, na mesma faixa
      const html = readFileSync(join(p, "index.html"), "utf8").replace("<!-- efeitos:fim -->", '<!-- efeitos:fim -->\n<audio id="meu" src="assets/sfx/pop.mp3" data-start="0.95" data-duration="1" data-track-index="11"></audio>');
      writeFileSync(join(p, "index.html"), html);
      const r2 = rodar(base, p);
      assert.equal(r2.status, 2, r2.stdout);
      assert.match(r2.stdout, /se sobrepõem/);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  test("CREDITS.md do projeto é mantido; só ganha linha para arquivo copiado agora; cópia que já existe fica", () => {
    const base = mkdtempSync(join(tmpdir(), "efeitos-"));
    try {
      const p = projeto(base);
      mkdirSync(join(p, "assets", "sfx"), { recursive: true });
      const meu = "# Efeitos deste projeto\n\n- `pop.mp3`: cópia com +10 dB\n";
      writeFileSync(join(p, "assets", "sfx", "CREDITS.md"), meu);
      writeFileSync(join(p, "assets", "sfx", "pop.mp3"), "pop-com-ganho");
      const r = rodar(base, p);
      assert.equal(r.status, 0, r.stdout + r.stderr);
      const cred = readFileSync(join(p, "assets", "sfx", "CREDITS.md"), "utf8");
      assert.ok(cred.startsWith(meu), cred);
      assert.match(cred, /`whoosh\.mp3`: skill media-use/);
      assert.equal((cred.match(/pop\.mp3/g) || []).length, 1);
      assert.equal(readFileSync(join(p, "assets", "sfx", "pop.mp3"), "utf8"), "pop-com-ganho");
      // de novo: nada muda
      rodar(base, p);
      assert.equal(readFileSync(join(p, "assets", "sfx", "CREDITS.md"), "utf8"), cred);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  test("sem CREDITS.md no projeto: copia o da media-use", () => {
    const base = mkdtempSync(join(tmpdir(), "efeitos-"));
    try {
      const p = projeto(base);
      assert.equal(rodar(base, p).status, 0);
      assert.match(readFileSync(join(p, "assets", "sfx", "CREDITS.md"), "utf8"), /^# SFX Credits/);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});

describe("4. bloco da série", () => {
  const tema = ler(VF, "template", "assets", "theme.css");

  test("theme.css tem o bloco serie com a paleta, a grade (desligada) e as cores do código", () => {
    const a = tema.indexOf(SR.INI);
    const b = tema.indexOf(SR.FIM);
    assert.ok(a >= 0 && b > a);
    const vs = SR.variaveis(tema.slice(a, b));
    for (const v of ["--bg", "--gold", "--chao-1", "--luz-1", "--grade", "--grade-cor", "--sx-kw", "--sx-st", "--leg-fundo"]) assert.ok(vs.has(v), v);
    assert.equal(vs.get("--grade"), "0");
  });

  test("index.html tem a grade do fundo, ligada pelo tema e andando com o vídeo", () => {
    const idx = ler(VF, "template", "index.html");
    assert.match(idx, /<div id="bg-grid"/);
    assert.match(idx, /opacity: var\(--grade, 0\)/);
    assert.match(idx, /tl\.fromTo\("#bg-grid"/);
  });

  test("série com o bloco: vai inteiro, mais as variáveis que só a versão atual tem", () => {
    const serie = `/* x */\n${SR.INI} da série */\n:root {\n  --gold: #00ff00;\n  --grade: 1;\n}\n.cartao { color: red; }\n${SR.FIM}\n.resto {}`;
    const r = SR.aplicarSerie(tema, serie);
    assert.equal(r.modo, "bloco");
    assert.match(r.css, /--gold: #00ff00;/);
    assert.match(r.css, /\.cartao \{ color: red; \}/);
    assert.match(r.css, /--sx-kw: #ec8f6e;/, "variável nova entra");
    assert.ok(!/\.resto \{\}/.test(r.css), "só o bloco vem da série");
    assert.equal(r.css.split(SR.INI).length, 2);
    assert.ok(r.css.includes(".hl-top"), "o resto do tema fica o atual");
  });

  test("série de antes da 0.6.1 (sem o bloco): as cores do :root trocam as do bloco novo", () => {
    const velho = ":root {\n  --bg: #000000;\n  --gold: #ff0000;\n  --minha: 3px;\n}\n.hl-top { padding: 0 6px; }\n";
    const r = SR.aplicarSerie(tema, velho);
    assert.equal(r.modo, "paleta");
    const a = r.css.indexOf(SR.INI);
    const vs = SR.variaveis(r.css.slice(a, r.css.indexOf(SR.FIM)));
    assert.equal(vs.get("--bg"), "#000000");
    assert.equal(vs.get("--gold"), "#ff0000");
    assert.equal(vs.get("--minha"), "3px");
    assert.equal(vs.get("--grade"), "0");
    assert.ok(!/padding: 0 6px/.test(r.css));
  });

  test("tema da série sem bloco nem :root reprova com mensagem clara", () => {
    assert.throws(() => SR.aplicarSerie(tema, ".x{}"), /bloco serie/);
    assert.throws(() => SR.aplicarSerie(".x{}", tema), /marcadores/);
  });
});

describe("5. realce de sintaxe", () => {
  const M = motion();
  const cls = (txt, l) => M.tokens(txt, l).filter((t) => t[0]).map((t) => `${t[0]}:${t[1]}`);

  test("python: palavra-chave, classe, função, argumento nomeado, texto, número e comentário", () => {
    const t = cls('agente = Agent(name="loja", tools=[busca], tentativas=3)  # um só', "py");
    for (const e of ["sx-cls:Agent", "sx-kwarg:name", 'sx-st:"loja"', "sx-kwarg:tools", "sx-num:3", "sx-cm:# um só"]) assert.ok(t.includes(e), `${e} em ${t.join(" | ")}`);
    assert.ok(cls("from google.adk import Agent", "py").includes("sx-kw:from"));
    assert.ok(cls("def responde(x):", "py").includes("sx-fn:responde"));
    // chamada quebrada em linhas: o argumento abre a linha; atribuição com espaço segue sem cor
    assert.ok(cls('    name="loja",', "py").includes("sx-kwarg:name"));
    assert.ok(!cls("agente = Agent(", "py").some((e) => e.startsWith("sx-kwarg")));
  });

  test("javascript, json e shell", () => {
    const js = cls('const nome = "Ana"; // oi', "js");
    for (const e of ["sx-kw:const", 'sx-st:"Ana"', "sx-cm:// oi"]) assert.ok(js.includes(e), js.join(" | "));
    assert.ok(cls("mostra(`Bom dia, ${nome}`);", "js").includes("sx-fn:mostra"));
    const json = cls('  "start": 1.52, "ok": true', "json");
    for (const e of ['sx-kwarg:"start"', "sx-num:1.52", "sx-kw:true"]) assert.ok(json.includes(e), json.join(" | "));
    const sh = cls("npx hyperframes render --quality draft # rápido", "sh");
    for (const e of ["sx-kwarg:--quality", "sx-cm:# rápido"]) assert.ok(sh.includes(e), sh.join(" | "));
  });

  test("o texto volta igual, só repartido", () => {
    for (const [txt, l] of [['x = f(a, b="c#d")  # fim', "py"], ["a?.b ?? `t ${x}`", "js"], ['{"a": [1, 2]}', "json"]]) {
      assert.equal(M.tokens(txt, l).map((t) => t[1]).join(""), txt);
    }
  });

  test("língua pela extensão do arquivo na barra ou por data-lang", () => {
    const cw = (lang, arq) => ({ getAttribute: () => lang, querySelector: () => (arq ? { textContent: arq } : null) });
    assert.equal(M.lingua(cw(null, "agente.py")), "py");
    assert.equal(M.lingua(cw(null, "captions/palavras.json")), "json");
    assert.equal(M.lingua(cw(null, "app.tsx")), "js");
    assert.equal(M.lingua(cw("sh", "qualquer")), "sh");
    assert.equal(M.lingua(cw(null, "LEIA")), null);
  });

  test("os modelos de código chamam o realce e trazem o texto puro; theme.css tem as classes", () => {
    for (const m of ["codigo", "codigo-tela"]) {
      const src = ler(VF, "template", "cenas", `${m}.html`);
      assert.match(src, /M\.realce\("#CENA-code"\)/, m);
      assert.ok(!/class="(kw|st)"/.test(src), `${m}: cor à mão`);
    }
    const tema = ler(VF, "template", "assets", "theme.css");
    for (const c of ["kw", "st", "num", "const", "cls", "fn", "kwarg", "pu", "cm"]) assert.match(tema, new RegExp(`\\.sx-${c} \\{\\s*color: var\\(--sx-${c}\\)`), c);
  });
});

describe("6. zona segura do empurrão de câmera", () => {
  const M = motion();
  const leva = (p, aj) => aj.y + (p - aj.y) * aj.s;

  test("split: com qualquer origem e escala dos modelos, de y 100 a 1130 fica dentro do palco", () => {
    for (const s of [1.04, 1.06, 1.08, 1.1, 1.12, 1.2]) {
      for (const o of ["50% 40%", "50% 45%", "50% 50%", "50% 20%", "540px 300px"]) {
        const aj = M.origemSegura(1180, s, o);
        assert.ok(leva(1130, aj) <= 1180.05, `s ${s} origem ${o}: 1130 vai para ${leva(1130, aj)}`);
        assert.ok(leva(100, aj) >= -0.05, `s ${s} origem ${o}: 100 vai para ${leva(100, aj)}`);
        assert.ok(aj.s <= s && aj.s > 1);
      }
    }
  });

  test("empurrão pequeno com origem que já cabe não muda", () => {
    assert.deepEqual({ ...M.origemSegura(1180, 1.06, "50% 40%") }, { origem: "50% 40%", s: 1.06, y: 472 });
  });

  test("full: a base da zona é 1870; escala acima do máximo cai", () => {
    const aj = M.origemSegura(1920, 1.12, "50% 45%");
    assert.ok(leva(1870, aj) <= 1920.05);
    const forte = M.origemSegura(1180, 1.3, "50% 50%");
    assert.ok(forte.s < 1.15, `escala ${forte.s}`);
  });

  test("codigo-tela: a janela do resultado acaba dentro da zona segura (topo + barra 64 + vista + bordas <= 1130)", () => {
    const src = ler(VF, "template", "cenas", "codigo-tela.html");
    const topo = Number(src.match(/#CENA-resw \{[^}]*top: (\d+)px/)[1]);
    const vista = Number(src.match(/#CENA-res \{[^}]*height: (\d+)px/)[1]);
    assert.ok(topo + 64 + vista + 4 <= 1130, `acaba em ${topo + 64 + vista + 4}`);
  });
});

describe("7. palavras grandes", () => {
  test("a caixa das palavras grandes tem word-spacing e a conta do tamanho inclui o espaço maior", () => {
    const src = ler(VF, "scripts", "lib", "legenda.mjs");
    const box = src.slice(src.indexOf(".kin-box {"), src.indexOf("}", src.indexOf(".kin-box {")));
    assert.match(box, /word-spacing: 0\.12em/);
    assert.ok(LG.larguraEm("1 AGENTE") - LG.larguraEm("1AGENTE") > 0.35);
  });
});

describe("8 e 9. rabisco em código e marca-texto", () => {
  test("rabisco tremido tem a forma sublinhado e o catálogo diz quando usar", () => {
    const ex = ler(SKILLS, "efeitos-visuais", "exemplos", "11-rabisco-tremido.html");
    assert.match(ex, /const FORMA = "circulo";/);
    assert.match(ex, /FORMA === "sublinhado"/);
    assert.match(ler(SKILLS, "efeitos-visuais", "references", "catalogo.md"), /FORMA = "sublinhado"/);
  });

  test("marca-texto com folga de no máximo 2 px de cada lado, alinhada ao texto", () => {
    const tema = ler(VF, "template", "assets", "theme.css");
    const hl = tema.slice(tema.indexOf(".hl-top {"), tema.indexOf("}", tema.indexOf(".hl-top {")));
    const left = Number(hl.match(/left: (-?\d+)px/)[1]);
    const pad = hl.match(/padding: 0 (\d+)px/);
    assert.ok(pad && Number(pad[1]) <= 2, hl);
    assert.equal(left, -Number(pad[1]));
  });
});
