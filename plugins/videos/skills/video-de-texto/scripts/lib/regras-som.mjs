// Efeitos sonoros por regra: o tipo de movimento na tela e a força dele escolhem a família; dentro da família, um
// sorteio com semente escolhe o arquivo (o mesmo vídeo sempre dá o mesmo sorteio) sem repetir o anterior da mesma
// família, com uma variação de até 1 dB no volume (dois pops seguidos não soam carimbados). Um limite de densidade
// cala o que sobrar. Puro: quem mede o golpe de cada arquivo é o efeitos.mjs (golpes.json).
//
// Entrada (um item do efeitos.json): { t, mov, forca, vol?, nota? }; mov é uma chave de REGRA, forca 1, 2 ou 3.
// Item com "som" (o jeito antigo) passa direto, sem sorteio e sem limite: foi a pessoa quem escolheu.

// arquivos da media-use em cada família (click = click-soft e whoosh = whoosh-short são o mesmo arquivo: entra um só)
export const FAMILIAS = {
  toque: { sons: ["click-soft", "key-press"], vol: 0.3 },
  pop: { sons: ["pop", "ping"], vol: 0.35 },
  passagem: { sons: ["whoosh-short"], vol: 0.4 },
  "passagem-longa": { sons: ["whoosh-cinematic"], vol: 0.4, pesado: true },
  impacto: { sons: ["impact-bass-1", "impact-bass-2"], vol: 0.4, pesado: true },
  brilho: { sons: ["sparkle", "chime"], vol: 0.3 },
  aviso: { sons: ["notification", "ping"], vol: 0.35 },
  falha: { sons: ["error", "glitch-3"], vol: 0.3 },
  glitch: { sons: ["glitch-1", "glitch-2", "glitch-3"], vol: 0.3, pesado: true },
  subida: { sons: ["riser"], vol: 0.3, pesado: true },
  digitacao: { sons: ["typing"], vol: 0.22 },
};

// movimento -> família na força 1 (sutil), 2 (normal) e 3 (forte)
export const REGRA = {
  entra: ["toque", "pop", "impacto"], // algo aparece no lugar (cartão, número, selo)
  sai: ["passagem", "passagem", "passagem-longa"], // algo vai embora
  desliza: ["passagem", "passagem", "passagem-longa"], // algo atravessa a tela, câmera anda
  troca: ["passagem", "passagem", "glitch"], // troca de cena
  clique: ["toque", "toque", "pop"], // botão, seleção, item marcado
  digita: ["digitacao", "digitacao", "digitacao"], // texto sendo digitado
  revela: ["brilho", "brilho", "impacto"], // a resposta, o resultado, o "olha isso"
  alerta: ["aviso", "aviso", "aviso"], // mensagem chegando, notificação
  erro: ["falha", "falha", "glitch"], // deu errado, alerta vermelho
  prepara: ["subida", "subida", "subida"], // antecipação: o pico cai no segundo pedido
};
const FORCA_VOL = [0.75, 1, 1.2];

// densidade: o que passar disto é calado (fica o mais forte; empate, o primeiro)
export const DENSIDADE = { vao: 0.2, janela: 2, porJanela: 3, pesadoCada: 3 };

