// Espião, etapa 2: o Gemini assiste ao vídeo e a forma dele vira um MOLDE na biblioteca
// (<pasta de trabalho>/conteudo/moldes/<id>/molde.json e molde.md).
// Uso: node "<skill>/scripts/dissecar.mjs" <link do YouTube | arquivo de vídeo> [--conta <conta>]
//      [--candidatos <arquivo de candidatos>] [--modelo gemini-pro-latest] [--fps 4] [--refazer]
// Link público do YouTube: vai direto para o Google, nada é baixado. Arquivo local (Reels ou TikTok salvos pela pessoa):
// sobe pela Files API e é apagado no fim. Chave do Gemini: GEMINI_API_KEY ou ~/.config/gemini/chave.txt (nunca é impressa).
// --conta usa o radar da conta (negócio, público, idioma) para a ideia. --fps 4 (padrão) lê a legenda palavra por palavra.
// --refazer refaz a análise e mantém id, conta e usos registrados.
import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, existsSync, statSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { pasta, chave, argumentos, ehPrincipal, pedirJson, hoje, slug, idYoutube, moldesSalvos, sair, rodar, caminho, lerJson, escreverJson, escreverArquivo } from "./lib.mjs";

const API = "https://generativelanguage.googleapis.com";
const TIPOS = { ".mp4": "video/mp4", ".mov": "video/mov", ".webm": "video/webm", ".avi": "video/avi", ".mpeg": "video/mpeg", ".mpg": "video/mpg", ".3gp": "video/3gpp", ".wmv": "video/wmv", ".flv": "video/x-flv" };

// Famílias de gancho. As do método (references/metodo.md da skill roteiro, seção 3)
// vêm primeiro; as outras trazem "(fora do método)" no nome, para o roteiro saber que só a forma serve.
export const FAMILIAS_METODO = ["dor vizinha", "medo na medida", "fato estranho", "custo escondido", "cena testemunhada", "recusa"];
const FAMILIAS = [...FAMILIAS_METODO, "dor do produto (fora do método)", "curiosidade (fora do método)", "pergunta direta (fora do método)", "lista ou número (fora do método)", "demonstração (fora do método)", "polêmica (fora do método)", "outra (fora do método)"];
const RECEITAS = ["fala gravada", "video-de-texto", "antes-e-depois", "outra"];

const T = (type, extra = {}) => ({ type, ...extra });
const S = (description) => T("STRING", { description });
const N = (description) => T("NUMBER", { description });
const E = (valores, description) => T("STRING", { enum: valores, ...(description ? { description } : {}) });

