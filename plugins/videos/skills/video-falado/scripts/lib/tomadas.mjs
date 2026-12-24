// Escolha das tomadas: casa cada frase do roteiro com as palavras reconhecidas nas gravações.
// Tudo aqui é puro (sem arquivo, sem FFmpeg): os testes usam transcrições falsas.
//
// Ideia: a pessoa grava as frases quantas vezes quiser, numa gravação só ou em várias. Para cada frase, procuramos
// no texto reconhecido os trechos que começam como ela (as âncoras: a 1ª palavra, ou a 2ª se a 1ª saiu errada) e
// alinhamos a frase inteira a partir de cada âncora (programação dinâmica, com casamento aproximado de palavras).
// Cada trecho bom vira uma tomada. Por padrão fica a última tomada inteira: quem repete uma frase repete porque a
// anterior não ficou boa.

export const FPS = 30;
export const LIMIAR = 0.75; // semelhança mínima para duas palavras contarem como a mesma
const PAD_INI = 0.12; // folga antes da primeira palavra
const PAD_FIM = 0.18; // e depois da última (o reconhecimento costuma cortar o fim da palavra)
const PAUSA_LONGA = 1.5; // pausa dentro da tomada que merece aviso
const VIZINHA = 0.45; // palavra colada que entra no corte quando a 1ª ou a última do roteiro não foi reconhecida
const CUSTO_PAUSA = 4; // pausa longa seguida de palavra que não é a da frase (a hesitação de verdade não paga)
const COBERTURA_MIN = 0.5; // abaixo disso não é tomada
const COBERTURA_INTEIRA = 0.6;
// depois da última frase, o vídeo segura um pouco (o cartão final precisa de tempo para ser lido): a gravação
// continua até isto depois da última palavra, se houver silêncio gravado. "final" em timing.json muda (lerFinal)
export const FINAL = 2;
export const FINAL_MIN = 0.3;
export const FINAL_MAX = 8;

const r3 = (x) => Math.round(x * 1000) / 1000;

// "Você" -> "voce"; "12," -> "12"; pontuação e acentos fora
export function norm(w) {
  return String(w ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "");
}

// palavras de um texto do roteiro, como a legenda mostra (text) e como o casamento compara (k).
// Pedaços só de pontuação ("—") ficam fora, aqui e na legenda, para as duas listas andarem juntas.
export function palavrasDoTexto(texto) {
  return String(texto ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((text) => ({ text, k: norm(text) }))
    .filter((w) => w.k);
}

// palavras reconhecidas (transcript.json da HyperFrames: [{ text, start, end }]) prontas para casar
export function prepararReconhecidas(lista) {
  return (Array.isArray(lista) ? lista : [])
    .map((w) => ({ text: String(w.text ?? "").trim(), k: norm(w.text), start: Number(w.start), end: Number(w.end) }))
    .filter((w) => w.k && Number.isFinite(w.start) && Number.isFinite(w.end))
    .sort((a, b) => a.start - b.start);
}

function levenshtein(a, b) {
  let ant = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(ant[j] + 1, cur[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    ant = cur;
  }
  return ant[b.length];
}

// 1 = iguais; 0 = nada a ver. Palavras de até 3 letras só valem iguais ("e" e "é" já ficam iguais no norm).
export function parecido(a, b) {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const m = Math.max(a.length, b.length);
  if (m <= 3) return 0;
  return 1 - levenshtein(a, b) / m;
}

const casa = (a, b) => parecido(a, b) >= LIMIAR;

// Alinha a frase p (lista de k) com as reconhecidas r a partir de j0: a frase inteira, o fim livre na gravação.
// Acerto vale +2 (vezes a semelhança); troca, palavra faltando ou palavra a mais valem -1 (-5 logo depois de uma
// pausa longa).
// Devolve { pontos, pares: [[i da frase, j da gravação], ...] } só com os acertos.
export function alinhar(p, r, j0, jLimite = r.length) {
  const m = p.length;
  const n = Math.min(jLimite - j0, Math.ceil(m * 1.5) + 6);
  if (m === 0 || n <= 0) return { pontos: -Infinity, pares: [] };
  const S = Array.from({ length: m + 1 }, () => new Float64Array(n + 1));
  const B = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1)); // 1 diagonal, 2 faltou na gravação, 3 a mais
  for (let i = 1; i <= m; i++) {
    S[i][0] = -i;
    B[i][0] = 2;
  }
  for (let k = 1; k <= n; k++) {
    S[0][k] = -k;
    B[0][k] = 3;
  }
  // pausa longa: se a primeira palavra depois dela é a próxima da frase, é hesitação e passa de graça; se é outra
  // (troca ou palavra a mais), custa caro, para o fim da tomada não pegar palavra solta da frase seguinte
  const salto = new Float64Array(n + 1);
  for (let k = 2; k <= n; k++) if (r[j0 + k - 1].start - r[j0 + k - 2].end > PAUSA_LONGA) salto[k] = CUSTO_PAUSA;
  const sim = [];
  for (let i = 1; i <= m; i++) {
    sim[i] = new Float64Array(n + 1);
    for (let k = 1; k <= n; k++) {
      const s = parecido(p[i - 1], r[j0 + k - 1].k);
      sim[i][k] = s;
      const diag = S[i - 1][k - 1] + (s >= LIMIAR ? 2 * s : -1 - salto[k]);
      const cima = S[i - 1][k] - 1;
      const esq = S[i][k - 1] - 1 - salto[k];
      if (diag >= cima && diag >= esq) {
        S[i][k] = diag;
        B[i][k] = 1;
      } else if (cima >= esq) {
        S[i][k] = cima;
        B[i][k] = 2;
      } else {
        S[i][k] = esq;
        B[i][k] = 3;
      }
    }
  }
  let kMelhor = 1;
  for (let k = 2; k <= n; k++) if (S[m][k] > S[m][kMelhor] + 1e-9) kMelhor = k;
  const pares = [];
  let i = m;
  let k = kMelhor;
  while (i > 0 && k > 0) {
    const b = B[i][k];
    if (b === 1) {
      if (sim[i][k] >= LIMIAR) pares.push([i - 1, j0 + k - 1]);
      i--;
      k--;
    } else if (b === 2) i--;
    else k--;
  }
  pares.reverse();
  return { pontos: S[m][kMelhor], pares };
}

