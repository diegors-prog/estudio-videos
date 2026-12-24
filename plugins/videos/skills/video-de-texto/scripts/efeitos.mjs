#!/usr/bin/env node
// Efeitos sonoros do vídeo animado.
//
//   node efeitos.mjs <pasta-video> <efeitos.json>   copia os efeitos usados da skill media-use para assets/sfx/,
//                                                   escreve os <audio> entre os marcadores do index.html
//   node efeitos.mjs <pasta-video> --conferir       confere todos os <audio> do index.html (duração, fim, sobreposição)
//   node efeitos.mjs --lista                        mostra os efeitos da media-use instalada (nome, duração, uso)
//
// efeitos.json: lista (ou { "efeitos": [...], "semente": 7 }) de itens de um destes jeitos:
//   { "t": 14.52, "mov": "entra", "forca": 2 }        por regra: o movimento e a força escolhem a família do som e
//                                                     um sorteio com semente escolhe o arquivo (lib/regras-som.mjs)
//   { "t": 14.52, "som": "pop", "vol": 0.25 }         som escolhido à mão (passa direto, sem sorteio nem limite)
//   t     segundo da AÇÃO visível na linha do tempo do vídeo; o script começa o clipe antes, pelo golpe do arquivo
//         (medido uma vez por arquivo e guardado em assets/sfx/golpes.json)
//   vol   0 a 1 (padrão: o da família, ou 0.3); golpe: opcional, sobrescreve o medido; nota: texto livre
//   semente: muda o sorteio (padrão: o nome da pasta do projeto, então o mesmo vídeo sempre sai igual)
// No index.html, dentro da composição raiz, deixe os dois marcadores (o script troca o que estiver entre eles):
//   <!-- efeitos:inicio -->
//   <!-- efeitos:fim -->
import { appendFileSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { acharSkillTerceiro, ffmpegBin, ffprobeBin, garantirPasta, lerJson, rodar } from "../../antes-e-depois/scripts/lib/projeto.mjs";
import { golpeDoEnvelope, resolver } from "./lib/regras-som.mjs";

const USO = [
  "Uso: node efeitos.mjs <pasta-video> <efeitos.json>",
  "     node efeitos.mjs <pasta-video> --conferir",
  "     node efeitos.mjs --lista",
].join("\n");

// atraso do começo do arquivo até o golpe audível, se a medição não der (medido à mão nos arquivos da media-use)
const GOLPE = { pop: 0.1, "key-press": 0.07, notification: 0.08, whoosh: 0.16, "whoosh-short": 0.16 };
const FAIXA_INICIAL = 11; // a trilha fica na 10
const FAIXA_MAX = 29;
const INI = "<!-- efeitos:inicio -->";
const FIM = "<!-- efeitos:fim -->";

function pastaSfx() {
  const skill = acharSkillTerceiro("media-use");
  if (!skill) {
    throw new Error("Não achei a skill media-use instalada (é dela que vêm os efeitos). Peça ao Claude para rodar a skill preparar, que instala as skills da HyperFrames.");
  }
  const d = join(skill, "audio", "assets", "sfx");
  if (!existsSync(join(d, "manifest.json"))) throw new Error(`A media-use instalada não tem audio/assets/sfx/manifest.json (${skill}). Atualize as skills da HyperFrames.`);
  return d;
}

function manifesto(d) {
  return lerJson(join(d, "manifest.json"));
}

function duracaoArquivo(arq) {
  const r = rodar(ffprobeBin(), ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", arq]);
  const n = Number(String(r.stdout).trim());
  if (!(n > 0)) throw new Error(`Não consegui medir a duração de ${arq}.`);
  return n;
}

const r2 = (x) => Math.round(x * 100) / 100;
const fmt = (x) => String(r2(x));
const escapar = (s) => String(s).replace(/--/g, "- -").replace(/[<>]/g, "");

function lerIndex(pastaVideo) {
  const arq = join(pastaVideo, "index.html");
  if (!existsSync(arq)) throw new Error(`Não achei ${arq}. Passe a pasta do projeto HyperFrames (a que tem o index.html).`);
  return { arq, html: readFileSync(arq, "utf8") };
}

// duração da composição raiz (primeiro elemento com data-composition-id e data-duration)
function duracaoTotal(html) {
  const m = html.match(/<[^>]*data-composition-id="[^"]*"[^>]*>/);
  const d = m && m[0].match(/data-duration="([\d.]+)"/);
  return d ? Number(d[1]) : NaN;
}

function atributos(tag) {
  const out = {};
  for (const m of tag.matchAll(/([\w-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) out[m[1]] = m[3] ?? m[4];
  return out;
}

function listar() {
  const d = pastaSfx();
  const man = manifesto(d);
  console.log(`Efeitos em ${d}:`);
  for (const [nome, v] of Object.entries(man)) {
    console.log(`  ${nome.padEnd(17)} ${String(v.duration).padStart(5)} s  ${String(v.description || "").slice(0, 110)}`);
  }
  console.log("Na biblioteca, click = click-soft e whoosh = whoosh-short (mesmo arquivo). Clique forte: key-press.");
}

// golpe medido uma vez por arquivo (o cache vale enquanto o tamanho do arquivo não muda)
function golpes(destino) {
  const arq = join(destino, "golpes.json");
  let cache = {};
  try {
    cache = existsSync(arq) ? JSON.parse(readFileSync(arq, "utf8")) : {};
  } catch {
    cache = {};
  }
  let mudou = false;
  const medir = (arquivo) => {
    const caminho = join(destino, arquivo);
    const bytes = existsSync(caminho) ? statSync(caminho).size : -1;
    const c = cache[arquivo];
    if (c && c.bytes === bytes && Number.isFinite(c.golpe)) return c.golpe;
    const r = spawnSync(ffmpegBin(), ["-v", "error", "-nostdin", "-t", "15", "-i", caminho, "-vn", "-ac", "1", "-ar", "8000", "-f", "f32le", "-"], { maxBuffer: 64 * 1024 * 1024, windowsHide: true });
    if (r.error || r.status !== 0 || !r.stdout || r.stdout.length < 160) return null;
    const am = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4));
    const n = 40; // 5 ms
    const rms = new Float32Array(Math.floor(am.length / n));
    for (let i = 0; i < rms.length; i++) {
      let s = 0;
      for (let k = 0; k < n; k++) s += am[i * n + k] ** 2;
      rms[i] = Math.sqrt(s / n);
    }
    const g = golpeDoEnvelope(rms, 0.005);
    cache[arquivo] = { golpe: g, bytes };
    mudou = true;
    return g;
  };
  const gravar = () => {
    if (mudou) writeFileSync(arq, JSON.stringify({ _leia: "GERADO pelo efeitos.mjs: segundo em que cada som bate (medido no arquivo). Apague para medir de novo.", ...cache }, null, 2) + "\n");
  };
  return { medir, gravar };
}

function aplicar(pastaVideo, arqLista) {
  const { arq, html } = lerIndex(pastaVideo);
  const a = html.indexOf(INI);
  const b = html.indexOf(FIM);
  if (a < 0 || b < a) {
    throw new Error(`O index.html não tem os marcadores. Coloque dentro da composição raiz, depois da trilha:\n  ${INI}\n  ${FIM}`);
  }
  const bruto = lerJson(resolve(arqLista));
  const pedidos = Array.isArray(bruto) ? bruto : bruto.efeitos;
  if (!Array.isArray(pedidos) || !pedidos.length) throw new Error(`${arqLista}: a lista de efeitos está vazia.`);
  const total = duracaoTotal(html);
  const origem = pastaSfx();
  const man = manifesto(origem);
  const semente = (!Array.isArray(bruto) && bruto.semente != null ? bruto.semente : basename(resolve(pastaVideo)));
  const { lista, calados } = resolver(pedidos, { semente, disponiveis: new Set(Object.keys(man)) });
  if (!lista.length) throw new Error(`${arqLista}: o limite de densidade calou todos os efeitos.`);
  const destino = garantirPasta(join(pastaVideo, "assets", "sfx"));
  const copiados = [];
  const G = golpes(destino);

  const clipes = lista.map((e, i) => {
    const nome = String(e.som || "").replace(/\.mp3$/i, "");
    const item = man[nome];
    if (!item) throw new Error(`efeito ${i + 1}: '${e.som}' não existe na media-use. Veja os nomes com: node efeitos.mjs --lista`);
    const t = Number(e.t);
    if (!Number.isFinite(t) || t < 0) throw new Error(`efeito ${i + 1} (${nome}): 't' precisa ser o segundo da ação (número >= 0).`);
    const arquivo = item.file || `${nome}.mp3`;
    const dest = join(destino, arquivo);
    if (!existsSync(dest)) {
      copyFileSync(join(origem, arquivo), dest);
      copiados.push(arquivo);
    }
    const dur = Number(item.duration) > 0 ? Number(item.duration) : duracaoArquivo(dest);
    const medido = typeof e.golpe === "number" ? null : G.medir(arquivo);
    const golpe = typeof e.golpe === "number" ? e.golpe : medido ?? GOLPE[nome] ?? 0;
    const vol = typeof e.vol === "number" ? Math.max(0, Math.min(1, e.vol)) : 0.3;
    const inicio = r2(Math.max(0, t - golpe));
    return { nome, arquivo, inicio, dur: r2(dur), vol, nota: e.nota || "" };
  });
  G.gravar();
  const creditos = creditar(origem, destino, copiados);

  // faixas: a primeira (a partir da 11) em que o clipe não encosta no anterior
  const fimFaixa = new Map();
  const ordem = clipes.map((c, i) => i).sort((x, y) => clipes[x].inicio - clipes[y].inicio);
  for (const i of ordem) {
    const c = clipes[i];
    let f = FAIXA_INICIAL;
    while ((fimFaixa.get(f) ?? -1) > c.inicio + 1e-6) f++;
    if (f > FAIXA_MAX) throw new Error(`Efeitos demais ao mesmo tempo perto de ${c.inicio} s. Tire algum.`);
    c.faixa = f;
    fimFaixa.set(f, c.inicio + c.dur);
  }

  const avisos = [];
  const linhas = ordem.map((i, k) => {
    const c = clipes[i];
    let dur = c.dur;
    if (Number.isFinite(total) && c.inicio + dur > total) {
      dur = r2(total - c.inicio);
      avisos.push(`${c.nome} em ${c.inicio} s passava do fim do vídeo (${total} s): cortado para ${dur} s.`);
    }
    const id = `sfx-${String(k + 1).padStart(2, "0")}`;
    const nota = c.nota ? `<!-- ${escapar(c.nota)} -->` : "";
    return `<audio id="${id}" class="clip" src="assets/sfx/${c.arquivo}" data-start="${fmt(c.inicio)}" data-duration="${fmt(dur)}" data-volume="${c.vol}" data-track-index="${c.faixa}"></audio>${nota}`;
  });
  const recuo = (html.slice(0, a).match(/[ \t]*$/) || [""])[0];
  const bloco = `${INI}\n${linhas.map((l) => recuo + l).join("\n")}\n${recuo}${FIM}`;
  writeFileSync(arq, html.slice(0, a) + bloco + html.slice(b + FIM.length));
  console.log(`${linhas.length} efeitos escritos em ${arq} (faixas ${FAIXA_INICIAL} a ${Math.max(...clipes.map((c) => c.faixa))}).`);
  console.log(
    copiados.length
      ? `${copiados.length} arquivo(s) copiado(s) para ${destino} (${copiados.join(", ")}); ${creditos}`
      : `Nenhum arquivo copiado: os efeitos já estavam em ${destino} (ficaram como estão). ${creditos}`,
  );
  for (const v of avisos) console.log(`aviso: ${v}`);
  if (calados.length) console.log(`calados pelo limite de densidade: ${calados.join("; ")}`);
  // a conferência olha todos os <audio>; o que não é destes efeitos (a trilha, por exemplo) vira aviso, não erro
  const nossos = new Set(linhas.map((l, k) => `sfx-${String(k + 1).padStart(2, "0")}`));
  conferir(pastaVideo, nossos);
}

// CREDITS.md de assets/sfx/: no primeiro uso, o da media-use; depois, só ganha uma linha por arquivo copiado agora
// que ele ainda não cita (o que a pessoa escreveu ali, como um ganho aplicado num som, fica).
function creditar(origem, destino, copiados) {
  const de = join(origem, "CREDITS.md");
  const para = join(destino, "CREDITS.md");
  if (!existsSync(para)) {
    if (!existsSync(de)) return "sem CREDITS.md na media-use.";
    copyFileSync(de, para);
    return "CREDITS.md da media-use copiado (Pixabay, sem crédito obrigatório).";
  }
  const atual = readFileSync(para, "utf8");
  const novos = copiados.filter((f) => !atual.includes(f));
  if (!novos.length) return "CREDITS.md mantido como estava.";
  const linhas = novos.map((f) => `- \`${f}\`: skill media-use da HyperFrames (Pixabay Content License, sem crédito obrigatório)`);
  appendFileSync(para, (atual.endsWith("\n") ? "" : "\n") + linhas.join("\n") + "\n");
  return `CREDITS.md mantido, com ${novos.length} linha(s) nova(s) no fim.`;
}

// nossos: ids dos <audio> que acabaram de ser escritos (no aplicar). Com ele, problema em outro áudio só avisa e a
// saída é 0; problema num dos nossos sai com 2 (os efeitos foram escritos, mas precisam de ajuste).
function conferir(pastaVideo, nossos = null) {
  const { html } = lerIndex(pastaVideo);
  const total = duracaoTotal(html);
  const tags = [...html.matchAll(/<audio\b[^>]*>/g)].map((m) => atributos(m[0]));
  const problemas = [];
  const porFaixa = new Map();
  const quem = [];
  const anota = (ids, msg) => {
    problemas.push(msg);
    quem.push(ids);
  };
  for (const t of tags) {
    const id = t.id || t.src || "(audio sem id)";
    const ini = Number(t["data-start"] ?? 0);
    const dur = Number(t["data-duration"]);
    if (!t["data-duration"]) anota([id], `${id}: sem data-duration (o clipe iria até o fim do vídeo).`);
    if (t.src && !/^(https?:|data:)/.test(t.src) && !existsSync(join(pastaVideo, t.src))) anota([id], `${id}: arquivo ${t.src} não existe.`);
    if (Number.isFinite(dur) && Number.isFinite(total) && ini + dur > total + 0.01) {
      anota([id], `${id}: termina em ${fmt(ini + dur)} s, depois do fim do vídeo (${total} s).`);
    }
    const f = t["data-track-index"] ?? "?";
    if (!porFaixa.has(f)) porFaixa.set(f, []);
    porFaixa.get(f).push({ id, ini, fim: ini + (Number.isFinite(dur) ? dur : Infinity) });
  }
  for (const [f, l] of porFaixa) {
    l.sort((x, y) => x.ini - y.ini);
    for (let i = 1; i < l.length; i++) {
      if (l[i].ini < l[i - 1].fim - 1e-6) anota([l[i - 1].id, l[i].id], `faixa ${f}: ${l[i - 1].id} e ${l[i].id} se sobrepõem em ${fmt(l[i].ini)} s.`);
    }
  }
  console.log(`${tags.length} clipes de áudio conferidos (vídeo de ${Number.isFinite(total) ? total : "?"} s).`);
  if (!problemas.length) {
    console.log("ok: nenhum clipe passa do fim e não há sobreposição na mesma faixa.");
    return;
  }
  const deles = nossos ? problemas.filter((p, i) => quem[i].some((id) => nossos.has(id))) : problemas;
  const outros = problemas.filter((p) => !deles.includes(p));
  for (const p of deles) console.log(`  - ${p}`);
  for (const p of outros) console.log(`aviso (não é dos efeitos, que foram escritos): ${p}`);
  if (deles.length) process.exitCode = 2;
}

try {
  const args = process.argv.slice(2);
  if (args[0] === "--lista") listar();
  else if (args.length === 2 && args[1] === "--conferir") conferir(resolve(args[0]));
  else if (args.length === 2) aplicar(resolve(args[0]), args[1]);
  else {
    console.log(USO);
    process.exitCode = args.length ? 1 : 0;
  }
} catch (e) {
  console.error(`erro: ${e.message}`);
  process.exitCode = 1;
}
