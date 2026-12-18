#!/usr/bin/env node
// Cria a pasta de um projeto novo: estrutura de pastas, fotos copiadas para fotos-originais/ (foto1..N, mesma
// extensão; o nome com que cada uma chegou fica em "nome_original"), projeto.json inicial (uma área provisória por
// foto) e a folha conferencia/fotos.jpg.
// Com --exemplo, copia um exemplo pronto da skill (exemplos/<nome>) inteiro para a pasta.
// Uso:
//   node novo_projeto.mjs <pasta> --ramo <ramo> [--pacote <pacote>] [--titulo "..."] [--fotos <pasta ou arquivos>] [--obra]
//   node novo_projeto.mjs <pasta> --exemplo <nome>
// Guia do ramo: <pasta de trabalho>/ramos/<ramo>.md (ramo criado pela pessoa) ou references/ramos/<ramo>.md.
// Pacote visual: --pacote; sem ele, o de mesmo nome do ramo; sem esse, paisagismo para piscina e iluminação e
// reforma para os outros ramos, com aviso.
// --obra: obra pronta, com fotos reais do depois (o aviso do final já sai como "fotos reais...").
// Sem --fotos, usa as fotos que já estiverem em <pasta>/fotos-originais/ (com os nomes que tiverem).
// Avisa (sem parar) quando uma foto parece ter passado por app de mensagem (lado maior abaixo de 2000 px ou JPEG com
// poucos bytes por pixel): aí vale pedir o arquivo original.
// Recusa se a pasta já tiver projeto.json.
import { copyFileSync, cpSync, existsSync, readdirSync, statSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { SKILL_DIR, carregarProjeto, garantirPasta, pastas } from "./lib/projeto.mjs";
import { aviso, executar, lerArgs, rel, salvarProjeto } from "./lib/cli.mjs";
import { conferirDestino, pastaRamos, ramosDaPessoa } from "./lib/config.mjs";
import { avisoComprimidas, dimensoes, sinalDeCompressao } from "./lib/imagem.mjs";
import { folhaFotos } from "./lib/folhas.mjs";

const EXTENSOES = [".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".avif", ".bmp", ".tif", ".tiff"];
const AVISO_PROPOSTA = "imagens simuladas com IA a partir das fotos";
const AVISO_OBRA = "fotos reais do antes e do depois da obra";
// pacote visual para ramo novo sem pacote próprio (a tabela completa está em references/ramos/novo-ramo.md, seção 3)
const PACOTE_PARA_RAMO = { piscina: "paisagismo", iluminacao: "paisagismo" };
const PACOTE_PADRAO = "reforma";
const ehImagem = (f) => EXTENSOES.includes(extname(f).toLowerCase());
const ordemNatural = (x, y) => x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" });

function imagensDaPasta(d) {
  return readdirSync(d, { withFileTypes: true })
    .filter((e) => e.isFile() && ehImagem(e.name) && !e.name.startsWith("."))
    .map((e) => e.name)
    .sort(ordemNatural)
    .map((n) => join(d, n));
}

function exemplosDisponiveis() {
  const d = join(SKILL_DIR, "exemplos");
  if (!existsSync(d)) return [];
  return readdirSync(d, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(d, e.name, "projeto.json")))
    .map((e) => e.name)
    .sort();
}

function criarPastas(raiz) {
  const d = pastas({ raiz });
  for (const k of ["originais", "preparadas", "guias", "referencias", "geradas", "prompts", "conferencia", "video", "entrega"]) {
    garantirPasta(d[k]);
  }
}

function copiarExemplo(dir, nome) {
  const lista = exemplosDisponiveis();
  const origem = join(SKILL_DIR, "exemplos", nome);
  if (!existsSync(join(origem, "projeto.json"))) {
    throw new Error(`Não existe o exemplo '${nome}'. Exemplos disponíveis: ${lista.length ? lista.join(", ") : "(nenhum)"}.`);
  }
  garantirPasta(dir);
  cpSync(origem, dir, { recursive: true, force: false, errorOnExist: false });
  criarPastas(dir);
  const p = carregarProjeto(dir);
  console.log(`Exemplo '${nome}' copiado para ${dir}`);
  const n = p.areas.reduce((s, a) => s + a.fotos.length, 0);
  console.log(`  ramo: ${p.ramo} | título: ${p.titulo || "(sem título)"} | ${n} foto${n > 1 ? "s" : ""}`);
  const temOriginais = p.areas.every((a) => a.fotos.every((f) => f.original && existsSync(join(dir, f.original))));
  if (temOriginais) {
    for (const f of folhaFotos(p)) console.log(`  Folha das fotos: ${f}`);
  }
}

// guia do ramo: o da pessoa (fora do plugin) vale mais que o da skill
function guiaDoRamo(ramo) {
  const daPessoa = join(pastaRamos(), `${ramo}.md`);
  const daSkill = join(SKILL_DIR, "references", "ramos", `${ramo}.md`);
  if (existsSync(daPessoa)) {
    if (existsSync(daSkill)) aviso(`o ramo '${ramo}' tem guia na sua pasta de ramos e na skill: vale o seu (${daPessoa}). Se o plugin passou a trazer esse ramo, compare os dois e apague o seu.`);
    return daPessoa;
  }
  if (existsSync(daSkill)) return daSkill;
  aviso(`ainda não existe guia do ramo '${ramo}'. Siga references/ramos/novo-ramo.md e grave o guia em ${daPessoa} (fora do plugin: a pasta do plugin é trocada a cada atualização).`);
  return null;
}

// pacote visual: o pedido, o de mesmo nome do ramo ou o padrão para ramo novo. Devolve o valor do campo "pacote"
// (null quando o pacote é o do próprio ramo e o campo não precisa existir)
function escolherPacote(ramo, pedido) {
  const existe = (n) => existsSync(join(pastaRamos(), `${n}.mjs`)) || existsSync(join(SKILL_DIR, "scripts", "ramos", `${n}.mjs`));
  const todos = () => [...new Set([...readdirSync(join(SKILL_DIR, "scripts", "ramos")).filter((f) => f.endsWith(".mjs")).map((f) => f.slice(0, -4)), ...ramosDaPessoa(".mjs")])].join(", ");
  if (pedido) {
    if (!/^[a-z0-9-]+$/.test(pedido) || !existe(pedido)) throw new Error(`--pacote: não há pacote visual '${pedido}'. Existem: ${todos()}.`);
    return pedido === ramo ? null : pedido;
  }
  if (existe(ramo)) return null;
  const escolhido = PACOTE_PARA_RAMO[ramo] || PACOTE_PADRAO;
  aviso(`o ramo '${ramo}' não tem pacote visual próprio: usei "pacote": "${escolhido}". Para outro, troque no projeto.json (tabela em references/ramos/novo-ramo.md, seção 3).`);
  return escolhido;
}

// título longo vai em duas linhas no gancho (o build escolhe o tamanho que cabe em cada uma)
function linhasDoGancho(t) {
  if (t.length <= 18 || !t.includes(" ")) return [t];
  const meio = t.length / 2;
  let melhor = -1;
  for (let i = t.indexOf(" "); i >= 0; i = t.indexOf(" ", i + 1)) if (melhor < 0 || Math.abs(i - meio) < Math.abs(melhor - meio)) melhor = i;
  return [t.slice(0, melhor).trim(), t.slice(melhor + 1).trim()];
}

function novo(dir, a) {
  const ramo = a.ramo;
  if (!ramo) throw new Error("Falta --ramo (ex.: --ramo paisagismo). Para copiar um exemplo pronto, use --exemplo <nome>.");
  if (!/^[a-z0-9-]+$/.test(ramo)) throw new Error("--ramo: use letras minúsculas sem acento, números e hífen (ex.: paisagismo).");
  const guia = guiaDoRamo(ramo);
  const pacote = escolherPacote(ramo, a.pacote);
  const orig = join(dir, "fotos-originais");
  let origens;
  let noLugar = false;
  if (a.fotos) {
    const lista = a.fotos.map((f) => resolve(f));
    for (const f of lista) if (!existsSync(f)) throw new Error(`Não achei ${f}.`);
    if (lista.length === 1 && statSync(lista[0]).isDirectory()) {
      origens = imagensDaPasta(lista[0]);
      if (!origens.length) throw new Error(`A pasta ${lista[0]} não tem fotos (${EXTENSOES.join(" ")}).`);
      noLugar = resolve(lista[0]) === resolve(orig);
    } else {
      for (const f of lista) {
        if (statSync(f).isDirectory()) throw new Error(`${f} é uma pasta. Passe a pasta sozinha em --fotos, ou só arquivos.`);
        if (!ehImagem(f)) throw new Error(`${f} não parece uma foto (${EXTENSOES.join(" ")}).`);
      }
      origens = lista;
    }
    if (!noLugar && existsSync(orig) && imagensDaPasta(orig).length) {
      throw new Error(`${orig} já tem fotos. Use outra pasta de projeto ou rode sem --fotos para usar as que estão lá.`);
    }
  } else {
    origens = existsSync(orig) ? imagensDaPasta(orig) : [];
    noLugar = true;
    if (!origens.length) throw new Error("Passe as fotos com --fotos <pasta ou arquivos> (ou coloque-as em fotos-originais/ e rode de novo).");
  }

  // mede antes de copiar: foto que o FFmpeg não abre para tudo aqui, sem deixar projeto pela metade
  const medidas = origens.map((f) => ({ f, ...dimensoes(f, { exif: true }) }));

  criarPastas(dir);
  const destinos = medidas.map((m, i) => {
    if (noLugar) return m.f;
    const dest = join(orig, `foto${i + 1}${extname(m.f).toLowerCase()}`);
    copyFileSync(m.f, dest);
    return dest;
  });

  const titulo = (a.titulo || "").trim();
  const TITULO = titulo.toUpperCase();
  const p = {
    versao: 1,
    ramo,
    ...(pacote ? { pacote } : {}),
    modo: "entrega",
    titulo,
    regiao: "",
    estilo: "",
    // sem tamanho nem posição: o build calcula o maior que cabe na área segura
    gancho: TITULO ? linhasDoGancho(TITULO).map((texto) => ({ texto })) : [],
    areas: destinos.map((d, i) => ({
      id: `area${i + 1}`,
      rotulo: "",
      pedido: "",
      proposta: "",
      fotos: [{
        id: `foto${i + 1}`,
        original: rel(dir, d),
        ...(noLugar ? {} : { nome_original: basename(medidas[i].f) }),
        recorte: null,
        borrar: [],
        guias: [],
        ancoras: [],
        muda: "",
        remove: [],
        camadas: ["depois"],
      }],
    })),
    final: {
      linhas: TITULO ? [{ texto: TITULO }] : [],
      aviso: { texto: a.obra ? AVISO_OBRA : AVISO_PROPOSTA },
    },
    trilha: null,
  };
  salvarProjeto({ ...p, raiz: dir });

  console.log(`Projeto criado em ${dir}`);
  console.log(`  ramo: ${ramo}${pacote ? ` (pacote visual: ${pacote})` : ""} | título: ${titulo || "(sem título: preencha 'titulo', 'gancho' e 'final.linhas')"}`);
  if (guia) console.log(`  guia do ramo: ${guia}`);
  console.log(`  ${destinos.length} fotos em fotos-originais/${noLugar ? " (usadas onde estavam)" : ""}:`);
  const comprimidas = [];
  medidas.forEach((m, i) => {
    const notas = [];
    if (m.w > m.h) notas.push("deitada: o recorte 2:3 corta muito dos lados, confira o 'recorte'");
    if (Math.min(m.w, m.h * (2 / 3)) < 768) notas.push("pequena: a qualidade vai cair");
    const sinal = sinalDeCompressao(m.f, m);
    if (sinal) {
      notas.push("comprimida: parece ter passado por app de mensagem");
      comprimidas.push({ nome: `foto${i + 1}`, sinal });
    }
    const chegou = noLugar ? basename(destinos[i]) : `${basename(m.f)} -> fotos-originais/${basename(destinos[i])}`;
    console.log(`    foto${i + 1}: ${chegou} ${m.w}x${m.h}${notas.length ? `  (${notas.join("; ")})` : ""}`);
  });
  const msgComprimidas = avisoComprimidas(comprimidas);
  if (msgComprimidas) aviso(msgComprimidas);
  for (const f of folhaFotos(carregarProjeto(dir))) console.log(`  Folha para olhar: ${f}`);
  console.log("  projeto.json tem uma área provisória por foto: agrupe as fotos do mesmo lugar numa área só e preencha");
  console.log("  rotulo, pedido, proposta, regiao, estilo, ancoras, muda, remove e borrar (placas, rostos, números de casa).");
  if (a.obra) {
    console.log("  Obra pronta: em cada par, a foto do antes fica em \"original\" e a do depois vai para \"depois_original\" da mesma");
    console.log("  foto (apague a área provisória que sobrou para a foto do depois).");
  }
}

executar(async () => {
  const a = lerArgs(process.argv.slice(2), { valores: ["ramo", "pacote", "titulo", "exemplo"], multiplos: ["fotos"], flags: ["obra"] });
  if (a._.length !== 1) {
    throw new Error('Uso: node novo_projeto.mjs <pasta> --ramo <ramo> [--pacote <pacote>] [--titulo "..."] [--fotos <pasta ou arquivos>] [--obra]  |  <pasta> --exemplo <nome>');
  }
  const dir = resolve(a._[0]);
  conferirDestino(dir); // dentro da pasta de trabalho guardada que sumiu: não recria
  if (existsSync(join(dir, "projeto.json"))) {
    throw new Error(`Já existe um projeto em ${dir} (projeto.json). Escolha outra pasta ou continue o projeto existente.`);
  }
  if (a.exemplo) {
    if (a.ramo || a.titulo || a.fotos || a.pacote || a.obra) aviso("com --exemplo, ignorei --ramo, --pacote, --titulo, --fotos e --obra (o exemplo já vem pronto).");
    copiarExemplo(dir, a.exemplo);
    return;
  }
  novo(dir, a);
});
