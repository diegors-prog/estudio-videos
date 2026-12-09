// Espião, etapa 1: os vídeos curtos que mais cresceram no nicho, pela YouTube Data API v3 (oficial e grátis).
// Uso: node "<skill>/scripts/buscar.mjs" <conta> [--horas 72] [--top 15] [--saida arquivo.json]
//      (<conta> = radar/<conta>.json dentro de <pasta de trabalho>/conteudo/)
// Chave: variável YOUTUBE_API_KEY ou ~/.config/youtube/chave.txt (nunca é impressa).
// Cota grátis: 10.000 unidades por dia; cada consulta do radar gasta 100, e os detalhes, 1 a cada 50 vídeos.
// "Curto" = videoDuration=short da API (menos de 4 min), cortado em max_duracao_s do radar (padrão 180 s).
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pasta, chave, argumentos, ehPrincipal, pedirJson, hoje, segundosISO, sair, rodar, caminho, lerJson, escreverJson } from "./lib.mjs";

const API = "https://www.googleapis.com/youtube/v3";

export async function buscar(radar, { horas, agora = Date.now() } = {}) {
  const K = chave("youtube", "YOUTUBE_API_KEY");
  const janela = +(horas ?? radar.janela_horas ?? 72);
  const desde = new Date(agora - janela * 3600e3).toISOString();
  let unidades = 0;
  const falhas = [];

  // 1. Busca: os mais vistos da janela, por consulta. Uma consulta que falha não derruba as outras.
  const origem = new Map(); // id do vídeo -> { q, idioma } da primeira consulta que o achou
  for (const c of radar.consultas || []) {
    const q = typeof c === "string" ? c : c.q;
    const regiao = (typeof c === "object" && c.regiao) || radar.regiao;
    const idioma = (typeof c === "object" && c.idioma) || radar.idioma;
    const p = new URLSearchParams({ part: "snippet", type: "video", q, maxResults: "50", order: "viewCount", publishedAfter: desde, videoDuration: "short", key: K });
    if (regiao) p.set("regionCode", regiao);
    if (idioma) p.set("relevanceLanguage", idioma);
    try {
      const j = await pedirJson(`${API}/search?${p}`, {}, `busca "${q}"`);
      unidades += 100;
      for (const it of j.items || []) {
        const id = it.id?.videoId;
        if (id && !origem.has(id)) origem.set(id, { q, idioma });
      }
    } catch (e) {
      falhas.push(e.message);
    }
  }
  if (falhas.length && falhas.length === (radar.consultas || []).length) throw new Error(`todas as consultas falharam; a primeira: ${falhas[0]}`);

  // 2. Números de cada vídeo e inscritos de cada canal, de 50 em 50.
  const ids = [...origem.keys()], videos = [];
  for (let i = 0; i < ids.length; i += 50) {
    const p = new URLSearchParams({ part: "snippet,statistics,contentDetails", id: ids.slice(i, i + 50).join(","), key: K });
    const j = await pedirJson(`${API}/videos?${p}`, {}, "detalhes dos vídeos");
    unidades += 1;
    videos.push(...(j.items || []));
  }
  const canais = [...new Set(videos.map((v) => v.snippet.channelId))], inscritos = new Map();
  for (let i = 0; i < canais.length; i += 50) {
    const p = new URLSearchParams({ part: "statistics", id: canais.slice(i, i + 50).join(","), key: K });
    const j = await pedirJson(`${API}/channels?${p}`, {}, "canais");
    unidades += 1;
    for (const ch of j.items || []) inscritos.set(ch.id, ch.statistics?.hiddenSubscriberCount ? null : +(ch.statistics?.subscriberCount ?? 0));
  }

  // 3. Velocidade (views por hora no ar) e outlier (views ÷ inscritos): viral de verdade cresce rápido e além do próprio público.
  const excluir = new Set(radar.excluir_canais || []);
  const lista = videos.map((v) => {
    const views = +(v.statistics?.viewCount ?? 0);
    const h = Math.max(1, (agora - Date.parse(v.snippet.publishedAt)) / 3600e3);
    const ins = inscritos.has(v.snippet.channelId) ? inscritos.get(v.snippet.channelId) : null;
    const o = origem.get(v.id);
    return {
      id: v.id, url: `https://www.youtube.com/shorts/${v.id}`, titulo: v.snippet.title, canal: v.snippet.channelTitle, canal_id: v.snippet.channelId,
      publicado: v.snippet.publishedAt, idioma_audio: v.snippet.defaultAudioLanguage || v.snippet.defaultLanguage || null,
      duracao_s: segundosISO(v.contentDetails?.duration), views, likes: +(v.statistics?.likeCount ?? 0), comentarios: +(v.statistics?.commentCount ?? 0),
      inscritos: ins, horas_no_ar: +h.toFixed(1), views_por_hora: Math.round(views / h),
      outlier: ins == null ? null : +(views / Math.max(ins, 100)).toFixed(2), consulta: o?.q, idioma_consulta: o?.idioma || null,
    };
  })
    .filter((x) => x.duracao_s > 0 && x.duracao_s <= (radar.max_duracao_s ?? 180))
    .filter((x) => x.views >= (radar.min_views ?? 1000))
    .filter((x) => !excluir.has(x.canal_id) && !excluir.has(x.canal))
    .filter((x) => !x.idioma_consulta || !x.idioma_audio || x.idioma_audio.toLowerCase().startsWith(x.idioma_consulta.toLowerCase()))
    .sort((a, b) => b.views_por_hora - a.views_por_hora);

  return { radar: radar.conta, gerado: new Date(agora).toISOString(), janela_horas: janela, unidades, total: lista.length, falhas, videos: lista };
}

if (ehPrincipal(import.meta.url)) await rodar(async () => {
  const { pos, op } = argumentos();
  if (!pos[0]) sair("uso: node buscar.mjs <conta> [--horas 72] [--top 15] [--saida arquivo.json]");
  const radar = lerJson(caminho(pos[0]));
  const r = await buscar(radar, { horas: op.horas });
  const saida = op.saida ? resolve(op.saida) : pasta("relatorios", `${hoje()}-${radar.conta}-candidatos.json`);
  mkdirSync(dirname(saida), { recursive: true });
  escreverJson(saida, r);
  for (const [i, v] of r.videos.slice(0, +(op.top ?? 15)).entries()) {
    console.log(`${String(i + 1).padStart(2)}. ${v.views_por_hora} views/h · ${v.views} views · ${v.outlier ?? "?"}x os inscritos · ${v.duracao_s} s · ${v.canal}: ${v.titulo.slice(0, 70)}\n    ${v.url}`);
  }
  for (const f of r.falhas) console.error(`consulta que falhou: ${f}`);
  console.error(`${r.total} vídeos no filtro · cota usada: ~${r.unidades} unidades · salvo em ${saida}`);
});
