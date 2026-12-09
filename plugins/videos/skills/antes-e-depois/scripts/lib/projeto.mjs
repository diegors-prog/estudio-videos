// Utilidades comuns aos scripts da skill antes-e-depois:
// ler o projeto.json, convenção de pastas do projeto, achar FFmpeg e skills de terceiros, rodar programas.
// Só biblioteca padrão do Node (>= 22.19). Funciona em Windows e macOS.
import { readFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

// pasta da skill antes-e-depois (scripts/lib/ -> ../..)
export const SKILL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
// pasta skills/ (irmãs: gerar-imagem, video-de-texto, preparar)
export const SKILLS_DIR = resolve(SKILL_DIR, "..");

export const W = 1080, H = 1920; // vídeo vertical
export const FW = 1024, FH = 1536; // foto preparada e imagem gerada (2:3)

// lê um JSON tolerando o BOM que o PowerShell 5.1 (Set-Content/Out-File -Encoding utf8) e alguns editores gravam
export function lerJson(arq) {
  return JSON.parse(readFileSync(arq, "utf8").replace(/^\uFEFF/, ""));
}

// id de foto: vira nome de arquivo e id no HTML do vídeo (letras, números e hífen, começando por letra)
export const ID_FOTO = /^[A-Za-z][A-Za-z0-9-]*$/;
// ids que o index.html e as composições já usam
const RESERVADO = (id) => /^(final|main|root|bgm|sfx\d*)$/i.test(id);

export function carregarProjeto(dir) {
  const raiz = resolve(dir || ".");
  const arq = join(raiz, "projeto.json");
  if (!existsSync(arq)) throw new Error(`Não achei ${arq}. Crie o projeto com scripts/novo_projeto.mjs.`);
  let p;
  try {
    p = lerJson(arq);
  } catch (e) {
    throw new Error(`projeto.json inválido: ${e.message}`);
  }
  if (!p || typeof p !== "object" || Array.isArray(p)) throw new Error("projeto.json inválido: o arquivo precisa ser um objeto { ... }.");
  if (p.versao !== 1) throw new Error("projeto.json: o campo 'versao' deve ser 1.");
  if (!p.ramo) throw new Error("projeto.json: falta o campo 'ramo' (ex.: \"paisagismo\").");
  if (!Array.isArray(p.areas) || !p.areas.length) throw new Error("projeto.json: 'areas' está vazio.");
  const ids = new Set();
  const areas = new Set();
  for (const a of p.areas) {
    if (!a.id) throw new Error("projeto.json: toda área precisa de 'id'.");
    if (areas.has(a.id)) throw new Error(`projeto.json: id de área repetido: '${a.id}' (cada área tem o seu; ele dá nome a referencias/<area>.png).`);
    areas.add(a.id);
    if (!Array.isArray(a.fotos) || !a.fotos.length) throw new Error(`projeto.json: a área '${a.id}' não tem fotos.`);
    for (const f of a.fotos) {
      if (!f.id) throw new Error(`projeto.json: há foto sem 'id' na área '${a.id}'.`);
      if (!ID_FOTO.test(f.id) || RESERVADO(f.id)) {
        throw new Error(
          `projeto.json: id de foto inválido: '${f.id}'. Use letras, números e hífen, começando por letra ` +
            "(ex.: frente, lateral2), e nada de final, main, root, bgm ou sfx1 (já usados no vídeo).",
        );
      }
      if (ids.has(f.id)) throw new Error(`projeto.json: id de foto repetido: '${f.id}'.`);
      ids.add(f.id);
      if (f.depois_original !== undefined && f.depois_original !== null && typeof f.depois_original !== "string") {
        throw new Error(`projeto.json: na foto '${f.id}', 'depois_original' deve ser o caminho da foto real do depois (ex.: "fotos-originais/foto2.jpg").`);
      }
    }
    if (a.mestre !== undefined && a.mestre !== null && !a.fotos.some((f) => f.id === a.mestre)) {
      throw new Error(`projeto.json: a mestre '${a.mestre}' da área '${a.id}' não é uma das fotos dela (${a.fotos.map((f) => f.id).join(", ")}).`);
    }
  }
  p.raiz = raiz;
  return p;
}

// a foto tem a foto real do depois (obra pronta), em vez de imagem gerada com IA?
export function depoisReal(foto) {
  return !!(foto && typeof foto.depois_original === "string" && foto.depois_original.trim());
}

// convenção de pastas dentro do projeto do usuário
export function pastas(p) {
  const r = p.raiz;
  return {
    originais: join(r, "fotos-originais"),
    preparadas: join(r, "preparadas"),
    guias: join(r, "guias"),
    referencias: join(r, "referencias"),
    geradas: join(r, "geradas"),
    prompts: join(r, "prompts"),
    conferencia: join(r, "conferencia"),
    video: join(r, "video"),
    fotosVideo: join(r, "video", "assets", "fotos"),
    entrega: join(r, "entrega"),
  };
}

// lista achatada de fotos na ordem do vídeo
export function fotos(p) {
  const out = [];
  p.areas.forEach((a, ia) => {
    const mestre = a.mestre || a.fotos[0].id;
    a.fotos.forEach((f, i) => out.push({ area: a, foto: f, ia, i, primeiraDaArea: i === 0, mestre: f.id === mestre }));
  });
  return out;
}

export function acharFoto(p, fotoId) {
  const r = fotos(p).find((x) => x.foto.id === fotoId);
  if (!r) throw new Error(`Não existe foto com id '${fotoId}' no projeto.json.`);
  return r;
}

// camadas de uma foto: "antes" sempre; as demais vêm de foto.camadas (padrão ["depois"])
export function camadas(foto) {
  return ["antes", ...(foto.camadas && foto.camadas.length ? foto.camadas : ["depois"])];
}

// arquivo de trabalho (2:3): antes = preparadas/<id>.jpg; demais = geradas/<id>-<camada>.png.
// Obra pronta (foto com 'depois_original'): o depois é a foto real preparada, preparadas/<id>-depois.jpg.
export function arquivo(p, fotoId, camada) {
  const d = pastas(p);
  if (camada === "antes") return join(d.preparadas, `${fotoId}.jpg`);
  if (camada === "depois") {
    const it = fotos(p).find((x) => x.foto.id === fotoId);
    if (it && depoisReal(it.foto)) return join(d.preparadas, `${fotoId}-depois.jpg`);
  }
  return join(d.geradas, `${fotoId}-${camada}.png`);
}

// arquivo do vídeo (1080x1920): video/assets/fotos/<id>-<camada>.jpg
export function arquivoVideo(p, fotoId, camada) {
  return join(pastas(p).fotosVideo, `${fotoId}-${camada}.jpg`);
}

export function ffmpegBin() {
  return process.env.HYPERFRAMES_FFMPEG_PATH || process.env.FFMPEG || "ffmpeg";
}
export function ffprobeBin() {
  return process.env.HYPERFRAMES_FFPROBE_PATH || process.env.FFPROBE || "ffprobe";
}

// pasta de configuração do Claude Code (respeita CLAUDE_CONFIG_DIR)
export function claudeDir() {
  return process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");
}

// acha uma skill de terceiros instalada (ex.: "media-use", "hyperframes"), onde quer que esteja
export function acharSkillTerceiro(nome) {
  const env = process.env[`SKILL_${nome.replace(/-/g, "_").toUpperCase()}_DIR`];
  const cands = [];
  if (env) cands.push(env);
  cands.push(join(claudeDir(), "skills", nome), join(homedir(), ".agents", "skills", nome));
  const cache = join(claudeDir(), "plugins", "cache");
  const sub = (d) => {
    try {
      return readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(d, e.name));
    } catch {
      return [];
    }
  };
  for (const m of sub(cache)) for (const pl of sub(m)) for (const v of sub(pl)) cands.push(join(v, "skills", nome));
  return cands.find((c) => existsSync(join(c, "SKILL.md"))) || null;
}

// roda um programa e devolve stdout; erro com mensagem clara em português
export function rodar(cmd, args, { cwd, entrada } = {}) {
  const r = spawnSync(cmd, args, { cwd, input: entrada, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, windowsHide: true });
  if (r.error) {
    const motivo = r.error.code === "ENOENT" ? "programa não encontrado (está instalado e no PATH?)" : r.error.message;
    throw new Error(`Não consegui rodar '${cmd}': ${motivo}`);
  }
  if (r.status !== 0) {
    const fim = (r.stderr || r.stdout || "").trim().split("\n").slice(-12).join("\n");
    throw new Error(`'${cmd} ${args.slice(0, 8).join(" ")}' falhou (código ${r.status}).\n${fim}`);
  }
  return r;
}

export function garantirPasta(d) {
  mkdirSync(d, { recursive: true });
  return d;
}
