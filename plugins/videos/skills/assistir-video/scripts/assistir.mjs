// Assistir a um vídeo ou áudio local COM SOM pelo Gemini (API do Google AI Studio) e responder a uma pergunta.
// Node 22+, sem dependências. Chave: variável GEMINI_API_KEY ou arquivo ~/.config/gemini/chave.txt (nunca é impressa).
//
// Uso:
//   node assistir.mjs modelos                                   → lista os modelos disponíveis para a chave
//   node assistir.mjs <arquivo> --modo revisar [--roteiro roteiro.json] [--idioma es] [--fps 6]
//   node assistir.mjs <arquivo> --modo tomadas --lista lista.json --roteiro roteiro.json [--idioma es]
//   node assistir.mjs <arquivo> --pergunta "..."               → pergunta livre
// Opções: --modelo <id> (padrão gemini-pro-latest; rode "modelos" para ver os da chave), --de 10s --ate 40s (só um trecho),
//         --fps N (quadros por segundo examinados, até 24; mais = mais preciso e mais caro), --saida resposta.md,
//         --manter (não apaga o arquivo enviado; o Google apaga sozinho em ~48 h).
// O arquivo vai para o Google. Não envie gravação com dado sensível de cliente sem combinar com o dono.
import { readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, basename, extname } from "node:path";

const API = "https://generativelanguage.googleapis.com";
const a = process.argv.slice(2);
const opt = (n, d) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : d; };
const tem = (n) => a.includes(n);

// A chave nunca aparece: toda mensagem passa por semSegredo, e chave com espaço ou quebra de linha é recusada antes de
// ir para o cabeçalho (senão o próprio fetch a imprime no erro "invalid header value").
let K = "";
const semSegredo = (s) => { s = String(s ?? ""); return K ? s.split(K).join("***") : s; };
function sair(msg) { console.error(semSegredo(msg)); process.exit(1); }
function chave() {
  const f = join(homedir(), ".config", "gemini", "chave.txt");
  let k, origem;
  if (process.env.GEMINI_API_KEY) { k = process.env.GEMINI_API_KEY; origem = "variável GEMINI_API_KEY"; }
  else {
    if (!existsSync(f)) sair(`sem chave: salve a chave do Google AI Studio em ${f} (ou na variável GEMINI_API_KEY)`);
    k = readFileSync(f, "utf8"); origem = f;
  }
  k = k.replace(/^﻿/, "").trim();
  if (!k) sair(`a chave do Gemini (${origem}) está vazia`);
  if (/[^\x21-\x7e]/.test(k)) sair(`a chave do Gemini (${origem}) tem espaço, quebra de linha ou caractere invisível: deixe só a chave, numa linha (o valor não é mostrado)`);
  return k;
}
K = chave();
for (const ev of ["uncaughtException", "unhandledRejection"]) process.on(ev, (e) => sair(`erro: ${e?.message ?? e}`));
const H = { "x-goog-api-key": K };

async function json(r) { const t = await r.text(); try { return JSON.parse(t); } catch { return { erro_bruto: semSegredo(t).slice(0, 500) }; } }
async function chamar(url, init = {}) {
  const r = await fetch(url, { ...init, headers: { ...H, ...(init.headers || {}) } });
  const j = await json(r);
  if (!r.ok) sair(`erro ${r.status} em ${url.replace(API, "")}: ${semSegredo(JSON.stringify(j.error || j)).slice(0, 600)}`);
  return j;
}

if (a[0] === "modelos") {
  const j = await chamar(`${API}/v1beta/models?pageSize=200`);
  for (const m of j.models || []) console.log(m.name.replace("models/", ""), "·", (m.supportedGenerationMethods || []).join(","), "·", m.displayName || "");
  process.exit(0);
}

const arq = a[0];
if (!arq || !existsSync(arq)) sair("uso: node assistir.mjs <arquivo> --modo revisar|tomadas | --pergunta \"...\"   (ou: modelos)");
const TIPOS = { ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".mkv": "video/x-matroska", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".aac": "audio/aac", ".ogg": "audio/ogg" };
const mime = TIPOS[extname(arq).toLowerCase()] || sair(`extensão não suportada: ${extname(arq)}`);
const ehVideo = mime.startsWith("video/");

