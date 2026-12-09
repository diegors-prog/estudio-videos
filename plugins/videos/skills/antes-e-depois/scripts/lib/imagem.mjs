// Imagens com FFmpeg para os scripts da skill antes-e-depois: medir, converter, escrever texto e montar
// folhas de contato. Só biblioteca padrão do Node (>= 22.19). Funciona em Windows e macOS.
//
// Texto: filtro drawtext com assets/fonts/PermanentMarker-Regular.ttf. O ffmpeg roda com a pasta de trabalho
// na pasta da fonte e o caminho dela fica relativo no filtro, o que evita o ':' de 'C:' no Windows.
// Por isso todo caminho de arquivo passado ao ffmpeg aqui é absoluto. Sem drawtext, as imagens saem sem texto.
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { SKILL_DIR, ffmpegBin, ffprobeBin, garantirPasta, rodar } from "./projeto.mjs";

export const FONTE_DIR = join(SKILL_DIR, "assets", "fonts");
export const FONTE_TTF = "PermanentMarker-Regular.ttf";

// saída de imagem única em JPEG de qualidade alta
export const JPG = ["-frames:v", "1", "-update", "1", "-q:v", "2"];

// roda o ffmpeg só com erros na saída; com texto, a pasta de trabalho é a da fonte
export function ff(args, { texto = false } = {}) {
  return rodar(ffmpegBin(), ["-hide_banner", "-loglevel", "error", "-nostdin", "-y", ...args], {
    cwd: texto ? FONTE_DIR : undefined,
  });
}

// o ffmpeg deste computador consegue escrever texto? (testa de verdade uma vez por execução)
let _texto;
export function textoDisponivel() {
  if (_texto !== undefined) return _texto;
  _texto = false;
  if (!existsSync(join(FONTE_DIR, FONTE_TTF))) return false;
  const r = spawnSync(
    ffmpegBin(),
    ["-hide_banner", "-loglevel", "error", "-nostdin", "-f", "lavfi", "-i", "color=c=black:s=64x32:d=1", "-frames:v", "1",
      "-vf", `drawtext=fontfile=${FONTE_TTF}:text=1:fontsize=12:fontcolor=white`, "-f", "null", "-"],
    { cwd: FONTE_DIR, encoding: "utf8", windowsHide: true },
  );
  _texto = !r.error && r.status === 0;
  return _texto;
}

let _avisou = false;
export function avisarSemTexto() {
  if (_avisou) return;
  _avisou = true;
  console.error(
    "Aviso: este FFmpeg não consegue escrever texto (falta o filtro drawtext ou a fonte " +
      "assets/fonts/PermanentMarker-Regular.ttf). As imagens saem sem os números e rótulos. " +
      "Para ter os textos, instale uma versão completa do FFmpeg (com drawtext).",
  );
}

