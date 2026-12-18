#!/usr/bin/env node
// Trilha do vídeo.
//   buscar "<consulta>" [--limite N]     lista músicas do catálogo da HeyGen (login grátis e pessoal na CLI da HyperFrames)
//   baixar "<consulta>" <id> <projeto>   baixa a música escolhida (pela mesma consulta) para
//                                        <projeto>/video/assets/bgm/track.mp3, preenche projeto.trilha e mede
//   baixar "<consulta>" <id> --saida <arquivo>
//                                        o mesmo, sem projeto antes-e-depois: grava no arquivo pedido e mede
//                                        (a video-de-texto usa assim)
//   medir <arquivo> [--duracao N] [--json]
//                                        RMS por segundo: onde começa o corpo da música, se há silêncio no início
//                                        e se cobre a duração pedida (N = segundos do vídeo)
//   usar <arquivo> <projeto>             usa um arquivo local (ex.: baixado da Pixabay Music) no mesmo lugar,
//                                        preenche projeto.trilha e mede
//   usar <arquivo> --saida <arquivo>     o mesmo, sem projeto: copia (ou converte para MP3) no arquivo pedido e mede
// A consulta vai em inglês e descreve o clima, não o gênero (ex.: "uplifting warm acoustic background, hopeful").
// O acesso ao catálogo vem da skill media-use instalada (audio/scripts/lib/heygen.mjs).
// A música baixada é de uso de quem baixou: não redistribua o arquivo.
import { copyFileSync, existsSync, renameSync, rmSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { SKILL_DIR, acharSkillTerceiro, carregarProjeto, ffmpegBin, ffprobeBin, garantirPasta, rodar } from "./lib/projeto.mjs";
import { aviso, executar, lerArgs, num, rel, salvarProjeto } from "./lib/cli.mjs";

const ARQ_TRILHA = "video/assets/bgm/track.mp3";
const SILENCIO = -50; // dB RMS: abaixo disso o segundo conta como silêncio
const FADE_FIM = 1.5; // o build some com a trilha nos últimos 1,5 s
const LIMITE_MAX = 50; // o buscar mostra até 50; o baixar procura o id entre os mesmos 50

const USO = [
  'Uso: node trilha.mjs buscar "<consulta>" [--limite N]',
  '     node trilha.mjs baixar "<consulta>" <id> <projeto>  |  baixar "<consulta>" <id> --saida <arquivo>',
  "     node trilha.mjs medir <arquivo> [--duracao N] [--json]",
  "     node trilha.mjs usar <arquivo> <projeto>  |  usar <arquivo> --saida <arquivo>",
].join("\n");

function semLogin(e) {
  const msg = String((e && e.message) || e || "");
  const hf = join(SKILL_DIR, "scripts", "hf.mjs");
  const trilha = join(SKILL_DIR, "scripts", "trilha.mjs");
  return [
    `${/expired|refresh/i.test(msg) ? "O login da HeyGen expirou." : "Sem login no catálogo de músicas da HeyGen."} ` +
      "Faça o login grátis da CLI da HyperFrames (abre o navegador) com:",
    `  node "${hf}" . auth login`,
    "Depois rode este comando de novo. Sem login, baixe uma música da Pixabay Music e use:",
    `  node "${trilha}" usar <arquivo> <projeto>`,
  ].join("\n");
}

// carrega o heygen.mjs da media-use e as credenciais da pessoa
async function catalogo() {
  const skill = acharSkillTerceiro("media-use");
  if (!skill) {
    throw new Error(
      "Não achei a skill media-use instalada (é ela que dá acesso ao catálogo de músicas). Peça ao Claude para rodar a skill " +
        "preparar, que instala as skills da HyperFrames, ou use uma música baixada da Pixabay Music com: trilha.mjs usar <arquivo> <projeto>",
    );
  }
  const lib = join(skill, "audio", "scripts", "lib", "heygen.mjs");
  if (!existsSync(lib)) throw new Error(`A media-use instalada não tem audio/scripts/lib/heygen.mjs (${skill}). Atualize as skills da HyperFrames.`);
  const mod = await import(pathToFileURL(lib).href);
  // A media-use é de terceiros: se as funções mudaram de nome, dizer isso, em vez de um TypeError em inglês.
  const faltando = ["heygenAuthHeaders", "searchSounds", "downloadTo"].filter((f) => typeof mod[f] !== "function");
  if (faltando.length) {
    throw new Error(`A media-use instalada mudou por dentro (não tem ${faltando.join(" nem ")} em ${lib}), e o catálogo da HeyGen não dá para usar daqui. Use uma música baixada da Pixabay Music com: trilha.mjs usar <arquivo> <projeto>`);
  }
  let headers;
  try {
    headers = mod.heygenAuthHeaders();
  } catch (e) {
    throw new Error(semLogin(e));
  }
  return { mod, headers };
}

async function procurar(consulta, limite) {
  const { mod, headers } = await catalogo();
  try {
    return { mod, lista: await mod.searchSounds(consulta, "music", headers, { limit: limite }) };
  } catch (e) {
    if (e && (e.status === 401 || e.status === 403)) throw new Error(semLogin(e));
    const motivo = typeof mod.heygenMessage === "function" ? mod.heygenMessage(e) : e.message;
    throw new Error(`Não consegui buscar no catálogo da HeyGen: ${motivo}`);
  }
}

const idDe = (r) => String(r.id ?? r.sound_id ?? "");
const nomeDe = (r) => r.name ?? r.title ?? "(sem nome)";

function infoAudio(arq) {
  const r = rodar(ffprobeBin(), ["-v", "error", "-show_entries", "format=duration:stream=codec_type,codec_name,sample_rate,channels", "-of", "json", arq]);
  const j = JSON.parse(r.stdout || "{}");
  const a = (j.streams || []).find((s) => s.codec_type === "audio");
  if (!a) throw new Error(`${arq} não tem áudio.`);
  return { codec: a.codec_name, taxa: Number(a.sample_rate), canais: a.channels, duracao: Number((j.format || {}).duration) || 0 };
}

// RMS (dB) de cada segundo, via astats
function rmsPorSegundo(arq) {
  const r = rodar(ffmpegBin(), [
    "-hide_banner", "-nostdin", "-nostats", "-i", arq, "-vn", "-af",
    "aresample=48000,asetnsamples=n=48000:p=0,astats=metadata=1:reset=1,ametadata=mode=print:key=lavfi.astats.Overall.RMS_level",
    "-f", "null", "-",
  ]);
  const out = [];
  for (const m of (r.stderr || "").matchAll(/lavfi\.astats\.Overall\.RMS_level=(\S+)/g)) {
    const v = Number(m[1]);
    out.push(Number.isFinite(v) ? v : -120);
  }
  return out;
}

function analisarTrilha(arq, duracaoPedida) {
  const info = infoAudio(arq);
  const v = rmsPorSegundo(arq);
  const audiveis = v.filter((x) => x > -60).sort((a, b) => a - b);
  const res = { arquivo: arq, ...info, rms: v.map((x) => Math.round(x * 10) / 10) };
  if (!audiveis.length) return { ...res, mudo: true };
  const nivel = audiveis[Math.min(audiveis.length - 1, Math.floor(audiveis.length * 0.75))];
  const limiar = nivel - 6;
  let silencioInicio = 0;
  while (silencioInicio < v.length && v[silencioInicio] < SILENCIO) silencioInicio++;
  let silencioFim = 0;
  while (silencioFim < v.length && v[v.length - 1 - silencioFim] < SILENCIO) silencioFim++;
  let ini = v.findIndex((x, i) => x >= limiar && (v[i + 1] ?? x) >= limiar && (v[i + 2] ?? x) >= limiar);
  if (ini < 0) ini = silencioInicio;
  let fim = v.length - 1;
  while (fim > ini && v[fim] < limiar) fim--;
  const corpo = { inicio: ini, fim: Math.min(info.duracao || v.length, fim + 1), nivel: Math.round(nivel * 10) / 10, limiar: Math.round(limiar * 10) / 10 };
  Object.assign(res, { corpo, silencioInicio, silencioFim });
  // sugestão de 'inicio' no projeto: pula o silêncio; se a introdução for fraca e a música aguentar, começa no corpo
  let sugestao = silencioInicio;
  if (duracaoPedida) {
    const cobre = (s) => s + duracaoPedida <= (info.duracao || v.length) + 0.01 && s + duracaoPedida - FADE_FIM <= corpo.fim;
    res.duracaoPedida = duracaoPedida;
    res.cobreDoInicio = cobre(silencioInicio);
    res.cobreDoCorpo = cobre(ini);
    if (ini > silencioInicio && res.cobreDoCorpo) sugestao = ini;
    res.cobre = res.cobreDoInicio || res.cobreDoCorpo;
  }
  res.sugestaoInicio = sugestao;
  return res;
}

function imprimirAnalise(a) {
  console.log(`Trilha: ${a.arquivo}`);
  console.log(`  ${num(a.duracao)} s, ${a.codec}, ${a.taxa} Hz, ${a.canais === 1 ? "mono" : a.canais === 2 ? "estéreo" : `${a.canais} canais`}`);
  if (a.mudo) {
    console.log("  A música está muda (nenhum segundo acima de -60 dB). Escolha outra.");
    return;
  }
  const passo = Math.max(1, Math.ceil(a.rms.length / 180));
  console.log("  RMS por segundo (dB):");
  for (let i = 0; i < a.rms.length; i += passo) {
    const x = a.rms[i];
    const barra = "#".repeat(Math.max(0, Math.min(40, Math.round(((x + 60) / 54) * 40))));
    const marca = i === a.corpo.inicio ? "  <- começa o corpo" : i === a.corpo.fim - 1 ? "  <- último segundo do corpo" : "";
    console.log(`  ${String(i).padStart(4)}s ${num(x).padStart(6)}  ${barra}${marca}`);
  }
  console.log(`  Nível típico do corpo: ${num(a.corpo.nivel)} dB RMS (o corpo é o trecho acima de ${num(a.corpo.limiar)} dB).`);
  console.log(`  Silêncio no início: ${a.silencioInicio ? `sim, ${a.silencioInicio} s` : "não"}.${a.silencioFim ? ` Silêncio no fim: ${a.silencioFim} s.` : ""}`);
  if (a.corpo.inicio > a.silencioInicio) console.log(`  Introdução mais baixa até ${a.corpo.inicio} s; o corpo vai de ${a.corpo.inicio} s a ${a.corpo.fim} s.`);
  else console.log(`  O corpo começa logo (${a.corpo.inicio} s) e vai até ${a.corpo.fim} s.`);
  if (a.duracaoPedida) {
    const n = num(a.duracaoPedida);
    console.log(
      `  Para ${n} s de vídeo: ${a.cobreDoInicio ? "cobre" : "NÃO cobre"} começando em ${a.silencioInicio} s` +
        `${a.corpo.inicio > a.silencioInicio ? `; ${a.cobreDoCorpo ? "cobre" : "NÃO cobre"} começando no corpo (${a.corpo.inicio} s)` : ""}.`,
    );
    if (!a.cobre) console.log("  A música acaba ou perde força antes do fim do vídeo: escolha outra mais longa.");
  } else {
    console.log("  Passe --duracao <segundos do vídeo> para saber se ela cobre o vídeo inteiro.");
  }
  console.log(`  Sugestão para projeto.json: "trilha": { ..., "inicio": ${a.sugestaoInicio} }`);
}

// grava a trilha em 'destino' (caminho absoluto, .mp3): copia se já é mp3, senão converte para mp3 de verdade;
// sem o codificador mp3, mantém o formato original ao lado. Devolve o caminho gravado.
function gravarEm(origem, destino) {
  garantirPasta(dirname(destino));
  const info = infoAudio(origem);
  if (info.codec === "mp3") {
    if (resolve(origem) !== resolve(destino)) copyFileSync(origem, destino);
    return destino;
  }
  const tmp = `${destino}.tmp.mp3`;
  try {
    rodar(ffmpegBin(), ["-hide_banner", "-loglevel", "error", "-nostdin", "-y", "-i", origem, "-vn", "-c:a", "libmp3lame", "-q:a", "2", tmp]);
    renameSync(tmp, destino);
    return destino;
  } catch (e) {
    rmSync(tmp, { force: true });
    const ext = extname(origem).toLowerCase() || ".wav";
    const alt = join(dirname(destino), `${basename(destino, extname(destino))}${ext === ".mp3" ? ".audio" : ext}`);
    copyFileSync(origem, alt);
    aviso(`não consegui converter para mp3 (${info.codec}); usei o arquivo como veio: ${basename(alt)}.`);
    return alt;
  }
}

// no projeto antes-e-depois: video/assets/bgm/track.mp3; devolve o caminho relativo ao projeto
function gravarTrilha(origem, raiz) {
  return rel(raiz, gravarEm(origem, join(raiz, ARQ_TRILHA)));
}

// --saida: só o arquivo, sem projeto.json (precisa terminar em .mp3)
function destinoSaida(saida) {
  const d = resolve(saida);
  if (extname(d).toLowerCase() !== ".mp3") throw new Error(`--saida precisa terminar em .mp3 (veio ${saida}).`);
  return d;
}

function preencher(p, arquivo, inicio, fonte) {
  const volume = p.trilha && typeof p.trilha.volume === "number" ? p.trilha.volume : 0.75;
  p.trilha = { arquivo, volume, inicio, fonte };
  salvarProjeto(p);
  console.log(`projeto.json: "trilha": { "arquivo": "${arquivo}", "volume": ${volume}, "inicio": ${inicio} }`);
}

async function buscar(consulta, limite) {
  const { lista } = await procurar(consulta, limite);
  if (!lista.length) {
    console.log(`Nada encontrado para "${consulta}". Tente descrever o clima com outras palavras, em inglês.`);
    return;
  }
  console.log(`Músicas para "${consulta}" (copie o id para baixar):`);
  lista.forEach((r, i) => {
    const extra = [r.duration ? `${num(r.duration)} s` : null, r.bpm ?? r.tempo ? `${r.bpm ?? r.tempo} bpm` : null].filter(Boolean).join(", ");
    console.log(`${String(i + 1).padStart(2)}. id ${idDe(r)}  ${nomeDe(r)}${extra ? `  (${extra})` : ""}`);
    if (r.description) console.log(`    ${String(r.description).replace(/\s+/g, " ").slice(0, 240)}`);
  });
}

// baixa para o projeto antes-e-depois (dir) ou para o arquivo de --saida (sem projeto)
async function baixar(consulta, id, dir, saida) {
  const p = saida ? null : carregarProjeto(dir);
  const destino = saida ? destinoSaida(saida) : null;
  const { mod, lista } = await procurar(consulta, LIMITE_MAX);
  const r = lista.find((x) => idDe(x) === String(id));
  if (!r) throw new Error(`Não achei o id ${id} na busca "${consulta}". Rode 'buscar' com a mesma consulta e copie o id de lá.`);
  if (!r.audio_url) throw new Error("O catálogo não devolveu o endereço do áudio dessa música. Tente outra.");
  const pastaTmp = garantirPasta(saida ? dirname(destino) : join(p.raiz, "video", "assets", "bgm"));
  const tmp = join(pastaTmp, `.baixando-${Date.now()}`);
  const fonte = `catálogo HeyGen: ${nomeDe(r)} (id ${idDe(r)})`;
  try {
    await mod.downloadTo(r.audio_url, tmp);
    if (saida) {
      const gravado = gravarEm(tmp, destino);
      console.log(`Trilha gravada em ${gravado} (${fonte}). Anote no REVIEW.md o nome, o autor, a origem e a licença.`);
      imprimirAnalise(analisarTrilha(gravado));
      return;
    }
    const arquivo = gravarTrilha(tmp, p.raiz);
    const a = analisarTrilha(join(p.raiz, arquivo));
    preencher(p, arquivo, a.sugestaoInicio, fonte);
    imprimirAnalise(a);
  } finally {
    rmSync(tmp, { force: true });
  }
}

function usar(arq, dir, saida) {
  const origem = resolve(arq);
  if (!existsSync(origem)) throw new Error(`Não achei ${origem}.`);
  if (saida) {
    const gravado = gravarEm(origem, destinoSaida(saida));
    console.log(`Trilha gravada em ${gravado} (arquivo local: ${basename(origem)}).`);
    imprimirAnalise(analisarTrilha(gravado));
    return;
  }
  const p = carregarProjeto(dir);
  const arquivo = gravarTrilha(origem, p.raiz);
  const a = analisarTrilha(join(p.raiz, arquivo));
  preencher(p, arquivo, a.sugestaoInicio, `arquivo local: ${basename(origem)}`);
  imprimirAnalise(a);
}

executar(async () => {
  const a = lerArgs(process.argv.slice(2), { valores: ["duracao", "limite", "saida"], flags: ["json"] });
  const [cmd, ...resto] = a._;
  if (cmd === "buscar" && resto.length === 1) {
    const limite = a.limite ? Math.max(1, Math.min(LIMITE_MAX, Number(a.limite) || 8)) : 8;
    return buscar(resto[0], limite);
  }
  if (cmd === "baixar" && resto.length === 3 && !a.saida) return baixar(resto[0], resto[1], resto[2]);
  if (cmd === "baixar" && resto.length === 2 && a.saida) return baixar(resto[0], resto[1], null, a.saida);
  if (cmd === "usar" && resto.length === 2 && !a.saida) return usar(resto[0], resto[1]);
  if (cmd === "usar" && resto.length === 1 && a.saida) return usar(resto[0], null, a.saida);
  if (cmd === "medir" && resto.length === 1) {
    const arq = resolve(resto[0]);
    if (!existsSync(arq)) throw new Error(`Não achei ${arq}.`);
    let duracao;
    if (a.duracao !== undefined) {
      duracao = Number(String(a.duracao).replace(",", "."));
      if (!(duracao > 0)) throw new Error("--duracao deve ser um número de segundos (ex.: 59.1).");
    }
    const r = analisarTrilha(arq, duracao);
    if (a.json) console.log(JSON.stringify(r, null, 2));
    else imprimirAnalise(r);
    return;
  }
  throw new Error(USO);
});