export const ESQUEMA = T("OBJECT", {
  properties: {
    idioma: S("idioma da fala, ex.: es-AR, es-ES, pt-BR"),
    formato: E(["pessoa falando para a câmera", "voz sobre cenas", "animação", "gravação de tela", "texto na tela com música", "conversa ou entrevista", "encenação", "misto"]),
    duracao_s: N("duração total em segundos"),
    resumo: S("o que o vídeo conta, em 2 frases"),
    anuncio_de: S("marca ou produto que o vídeo vende, ou vazio se não vende nada"),
    produto_aparece_s: T("NUMBER", { nullable: true, description: "primeiro segundo em que o produto ou a marca vendida aparece na fala, no texto ou na imagem; null se não aparece" }),
    estrutura_nome: E(["kishotenketsu", "problema-agitação-solução", "tutorial ou passo a passo", "lista", "notícia ou alerta", "história pessoal", "antes e depois", "demonstração do produto", "outra"]),
    gancho: T("OBJECT", {
      properties: {
        ate_s: N("até que segundo vai o gancho"),
        fala: S("o que é dito no gancho, palavra por palavra, no idioma original"),
        texto_na_tela: S("texto escrito na tela no gancho, completo, ou vazio"),
        imagem: S("o que se vê no gancho"),
        familia: E(FAMILIAS),
        por_que_prende: S("por que segura quem está rolando o feed"),
      },
      required: ["ate_s", "fala", "imagem", "familia", "por_que_prende"],
    }),
    estrutura: T("ARRAY", {
      items: T("OBJECT", {
        properties: {
          de_s: N("início"),
          ate_s: N("fim"),
          tempo: E(["Ki (abertura)", "Shô (desenvolvimento)", "Ten (virada)", "Ketsu (fecho)", "fora do método"]),
          o_que_acontece: S("função do trecho e o que acontece nele"),
        },
        required: ["de_s", "ate_s", "tempo", "o_que_acontece"],
      }),
    }),
    ritmo: T("OBJECT", {
      properties: {
        palavras_por_segundo: N("estimativa"),
        cortes_no_total: N("estimativa de cortes de cena"),
        pausas: S("onde há pausa ou silêncio de propósito"),
        energia: S("tom e energia da voz"),
      },
    }),
    legenda: T("OBJECT", {
      properties: {
        tem: T("BOOLEAN"),
        estilo: S("fonte, cor, caixa, animação"),
        palavras_por_tela: N("média"),
        posicao: S("onde fica na tela"),
        destaque: S("como destaca palavras, se destaca"),
      },
    }),
    visual: T("OBJECT", {
      properties: {
        cores: T("ARRAY", { items: S("cor dominante em hexadecimal aproximado") }),
        enquadramento: S("como o apresentador original ou o assunto aparecem"),
        elementos_graficos: S("cartões, setas, telas, zoom, transições"),
      },
    }),
    som: T("OBJECT", { properties: { musica: S("tipo e onde entra"), efeitos: S("efeitos sonoros e onde"), voz: S("quem fala e como") } }),
    cta: T("OBJECT", {
      properties: {
        tipo: E(["comentar uma palavra", "seguir", "salvar ou compartilhar", "link ou botão", "mensagem no direct", "nenhum", "outro"]),
        texto: S("a chamada como aparece ou é dita"),
        momento_s: N("em que segundo"),
      },
      required: ["tipo"],
    }),
    transcricao: S("toda a fala, sem corrigir, no idioma original"),
    por_que_funciona: S("o mecanismo que fez o vídeo crescer, em até 4 frases"),
    copiar: T("ARRAY", { items: S("um padrão reaproveitável: formato, ritmo, recurso de edição, tipo de legenda, formato de chamada") }),
    nao_copiar: T("ARRAY", { items: S("o que pertence ao dono do vídeo: imagens, música, falas, marca, rosto, bordões") }),
    receita: T("OBJECT", {
      properties: {
        skill: E(RECEITAS),
        como: S("como produzir algo na mesma forma com as ferramentas da pessoa"),
      },
      required: ["skill", "como"],
    }),
    ideia: S("uma ideia de vídeo para a conta, na mesma forma, seguindo as regras da ideia"),
  },
  required: ["idioma", "formato", "duracao_s", "resumo", "anuncio_de", "produto_aparece_s", "estrutura_nome", "gancho", "estrutura", "ritmo", "cta", "transcricao", "por_que_funciona", "copiar", "nao_copiar", "receita", "ideia"],
});

const IDIOMA_IDEIA = { es: "espanhol (rioplatense, com voseo, se a conta for da Argentina ou do Uruguai)", pt: "português do Brasil", en: "inglês" };

function lerRadar(conta) {
  if (!conta) return null;
  try { return lerJson(pasta("radar", `${conta}.json`)); } catch { return null; }
}