// gerador com semente (mulberry32) e semente a partir de um texto
function gerador(semente) {
  let a = typeof semente === "number" ? semente >>> 0 : [...String(semente)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 2166136261);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r3 = (x) => Math.round(x * 1000) / 1000;

export function familiaDe(mov, forca = 2) {
  const linha = REGRA[mov];
  if (!linha) throw new Error(`movimento "${mov}" não existe; use um destes: ${Object.keys(REGRA).join(", ")}.`);
  const f = Math.max(1, Math.min(3, Math.round(Number(forca) || 2)));
  return { familia: linha[f - 1], forca: f };
}

// Resolve a lista: itens com "mov" ganham som e volume; os com "som" passam. Devolve { lista, calados }.
// disponiveis: nomes que existem na media-use instalada (o que faltar sai do sorteio).
export function resolver(itens, { semente = 1, disponiveis = null, densidade = DENSIDADE } = {}) {
  const sorteio = gerador(semente);
  const ultimoDaFamilia = {};
  const tem = (s) => !disponiveis || disponiveis.has(s);
  const out = [];
  const calados = [];
  const ord = itens.map((e, i) => ({ e, i })).sort((a, b) => Number(a.e.t) - Number(b.e.t) || a.i - b.i);
  // 1) limite de densidade, só nos itens por regra
  const regra = ord.filter((x) => x.e.mov != null);
  const vivos = new Set(regra.map((x) => x.i));
  const peso = (x) => familiaDe(x.e.mov, x.e.forca).forca;
  for (const x of regra) {
    if (!vivos.has(x.i)) continue;
    const t = Number(x.e.t);
    const fam = FAMILIAS[familiaDe(x.e.mov, x.e.forca).familia];
    const antes = () => regra.filter((y) => vivos.has(y.i) && y.i !== x.i && Number(y.e.t) <= t && (Number(y.e.t) < t || y.i < x.i));
    let motivo = null;
    const perto = antes().filter((y) => t - Number(y.e.t) < densidade.vao);
    if (perto.length) {
      const y = perto[perto.length - 1];
      if (peso(x) > peso(y)) {
        vivos.delete(y.i);
        calados.push(`${y.e.mov} em ${r3(Number(y.e.t))} s (colado num mais forte)`);
      } else motivo = "colado no anterior";
    }
    if (!motivo && antes().filter((y) => t - Number(y.e.t) < densidade.janela).length >= densidade.porJanela) motivo = `mais de ${densidade.porJanela} em ${densidade.janela} s`;
    if (!motivo && fam.pesado && antes().some((y) => FAMILIAS[familiaDe(y.e.mov, y.e.forca).familia].pesado && t - Number(y.e.t) < densidade.pesadoCada)) motivo = `pesado a menos de ${densidade.pesadoCada} s de outro`;
    if (motivo) {
      vivos.delete(x.i);
      calados.push(`${x.e.mov} em ${r3(t)} s (${motivo})`);
    }
  }
  // 2) sorteio, na ordem do tempo
  for (const { e, i } of ord) {
    if (e.mov == null) {
      out.push({ ...e });
      continue;
    }
    if (!vivos.has(i)) continue;
    const { familia, forca } = familiaDe(e.mov, e.forca);
    const fam = FAMILIAS[familia];
    let pool = fam.sons.filter(tem);
    if (!pool.length) {
      calados.push(`${e.mov} em ${r3(Number(e.t))} s (a família ${familia} não tem arquivo na media-use instalada)`);
      continue;
    }
    if (pool.length > 1 && ultimoDaFamilia[familia]) pool = pool.filter((s) => s !== ultimoDaFamilia[familia]);
    const som = pool[Math.floor(sorteio() * pool.length)];
    ultimoDaFamilia[familia] = som;
    const base = typeof e.vol === "number" ? e.vol : fam.vol * FORCA_VOL[forca - 1];
    const db = (sorteio() * 2 - 1) * 1; // ±1 dB
    const vol = r3(Math.max(0, Math.min(1, base * 10 ** (db / 20))));
    const { mov, forca: _f, ...resto } = e;
    out.push({ ...resto, som, vol, nota: [e.nota, `${mov} ${forca} · ${familia}`].filter(Boolean).join(" · ") });
  }
  return { lista: out, calados };
}

// golpe (segundo do arquivo em que o som bate): a primeira janela de 5 ms que chega a 90% do pico (num som que cresce,
// como o riser, é perto do fim; num pop, logo no começo). rms: Float32Array
export function golpeDoEnvelope(rms, passo = 0.005) {
  let max = 0;
  for (const v of rms) if (v > max) max = v;
  if (!(max > 0)) return 0;
  for (let i = 0; i < rms.length; i++) if (rms[i] >= 0.9 * max) return r3(i * passo);
  return 0;
}
