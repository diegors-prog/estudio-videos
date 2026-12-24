// Narração: a fala do jeito que se diz em voz alta, uma frase por linha, para o teleprompter, a voz-guia e a contagem
// de palavras. Números viram extenso (com o gênero adivinhado pela palavra seguinte, para conferir), "%" vira "por
// cento", "R$" vira reais; siglas ficam como estão e voltam numa lista, porque só a pessoa sabe se diz letra por letra
// ("cê-érre-ême") ou como palavra ("rag"). Só português. Funções puras: o narracao.mjs lê e grava os arquivos.

const UNI_M = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove"];
const UNI_F = ["zero", "uma", "duas", "três", "quatro", "cinco", "seis", "sete", "oito", "nove"];
const DEZ_A_DEZENOVE = ["dez", "onze", "doze", "treze", "catorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS_M = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
const CENTENAS_F = ["", "cento", "duzentas", "trezentas", "quatrocentas", "quinhentas", "seiscentas", "setecentas", "oitocentas", "novecentas"];

// 0 a 999
function ate999(n, fem) {
  if (n === 100) return "cem";
  const c = Math.floor(n / 100);
  const r = n % 100;
  const partes = [];
  if (c) partes.push((fem ? CENTENAS_F : CENTENAS_M)[c]);
  if (r >= 10 && r < 20) partes.push(DEZ_A_DEZENOVE[r - 10]);
  else if (r) {
    const d = Math.floor(r / 10);
    const u = r % 10;
    if (d) partes.push(DEZENAS[d]);
    if (u) partes.push((fem ? UNI_F : UNI_M)[u]);
  }
  return partes.join(" e ") || "zero";
}

// inteiro de 0 a 999.999.999.999 por extenso; fem para "duas pessoas", "duzentas vagas"
export function porExtenso(n, { fem = false } = {}) {
  n = Math.floor(Math.abs(Number(n)));
  if (!Number.isFinite(n) || n > 999999999999) return String(n);
  if (n < 1000) return ate999(n, fem);
  const grupos = [];
  for (let x = n; x > 0; x = Math.floor(x / 1000)) grupos.unshift(x % 1000);
  const nomes = { 4: ["bilhão", "bilhões"], 3: ["milhão", "milhões"], 2: ["mil", "mil"], 1: null };
  const partes = [];
  grupos.forEach((g, i) => {
    if (!g) return;
    const ordem = grupos.length - i;
    const nome = nomes[ordem];
    // o gênero vale para as centenas e unidades e para os milhares ("duzentas mil pessoas"); milhão é masculino
    const f = fem && ordem <= 2;
    if (ordem === 2 && g === 1) partes.push({ g, txt: "mil" });
    else partes.push({ g, txt: nome ? `${ate999(g, f)} ${g === 1 ? nome[0] : nome[1]}` : ate999(g, f) });
  });
  // "e" antes do último grupo quando ele é pequeno (< 100) ou redondo (múltiplo de 100): mil e cem, mil e vinte,
  // um milhão e quinhentos mil; dois mil trezentos e quarenta fica sem
  return partes
    .map((p, i) => (i > 0 && i === partes.length - 1 && (p.g < 100 || p.g % 100 === 0) ? `e ${p.txt}` : p.txt))
    .join(" ");
}

// palavras terminadas em -a que são masculinas, e as femininas que não terminam em -a
const MASC_EM_A = new Set(["dia", "problema", "sistema", "programa", "tema", "mapa", "clima", "esquema", "idioma", "planeta", "cinema", "drama", "telefonema", "diploma", "poema", "sofá", "app", "prompt"]);
const singular = (p) => p.replace(/ões$/, "ão").replace(/ns$/, "m").replace(/(ç|d|z|r|s|l)es$/, "$1").replace(/s$/, "");
export function eFeminina(palavra) {
  const p = singular(String(palavra || "").toLowerCase());
  if (!p || MASC_EM_A.has(p)) return false;
  return /a$/.test(p) || /(ção|são|dade|agem|vez|tude|gem)$/.test(p);
}

const num = (s) => Number(String(s).replace(/\./g, "").replace(",", "."));
const decimais = (s) => (String(s).split(",")[1] || "").replace(/0+$/, "");
function comDecimais(s, fem) {
  const [int] = String(s).split(",");
  const d = decimais(s);
  const inteiro = porExtenso(num(int), { fem });
  return d ? `${inteiro} vírgula ${d.split("").map((x) => UNI_M[x]).join(" ")}` : inteiro;
}

// números de um texto por extenso; devolve { texto, generos } (generos: os trechos em que o gênero foi adivinhado)
export function numerosFalados(texto) {
  const generos = [];
  let t = String(texto);
  // dinheiro: R$ 1.500,50 / US$ 10
  t = t.replace(/(R\$|US\$)\s?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?(?:\s(mil|milhão|milhões|bilhão|bilhões)\b)?/g, (_, moeda, int, cent, escala) => {
    const [um, varios] = moeda === "R$" ? ["real", "reais"] : ["dólar", "dólares"];
    // R$ 1,5 milhão: "um vírgula cinco milhão de reais"; R$ 2 mil: "dois mil reais"
    if (escala) return `${comDecimais(int + (cent ? `,${cent}` : ""), false)} ${escala}${/^mil$/.test(escala) ? "" : " de"} ${varios}`;
    const v = num(int);
    const milhao = v >= 1000000 && v % 1000000 === 0 ? " de" : "";
    let s = `${porExtenso(v)}${milhao} ${v === 1 ? um : varios}`;
    const c = cent ? Number(cent.padEnd(2, "0")) : 0;
    const centavos = `${porExtenso(c)} ${c === 1 ? "centavo" : "centavos"}`;
    if (c && !v) return centavos;
    if (c) s += ` e ${centavos}`;
    return s;
  });
  // porcentagem: 30% / 2,5%
  t = t.replace(/(\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?\s?%/g, (_, int, dec) => `${comDecimais(int + (dec || ""), false)} por cento`);
  // ordinais curtos: 1º, 2ª
  const ORD = ["", "primeir", "segund", "terceir", "quart", "quint", "sext", "sétim", "oitav", "non", "décim"];
  t = t.replace(/\b(10|[1-9])\s?([ºª])/g, (_, n, g) => `${ORD[Number(n)]}${g === "ª" ? "a" : "o"}`);
  // hora: 14h, 14h30
  t = t.replace(/\b([01]?\d|2[0-3])h(\d{2})?\b/g, (_, h, m) => {
    const hs = porExtenso(Number(h), { fem: true });
    return m && Number(m) ? `${hs} e ${porExtenso(Number(m))}` : `${hs} ${Number(h) === 1 ? "hora" : "horas"}`;
  });
  // o resto: 1.500 / 2,5 / 30, com o gênero da palavra seguinte
  t = t.replace(/(?<![\p{L}\d])(\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?(?![\d\p{L}])(\s+([\p{L}]+))?/gu, (todo, int, dec, resto, prox) => {
    const fem = !dec && prox ? eFeminina(prox) : false;
    const v = num(int);
    // só vale conferir quando o gênero muda o que se diz (um/uma, dois/duas, duzentos/duzentas)
    if (prox && !dec && porExtenso(v, { fem: true }) !== porExtenso(v)) generos.push(`${int} ${prox}: ${fem ? "feminino" : "masculino"}`);
    return `${comDecimais(int + (dec || ""), fem)}${resto || ""}`;
  });
  return { texto: t, generos };
}

// letras como se dizem, para sugerir a leitura de uma sigla letra por letra
const LETRAS = { a: "a", b: "bê", c: "cê", d: "dê", e: "é", f: "éfe", g: "gê", h: "agá", i: "i", j: "jota", k: "cá", l: "éle", m: "ême", n: "êne", o: "ó", p: "pê", q: "quê", r: "érre", s: "ésse", t: "tê", u: "u", v: "vê", w: "dáblio", x: "xis", y: "ípsilon", z: "zê" };
export const soletrar = (sigla) => sigla.toLowerCase().split("").map((c) => LETRAS[c] || c).join("-");

// siglas de 2 a 6 letras maiúsculas (com dígito no meio, como B2B); as que estão em `formas` são trocadas
export function siglas(texto, formas = {}) {
  const achadas = new Set();
  const t = String(texto).replace(/(?<![\p{L}\d])([A-Z][A-Z0-9]{1,5})(?![\p{L}\d])/gu, (s) => {
    if (/^\d+$/.test(s) || !/[A-Z].*[A-Z]|[A-Z]\d/.test(s)) return s;
    if (formas[s]) return formas[s];
    achadas.add(s);
    return s;
  });
  return { texto: t, siglas: [...achadas] };
}

// "ADK=a dê cá, CRM=cê érre ême" -> { ADK: "a dê cá", CRM: "cê érre ême" }
export function lerFormas(s) {
  const m = {};
  for (const par of String(s || "").split(/[,;\n]/)) {
    const i = par.indexOf("=");
    if (i > 0) m[par.slice(0, i).trim()] = par.slice(i + 1).trim();
  }
  return m;
}

export const contarPalavras = (txt) => (String(txt).match(/[\p{L}\d]+(?:[-'’][\p{L}\d]+)*/gu) || []).length;

// frases -> { linhas, siglas, generos, palavras }
export function narracao(frases, { formas = {} } = {}) {
  const todas = new Set();
  const generos = [];
  const linhas = frases.map((f) => {
    const n = numerosFalados(f);
    generos.push(...n.generos);
    const s = siglas(n.texto, formas);
    s.siglas.forEach((x) => todas.add(x));
    return s.texto.replace(/\s+/g, " ").trim();
  });
  return { linhas, siglas: [...todas], generos, palavras: linhas.reduce((a, l) => a + contarPalavras(l), 0) };
}