// ---- pergunta ----
// --idioma pt | es (Argentina e Uruguai, com voseo; também es-AR, es-UY) | es-MX, es-CO... (sem voseo) | en; outro
// código vai como veio, com aviso.
const idioma = String(opt("--idioma", "pt")).trim();
const [lingua, regiao] = idioma.toLowerCase().split(/[-_]/);
const voseo = lingua === "es" && (!regiao || regiao === "ar" || regiao === "uy");
const nomeIdioma = lingua === "pt" ? "português do Brasil" : lingua === "es" ? (voseo ? "espanhol (Argentina, voseo)" : `espanhol (${regiao.toUpperCase()}, sem voseo)`) : lingua === "en" ? "inglês" : `o idioma de código "${idioma}"`;
const publicoTomadas = lingua === "es" ? (voseo ? "espanhol (a pessoa quer soar natural para argentinos, com voseo)" : `espanhol (a pessoa quer soar natural para o público de ${regiao.toUpperCase()})`) : nomeIdioma;
if (!["pt", "es", "en"].includes(lingua)) process.stderr.write(`aviso: idioma "${idioma}" sem regra própria; vai para o Gemini como veio\n`);
const roteiro = opt("--roteiro") ? JSON.parse(readFileSync(opt("--roteiro"), "utf8")) : null;
const frases = roteiro ? (Array.isArray(roteiro) ? roteiro : roteiro.frases) : null;
const textoRoteiro = frases ? frases.map((f) => `${f.id}: ${f.texto}`).join("\n") : "";
let pergunta = opt("--pergunta");
const modo = opt("--modo");
if (modo === "revisar") {
  pergunta = `Você é o revisor final de um anúncio em vídeo vertical, em ${nomeIdioma}, antes de ir para o cliente. Assista e ESCUTE o vídeo inteiro e liste cada problema com o tempo (mm:ss.s), em ordem, nestas categorias:
1. Fala: palavra comida ou cortada, sílaba faltando, corte seco no meio da frase, frase que começa de repente (sem respiro), emenda audível, mudança brusca de volume ou de timbre entre frases, ruído, estalo, eco.
2. Pronúncia: palavra mal pronunciada ou que soa estrangeira para um nativo; acento tônico errado (ex.: voseo "atendés", "mirás", "tocá").
3. Sincronia: boca fora do som; imagem parada enquanto ele fala.
4. Imagem: cena que contradiz o que está sendo dito; defeito de vídeo gerado por IA (mão, rosto ou objeto deformando, texto inventado, reflexo estranho); rosto com cor ou luz estranha; imagem pixelada.
5. Texto na tela: legenda que não acompanha a fala (adiantada ou atrasada mais de 0,3 s), palavra dita que não aparece, erro de grafia ou acento, texto cortado ou sobre o rosto.
6. Trilha e efeitos: música que cobre a voz, efeito fora de hora.
${textoRoteiro ? `Roteiro esperado (o que deveria ser dito, frase a frase):\n${textoRoteiro}\nAponte toda diferença entre o que foi dito e o roteiro.\n` : ""}Para cada problema: tempo, categoria, o que se ouve ou se vê, gravidade (P0 impede publicar, P1 corrigir antes de publicar, P2 melhoria) e o que fazer. Não invente problema: se uma categoria estiver limpa, diga "nada a apontar". No fim, um parágrafo: publicaria ou não, e por quê.`;
} else if (modo === "tomadas") {
  const lista = JSON.parse(readFileSync(opt("--lista") || sair("--modo tomadas pede --lista lista.json"), "utf8"));
  const porFrase = {};
  for (const t of lista) (porFrase[t.id] ||= []).push(`tomada ${t.n}: de ${t.ini.toFixed(1)} s a ${(t.ini + t.dur).toFixed(1)} s`);
  pergunta = `Este é o áudio bruto de uma gravação em ${publicoTomadas}, em que a pessoa repete cada frase do roteiro várias vezes. Para cada frase, compare as tomadas indicadas (tempos em segundos no arquivo) e escolha a melhor para um anúncio: pronúncia correta para um nativo (acento tônico, sons como "ción", "rr", voseo), fluidez sem tropeço nem palavra trocada, energia e entonação convincentes, final da frase inteiro.
Roteiro:\n${textoRoteiro}\n
Tomadas por frase:\n${Object.entries(porFrase).map(([id, ts]) => `${id}: ${ts.join("; ")}`).join("\n")}\n
Responda em tabela: frase | melhor tomada | por quê (1 linha) | problemas das outras (palavra e tempo). Depois liste as palavras que a pessoa pronuncia errado em todas as tomadas, se houver.`;
}
if (!pergunta) sair("faltou --modo revisar|tomadas ou --pergunta \"...\"");