// escapa um texto para o drawtext dentro de um filtergraph (nível da opção e nível do grafo)
export function escTexto(s) {
  const n1 = String(s).replace(/[\\':]/g, (c) => `\\${c}`);
  return n1.replace(/[\\'[\],;]/g, (c) => `\\${c}`);
}

// monta um drawtext; x e y podem ser expressões sem vírgula (ex.: "300-text_w/2")
export function textoFiltro(texto, { x, y, tamanho = 24, cor = "white", borda = 2, corBorda = "black", caixa = null, bordaCaixa = 8 } = {}) {
  let f = `drawtext=fontfile=${FONTE_TTF}:expansion=none:text=${escTexto(texto)}:fontsize=${tamanho}:fontcolor=${cor}:x=${x}:y=${y}`;
  if (borda) f += `:borderw=${borda}:bordercolor=${corBorda}`;
  if (caixa) f += `:box=1:boxcolor=${caixa}:boxborderw=${bordaCaixa}`;
  return f;
}

// Orientação EXIF das fotos de celular (foto tirada em pé guardada deitada, com a tag Orientation).
// O FFmpeg novo (o 9.1 foi testado) transforma a tag em "displaymatrix" e entrega a foto já girada aos filtros; o
// antigo só expõe a tag e entrega deitada. filtroOrientacao() devolve o giro que falta ("" quando o FFmpeg gira
// sozinho ou não há tag), já com a vírgula, para pôr na frente dos outros filtros. Só para fotos que vêm do celular.
const FILTRO_EXIF = { 2: "hflip", 3: "hflip,vflip", 4: "vflip", 5: "transpose=0", 6: "transpose=1", 7: "transpose=3", 8: "transpose=2" };
export function filtroDeSonda(j) {
  const listas = [...(j.streams || []).map((s) => s.side_data_list || []), ...(j.frames || []).map((f) => f.side_data_list || [])];
  if (listas.some((l) => l.some((s) => /display\s*matrix/i.test(String(s.side_data_type || ""))))) return "";
  const tag = (j.frames || []).map((f) => f.tags && (f.tags.Orientation ?? f.tags.orientation)).find((v) => v !== undefined);
  const f = FILTRO_EXIF[Number.parseInt(String(tag ?? ""), 10)];
  return f ? `${f},` : "";
}
const _orientacao = new Map();
export function filtroOrientacao(arq) {
  const abs = resolve(arq);
  if (_orientacao.has(abs)) return _orientacao.get(abs);
  let filtro = "";
  const r = spawnSync(
    ffprobeBin(),
    ["-v", "error", "-select_streams", "v:0", "-read_intervals", "%+#1", "-show_frames",
      "-show_entries", "stream_side_data_list:frame_side_data_list:frame_tags=Orientation", "-of", "json", abs],
    { encoding: "utf8", windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
  );
  if (!r.error && r.status === 0) {
    try {
      filtro = filtroDeSonda(JSON.parse(r.stdout || "{}"));
    } catch {
      filtro = "";
    }
  }
  _orientacao.set(abs, filtro);
  return filtro;
}

// largura e altura como o ffmpeg entrega o quadro aos filtros; com { exif: true } (foto de celular), já contando o
// giro de filtroOrientacao()
export function dimensoes(arq, { exif = false } = {}) {
  let r;
  try {
    r = rodar(ffmpegBin(), ["-hide_banner", "-nostdin", "-nostats", "-i", resolve(arq), "-frames:v", "1", "-vf", "showinfo", "-f", "null", "-"]);
  } catch (e) {
    throw new Error(`Não consegui abrir a imagem ${arq}. Ela existe e é JPG, PNG ou WEBP?\n${e.message}`);
  }
  const m = /\bs:(\d+)x(\d+)/.exec(r.stderr || "");
  if (!m) throw new Error(`Não consegui ler o tamanho de ${arq}.`);
  const d = { w: Number(m[1]), h: Number(m[2]) };
  return exif && filtroOrientacao(arq).includes("transpose") ? { w: d.h, h: d.w } : d;
}

// proporção 2:3 (retrato), com tolerância relativa
export function ehDoisTres({ w, h }, tol = 0.01) {
  return Math.abs(w / h / (2 / 3) - 1) <= tol;
}

// Folha de contato. `linhas` = [[item, ...], ...]; item = { arquivo, rotulo, entrada, textos, dims, orientar }:
//   entrada: argumentos antes do -i (ex.: ["-ss", "3.2", "-t", "0.2"] para um quadro de vídeo)
//   textos:  [{ x, y, texto }] em coordenadas da imagem original (precisa de dims { w, h })
//   orientar: foto de celular; aplica o giro EXIF que o FFmpeg não aplicar sozinho (filtroOrientacao)
// Grava `saida` e, se passar de maxLinhas, saida-2.jpg, saida-3.jpg... Devolve os arquivos gravados.
export function folha(linhas, saida, opts = {}) {
  const { tw = 320, th = 480, gap = 12, rotuloH = 40, maxLinhas = 4, fundo = "0x1d1b19", tamanho = 24 } = opts;
  const texto = textoDisponivel();
  const comTexto = linhas.some((l) => l.some((it) => it.rotulo || (it.textos && it.textos.length)));
  if (comTexto && !texto) avisarSemTexto();
  const colunas = Math.max(1, ...linhas.map((l) => l.length));
  const paginas = [];
  for (let i = 0; i < linhas.length; i += maxLinhas) paginas.push(linhas.slice(i, i + maxLinhas));
  const rh = texto ? rotuloH : 0;
  const gravados = [];
  paginas.forEach((pg, ip) => {
    const W = colunas * tw + (colunas + 1) * gap;
    const H = pg.length * (th + rh) + (pg.length + 1) * gap;
    const entradas = [];
    const grafo = [`color=c=${fundo}:s=${W}x${H}:d=1,format=yuv444p[c0]`];
    const escritos = [];
    let n = 0;
    pg.forEach((linha, li) =>
      linha.forEach((it, ci) => {
        const x = gap + ci * (tw + gap);
        const y = gap + li * (th + rh + gap);
        const existe = it.arquivo && existsSync(it.arquivo);
        if (texto && it.rotulo) {
          escritos.push(textoFiltro(it.rotulo, { x: `${Math.round(x + tw / 2)}-text_w/2`, y: y + th + Math.round((rh - tamanho) / 2), tamanho }));
        }
        if (!existe) {
          if (texto) escritos.push(textoFiltro("falta", { x: `${Math.round(x + tw / 2)}-text_w/2`, y: Math.round(y + th / 2 - 20), tamanho: 40, cor: "0x8a8178" }));
          return;
        }
        entradas.push(...(it.entrada || []), "-i", resolve(it.arquivo));
        const giro = it.orientar ? filtroOrientacao(it.arquivo) : "";
        grafo.push(
          `[${n}:v]${giro}setpts=PTS-STARTPTS,scale=${tw}:${th}:force_original_aspect_ratio=decrease:flags=bicubic,` +
            `pad=${tw}:${th}:(ow-iw)/2:(oh-ih)/2:color=${fundo},format=yuv444p[t${n}]`,
        );
        grafo.push(`[c${n}][t${n}]overlay=${x}:${y}:eof_action=repeat:format=yuv444[c${n + 1}]`);
        n++;
        if (texto && it.textos && it.textos.length && it.dims) {
          const s = Math.min(tw / it.dims.w, th / it.dims.h);
          const ox = x + (tw - it.dims.w * s) / 2;
          const oy = y + (th - it.dims.h * s) / 2;
          for (const t of it.textos) {
            const tam = t.tamanho || 20;
            let ty = Math.round(oy + t.y * s);
            // acima: o texto fica logo acima do ponto; sem espaço no alto do quadro, logo abaixo
            if (t.acima) ty = ty - (tam + 14) >= y ? ty - (tam + 14) : ty + 8;
            // não deixa o texto sair do quadro da imagem (vírgulas escapadas para o filtergraph)
            const px = Math.round(ox + t.x * s);
            escritos.push(textoFiltro(t.texto, {
              x: `max(${x + 6}\\,min(${px}\\,${x + tw - 6}-text_w))`, y: ty, tamanho: tam, cor: t.cor || "white",
              borda: t.caixa ? 0 : 2, caixa: t.caixa || null, bordaCaixa: 5,
            }));
          }
        }
      }),
    );
    const fim = escritos.length ? `[c${n}]${escritos.join(",")},format=yuvj444p[saida]` : `[c${n}]format=yuvj444p[saida]`;
    grafo.push(fim);
    const arq = ip === 0 ? saida : saida.replace(/(\.[a-z0-9]+)$/i, `-${ip + 1}$1`);
    garantirPasta(dirname(arq));
    ff([...entradas, "-filter_complex", grafo.join(";"), "-map", "[saida]", ...JPG, resolve(arq)], { texto: escritos.length > 0 });
    gravados.push(arq);
  });
  return gravados;
}

// divide uma lista em linhas de `colunas` itens
export function emLinhas(itens, colunas) {
  const out = [];
  for (let i = 0; i < itens.length; i += colunas) out.push(itens.slice(i, i + colunas));
  return out;
}
