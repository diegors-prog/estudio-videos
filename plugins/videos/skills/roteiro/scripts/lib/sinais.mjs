// Sinais de "cara de IA" numa fala em português do Brasil. Puro: recebe as linhas do texto e devolve suspeitas
// ({ linha, regra, trecho, sugestao }). Nunca reescreve: quem decide é quem vai falar.
//
// As regras são nossas, tiradas do que mais denuncia texto gerado quando ele é lido em voz alta: pontuação que a fala
// não tem, contraste montado, ritmo de três, frase de efeito no fim, palavra de redação que ninguém diz conversando,
// trecho que não cabe numa respiração, frase que não cabe numa tomada e começo repetido.

export const PALAVRAS_POR_SEGUNDO = 2.5; // fala natural, antes dos cortes (só para informar a duração)
export const RESPIRACAO = 15; // palavras entre duas pausas (a mesma medida do references/producao.md)
export const TOMADA = 25; // palavras numa frase inteira, mesmo com pausas: acima disso, a tomada se perde

// palavra de redação -> o que se fala (vazio = corte)
export const DICIONARIO = [
  ["portanto", "então"],
  ["além disso", "e / também"],
  ["ademais", "e"],
  ["outrossim", "e"],
  ["contudo", "mas"],
  ["todavia", "mas"],
  ["entretanto", "só que"],
  ["no entanto", "só que / mas"],
  ["dessa forma", "assim"],
  ["desta forma", "assim"],
  ["diante disso", "então"],
  ["por conseguinte", "então"],
  ["nesse sentido", "(corte)"],
  ["vale ressaltar", "(corte e diga a coisa)"],
  ["vale destacar", "(corte e diga a coisa)"],
  ["é importante destacar", "(corte e diga a coisa)"],
  ["é importante ressaltar", "(corte e diga a coisa)"],
  ["em suma", "resumindo"],
  ["no cenário atual", "hoje"],
  ["nos dias de hoje", "hoje"],
  ["fundamental", "importante (ou corte)"],
  ["essencial", "importante (ou corte)"],
  ["crucial", "importante (ou corte)"],
  ["primordial", "o principal"],
  ["mergulhar", "entrar / olhar de perto"],
  ["desvendar", "entender / mostrar"],
  ["potencializar", "melhorar / aumentar"],
  ["alavancar", "aumentar"],
  ["otimizar", "melhorar / acelerar (diga quanto)"],
  ["robusto", "firme / que aguenta (diga o quê)"],
  ["jornada", "caminho"],
  ["ecossistema", "(diga quais ferramentas)"],
  ["sinergia", "(diga o que junta com o quê)"],
  ["paradigma", "jeito / modelo"],
  ["disruptivo", "(diga o que muda)"],
  ["revolucionar", "(diga o que muda)"],
  ["inovador", "(diga o que é novo)"],
  ["holístico", "(corte)"],
  ["utilizar", "usar"],
  ["realizar", "fazer"],
  ["possui", "tem"],
  ["possuem", "têm"],
  ["auxiliar", "ajudar"],
  ["visando", "para"],
  ["a fim de", "para"],
  ["mediante", "com / por"],
  ["de forma eficiente", "(diga o ganho)"],
  ["de maneira eficaz", "(diga o ganho)"],
];

const ABERTURAS_ENCENADAS = [/você já se perguntou/i, /imagine um mundo/i, /vamos mergulhar/i, /sem mais delongas/i, /prepare-se/i, /neste artigo/i, /e se eu te dissesse/i];
const FECHO_GENERICO = /\b(tudo|sempre|nunca|diferença|futuro|jogo|segredo|verdade|chave|caminho|começo)\b|^(e é isso|simples assim|pense nisso|fica a dica|no fim|afinal)/i;

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const palavras = (s) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
const frasesDe = (linha) => (linha.match(/[^.!?…]+[.!?…]*/g) || []).map((f) => f.trim()).filter(Boolean);

// linhas que são fala: tira título, tabela, citação, código e marcação de markdown
export function linhasDeFala(texto) {
  let codigo = false;
  return String(texto)
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((t, i) => {
      if (/^\s*```/.test(t)) {
        codigo = !codigo;
        return null;
      }
      if (codigo || /^\s*(#|\||>|<!--|---\s*$)/.test(t)) return null;
      const limpa = t.replace(/^\s*([-*]|\d+[.)])\s+/, "").replace(/\*\*|__|`/g, "").trim();
      return limpa ? { n: i + 1, texto: limpa } : null;
    })
    .filter(Boolean);
}

// a fala de um arquivo já lido: o roteiro.json / frases.json ({ "frases": [{ "texto" }] } ou [ "frase", ... ], n é a
// posição da frase) ou um .txt / .md (n é a linha do arquivo)
export function lerFala(bruto, ehJson) {
  bruto = String(bruto).replace(/^\uFEFF/, "");
  if (!ehJson) return linhasDeFala(bruto);
  const j = JSON.parse(bruto);
  const lista = Array.isArray(j) ? j : j.frases || [];
  return lista.map((f, i) => ({ n: i + 1, texto: String(typeof f === "string" ? f : f.texto || "") })).filter((l) => l.texto.trim());
}