function pergunta(conta) {
  const radar = lerRadar(conta);
  // "pt-BR", "es-AR" e afins valem pela língua; código sem regra vai como veio, com aviso (antes caía em português).
  const codigo = String(radar?.idioma ?? "pt").trim();
  const lingua = codigo.toLowerCase().split(/[-_]/)[0];
  const idioma = IDIOMA_IDEIA[lingua] ?? `o idioma de código "${codigo}"`;
  if (!IDIOMA_IDEIA[lingua]) console.error(`aviso: idioma "${codigo}" do radar sem regra própria; vai para o Gemini como veio`);
  const negocio = radar?.negocio || "um pequeno negócio";
  const publico = radar?.publico ? ` O público da conta: ${radar.publico}.` : "";
  const alvo = conta ? `a conta ${conta}${radar?.regiao ? ` (${radar.regiao})` : ""}` : "a conta da pessoa";
  return `Você é analista de conteúdo de uma agência. Assista e ESCUTE o vídeo inteiro e disseque a FORMA dele, para que a pessoa produza vídeos novos na mesma forma, com tema, texto e imagens próprios.

Para quem é: ${negocio}.${publico} Chame quem aparece no vídeo de "o apresentador original"; "o narrador" é quem vai gravar o vídeo novo (em geral, o dono do negócio) e só aparece na receita e na ideia.

Ferramentas da pessoa (a receita escolhe uma e descreve o "como" só com o que ela faz, sem citar outros programas):
- fala gravada: o narrador grava a fala para a câmera ou a voz sobre cenas; a edição põe legenda, cortes, cartões e cenas de apoio geradas por IA.
- video-de-texto: animação desenhada em HTML, sem ninguém na tela, com trilha e efeitos.
- antes-e-depois: fotos de antes e depois de um trabalho (reais ou simuladas com IA), com setas no que muda.
Voz sintética e avatar só se o vídeo depender disso, marcados como "a combinar com o dono".

Estrutura pelo método kishotenketsu: Ki abre com um tema vizinho que prende sem mostrar o produto nem a dor que ele resolve; Shô desenvolve sem anunciar o destino; Ten é a virada, em que a história e o problema do espectador se revelam a mesma coisa; Ketsu fecha com o produto, de passagem, e a chamada. Use os rótulos Ki, Shô, Ten e Ketsu só se o vídeo segue o método (produto só a partir de ~72% do vídeo, abertura sem a dor do produto). Vídeo que mostra o produto antes disso, ou abre pela dor do produto, tem todos os trechos como "fora do método", e "estrutura_nome" diz a estrutura que ele usa.

Família do gancho: "dor vizinha" é um incômodo de outro canto da vida de quem paga, causado pela dor do produto; "medo na medida" é um risco real numa dose que faz pensar sem assustar; "fato estranho" é um fato verdadeiro que parece não fazer sentido; "custo escondido" é um preço pago sem perceber (dinheiro, tempo, sono, convívio); "cena testemunhada" é algo que o narrador viu, com detalhe concreto; "recusa" é o narrador recusando um costume do mercado. Se a frase de abertura é a própria dor que o produto do vídeo resolve, a família é "dor do produto (fora do método)". Famílias com "(fora do método)" ficam registradas como são.

Regras:
- Tempos em segundos, medidos no vídeo. Ritmo, cortes e cores são estimativas: prefira um número aproximado a deixar vazio.
- "gancho.fala", "gancho.texto_na_tela" e "transcricao" completos, palavra por palavra, no idioma original, sem corrigir.
- Em "copiar", só forma: formato, ritmo, recursos de edição, tipo de legenda, formato da chamada. Falas, bordões, roteiro, imagens, música, marca e rosto do original vão em "nao_copiar".
- A ideia é para ${alvo}. Gancho e falas da ideia em ${idioma}; a descrição em volta, em português do Brasil. Ela segue o método mesmo que o original não siga: abertura por um tema vizinho, sem a dor que o produto resolve; produto só a partir de ~72% do vídeo, em meia frase; chamada orgânica (comentar uma palavra, seguir ou salvar), sem link nem botão. Nenhuma frase da transcrição, nem traduzida; nenhum número, caso, prazo ou recurso inventado (o que precisar, escreva [dado real]).
- Responda em português do Brasil, exceto as falas, que ficam no idioma original.`;
}

const NAO_COPIAR_SEMPRE = ["as falas, os bordões e o roteiro do original, inclusive traduzidos", "a trilha e os efeitos sonoros originais"];
const COM_FALA = new Set(["pessoa falando para a câmera", "voz sobre cenas", "conversa ou entrevista", "encenação", "gravação de tela", "misto"]);

