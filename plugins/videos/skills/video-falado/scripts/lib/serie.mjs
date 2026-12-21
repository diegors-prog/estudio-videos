// Visual de uma série: o bloco entre /* serie:inicio e /* serie:fim */ do assets/theme.css (paleta, chão, luzes,
// grade do fundo, cores do código e da legenda). O novo.mjs --serie "<projeto>" copia o bloco de um projeto da série
// para o projeto novo; o resto do theme.css (classes das cenas) fica o da versão atual da skill.
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";

export const INI = "/* serie:inicio";
export const FIM = "/* serie:fim */";

// theme.css de um projeto (pasta) ou o próprio arquivo .css
export function temaDe(caminho) {
  const arq = existsSync(caminho) && statSync(caminho).isDirectory() ? join(caminho, "assets", "theme.css") : caminho;
  if (!existsSync(arq)) throw new Error(`--serie: não achei ${arq} (passe a pasta de um projeto da série ou o theme.css dele).`);
  return arq;
}

// variáveis --nome: valor; de um trecho de CSS (sem os comentários)
export function variaveis(css) {
  const out = new Map();
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out.set(m[1], m[2].trim());
  return out;
}

// tema novo com o visual da série. Tema da série com os marcadores: o bloco vai inteiro (mais as variáveis que só a
// versão atual tem). Sem eles (feito antes da 0.6.1): as variáveis do primeiro :root { } da série trocam as do bloco
// novo, e as que só o novo tem ficam.
export function aplicarSerie(cssNovo, cssSerie) {
  const a = cssNovo.indexOf(INI);
  const b = cssNovo.indexOf(FIM);
  if (a < 0 || b < a) throw new Error("o theme.css do projeto novo não tem os marcadores serie:inicio / serie:fim.");
  const blocoNovo = cssNovo.slice(a, b + FIM.length);
  const sa = cssSerie.indexOf(INI);
  const sb = cssSerie.indexOf(FIM);
  let bloco;
  let modo;
  if (sa >= 0 && sb > sa) {
    bloco = cssSerie.slice(sa, sb + FIM.length);
    modo = "bloco";
    // variável que a versão atual usa e o bloco da série não define (série de uma versão anterior): vai com o valor novo
    const tem = variaveis(bloco);
    const faltam = [...variaveis(blocoNovo)].filter(([n]) => !tem.has(n));
    if (faltam.length) {
      const i = bloco.lastIndexOf(FIM);
      bloco = bloco.slice(0, i) + `:root {\n  /* da versão atual da skill (o bloco da série não tinha) */\n` + faltam.map(([n, v]) => `  ${n}: ${v};\n`).join("") + `}\n` + bloco.slice(i);
    }
  } else {
    const root = cssSerie.match(/:root\s*\{[^}]*\}/);
    if (!root) throw new Error("o theme.css da série não tem o bloco serie nem um :root { } com a paleta.");
    const vs = variaveis(root[0]);
    const usadas = new Set();
    bloco = blocoNovo.replace(/(--[\w-]+)(\s*:\s*)([^;]+);/g, (tudo, nome, sep) => {
      if (!vs.has(nome)) return tudo;
      usadas.add(nome);
      return `${nome}${sep}${vs.get(nome)};`;
    });
    const sobra = [...vs].filter(([n]) => !usadas.has(n));
    if (sobra.length) {
      const i = bloco.lastIndexOf("}");
      bloco = bloco.slice(0, i) + `  /* da série (tema sem marcadores) */\n` + sobra.map(([n, v]) => `  ${n}: ${v};\n`).join("") + bloco.slice(i);
    }
    modo = "paleta";
  }
  return { css: cssNovo.slice(0, a) + bloco + cssNovo.slice(b + FIM.length), modo };
}
