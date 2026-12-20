// FFmpeg do vídeo falado: medir as gravações, sincronizar um áudio externo e montar o rosto com as tomadas escolhidas.
// FFmpeg pelo PATH ou por HYPERFRAMES_FFMPEG_PATH / HYPERFRAMES_FFPROBE_PATH (as mesmas regras das outras skills).
import { spawnSync } from "node:child_process";
import { ffmpegBin, ffprobeBin, rodar } from "../../../antes-e-depois/scripts/lib/projeto.mjs";
import { FPS, envelope } from "./tomadas.mjs";

const W = 1080;
const H = 1920;
const EMENDA = 0.03; // fade de áudio em cada emenda (tira o estalo do corte)
const r3 = (x) => Math.round(x * 1000) / 1000;

// { duracao, largura, altura, temVideo, temAudio, hdr }
export function sonda(arq) {
  const r = rodar(ffprobeBin(), ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height,color_transfer,pix_fmt", "-of", "json", arq]);
  let j;
  try {
    j = JSON.parse(r.stdout);
  } catch {
    throw new Error(`o ffprobe não leu ${arq}.`);
  }
  const ss = j.streams || [];
  const v = ss.find((s) => s.codec_type === "video");
  const duracao = Number(j.format && j.format.duration);
  return {
    duracao: Number.isFinite(duracao) ? duracao : NaN,
    largura: v ? v.width : 0,
    altura: v ? v.height : 0,
    temVideo: !!v,
    temAudio: ss.some((s) => s.codec_type === "audio"),
    hdr: !!v && (/arib-std-b67|smpte2084/.test(v.color_transfer || "") || /10le|10be/.test(v.pix_fmt || "")),
  };
}

// envelope (RMS a cada 10 ms) dos primeiros `seg` segundos do áudio de um arquivo
export function envelopeDe(arq, seg = 60) {
  const taxa = 8000;
  const r = spawnSync(ffmpegBin(), ["-v", "error", "-nostdin", "-t", String(seg), "-i", arq, "-vn", "-ac", "1", "-ar", String(taxa), "-f", "f32le", "-"], {
    maxBuffer: 256 * 1024 * 1024,
    windowsHide: true,
  });
  if (r.error) throw new Error(`não consegui rodar o FFmpeg: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`o FFmpeg não leu o áudio de ${arq}: ${String(r.stderr || "").trim().split("\n").slice(-3).join(" ")}`);
  const b = r.stdout;
  const amostras = new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4));
  return envelope(amostras, taxa, 0.01);
}

// loudness integrada (LUFS) e pico verdadeiro (dBTP) de um arquivo
export function loudness(arq) {
  const r = rodar(ffmpegBin(), ["-hide_banner", "-nostats", "-nostdin", "-i", arq, "-filter_complex", "ebur128=peak=true", "-f", "null", "-"]);
  const err = r.stderr || "";
  const k = err.lastIndexOf("Summary:");
  const s = k >= 0 ? err.slice(k) : "";
  const pega = (re) => {
    const m = s.match(re);
    return m ? Number(m[1]) : NaN;
  };
  return { I: pega(/\bI:\s+(-?[\d.]+)/), pico: pega(/\bPeak:\s+(-?[\d.]+)/) };
}

// entradas e filtros de cada trecho (vídeo de uma gravação; áudio dela ou do áudio externo, com o atraso)
function grafo(trechos, gravacoes, { comVideo }) {
  const entradas = [];
  const filtros = [];
  const pares = [];
  trechos.forEach((t, k) => {
    const g = gravacoes[t.gravacao - 1];
    if (!g) throw new Error(`trecho da frase ${t.frase}: gravação ${t.gravacao} não existe.`);
    const d = r3(t.fim - t.ini);
    // tempos das palavras estão no relógio do arquivo transcrito (o áudio externo, se houver); o vídeo anda atrasado
    const iniVideo = Math.max(0, t.ini - (g.atraso || 0));
    let iv = -1;
    if (comVideo) {
      iv = entradas.length;
      entradas.push(["-ss", String(r3(iniVideo)), "-t", String(d), "-i", g.arquivo]);
    }
    let ia = iv;
    if (g.audio || !comVideo) {
      ia = entradas.length;
      entradas.push(["-ss", String(r3(g.audio ? t.ini : iniVideo)), "-t", String(d), "-i", g.audio || g.arquivo]);
    }
    if (comVideo) {
      filtros.push(
        `[${iv}:v]setpts=PTS-STARTPTS,fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,format=yuv420p[v${k}]`,
      );
    }
    filtros.push(
      `[${ia}:a]asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,apad=whole_dur=${d},atrim=0:${d},` +
        `afade=t=in:st=0:d=${EMENDA},afade=t=out:st=${r3(d - EMENDA)}:d=${EMENDA}[a${k}]`,
    );
    pares.push(comVideo ? `[v${k}][a${k}]` : `[a${k}]`);
  });
  filtros.push(`${pares.join("")}concat=n=${trechos.length}:v=${comVideo ? 1 : 0}:a=1${comVideo ? "[vc]" : ""}[ac]`);
  return { entradas: entradas.flat(), filtros };
}

// Monta o rosto: as tomadas em sequência, em 1080x1920 e 30 fps, com a voz nivelada em `alvo` LUFS.
// Duas passadas: a primeira só com o áudio (rápida) mede a voz; a segunda grava o vídeo com o ganho certo.
export function montarRosto({ trechos, gravacoes, saida, tmpWav, alvo = -18 }) {
  const a = grafo(trechos, gravacoes, { comVideo: false });
  rodar(ffmpegBin(), ["-hide_banner", "-v", "error", "-nostdin", "-y", ...a.entradas, "-filter_complex", a.filtros.join(";"), "-map", "[ac]", "-c:a", "pcm_s16le", tmpWav]);
  const antes = loudness(tmpWav);
  if (!Number.isFinite(antes.I)) throw new Error("a voz montada está muda (loudness indefinida). As gravações têm som?");
  const ganho = r3(alvo - antes.I);
  const v = grafo(trechos, gravacoes, { comVideo: true });
  v.filtros.push(`[ac]highpass=f=70,volume=${ganho}dB,alimiter=limit=0.89:attack=2:release=60[a]`);
  rodar(ffmpegBin(), [
    "-hide_banner", "-v", "error", "-nostdin", "-y",
    ...v.entradas,
    "-filter_complex", v.filtros.join(";"),
    "-map", "[vc]", "-map", "[a]",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(FPS),
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
    "-movflags", "+faststart",
    saida,
  ]);
  const depois = sonda(saida);
  return { vozAntes: antes.I, ganho, duracao: r3(depois.duracao) };
}
