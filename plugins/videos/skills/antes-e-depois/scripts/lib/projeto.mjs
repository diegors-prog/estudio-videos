// Utilidades comuns aos scripts da skill antes-e-depois:
// ler o projeto.json, convenção de pastas do projeto, achar FFmpeg e skills de terceiros, rodar programas.
// Só biblioteca padrão do Node (>= 22.19). Funciona em Windows e macOS.
import { readFileSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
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

// foto.composicao (compor.mjs): chaves aceitas, faixas dos números e valores de texto
export const CHAVES_COMPOSICAO = ["usar", "limitar", "excluir", "incluir", "local", "estrutura", "limiar", "dilatar", "suavizar", "cor", "grao"];
const FAIXAS_COMPOSICAO = { estrutura: [0, 100], limiar: [1, 100], dilatar: [0, 64], suavizar: [0, 32] };
const CORES_COMPOSICAO = ["local", "anel", "nenhuma"];
const ehNumero = (v) => typeof v === "number" && Number.isFinite(v);

// lista de retângulos [x, y, largura, altura] em px da preparada (1024x1536); `onde` = "composicao.limitar" etc.
function conferirRetangulos(lista, fotoId, onde, { minimo = 1, maximo = Infinity } = {}) {
  const forma = `uma lista de retângulos [x, y, largura, altura] em px da preparada (1024x1536), como as guias (ex.: [[0, 480, 970, 336]])`;
  if (!Array.isArray(lista)) throw new Error(`projeto.json: na foto '${fotoId}', '${onde}' deve ser ${forma}.`);
  if (lista.length === 4 && lista.every(ehNumero)) {
    throw new Error(
      `projeto.json: na foto '${fotoId}', '${onde}' é uma lista de retângulos: um retângulo só também vai entre colchetes ` +
        `duplos, [[${lista.join(", ")}]].`,
    );
  }
  for (const r of lista) {
    if (!Array.isArray(r) || r.length !== 4 || !r.every(ehNumero)) {
      throw new Error(`projeto.json: na foto '${fotoId}', '${onde}' deve ser ${forma}; ${JSON.stringify(r)} não é.`);
    }
    const [x, y, l, a] = r;
    if (l < minimo || a < minimo || l > maximo || a > maximo) {
      throw new Error(
        `projeto.json: na foto '${fotoId}', o retângulo [${r.join(", ")}] de '${onde}' precisa de largura e altura ` +
          `${maximo === Infinity ? `de pelo menos ${minimo} px` : `entre ${minimo} e ${maximo} px`}.`,
      );
    }
    if (x < 0 || y < 0 || x + l > FW || y + a > FH) {
      throw new Error(`projeto.json: na foto '${fotoId}', o retângulo [${r.join(", ")}] de '${onde}' sai da foto preparada (1024x1536).`);
    }
  }
}

// confere foto.composicao (também usado pelo compor.mjs nos ajustes da linha de comando)
export function conferirComposicao(c, fotoId) {
  if (!c || typeof c !== "object" || Array.isArray(c)) {
    throw new Error(`projeto.json: na foto '${fotoId}', 'composicao' deve ser um objeto { ... } (ex.: { "excluir": [[0, 0, 1024, 300]] }).`);
  }
  for (const k of Object.keys(c)) {
    if (!CHAVES_COMPOSICAO.includes(k)) {
      throw new Error(`projeto.json: na foto '${fotoId}', 'composicao' tem a chave desconhecida '${k}'. Use ${CHAVES_COMPOSICAO.slice(0, -1).join(", ")} ou ${CHAVES_COMPOSICAO.at(-1)}.`);
    }
  }
  if (c.usar !== undefined && typeof c.usar !== "boolean") {
    throw new Error(`projeto.json: na foto '${fotoId}', 'composicao.usar' deve ser true ou false (false = o vídeo usa a imagem da IA, sem o composto).`);
  }
  for (const k of ["limitar", "excluir", "incluir"]) if (c[k] !== undefined) conferirRetangulos(c[k], fotoId, `composicao.${k}`);
  if (c.local !== undefined && c.local !== "auto" && typeof c.local !== "boolean") {
    throw new Error(`projeto.json: na foto '${fotoId}', 'composicao.local' deve ser "auto", true ou false.`);
  }
  for (const [k, [min, max]] of Object.entries(FAIXAS_COMPOSICAO)) {
    if (c[k] !== undefined && (!ehNumero(c[k]) || c[k] < min || c[k] > max)) {
      throw new Error(`projeto.json: na foto '${fotoId}', 'composicao.${k}' deve ser um número de ${min} a ${max}.`);
    }
  }
  if (c.cor !== undefined && !CORES_COMPOSICAO.includes(c.cor)) {
    throw new Error(`projeto.json: na foto '${fotoId}', 'composicao.cor' deve ser "local", "anel" ou "nenhuma".`);
  }
  if (c.grao !== undefined && c.grao !== "auto" && (!ehNumero(c.grao) || c.grao < 0 || c.grao > 20)) {
    throw new Error(`projeto.json: na foto '${fotoId}', 'composicao.grao' deve ser "auto" ou um número de 0 a 20 (0 = sem grão).`);
  }
}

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
      if (f.composicao !== undefined && f.composicao !== null) conferirComposicao(f.composicao, f.id);
      if (f.conferencia_recortes !== undefined && f.conferencia_recortes !== null) {
        conferirRetangulos(f.conferencia_recortes, f.id, "conferencia_recortes", { minimo: 32, maximo: 512 });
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

// composto de uma camada gerada (só depois e decor): geradas/<id>-<camada>-composto.png, gravado pelo compor.mjs
// (a foto real onde nada muda, a imagem da IA só na área da obra).
export function compostoDe(p, fotoId, camada) {
  return join(pastas(p).geradas, `${fotoId}-${camada}-composto.png`);
}

// arquivo EM USO de uma camada: o composto, quando existe, não foi desligado no projeto.json
// (foto.composicao.usar === false) e não é mais velho que a imagem gerada; senão, o mesmo que arquivo().
// arquivo() é onde a IA grava (saída do gerar.mjs); arquivoFinal() é o que o vídeo, as folhas, a entrega, a cópia da
// mestre e as camadas seguintes (noite, decor) usam.
export function arquivoFinal(p, fotoId, camada) {
  const bruto = arquivo(p, fotoId, camada);
  if (camada === "antes" || camada === "noite") return bruto;
  const it = fotos(p).find((x) => x.foto.id === fotoId);
  if (!it || (camada === "depois" && depoisReal(it.foto))) return bruto;
  if (it.foto.composicao && it.foto.composicao.usar === false) return bruto;
  const composto = compostoDe(p, fotoId, camada);
  try {
    if (existsSync(composto) && (!existsSync(bruto) || statSync(composto).mtimeMs >= statSync(bruto).mtimeMs)) return composto;
  } catch {
    // arquivo sumiu no meio: fica com o bruto
  }
  return bruto;
}

// A camada em uso ficou para trás? Devolve { motivo, recusada, base?, outra? } ou null:
//   - composto mais velho que a imagem da IA (o arquivoFinal() já voltou para a imagem da IA) ou feito de outra imagem
//     (o tamanho em bytes não bate com o gravado em conferencia/composicao.json: uma versão antiga copiada por cima, que
//     no Windows mantém a data, deixa em uso o composto da imagem anterior);
//   - `recusada`: o compor.mjs rodou nesta imagem e recusou (com ou sem composto anterior); `outra`: e o composto que
//     ficou em uso não é desta imagem;
//   - `base`: a base mudou. No depois, a preparada mudou depois do composto (pelo tamanho: a preparada regravada igual
//     não conta). Na noite e na decor sobre um depois gerado, o depois em uso é mais novo que a imagem da IA da camada
//     (pela data; vale com ou sem composto, e compor a decor de novo não apaga). Na decor composta, também o depois em
//     uso diferente do que estava sob o composto (pelo tamanho).
export function compostoVelho(p, fotoId, camada) {
  if (camada === "antes") return null;
  const it = fotos(p).find((x) => x.foto.id === fotoId);
  if (!it || (camada === "depois" && depoisReal(it.foto))) return null;
  const bruto = arquivo(p, fotoId, camada);
  try {
    if (!existsSync(bruto)) return null;
    const sb = statSync(bruto);
    // noite e decor são edição do depois em uso. A foto real da obra pronta fica de fora: o preparar_fotos a regrava
    // igual a cada rodada, e a data não diria nada
    if (camada !== "depois" && !depoisReal(it.foto)) {
      const dep = arquivoFinal(p, fotoId, "depois");
      if (existsSync(dep) && statSync(dep).mtimeMs > sb.mtimeMs) {
        return { motivo: `o depois em uso é mais novo que a ${camada} da IA`, recusada: false, base: true };
      }
    }
    if (camada === "noite") return null; // a noite não se compõe
    if (it.foto.composicao && it.foto.composicao.usar === false) return null;
    const reg = join(pastas(p).conferencia, "composicao.json");
    const e = existsSync(reg) ? lerJson(reg)[`${fotoId}-${camada}`] : null;
    const recusada = !!(e && e.status === "recusado" && e.ia && e.ia.bytes === sb.size);
    const composto = compostoDe(p, fotoId, camada);
    if (!existsSync(composto)) return recusada ? { motivo: e.motivo || "recusada", recusada: true } : null;
    if (statSync(composto).mtimeMs < sb.mtimeMs) {
      if (recusada) return { motivo: e.motivo || "recusada", recusada: true };
      return { motivo: "a imagem da IA é mais nova que ele, e o vídeo e a entrega voltaram a usar a imagem da IA", recusada: false };
    }
    // de que imagem da IA e de que base saiu o composto em uso: a entrada composta (ou forçada) diz em ia e base; a
    // recusa não grava composto e guarda em composto_de os dados do composto que ficou
    const origem = !e ? null : e.status === "recusado" ? e.composto_de || null : e;
    const outra = !!(origem && origem.ia && ehNumero(origem.ia.bytes) && origem.ia.bytes !== sb.size);
    if (recusada && (outra || !origem)) return { motivo: e.motivo || "recusada", recusada: true, outra: true };
    if (outra) {
      return { motivo: "ele foi feito de outra imagem da IA (o tamanho não bate com o de conferencia/composicao.json)", recusada: false };
    }
    const arqBase = camada === "depois" ? arquivo(p, fotoId, "antes") : arquivoFinal(p, fotoId, "depois");
    if (origem && origem.base && ehNumero(origem.base.bytes) && existsSync(arqBase) && statSync(arqBase).size !== origem.base.bytes) {
      return { motivo: `${camada === "depois" ? "a preparada" : "o depois em uso"} mudou depois deste composto`, recusada: false, base: true };
    }
  } catch {
    return null; // arquivo sumiu no meio ou registro ilegível: não dá para dizer
  }
  return null;
}

// aviso pronto para a camada que ficou para trás (ou null), com o que fazer
export function avisoCompostoVelho(p, fotoId, camada) {
  const v = compostoVelho(p, fotoId, camada);
  if (!v) return null;
  if (v.base && camada === "depois") {
    return `${fotoId} (depois): a preparada mudou depois do composto, que fora da área da obra ainda mostra a preparada ` +
      "antiga. Gere o depois de novo a partir da preparada atual e componha; se o que mudou fica fora da área da obra (um " +
      "borrão novo), basta marcar esse trecho em 'excluir' e compor de novo.";
  }
  if (v.base) {
    return `${fotoId} (${camada}): o depois em uso mudou depois que a ${camada} foi gerada, e ela ainda mostra o depois ` +
      `antigo. Gere a ${camada} de novo a partir do depois atual${camada === "decor" ? " e componha (compor.mjs --camada decor)" : ""}.`;
  }
  if (v.recusada) {
    return `${fotoId} (${camada}): o compor.mjs recusou a imagem atual da IA (${v.motivo}), e o vídeo e a entrega usam ` +
      `${v.outra ? "um composto anterior, feito de outra imagem da IA" : "a imagem da IA como está"}. Gere de novo ` +
      "segurando a geometria e componha.";
  }
  const cmd = `node "${join(SKILL_DIR, "scripts", "compor.mjs")}" "${p.raiz}" ${fotoId}${camada === "depois" ? "" : ` --camada ${camada}`}`;
  return `${fotoId} (${camada}): o composto ficou velho: rode o compor.mjs de novo (${v.motivo}). ${cmd}`;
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
