#!/usr/bin/env node
// Instantes dos quadros-chave para o snapshot, calculados de <projeto>/video/resolvido.json (gravado pelo build):
//   0 (gancho); por cena: troca (início + 0,15, da 2ª em diante), meio da revelação (revela + 0,75), fim da revelação
//   (revela + 1,6), todas as notas (saiNotas - 0,2), noite acesa (luz + 0,6), móveis no lugar (decor + 1,7);
//   e o final com o aviso (início do final + aviso.t + 1).
// Imprime a lista separada por vírgula, pronta para o "snapshot --at" (com --json, a lista com o que cada instante mostra).
// Uso: node instantes.mjs <projeto> [--json]
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { lerJson } from "./lib/projeto.mjs";
import { executar, lerArgs } from "./lib/cli.mjs";

const r2 = (x) => +x.toFixed(2);
const num = (v) => typeof v === "number" && Number.isFinite(v);

executar(async () => {
  const a = lerArgs(process.argv.slice(2), { flags: ["json"] });
  if (a._.length !== 1) throw new Error("Uso: node instantes.mjs <projeto> [--json]");
  const arq = join(resolve(a._[0]), "video", "resolvido.json");
  if (!existsSync(arq)) throw new Error(`Não achei ${arq}. Rode o build.mjs do projeto antes.`);
  const r = lerJson(arq);
  const lista = [{ t: 0, o: "gancho (quadro 0)" }];
  (r.cenas || []).forEach((c, i) => {
    const b = c.inicio, T = c.t || {};
    if (i) lista.push({ t: b + 0.15, o: `troca para ${c.id}` });
    lista.push({ t: b + T.revela + 0.75, o: `${c.id}: meio da revelação` });
    lista.push({ t: b + T.revela + 1.6, o: `${c.id}: fim da revelação` });
    lista.push({ t: b + T.saiNotas - 0.2, o: `${c.id}: todas as notas` });
    if (num(T.luz)) lista.push({ t: b + T.luz + 0.6, o: `${c.id}: noite acesa` });
    if (num(T.decor)) lista.push({ t: b + T.decor + 1.7, o: `${c.id}: móveis no lugar` });
  });
  if (r.final) lista.push({ t: r.final.inicio + r.final.aviso.t + 1, o: "final com o aviso" });
  const saida = lista.map((x) => ({ t: r2(x.t), mostra: x.o }));
  if (a.json) console.log(JSON.stringify(saida, null, 2));
  else console.log(saida.map((x) => x.t).join(","));
});