// Regras que não dependem do Gemini obedecer.
export function ajustar(a) {
  a.avisos = [];
  const cedo = a.produto_aparece_s != null && a.duracao_s > 0 && a.produto_aparece_s < 0.72 * a.duracao_s;
  if (cedo) a.avisos.push(`produto aos ${a.produto_aparece_s} s (${Math.round((100 * a.produto_aparece_s) / a.duracao_s)}% do vídeo): estrutura fora do método; use só a forma`);
  a.segue_metodo = !cedo && FAMILIAS_METODO.includes(a.gancho?.familia);
  // O rótulo do Gemini fica guardado em tempo_gemini: volta se uma correção à mão fizer o molde seguir o método.
  // Rótulo trocado à mão no molde.json (diferente do guardado e de "fora do método") é correção da pessoa: passa a ser
  // o guardado, para o renderizar não desfazê-la.
  for (const e of a.estrutura || []) {
    if (e.tempo_gemini != null && e.tempo && e.tempo !== e.tempo_gemini && e.tempo !== "fora do método") e.tempo_gemini = e.tempo;
    e.tempo_gemini ??= e.tempo;
    e.tempo = a.segue_metodo ? e.tempo_gemini : "fora do método";
  }
  if (a.gancho?.familia && !FAMILIAS_METODO.includes(a.gancho.familia)) a.avisos.push(`gancho de família fora do método (${a.gancho.familia}): as aberturas do roteiro seguem as famílias do método`);
  const nc = a.nao_copiar || [];
  for (const item of NAO_COPIAR_SEMPRE) if (!nc.includes(item)) nc.push(item);
  a.nao_copiar = nc;
  if (a.anuncio_de) a.avisos.push(`é anúncio de ${a.anuncio_de}: usar só a forma`);
  if (a.receita?.skill === "video-de-texto" && COM_FALA.has(a.formato)) a.avisos.push(`receita video-de-texto não tem fala nem ninguém na tela, e o vídeo é "${a.formato}": se o original tem fala, a receita é fala gravada`);
  return a;
}

async function enviarArquivo(K, arq) {
  const mime = TIPOS[extname(arq).toLowerCase()];
  if (!mime) throw new Error(`extensão não suportada pelo Gemini: ${extname(arq)} (use ${Object.keys(TIPOS).join(", ")})`);
  const n = statSync(arq).size;
  const ini = await fetch(`${API}/upload/v1beta/files`, {
    method: "POST",
    headers: { "x-goog-api-key": K, "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start", "X-Goog-Upload-Header-Content-Length": String(n), "X-Goog-Upload-Header-Content-Type": mime, "Content-Type": "application/json" },
    body: JSON.stringify({ file: { display_name: basename(arq) } }),
  });
  if (!ini.ok) throw new Error(`erro ${ini.status} ao iniciar o envio`);
  const fim = await fetch(ini.headers.get("x-goog-upload-url"), {
    method: "POST",
    headers: { "Content-Length": String(n), "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" },
    body: readFileSync(arq),
  });
  const info = await fim.json().catch(() => ({}));
  if (!fim.ok || !info.file) throw new Error(`erro ${fim.status} no envio do arquivo`);
  let f = info.file;
  const apagar = () => fetch(`${API}/v1beta/${f.name}`, { method: "DELETE", headers: { "x-goog-api-key": K } }).catch(() => {});
  try {
    const limite = Date.now() + 10 * 60e3;
    while (f.state === "PROCESSING") {
      if (Date.now() > limite) throw new Error("o Google levou mais de 10 min para processar o arquivo");
      await new Promise((r) => setTimeout(r, 4000));
      f = await pedirJson(`${API}/v1beta/${f.name}`, { headers: { "x-goog-api-key": K } }, "estado do arquivo");
    }
    if (f.state !== "ACTIVE") throw new Error(`o Google não processou o arquivo (estado ${f.state})`);
  } catch (e) {
    await apagar();
    throw e;
  }
  return { parte: { file_data: { mime_type: mime, file_uri: f.uri } }, apagar };
}