// Tomadas de UMA frase numa gravação. p: lista de k da frase; r: reconhecidas (prepararReconhecidas).
// Cada tomada: { gravacao, jIni, jFim, iIni, iFim, pares, cobertura, completa, recomeco, pausa, pontos, ouvido }
// Fim embolado: o reconhecimento errou as últimas palavras da frase ("ou comparar caminhos" virou "de igual tom
// para ar caminhos") mas acertou a última. Se ela aparece logo depois, sem pausa longa no meio e antes da próxima
// largada, a tomada vai até ela. Só para até 3 palavras faltando e última palavra de 4 letras ou mais (palavra curta
// casa com qualquer "a" ou "e" da frase seguinte).
const FIM_FALTA_MAX = 3;
function fimEmbolado(p, r, { pontos, pares }, jLimite) {
  const m = p.length;
  const [iUlt, jUlt] = pares[pares.length - 1];
  const falta = m - 1 - iUlt;
  if (falta < 1 || falta > FIM_FALTA_MAX || p[m - 1].length < 4) return { pontos, pares };
  const ate = Math.min(jLimite, r.length, jUlt + 1 + 2 * falta + 3);
  for (let j = jUlt + 1; j < ate; j++) {
    if (r[j].start - r[j - 1].end > PAUSA_LONGA) break;
    if (casa(r[j].k, p[m - 1])) return { pontos: pontos + 2 * parecido(r[j].k, p[m - 1]), pares: [...pares, [m - 1, j]] };
  }
  return { pontos, pares };
}