// ---- envio (Files API, resumável) ----
const bytes = readFileSync(arq), n = statSync(arq).size;
process.stderr.write(`enviando ${basename(arq)} (${(n / 1e6).toFixed(1)} MB)… `);
const ini = await fetch(`${API}/upload/v1beta/files`, {
  method: "POST",
  headers: { ...H, "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start", "X-Goog-Upload-Header-Content-Length": String(n), "X-Goog-Upload-Header-Content-Type": mime, "Content-Type": "application/json" },
  body: JSON.stringify({ file: { display_name: basename(arq) } }),
});
if (!ini.ok) sair(`erro ${ini.status} ao iniciar o envio: ${semSegredo(await ini.text()).slice(0, 400)}`);
const urlEnvio = ini.headers.get("x-goog-upload-url");
const fim = await fetch(urlEnvio, { method: "POST", headers: { "Content-Length": String(n), "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" }, body: bytes });
const info = await json(fim);
if (!fim.ok || !info.file) sair(`erro ${fim.status} no envio: ${semSegredo(JSON.stringify(info)).slice(0, 400)}`);
let arquivo = info.file;
while (arquivo.state === "PROCESSING") { await new Promise((r) => setTimeout(r, 4000)); arquivo = await chamar(`${API}/v1beta/${arquivo.name}`); process.stderr.write("."); }
if (arquivo.state !== "ACTIVE") sair(`o Google não processou o arquivo (estado ${arquivo.state})`);
process.stderr.write(" pronto\n");

// ---- pergunta ao modelo (generateContent: todos os modelos da lista aceitam; a chamada nova "interactions" dos
// exemplos de 12/2026 só vale para os modelos que a conta libera) ----
const parte = { file_data: { mime_type: mime, file_uri: arquivo.uri } };
const meta = {};
if (opt("--fps")) meta.fps = Math.min(24, +opt("--fps"));
if (opt("--de")) meta.start_offset = opt("--de").endsWith("s") ? opt("--de") : `${opt("--de")}s`;
if (opt("--ate")) meta.end_offset = opt("--ate").endsWith("s") ? opt("--ate") : `${opt("--ate")}s`;
if (ehVideo && Object.keys(meta).length) parte.video_metadata = meta;
const modelo = opt("--modelo", "gemini-pro-latest");
process.stderr.write(`perguntando ao ${modelo}…\n`);
const r = await chamar(`${API}/v1beta/models/${modelo}:generateContent`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ contents: [{ role: "user", parts: [parte, { text: pergunta }] }] }),
});
const texto = (r.candidates?.[0]?.content?.parts || []).map((p) => p.text).filter(Boolean).join("\n") || semSegredo(JSON.stringify(r)).slice(0, 2000);
console.log(texto);
if (opt("--saida")) writeFileSync(opt("--saida"), texto + "\n");
const u = r.usageMetadata;
if (u) process.stderr.write(`uso: entrada ${u.promptTokenCount} tokens, saída ${u.candidatesTokenCount ?? 0}, raciocínio ${u.thoughtsTokenCount ?? 0}, total ${u.totalTokenCount}\n`);

if (!tem("--manter")) await fetch(`${API}/v1beta/${arquivo.name}`, { method: "DELETE", headers: H }).catch(() => {});