// Título e canal pelo oEmbed público do YouTube (sem chave); null se não der.
async function oembed(vid) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${vid}`)}`);
    if (!r.ok) return null;
    const j = await r.json();
    return { titulo: j.title, canal: j.author_name };
  } catch {
    return null;
  }
}

function textoDaResposta(r) {
  if (r.promptFeedback?.blockReason) throw new Error(`o Gemini recusou o vídeo (${r.promptFeedback.blockReason})`);
  const c = r.candidates?.[0];
  const texto = (c?.content?.parts || []).map((p) => p.text).filter(Boolean).join("");
  if (c?.finishReason && c.finishReason !== "STOP") {
    const porque = { RECITATION: "trecho protegido, como letra de música, na transcrição", SAFETY: "filtro de segurança", MAX_TOKENS: "resposta cortada por tamanho" }[c.finishReason] || c.finishReason;
    throw new Error(`o Gemini parou sem terminar (${c.finishReason}: ${porque})`);
  }
  if (!texto) throw new Error("o Gemini não devolveu texto");
  try { return JSON.parse(texto); } catch { throw new Error(`o Gemini não devolveu JSON válido: ${texto.slice(0, 200)}`); }
}

export async function dissecar(fonte, { conta = null, candidato = null, modelo = "gemini-pro-latest", fps = 4, refazer = false } = {}) {
  const K = chave("gemini", "GEMINI_API_KEY");
  const vid = idYoutube(fonte);
  if (!vid && !existsSync(fonte)) throw new Error(`não é link do YouTube nem arquivo: ${fonte}`);
  // Mesmo vídeo = mesmo molde: link pelo id do YouTube; arquivo pelo conteúdo (nome de vídeo de celular se repete).
  const sha256 = vid ? null : createHash("sha256").update(readFileSync(fonte)).digest("hex").slice(0, 12);
  const existente = moldesSalvos().find((m) => (vid ? m.molde.fonte?.video_id === vid : m.molde.fonte?.sha256 === sha256)) || null;
  if (existente && !refazer) return { ...existente.molde, _ja_existia: true };
  const info = vid && !candidato ? await oembed(vid) : null;

  let parte, apagar = null;
  if (vid) parte = { file_data: { file_uri: `https://www.youtube.com/watch?v=${vid}` } };
  else ({ parte, apagar } = await enviarArquivo(K, fonte));
  if (+fps > 0) parte.video_metadata = { fps: Math.min(24, +fps) };
  const contaAlvo = conta || existente?.molde.conta || null;
  try {
    const r = await pedirJson(`${API}/v1beta/models/${modelo}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": K, "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [parte, { text: pergunta(contaAlvo) }] }],
        generationConfig: { responseMimeType: "application/json", responseSchema: ESQUEMA },
      }),
    }, `Gemini (${modelo})`);
    const analise = ajustar(textoDaResposta(r));

    const data = hoje();
    const nomeArq = vid ? null : basename(fonte, extname(fonte));
    const canal = candidato?.canal || info?.canal;
    const id = existente?.id || (vid
      ? `M-${data.replace(/-/g, "")}-${slug(canal || "youtube", 24)}-${vid}`
      : `M-${data.replace(/-/g, "")}-arquivo-${slug(nomeArq, 16)}-${sha256}`);
    const dir = pasta("moldes", id);
    if (!existente && existsSync(join(dir, "molde.json"))) throw new Error(`já existe um molde com o id ${id} e outra fonte; nada foi sobrescrito`);

    // Fonte: o que já havia (métricas da coleta original) + título e canal do oEmbed + métricas novas do candidato.
    const fonteMolde = vid
      ? {
        ...(existente?.molde.fonte || {}),
        ...(info ? { titulo: info.titulo, canal: info.canal } : {}),
        ...(candidato ? {
          titulo: candidato.titulo, canal: candidato.canal, publicado: candidato.publicado,
          metricas_na_coleta: { views: candidato.views, likes: candidato.likes, comentarios: candidato.comentarios, inscritos: candidato.inscritos, views_por_hora: candidato.views_por_hora, outlier: candidato.outlier, horas_no_ar: candidato.horas_no_ar },
        } : {}),
        tipo: "youtube", video_id: vid, url: `https://www.youtube.com/shorts/${vid}`,
      }
      : { tipo: "arquivo", arquivo: resolve(fonte), sha256 };
    // Usos e descarte relidos agora, não antes da chamada ao Gemini (um registrar feito no meio não se perde).
    const atual = existente ? lerJson(join(existente.pasta, "molde.json")) : null;
    const molde = {
      id, criado: atual?.criado || data, ...(atual ? { refeito: data } : {}), conta: contaAlvo,
      fonte: fonteMolde, analise, modelo, fps: +fps > 0 ? Math.min(24, +fps) : null, tokens: r.usageMetadata?.totalTokenCount ?? null,
      usos: atual?.usos || [], ...(atual?.descartado ? { descartado: atual.descartado } : {}),
    };
    mkdirSync(dir, { recursive: true });
    escreverJson(join(dir, "molde.json"), molde);
    escreverArquivo(join(dir, "molde.md"), moldeMd(molde));
    return molde;
  } finally {
    if (apagar) await apagar();
  }
}

