#!/usr/bin/env node
// Monta a pasta entrega/ para o cliente:
//   <titulo>[-<ramo>].mp4          o vídeo (de --video, ou o mp4 mais novo em video/renders/); o ramo só entra no
//                                  nome quando o título não o traz
//   NN-<foto>-depois.jpg           a proposta (ou a foto real da obra pronta) de cada foto, a imagem 2:3 inteira em uso
//                                  (o composto do compor.mjs, quando houver; composto velho dá aviso)
//   NN-<foto>-antes-e-depois.jpg   antes | depois lado a lado, com ANTES e DEPOIS escritos (se o FFmpeg escrever texto)
//   NN-<foto>-<camada>.jpg         noite ou decor, quando houver
//   REVIEW.md                      inicial: pedido, tabela de cenas com as notas, as notas de trabalho de
//                                  conferencia/notas-review.md, aviso e lacunas "(preencha ...)" para completar.
//                                  Sem vídeo e sem build (video/resolvido.json), sai no modelo "só imagens".
//                                  Um REVIEW.md que já exista não é sobrescrito (sem as seções do modelo, o modelo vai
//                                  para REVIEW.novo.md).
// NN segue a ordem das cenas do vídeo. Não apaga nada: avisa quando há arquivos antigos que não são desta entrega.
// O vídeo precisa ter a duração do projeto (total de video/resolvido.json, ± 0,1 s): um render velho ou de outro
// projeto é recusado, a não ser com --mesmo-assim.
// Uso: node entregar.mjs <projeto> [--video <mp4>] [--mesmo-assim]
import { copyFileSync, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import {
  arquivoFinal, arquivoVideo, avisoCompostoVelho, camadas, carregarProjeto, depoisReal, ffprobeBin, fotos, garantirPasta, lerJson, pastas, rodar,
} from "./lib/projeto.mjs";
import { aviso, executar, lerArgs, num, slug } from "./lib/cli.mjs";
import { JPG, avisarSemTexto, dimensoes, ehDoisTres, ff, textoDisponivel, textoFiltro } from "./lib/imagem.mjs";

const LARANJA = "0xFF6A1F";
const NOTAS = "notas-review.md"; // em conferencia/: o que foi presumido, avisos aceitos e decisões, anotados no caminho

function maisNovo(dir, ext) {
  if (!existsSync(dir)) return null;
  const arqs = readdirSync(dir)
    .filter((n) => n.toLowerCase().endsWith(ext))
    .map((n) => ({ arq: join(dir, n), t: statSync(join(dir, n)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  return arqs.length ? arqs[0].arq : null;
}

// imagem de trabalho em uso (2:3; o composto, quando houver) ou, se faltar, a do vídeo (1080x1920)
function fonte(p, fotoId, camada) {
  const velho = avisoCompostoVelho(p, fotoId, camada);
  if (velho) aviso(velho);
  const a = arquivoFinal(p, fotoId, camada);
  if (existsSync(a)) return a;
  const v = arquivoVideo(p, fotoId, camada);
  return existsSync(v) ? v : null;
}

function paraJpg(origem, destino) {
  ff(["-i", origem, "-vf", "setsar=1,format=yuvj444p", ...JPG, destino]);
}

// antes | depois com 6 px de laranja no meio; metades 2:3 (720x1080) ou 9:16 se vierem do vídeo
function comparativo(antes, depois, destino) {
  const hw = ehDoisTres(dimensoes(antes)) && ehDoisTres(dimensoes(depois)) ? 720 : 608;
  const metade = `scale=${hw}:1080:force_original_aspect_ratio=increase:flags=lanczos,crop=${hw}:1080,setsar=1,format=rgb24`;
  const grafo = [`[0:v]${metade},pad=iw+6:ih:0:0:color=${LARANJA}[a]`, `[1:v]${metade}[b]`, "[a][b]hstack=inputs=2[c]"];
  const texto = textoDisponivel();
  if (texto) {
    const antesT = textoFiltro("ANTES", { x: 34, y: 34, tamanho: 52, cor: "0x1A1A1A", borda: 0, caixa: "0xF4EFE6@0.94", bordaCaixa: 14 });
    const depoisT = textoFiltro("DEPOIS", { x: hw + 6 + 34, y: 34, tamanho: 52, cor: "white", borda: 0, caixa: `${LARANJA}@0.96`, bordaCaixa: 14 });
    grafo.push(`[c]${antesT},${depoisT},format=yuvj444p[o]`);
  } else {
    avisarSemTexto();
    grafo.push("[c]format=yuvj444p[o]");
  }
  ff(["-i", antes, "-i", depois, "-filter_complex", grafo.join(";"), "-map", "[o]", ...JPG, destino], { texto });
}

const celula = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();

function duracao(mp4) {
  return Number(rodar(ffprobeBin(), ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp4]).stdout.trim()) || 0;
}

// de onde vem cada imagem do depois: foto real da obra pronta ou simulação com IA (noite e decor são sempre IA)
function origemDasImagens(p) {
  const reais = [], ia = [];
  for (const { foto } of fotos(p)) {
    const extras = camadas(foto).filter((c) => c !== "antes" && c !== "depois");
    if (depoisReal(foto)) reais.push(foto.id);
    else ia.push(foto.id);
    for (const c of extras) ia.push(`${foto.id} (${c})`);
  }
  return { reais, ia };
}

// soImagens: entrega só das imagens da proposta (sem vídeo e sem build), então nada de seção de vídeo nem lacunas do
// medir e dos quadros, que ninguém conseguiria preencher
function review(p, nomeVideo, dur, arquivos, soImagens) {
  const data = new Date().toLocaleDateString("pt-BR");
  const l = [];
  l.push(`# REVIEW: ${p.titulo || basename(p.raiz)} (${p.ramo}, ${data})`, "");
  l.push("## Pedido", "");
  for (const a of p.areas) {
    const nome = a.rotulo || a.id;
    const pedido = (a.pedido || "").trim().replace(/[.\s]+$/, "") || "sem pedido do cliente";
    const proposta = (a.proposta || "").trim().replace(/[.\s]+$/, "");
    l.push(`- **${nome}**: ${pedido}${proposta ? `. Proposta: ${proposta}` : ""}`);
  }
  const t = p.trilha;
  if (soImagens) {
    l.push("", "## Entrega", "", "Só as imagens da proposta, sem vídeo.", "");
  } else {
    l.push("", "## Vídeo", "");
    l.push(nomeVideo ? `Arquivo: \`${nomeVideo}\` (${num(dur)} s, 1080x1920).` : "Ainda sem vídeo renderizado.", "");
    l.push("| Cena | Área | Foto | Notas na tela | Camadas |", "|---|---|---|---|---|");
    fotos(p).forEach(({ area, foto }, i) => {
      const cena = foto.cena || {};
      const notas = (cena.notas || []).map((n) => n && n.texto).filter(Boolean);
      if (cena.extra && cena.extra.texto) notas.push(cena.extra.texto);
      l.push(`| ${String(i + 1).padStart(2, "0")} | ${celula(area.rotulo || area.id)} | ${celula(foto.id)} | ${celula(notas.join("; ") || "-")} | ${camadas(foto).join(", ")} |`);
    });
    const fim = p.final || {};
    const linhas = (fim.linhas || []).map((x) => x && x.texto).filter(Boolean);
    l.push(`| Final | | | ${celula(linhas.join(" / ") || "-")} | |`, "");
    l.push(`Trilha: ${t ? `${t.fonte || t.arquivo} (volume ${num(t.volume ?? 0.75, 2)}, começa em ${num(t.inicio ?? 0)} s)` : "sem trilha"}.`, "");
    l.push(`Aviso na tela: "${(fim.aviso && fim.aviso.texto) || "(preencha: falta final.aviso no projeto.json)"}".`, "");
  }
  l.push("## Arquivos para o cliente", "");
  for (const a of arquivos) l.push(`- \`${a}\``);
  l.push("", "## Decisões e o que foi presumido", "");
  const notas = join(pastas(p).conferencia, NOTAS);
  const textoNotas = existsSync(notas) ? readFileSync(notas, "utf8").replace(/^\uFEFF/, "").trim() : "";
  if (textoNotas) l.push(`Das notas de trabalho (conferencia/${NOTAS}):`, "", textoNotas);
  else if (soImagens) l.push("- (preencha: o que foi presumido nas perguntas, os avisos aceitos e por quê)");
  else l.push("- (preencha: o que foi presumido nas perguntas, os avisos aceitos e por quê, a decisão sobre a trilha)");
  l.push("", "## Conferido", "");
  if (soImagens) {
    l.push("- (preencha com o que foi olhado na folha de pares: mesmo enquadramento do antes, o pedido atendido, nada inventado fora dele, dados de pessoas borrados)");
  } else {
    l.push("- (preencha com a saída do medir.mjs: formato, duração, quadros pretos, loudness e pico; diga se o som foi ouvido ou só medido)");
    l.push("- (preencha com os quadros olhados: gancho no quadro 0, cada revelação, cada seta no objeto certo, trocas, final legível)");
    if (t) l.push("- (preencha a trilha: nome da música, autor, link da página e licença)");
  }
  l.push("", "## Limites e próximos passos", "");
  const { reais, ia } = origemDasImagens(p);
  if (!ia.length) {
    l.push("- As fotos do antes e do depois são reais, da obra pronta: só foram recortadas para o vídeo e borradas onde havia dado de alguém.");
  } else {
    if (reais.length) l.push(`- Fotos reais da obra pronta: ${reais.join(", ")}. Imagens simuladas com IA: ${ia.join(", ")}.`);
    l.push("- As imagens simuladas foram feitas com IA a partir das fotos; medidas, posições, cores e materiais nelas são ilustração, não projeto executivo.");
  }
  l.push("- (preencha: o que ficou diferente do pedido, o que conferir com profissional e os próximos passos)", "");
  return l.join("\n");
}

executar(async () => {
  const a = lerArgs(process.argv.slice(2), { valores: ["video"], flags: ["mesmo-assim"] });
  if (a._.length !== 1) throw new Error("Uso: node entregar.mjs <projeto> [--video <mp4>] [--mesmo-assim]");
  const p = carregarProjeto(a._[0]);
  const d = pastas(p);
  garantirPasta(d.entrega);
  const feitos = [];

  // vídeo
  let video = null;
  if (a.video) {
    video = resolve(a.video);
    if (!existsSync(video)) throw new Error(`Não achei ${video}.`);
  } else {
    video = maisNovo(join(d.video, "renders"), ".mp4");
  }
  let nomeVideo = null, dur = 0;
  if (video) {
    dur = duracao(video);
    const arqResolvido = join(d.video, "resolvido.json");
    let total = null;
    try {
      if (existsSync(arqResolvido)) total = Number(lerJson(arqResolvido).total) || null;
    } catch {
      total = null;
    }
    if (total !== null && Math.abs(dur - total) > 0.1) {
      const msg = `o vídeo ${basename(video)} tem ${num(dur)} s e o projeto (video/resolvido.json) tem ${num(total)} s: parece um render velho ou de outro projeto.`;
      if (!a["mesmo-assim"]) throw new Error(`${msg} Renderize de novo depois do último build, ou repita com --mesmo-assim se este é mesmo o vídeo certo.`);
      aviso(`${msg} Segui porque veio --mesmo-assim.`);
    }
    const base = slug(p.titulo) || slug(basename(p.raiz)) || "video";
    const ramo = slug(p.ramo);
    nomeVideo = `${ramo && !new RegExp(`(^|-)${ramo}(-|$)`).test(base) ? `${base}-${ramo}` : base}.mp4`;
    const destino = join(d.entrega, nomeVideo);
    if (resolve(video) !== resolve(destino)) copyFileSync(video, destino);
    feitos.push(nomeVideo);
    console.log(`vídeo: ${nomeVideo} (${num(dur)} s)`);
  } else {
    aviso("não achei vídeo em video/renders/: renderize antes ou passe --video <mp4>. A entrega segue sem o vídeo.");
  }

  // imagens por foto, na ordem das cenas
  fotos(p).forEach(({ foto }, i) => {
    const nn = String(i + 1).padStart(2, "0");
    const depois = fonte(p, foto.id, "depois");
    if (!depois) {
      const onde = depoisReal(foto) ? `preparadas/${foto.id}-depois.jpg; rode preparar_fotos.mjs` : `geradas/${foto.id}-depois.png`;
      aviso(`falta a imagem depois da foto '${foto.id}' (${onde}): ela ficou fora da entrega.`);
    } else {
      const n1 = `${nn}-${foto.id}-depois.jpg`;
      paraJpg(depois, join(d.entrega, n1));
      feitos.push(n1);
      const antes = fonte(p, foto.id, "antes");
      if (antes) {
        const n2 = `${nn}-${foto.id}-antes-e-depois.jpg`;
        comparativo(antes, depois, join(d.entrega, n2));
        feitos.push(n2);
      } else {
        aviso(`falta a foto preparada de '${foto.id}' (preparadas/${foto.id}.jpg): sem comparativo para ela.`);
      }
    }
    for (const c of camadas(foto).filter((x) => x !== "antes" && x !== "depois")) {
      const extra = fonte(p, foto.id, c);
      if (!extra) {
        aviso(`falta a camada '${c}' da foto '${foto.id}' (geradas/${foto.id}-${c}.png).`);
        continue;
      }
      const n3 = `${nn}-${foto.id}-${c}.jpg`;
      paraJpg(extra, join(d.entrega, n3));
      feitos.push(n3);
    }
  });
  console.log(`imagens: ${feitos.filter((f) => f.endsWith(".jpg")).length} em entrega/`);

  const arqReview = join(d.entrega, "REVIEW.md");
  const soImagens = !video && !existsSync(join(d.video, "resolvido.json"));
  const texto = review(p, nomeVideo, dur, feitos, soImagens);
  if (existsSync(arqReview)) {
    const atual = readFileSync(arqReview, "utf8");
    if (/^## Conferido/m.test(atual) && /^## Limites/m.test(atual)) {
      console.log("REVIEW.md já existe em entrega/: não sobrescrevi (atualize nele o que mudou nesta entrega).");
    } else {
      writeFileSync(join(d.entrega, "REVIEW.novo.md"), texto, "utf8");
      aviso(`o REVIEW.md que já estava em entrega/ não tem as seções do modelo: gravei o modelo em REVIEW.novo.md. Leve para ele o que o antigo tem de útil, apague o antigo e renomeie REVIEW.novo.md para REVIEW.md. As notas de trabalho ficam em conferencia/${NOTAS}.`);
    }
  } else {
    writeFileSync(arqReview, texto, "utf8");
    console.log("REVIEW.md inicial escrito: troque cada linha \"(preencha ...)\" pelo que foi conferido.");
  }

  const antigos = readdirSync(d.entrega).filter((n) => n !== "REVIEW.md" && n !== "REVIEW.novo.md" && !feitos.includes(n));
  if (antigos.length) aviso(`em entrega/ há arquivos que não são desta entrega (apague se não servirem): ${antigos.join(", ")}`);
  console.log(`Entrega pronta em ${d.entrega}`);
});