export function tomadasDaFrase(p, r, gravacao = 0) {
  const m = p.length;
  if (!m || !r.length) return [];
  const ancoras = [];
  for (let j = 0; j < r.length; j++) {
    if (casa(r[j].k, p[0])) ancoras.push(j);
    else if (m > 1 && casa(r[j].k, p[1]) && !(j > 0 && casa(r[j - 1].k, p[0]))) ancoras.push(j);
  }
  // a frase começa de novo (1ª e 2ª palavras de novo, ou um recomeço) = outra tomada: o alinhamento de uma âncora
  // não passa da próxima largada. Só não vale quando a própria frase repete as duas primeiras palavras no meio.
  const repeteDentro = m > 2 && p.some((w, i) => i > 0 && i + 1 < m && casa(w, p[0]) && casa(p[i + 1], p[1]));
  const largadas = m > 1 && !repeteDentro ? ancoras.filter((j) => j + 1 < r.length && casa(r[j].k, p[0]) && casa(r[j + 1].k, p[1])) : [];
  const cands = [];
  for (const j0 of ancoras) {
    const prox = largadas.find((j) => j > j0);
    const al = alinhar(p, r, j0, prox ?? r.length);
    if (!al.pares.length) continue;
    const { pontos, pares } = fimEmbolado(p, r, al, prox ?? r.length);
    const cobertura = pares.length / m;
    if (cobertura < COBERTURA_MIN) continue;
    const iIni = pares[0][0];
    const iFim = pares[pares.length - 1][0];
    const jIni = pares[0][1];
    const jFim = pares[pares.length - 1][1];
    const completa = cobertura >= COBERTURA_INTEIRA && iIni <= 1 && iFim >= m - 2;
    cands.push({ gravacao, jIni, jFim, iIni, iFim, pares, cobertura: r3(cobertura), completa, pontos });
  }
  // âncoras diferentes no mesmo trecho: fica a de mais pontos
  cands.sort((a, b) => b.pontos - a.pontos || b.jIni - a.jIni);
  const ficam = [];
  for (const c of cands) if (!ficam.some((f) => c.jIni <= f.jFim && f.jIni <= c.jFim)) ficam.push(c);
  ficam.sort((a, b) => a.jIni - b.jIni);
  for (const c of ficam) {
    // recomeço: a frase começa de novo dentro do próprio trecho (o "ah, de novo" que sobrou)
    c.recomeco = false;
    if (m > 1) {
      for (let j = c.jIni + 2; j < c.jFim; j++) {
        if (casa(r[j].k, p[0]) && casa(r[j + 1].k, p[1])) {
          c.recomeco = true;
          break;
        }
      }
    }
    c.pausa = false;
    for (let j = c.jIni + 1; j <= c.jFim; j++) if (r[j].start - r[j - 1].end > PAUSA_LONGA) c.pausa = true;
    c.ouvido = r.slice(c.jIni, c.jFim + 1).map((w) => w.text).join(" ");
  }
  return ficam;
}

// Trecho reconhecido disputado por duas frases (frases parecidas): fica com a que casou melhor.
function resolverDisputas(porFrase) {
  const todas = [];
  porFrase.forEach((lista, f) => lista.forEach((t) => todas.push({ f, t })));
  const fora = new Set();
  for (let a = 0; a < todas.length; a++) {
    for (let b = a + 1; b < todas.length; b++) {
      const A = todas[a];
      const B = todas[b];
      if (A.f === B.f || A.t.gravacao !== B.t.gravacao) continue;
      const ini = Math.max(A.t.jIni, B.t.jIni);
      const fim = Math.min(A.t.jFim, B.t.jFim);
      const comum = fim - ini + 1;
      if (comum <= 0) continue;
      const menor = Math.min(A.t.jFim - A.t.jIni + 1, B.t.jFim - B.t.jIni + 1);
      if (comum / menor <= 0.5) continue;
      const perde = A.t.cobertura > B.t.cobertura || (A.t.cobertura === B.t.cobertura && A.t.pontos >= B.t.pontos) ? B : A;
      fora.add(perde.t);
    }
  }
  return porFrase.map((lista) => lista.filter((t) => !fora.has(t)));
}

// Corte da tomada na gravação (segundos), com folga, sem invadir as palavras vizinhas, alinhado aos quadros.
export function corte(t, r, m, duracao, extraFim = 0) {
  let jIni = t.jIni;
  let jFim = t.jFim;
  // 1ª (ou última) palavra do roteiro não reconhecida: a palavra colada antes (ou depois) provavelmente é ela
  if (t.iIni > 0 && jIni > 0 && r[jIni].start - r[jIni - 1].end < VIZINHA) jIni--;
  if (t.iFim < m - 1 && jFim < r.length - 1 && r[jFim + 1].start - r[jFim].end < VIZINHA) jFim++;
  const a = r[jIni].start;
  const b = r[jFim].end;
  const antes = jIni > 0 ? (r[jIni - 1].end + a) / 2 : 0;
  const fimMax = Number.isFinite(duracao) ? duracao : b + PAD_FIM;
  const depois = jFim < r.length - 1 ? (b + r[jFim + 1].start) / 2 : fimMax;
  let ini = Math.max(antes, a - PAD_INI, 0);
  let fim = Math.min(depois, b + PAD_FIM + extraFim, fimMax);
  ini = Math.round(ini * FPS) / FPS;
  fim = Math.round(fim * FPS) / FPS;
  if (fim <= ini) fim = ini + 1 / FPS;
  return { ini: r3(ini), fim: r3(fim) };
}