export function suspeitas(linhas) {
  const out = [];
  const add = (n, regra, trecho, sugestao) => out.push({ linha: n, regra, trecho: trecho.trim().slice(0, 90), sugestao });
  const todas = [];
  for (const { n, texto } of linhas) {
    // travessão (e meia-risca) usado como pausa
    for (const m of texto.matchAll(/\s[—–]\s|[—–]/g)) add(n, "travessão", texto.slice(Math.max(0, m.index - 25), m.index + 25), "a fala não tem travessão: troque por vírgula, ponto ou dois-pontos (ou divida a frase)");
    // gangorra: "não é X, é Y" e parentes
    // (\b do JavaScript não enxerga letra acentuada: as bordas aqui são "não é letra")
    const B = "(?<![\\p{L}])";
    const E = "(?![\\p{L}])";
    const g =
      texto.match(new RegExp(`${B}não (é|são|foi|era|se trata de)${E}[^.!?]{1,60}?[,;:]\\s*(é|são|foi|era|e sim|mas sim|mas)${E}`, "iu")) ||
      texto.match(new RegExp(`${B}mais do que [^.!?]{1,50}?, (é|são)${E}`, "iu")) ||
      texto.match(new RegExp(`${B}não (porque|por)${E}[^.!?]{1,50}?, mas (porque|por)${E}`, "iu"));
    if (g) add(n, "gangorra", g[0], "contraste montado ('não é X, é Y'): diga direto o que é, ou mostre o X falhando antes");
    // pergunta curta respondida na hora: "O resultado? ..."
    const p = texto.match(/(^|[.!?]\s+)((O|A|Os|As) \p{L}+)\? \p{Lu}\p{L}*/u);
    if (p) add(n, "pergunta encenada", p[0], "pergunta de uma palavra respondida na hora: diga a resposta direto");
    for (const re of ABERTURAS_ENCENADAS) {
      const m = texto.match(re);
      if (m) add(n, "abertura encenada", m[0], "comece pelo fato ou pela cena, sem anunciar");
    }
    // palavras de redação
    for (const [w, troca] of DICIONARIO) {
      // plural e feminino também: "robusto" pega robusta, robustos, robustas; o resto, com s ou es no fim
      const forma = !w.includes(" ") && w.endsWith("o") ? `${esc(w.slice(0, -1))}(o|a|os|as)` : `${esc(w)}(s|es)?`;
      const re = new RegExp(`(^|[^\\p{L}])${forma}(?![\\p{L}])`, "iu");
      const m = texto.match(re);
      if (m) add(n, "palavra de redação", w, `ninguém fala assim conversando: ${troca}`);
    }
    // trio de efeito: "a, b e c" de palavras curtas numa frase curta
    for (const f of frasesDe(texto)) {
      const t = f.match(/(^|[\s,:])([\p{L}-]+(?: [\p{L}-]+)?), ([\p{L}-]+(?: [\p{L}-]+)?),? e ([\p{L}-]+(?: [\p{L}-]+)?)[.!?…]?$/u);
      if (t && palavras(f).length <= 12) add(n, "trio de efeito", f, "lista de três no fim da frase soa ensaiada: fique com a que importa, ou diga as três em frases diferentes com o porquê");
      const k = palavras(f).length;
      // vírgula, dois-pontos e ponto e vírgula são lugar de respirar: conta o maior pedaço entre eles
      const folego = Math.max(...f.split(/[,:;]/).map((x) => palavras(x).length));
      if (folego > RESPIRACAO) add(n, "frase longa", f, `${folego} palavras sem pausa não cabem numa respiração (até ${RESPIRACAO}): divida entre orações`);
      // com pausas, a frase inteira ainda precisa sair numa tomada só
      else if (k > TOMADA) add(n, "tomada longa", f, `${k} palavras numa frase só são difíceis de gravar inteiras (até ${TOMADA}): divida em duas frases`);
      todas.push({ n, f, k });
    }
  }
  // três frases curtinhas seguidas (≤ 3 palavras): ritmo de slogan
  for (let i = 0; i + 2 < todas.length; i++) {
    if ([0, 1, 2].every((d) => todas[i + d].k <= 3)) {
      add(todas[i].n, "trio de efeito", `${todas[i].f} ${todas[i + 1].f} ${todas[i + 2].f}`, "três frases de até três palavras seguidas soam slogan: junte em uma frase falada");
      i += 2;
    }
  }
  // mesmo começo em três frases seguidas
  const comeco = (f) => (palavras(f)[0] || "").toLowerCase().replace(/[^\p{L}]/gu, "");
  for (let i = 0; i + 2 < todas.length; i++) {
    const c = comeco(todas[i].f);
    if (c && c.length > 1 && comeco(todas[i + 1].f) === c && comeco(todas[i + 2].f) === c) {
      add(todas[i].n, "mesmo começo", `${c}... ${c}... ${c}...`, "três frases seguidas começando igual: varie ou junte");
      i += 2;
    }
  }
  // frase-sentença no fecho: a última frase curta e genérica
  const ult = todas[todas.length - 1];
  if (ult && ult.k <= 7 && FECHO_GENERICO.test(ult.f.replace(/[.!?…]+$/, ""))) add(ult.n, "fecho de efeito", ult.f, "frase de efeito no fim: feche com a coisa concreta (o que fazer, onde ver, o próximo passo)");
  return out.sort((a, b) => a.linha - b.linha);
}

// só informação: palavras faladas e a duração estimada da fala sem cortes
export function duracao(linhas) {
  const n = linhas.reduce((s, l) => s + palavras(l.texto).length, 0);
  return { palavras: n, segundos: Math.round(n / PALAVRAS_POR_SEGUNDO) };
}
