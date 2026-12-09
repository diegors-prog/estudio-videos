// Biblioteca de moldes: listar, registrar o resultado de cada versão publicada, descartar e redesenhar o molde.md.
// Uso:
//   node "<skill>/scripts/biblioteca.mjs" listar [--conta <conta>] [--todos]
//   node "<skill>/scripts/biblioteca.mjs" registrar <id> --conta <conta> --peca "<pasta do post> abertura B" [--views 1.234]
//        [--retencao3s 42%] [--comentarios 30] [--salvos 12] [--seguidores 8] [--conversas 3] [--nota "texto"] [--data 2026-12-15]
//   node "<skill>/scripts/biblioteca.mjs" descartar <id> --motivo "anúncio de concorrente sem forma aproveitável"
//   node "<skill>/scripts/biblioteca.mjs" renderizar <id>      (depois de corrigir o molde.json à mão: recalcula e redesenha)
// Números do Insights (~72 h depois do post): inteiros aceitam "1.234"; retenção aceita 0.42, 0,42 ou 42%.
// Um registro por versão publicada (--peca); registrar a mesma peça de novo atualiza os números.
import { join } from "node:path";
import { argumentos, ehPrincipal, hoje, moldesSalvos, sair, rodar, lerJson, escreverJson, escreverArquivo } from "./lib.mjs";
import { moldeMd, ajustar } from "./dissecar.mjs";

const INTEIROS = ["views", "comentarios", "salvos", "seguidores", "conversas"];

export function numeroInteiro(nome, v) {
  if (v === true || v === undefined) throw new Error(`--${nome} sem número`);
  const t = String(v).trim().replace(/\s/g, "");
  if (!/^\d{1,3}([.,]\d{3})*$|^\d+$/.test(t)) throw new Error(`--${nome} "${v}" não é um número inteiro (ex.: 1234 ou 1.234)`);
  return +t.replace(/[.,]/g, "");
}

export function fracao(nome, v) {
  if (v === true || v === undefined) throw new Error(`--${nome} sem número`);
  const t = String(v).trim().replace(",", ".");
  const pct = t.endsWith("%");
  const x = +t.replace("%", "");
  if (!Number.isFinite(x) || x < 0) throw new Error(`--${nome} "${v}" não é uma porcentagem (ex.: 42% ou 0.42)`);
  const f = pct || x > 1 ? x / 100 : x;
  if (f > 1) throw new Error(`--${nome} "${v}" passa de 100%`);
  return +f.toFixed(4);
}

export function listar(conta = null, todos = false) {
  return moldesSalvos()
    .filter(({ molde: m }) => todos || !m.descartado)
    .map(({ id, molde: m }) => {
      const usos = (m.usos || []).filter((u) => !conta || u.conta === conta);
      const views = usos.map((u) => u.resultado?.views).filter((x) => typeof x === "number");
      return {
        id, coletado_para: m.conta, familia: m.analise?.gancho?.familia, formato: m.analise?.formato, skill: m.analise?.receita?.skill,
        segue_metodo: !!m.analise?.segue_metodo, descartado: !!m.descartado, usos: usos.length,
        melhor_views: views.length ? Math.max(...views) : null,
        media_views: views.length ? Math.round(views.reduce((s, x) => s + x, 0) / views.length) : null,
      };
    })
    .sort((a, b) => (b.media_views ?? -1) - (a.media_views ?? -1) || a.usos - b.usos);
}

function alterar(id, mudar) {
  const achado = moldesSalvos().find((m) => m.id === id);
  if (!achado) throw new Error(`molde não encontrado: ${id}`);
  const arq = join(achado.pasta, "molde.json");
  const m = lerJson(arq); // relido na hora de gravar
  mudar(m);
  escreverJson(arq, m);
  escreverArquivo(join(achado.pasta, "molde.md"), moldeMd(m));
  return m;
}

export function registrar(id, uso) {
  let atualizado = false;
  const m = alterar(id, (m) => {
    const usos = m.usos || [];
    const i = usos.findIndex((u) => u.conta === uso.conta && u.peca === uso.peca);
    if (i >= 0) { usos[i] = { ...usos[i], ...uso, resultado: { ...usos[i].resultado, ...uso.resultado } }; atualizado = true; }
    else usos.push(uso);
    m.usos = usos;
  });
  return { m, atualizado };
}

if (ehPrincipal(import.meta.url)) await rodar(async () => {
  const { pos, op } = argumentos();
  const [cmd, id] = pos;
  if (cmd === "listar") {
    const l = listar(op.conta || null, !!op.todos);
    if (!l.length) console.log("biblioteca vazia");
    for (const x of l) {
      const num = x.media_views != null ? ` · média ${x.media_views} views (melhor ${x.melhor_views})` : "";
      console.log(`${x.id} · coletado para ${x.coletado_para || "—"} · ${x.familia} · ${x.formato} · ${x.skill} · ${x.segue_metodo ? "segue o método" : "fora do método"} · ${x.usos} uso(s)${op.conta ? ` em ${op.conta}` : ""}${num}${x.descartado ? " · DESCARTADO" : ""}`);
    }
  } else if (cmd === "registrar" && id) {
    if (!op.conta || !op.peca || op.conta === true || op.peca === true) sair("registrar pede --conta e --peca");
    const resultado = {};
    for (const k of INTEIROS) if (op[k] !== undefined) resultado[k] = numeroInteiro(k, op[k]);
    if (op.retencao3s !== undefined) resultado.retencao3s = fracao("retencao3s", op.retencao3s);
    const { m, atualizado } = registrar(id, { data: op.data || hoje(), conta: op.conta, peca: op.peca, resultado, ...(op.nota && op.nota !== true ? { nota: op.nota } : {}) });
    console.log(`${atualizado ? "atualizado" : "registrado"} em ${m.id}: ${m.usos.length} uso(s)`);
  } else if (cmd === "descartar" && id) {
    if (!op.motivo || op.motivo === true) sair("descartar pede --motivo");
    alterar(id, (m) => { m.descartado = { data: hoje(), motivo: op.motivo }; });
    console.log(`descartado: ${id} (some do listar; --todos mostra)`);
  } else if (cmd === "renderizar" && id) {
    // Recalcula segue_metodo, rótulos da estrutura e avisos a partir dos campos corrigidos à mão.
    alterar(id, (m) => { if (m.analise) ajustar(m.analise); });
    console.log(`molde recalculado e molde.md refeito: ${id}`);
  } else {
    sair("uso: node biblioteca.mjs listar [--conta <conta>] [--todos] | registrar <id> --conta <conta> --peca \"...\" [--views N ...] | descartar <id> --motivo \"...\" | renderizar <id>");
  }
});