const seg = (x) => (x == null || x === "" ? "?" : `${Math.round(+x * 10) / 10}`);
const celula = (s) => String(s ?? "").replace(/\|/g, "/").replace(/\n/g, " ");

export function moldeMd(m) {
  const a = m.analise, f = m.fonte, mt = f.metricas_na_coleta;
  const fonteTxt = f.tipo === "youtube"
    ? `Fonte: ${f.url}${f.canal ? ` · ${f.canal}` : ""}${f.titulo ? ` · "${f.titulo}"` : ""}${f.publicado ? ` · publicado em ${f.publicado.slice(0, 10)}` : ""}`
    : `Fonte: arquivo ${f.arquivo} (sha256 ${f.sha256})`;
  const usos = m.usos?.length
    ? m.usos.map((u) => `- ${u.data} · ${u.conta} · ${u.peca}: ${Object.entries(u.resultado || {}).map(([k, v]) => `${k} ${v}`).join(", ") || "sem números ainda"}${u.nota ? ` · ${u.nota}` : ""}`)
    : ["Nenhum ainda."];
  return [
    `# ${m.id}`,
    "",
    fonteTxt,
    mt ? `Na coleta (${m.criado}): ${mt.views} views · ${mt.views_por_hora} por hora · ${mt.outlier ?? "?"}x os inscritos · ${mt.comentarios} comentários` : `Coletado em ${m.criado}${m.refeito ? ` · refeito em ${m.refeito}` : ""} · sem métricas da coleta`,
    `Coletado para: ${m.conta || "—"} · Formato: ${a.formato} · ${seg(a.duracao_s)} s · idioma ${a.idioma} · estrutura: ${a.estrutura_nome} · ${a.segue_metodo ? "segue o método" : "fora do método: use só a forma"}`,
    ...(a.anuncio_de ? [`Anúncio de: ${a.anuncio_de}${a.produto_aparece_s != null ? ` (produto aos ${seg(a.produto_aparece_s)} s)` : ""}`] : []),
    ...(m.descartado ? ["", `**Descartado em ${m.descartado.data}:** ${m.descartado.motivo}`] : []),
    "",
    "> Use a forma, nunca o conteúdo: imagens, música, falas, marca e rosto do original ficam com o dono.",
    ...(a.avisos?.length ? ["", "**Avisos**", "", ...a.avisos.map((x) => `- ${x}`)] : []),
    "",
    `**Resumo.** ${a.resumo}`,
    "",
    `## Gancho (0 a ${seg(a.gancho?.ate_s)} s)`,
    "",
    `- Fala: ${a.gancho?.fala || "—"}`,
    `- Texto na tela: ${a.gancho?.texto_na_tela || "—"}`,
    `- Imagem: ${a.gancho?.imagem || "—"}`,
    `- Família: ${a.gancho?.familia} · por que prende: ${a.gancho?.por_que_prende}`,
    "",
    "## Estrutura",
    "",
    "| De | Até | Tempo | O que acontece |",
    "|---|---|---|---|",
    ...(a.estrutura || []).map((e) => `| ${seg(e.de_s)} | ${seg(e.ate_s)} | ${e.tempo} | ${celula(e.o_que_acontece)} |`),
    "",
    "## Ritmo, legenda, visual e som",
    "",
    "Estimativas do Gemini: confira no vídeo antes de copiar um número.",
    "",
    `- Ritmo: ~${seg(a.ritmo?.palavras_por_segundo)} palavras/s · ~${seg(a.ritmo?.cortes_no_total)} cortes · pausas: ${a.ritmo?.pausas || "—"} · energia: ${a.ritmo?.energia || "—"}`,
    `- Legenda: ${a.legenda?.tem === false ? "não tem" : `${a.legenda?.estilo || "—"} · ~${seg(a.legenda?.palavras_por_tela)} palavras por tela · ${a.legenda?.posicao || "—"} · destaque: ${a.legenda?.destaque || "—"}`}`,
    `- Visual: cores ${(a.visual?.cores || []).join(", ") || "—"} · ${a.visual?.enquadramento || "—"} · ${a.visual?.elementos_graficos || "—"}`,
    `- Som: música ${a.som?.musica || "—"} · efeitos ${a.som?.efeitos || "—"} · voz ${a.som?.voz || "—"}`,
    "",
    "## Chamada",
    "",
    `${a.cta?.tipo}${a.cta?.texto ? `: "${a.cta.texto}"` : ""}${a.cta?.momento_s != null ? ` (aos ${seg(a.cta.momento_s)} s)` : ""}`,
    "",
    "## Por que funciona",
    "",
    a.por_que_funciona,
    "",
    "## Copiar (forma)",
    "",
    ...(a.copiar || []).map((x) => `- ${x}`),
    "",
    "## Não copiar (conteúdo do dono)",
    "",
    ...(a.nao_copiar || []).map((x) => `- ${x}`),
    "",
    "## Receita",
    "",
    `\`${a.receita?.skill}\`. ${a.receita?.como}`,
    "",
    `Ideia para ${m.conta || "a conta"}: ${a.ideia}`,
    "",
    "## Transcrição (só referência: o texto não se reaproveita)",
    "",
    a.transcricao || "—",
    "",
    "## Usos e resultados",
    "",
    ...usos,
    "",
  ].join("\n");
}

