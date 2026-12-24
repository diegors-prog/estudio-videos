// Efeitos sonoros do vídeo falado: junta as batidas das cenas, as trocas do rosto, as transições e os pulos das
// palavras grandes numa lista (efeitos.json) e passa para o efeitos.mjs da skill video-de-texto, que copia os sons
// da skill media-use e escreve os <audio> no index.html. Chamado pelo retime.mjs.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const EFEITOS = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "video-de-texto", "scripts", "efeitos.mjs");

// nome usado nas cenas -> movimento e força das regras de som da video-de-texto (lib/regras-som.mjs: a família e o
// sorteio do arquivo saem dali), o som de sempre (se a regra não achar arquivo) e o volume (por baixo de voz: mais
// alto que no vídeo só com trilha)
export const MAPA = {
  whoosh: { mov: "desliza", forca: 2, som: "whoosh", vol: 0.45 },
  pop: { mov: "entra", forca: 2, som: "pop", vol: 0.4 },
  tick: { mov: "clique", forca: 1, som: "click-soft", vol: 0.35 },
  click: { mov: "clique", forca: 1, som: "click-soft", vol: 0.35 },
  typing: { mov: "digita", forca: 2, som: "typing", vol: 0.25 },
  notification: { mov: "alerta", forca: 2, som: "notification", vol: 0.35 },
  sparkle: { mov: "revela", forca: 1, som: "sparkle", vol: 0.3 },
};
const COLADOS = 0.08; // dois iguais mais perto que isto viram um

const r3 = (x) => Math.round(x * 1000) / 1000;

// volumes do projeto: "volumes" em timing.json ({ "pop": 0.3, "whoosh": 0.5 }), por cima dos de MAPA
export function lerVolumes(timing) {
  const v = timing && timing.volumes;
  if (v == null) return {};
  if (typeof v !== "object" || Array.isArray(v)) throw new Error('timing.json: "volumes" é um objeto { "pop": 0.3, ... }.');
  const out = {};
  for (const [k, x] of Object.entries(v)) {
    if (k.startsWith("_")) continue;
    const n = Number(x);
    if (!Number.isFinite(n) || n < 0 || n > 1) throw new Error(`timing.json: volume de "${k}" precisa ser de 0 a 1 (veio ${JSON.stringify(x)}).`);
    out[k] = n;
  }
  return out;
}

// itens: trechos no tempo (com efeitos: [[tipo, t relativo]] já lidos de cada cena); destaques: janelas das palavras
// grandes ({ ini, fim, pulos, frase }); volumes: os do projeto (lerVolumes). Devolve { lista, calados }.
export function montarEfeitos({ itens, destaques, total, volumes = {} }) {
  const cues = [];
  itens.forEach((it, k) => {
    for (const [tipo, t] of it.efeitos || []) cues.push({ tipo, t: it.ini + t, de: it.id });
    const ant = itens[k - 1];
    if (ant && ant.layout !== it.layout && it.rostoAnimado) cues.push({ tipo: "whoosh", t: it.ini + 0.22, de: `rosto (${it.id})` });
    if (it.entra && it.entra !== "corte") cues.push({ tipo: "whoosh", t: it.ini + 0.2, de: `${it.entra} (${it.id})` });
  });
  for (const k of destaques) for (const p of k.pulos) cues.push({ tipo: "pop", t: p, de: `palavra grande (frase ${k.frase})`, kin: true });

  const calados = [];
  const vivos = cues.filter((c) => {
    if (c.kin) return true;
    const k = destaques.find((d) => c.t > d.ini + 0.05 && c.t < d.fim);
    if (k) calados.push(`${c.tipo} de ${c.de} em ${r3(c.t)} s (palavra grande da frase ${k.frase})`);
    return !k;
  });
  vivos.sort((a, b) => a.t - b.t);
  const ultimo = {};
  const lista = [];
  for (const c of vivos) {
    if (c.t >= total - 0.05) continue;
    if (ultimo[c.tipo] != null && c.t - ultimo[c.tipo] < COLADOS) continue;
    ultimo[c.tipo] = c.t;
    const m = MAPA[c.tipo] || { som: c.tipo, vol: 0.35 };
    const vol = volumes[c.tipo] ?? m.vol;
    if (vol <= 0) continue;
    // o pulo da palavra grande cai na palavra: som fixo, fora do sorteio e do limite de densidade
    const regra = m.mov && !c.kin ? { mov: m.mov, forca: m.forca } : {};
    lista.push({ t: r3(c.t), som: m.som, ...regra, vol, nota: `${c.tipo} · ${c.de}` });
  }
  return { lista, calados };
}

// grava <projeto>/efeitos.json e roda o efeitos.mjs; devolve true se os efeitos foram escritos
export function aplicarEfeitos(projeto, lista) {
  const arq = join(projeto, "efeitos.json");
  writeFileSync(
    arq,
    JSON.stringify({ _leia: "GERADO pelo retime.mjs (skill video-falado): mude as batidas nas cenas (SFX) e rode o retime de novo.", efeitos: lista }, null, 2) + "\n",
  );
  if (!lista.length) {
    console.log("efeitos: nenhum (as cenas não pedem nenhum).");
    return true;
  }
  const r = spawnSync(process.execPath, [EFEITOS, projeto, arq], { stdio: "inherit" });
  // 0: escritos; 2: escritos, mas a conferência achou problema num deles (veja acima); outro: não escritos
  if (r.status === 2) {
    console.log("aviso: os efeitos sonoros foram escritos, mas a conferência achou problema neles (veja acima).");
    return true;
  }
  if (r.status !== 0) {
    console.log("aviso: os efeitos sonoros NÃO foram escritos (veja o erro acima). O vídeo funciona sem eles; resolva e rode o retime de novo.");
    return false;
  }
  return true;
}