// Tempo de cada palavra do roteiro dentro da tomada: as casadas pegam o tempo reconhecido; as outras dividem o
// espaço entre as vizinhas casadas (ou até a borda do corte).
export function temposDasPalavras(m, pares, r, ini, fim) {
  const out = new Array(m).fill(null);
  for (const [i, j] of pares) out[i] = [r[j].start, r[j].end];
  let i = 0;
  while (i < m) {
    if (out[i]) {
      i++;
      continue;
    }
    let k = i;
    while (k < m && !out[k]) k++;
    const n = k - i;
    let a = i > 0 ? out[i - 1][1] : ini;
    let b = k < m ? out[k][0] : fim;
    if (b - a < 0.12 * n) {
      // sem espaço: as que faltam ficam coladas na vizinha, 0,12 s cada
      if (k < m) {
        b = out[k][0];
        a = Math.max(ini, b - 0.12 * n);
      } else {
        a = out[i - 1][1];
        b = Math.min(fim, a + 0.12 * n);
      }
    }
    const passo = Math.max(0.02, (b - a) / n);
    for (let q = 0; q < n; q++) out[i + q] = [a + q * passo, a + (q + 1) * passo];
    i = k;
  }
  return out.map(([s, e]) => [r3(Math.max(ini, s)), r3(Math.min(fim, Math.max(s, e)))]);
}

// Escolhe a tomada de uma frase: "ultima" (padrão) = a última inteira sem recomeço; "melhor" = a de maior
// cobertura (empate: a mais recente). Devolve o índice na lista ou -1 (falta gravar).
export function escolher(tomadas, criterio = "ultima") {
  const idx = tomadas.map((t, i) => i);
  const limpas = idx.filter((i) => tomadas[i].completa && !tomadas[i].recomeco);
  const inteiras = idx.filter((i) => tomadas[i].completa);
  const pool = limpas.length ? limpas : inteiras;
  if (!pool.length) return -1;
  if (criterio === "melhor") {
    return pool.reduce((m, i) => (tomadas[i].cobertura >= tomadas[m].cobertura ? i : m), pool[0]);
  }
  return pool[pool.length - 1];
}

// Tudo junto: frases do roteiro (textos) x gravações ([{ palavras: transcript, duracao }]).
// Devolve, por frase: { texto, tomadas: [{ gravacao, ini, fim, cobertura, completa, recomeco, pausa, ouvido,
// palavras: [[ini, fim] de cada palavra do roteiro] }], escolhida } (escolhida 1-based; 0 = falta gravar).
export function analisar(textos, gravacoes, { criterio = "ultima", final = FINAL } = {}) {
  const recs = gravacoes.map((g) => prepararReconhecidas(g.palavras));
  const ps = textos.map((t) => palavrasDoTexto(t).map((w) => w.k));
  const ordem = (t) => t.gravacao * 1e7 + t.jIni;
  let porFrase = ps.map((p) => recs.flatMap((r, g) => tomadasDaFrase(p, r, g)).sort((a, b) => ordem(a) - ordem(b)));
  porFrase = resolverDisputas(porFrase);
  return porFrase.map((lista, f) => {
    const m = ps[f].length;
    const tomadas = lista.map((t) => {
      const r = recs[t.gravacao];
      const c = corte(t, r, m, gravacoes[t.gravacao].duracao, f === textos.length - 1 ? final : 0);
      return {
        gravacao: t.gravacao + 1,
        ini: c.ini,
        fim: c.fim,
        cobertura: t.cobertura,
        completa: t.completa,
        recomeco: t.recomeco,
        pausa: t.pausa,
        ouvido: t.ouvido,
        palavras: temposDasPalavras(m, t.pares, r, c.ini, c.fim),
      };
    });
    const e = escolher(tomadas, criterio);
    return { n: f + 1, texto: textos[f], escolhida: e + 1, tomadas };
  });
}