if (ehPrincipal(import.meta.url)) await rodar(async () => {
  const { pos, op } = argumentos();
  if (!pos[0]) sair("uso: node dissecar.mjs <link do YouTube | arquivo> [--conta <conta>] [--candidatos <arquivo>] [--modelo gemini-pro-latest] [--fps 4] [--refazer]");
  let candidato = null;
  if (op.candidatos) {
    const arq = caminho(op.candidatos);
    if (!existsSync(arq)) sair(`sem o arquivo de candidatos ${op.candidatos}: rode a busca (passo 1) ou tire o --candidatos`);
    const vid = idYoutube(pos[0]);
    candidato = lerJson(arq).videos?.find((v) => v.id === vid) || null;
    if (!candidato) console.error("aviso: o vídeo não está no arquivo de candidatos; o molde sai sem métricas da coleta");
  }
  const m = await dissecar(pos[0], { conta: op.conta || null, candidato, modelo: op.modelo || "gemini-pro-latest", fps: op.fps ?? 4, refazer: !!op.refazer });
  if (m._ja_existia) {
    console.log(`já existe: ${pasta("moldes", m.id, "molde.md")} (coletado para ${m.conta || "nenhuma conta"}; --refazer refaz a análise e mantém os usos)`);
    return;
  }
  console.log(`molde salvo: ${pasta("moldes", m.id, "molde.md")} · ${m.analise.gancho?.familia} · ${m.analise.formato} · ${m.analise.segue_metodo ? "segue o método" : "fora do método"} · ${m.tokens ?? "?"} tokens`);
  for (const a of m.analise.avisos || []) console.log(`  aviso: ${a}`);
});