// Montagem: as tomadas escolhidas em sequência. Devolve os trechos (de onde cortar), os blocos de cada frase no
// vídeo final e as palavras do roteiro já no tempo do vídeo.
// frases: saída de analisar() (ou o cortes.json editado). Uma frase com escolhida 0 é erro: falta gravar.
export function montagem(frases, textos) {
  const faltam = frases.filter((f) => !f.escolhida || !f.tomadas[f.escolhida - 1]).map((f) => f.n);
  if (faltam.length) {
    const e = new Error(`falta tomada inteira das frases ${faltam.join(", ")}`);
    e.faltam = faltam;
    throw e;
  }
  let t = 0;
  const trechos = [];
  const blocos = [];
  const palavras = [];
  frases.forEach((f, fi) => {
    const tom = f.tomadas[f.escolhida - 1];
    const ini = Math.round(tom.ini * FPS) / FPS;
    const fim = Math.round(tom.fim * FPS) / FPS;
    // tomada limpa (limpeza.mjs): vários pedaços da mesma gravação, em sequência
    const peds = Array.isArray(tom.pedacos) && tom.pedacos.length ? tom.pedacos : [[ini, fim]];
    const dur = peds.reduce((s, [a, b]) => s + (b - a), 0);
    if (!(dur > 0)) throw new Error(`frase ${f.n}: corte vazio (${tom.ini} a ${tom.fim})`);
    for (const [a, b] of peds) trechos.push({ frase: f.n, gravacao: tom.gravacao, ini: r3(a), fim: r3(b) });
    blocos.push({ ini: r3(t), fim: r3(t + dur) });
    const pIni = peds[0][0];
    const pFim = peds[peds.length - 1][1];
    // segundo da gravação -> segundo do vídeo (o que cai num corte vai para a emenda)
    const noVideo = (x) => {
      let off = t;
      for (const [a, b] of peds) {
        if (x < a) return off;
        if (x <= b) return off + x - a;
        off += b - a;
      }
      return off;
    };
    const ws = palavrasDoTexto(textos ? textos[fi] : f.texto);
    ws.forEach((w, i) => {
      const [s, e] = (tom.palavras && tom.palavras[i]) || [pIni, pFim];
      const cs = noVideo(Math.min(Math.max(s, pIni), pFim));
      const ce = Math.max(cs, noVideo(Math.min(Math.max(e, s), pFim)));
      palavras.push({ text: w.text, start: r3(cs), end: r3(ce), frase: fi });
    });
    t += dur;
  });
  return { total: r3(t), trechos, blocos, palavras };
}

// ---- sincronia de áudio externo (microfone separado) pelo envelope: a palma do começo, ou a própria fala ----

// RMS em janelas de 10 ms de um sinal mono
export function envelope(amostras, taxa, janela = 0.01) {
  const n = Math.max(1, Math.round(taxa * janela));
  const out = new Float32Array(Math.floor(amostras.length / n));
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (let k = 0; k < n; k++) {
      const v = amostras[i * n + k];
      s += v * v;
    }
    out[i] = Math.sqrt(s / n);
  }
  return out;
}

// Atraso (s) do áudio externo X em relação ao áudio da câmera V: um som em V no tempo t aparece em X em t + atraso.
// Correlação dos ataques (subidas do envelope), que destaca palmas e começos de palavra.
export function atraso(envV, envX, passo = 0.01, maxAtraso = 15) {
  const ataque = (e) => {
    const o = new Float32Array(e.length);
    for (let i = 1; i < e.length; i++) o[i] = Math.max(0, e[i] - e[i - 1]);
    return o;
  };
  const v = ataque(envV);
  const x = ataque(envX);
  const L = Math.round(maxAtraso / passo);
  let melhor = 0;
  let melhorS = -Infinity;
  for (let lag = -L; lag <= L; lag++) {
    let s = 0;
    for (let i = 0; i < v.length; i++) {
      const j = i + lag;
      if (j < 0 || j >= x.length) continue;
      s += v[i] * x[j];
    }
    if (s > melhorS) {
      melhorS = s;
      melhor = lag;
    }
  }
  return r3(melhor * passo);
}
