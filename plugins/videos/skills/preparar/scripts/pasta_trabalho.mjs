#!/usr/bin/env node
// Pasta de trabalho dos vídeos (onde ficam os projetos, fora do plugin). As outras skills leem daqui.
//
//   node pasta_trabalho.mjs                       mostra a pasta guardada (ou a sugestão, se não há nenhuma) e os
//                                                 ramos criados pela pessoa (<pasta>/ramos/<ramo>.md e <pacote>.mjs)
//   node pasta_trabalho.mjs --definir "<pasta>"   guarda em ~/.estudio-videos.json {"pastaTrabalho": ...} e cria a pasta
//   node pasta_trabalho.mjs --json                o mesmo que sem argumentos, em JSON
//
// Mantém os outros campos que já estiverem no arquivo. Recusa pasta dentro do OneDrive/iCloud ou do próprio plugin,
// a não ser com --mesmo-assim (as regras ficam em antes-e-depois/scripts/lib/config.mjs, as mesmas da video-de-texto).
import { existsSync, mkdirSync } from "node:fs";
import { CONFIG, PASTA_PADRAO, conferirPastaNova, expandir, gravarConfig, lerConfig, pastaRamos, pastaTrabalho, ramosDaPessoa } from "../../antes-e-depois/scripts/lib/config.mjs";

function mostrar(json) {
  const c = lerConfig();
  if (c.invalido) throw new Error(`${CONFIG} não é um JSON válido. Corrija ou apague o arquivo e rode de novo.`);
  const guardada = pastaTrabalho();
  const ramos = guardada ? { pasta: pastaRamos(), guias: ramosDaPessoa(".md"), pacotes: ramosDaPessoa(".mjs") } : null;
  const r = { pastaTrabalho: guardada, sugestao: guardada ? null : PASTA_PADRAO, config: CONFIG, existe: guardada ? existsSync(guardada) : false, ramos };
  if (json) {
    console.log(JSON.stringify(r, null, 2));
    return;
  }
  if (!guardada) {
    console.log(`nenhuma pasta guardada ainda. Sugestão: ${PASTA_PADRAO}\nPara guardar: node pasta_trabalho.mjs --definir "<pasta>"`);
    return;
  }
  console.log(`pasta de trabalho: ${guardada}${r.existe ? "" : " (ainda não existe)"}`);
  const lista = [...ramos.guias.map((n) => `${n}.md`), ...ramos.pacotes.map((n) => `${n}.mjs`)];
  console.log(`ramos criados por você: ${ramos.pasta}${lista.length ? ` (${lista.join(", ")})` : " (nenhum ainda)"}`);
}

function definir(p, mesmoAssim) {
  const pasta = expandir(p);
  conferirPastaNova(pasta, mesmoAssim);
  mkdirSync(pasta, { recursive: true });
  gravarConfig((c) => ({ ...c, pastaTrabalho: pasta }));
  console.log(`pasta de trabalho guardada: ${pasta}`);
  console.log(`(em ${CONFIG})`);
}

try {
  const a = process.argv.slice(2);
  const i = a.indexOf("--definir");
  if (i >= 0) {
    if (!a[i + 1] || a[i + 1].startsWith("--")) throw new Error('falta a pasta: --definir "<pasta>"');
    definir(a[i + 1], a.includes("--mesmo-assim"));
  } else if (a.includes("-h") || a.includes("--help")) {
    console.log('Uso: node pasta_trabalho.mjs [--json] | --definir "<pasta>" [--mesmo-assim]');
  } else {
    mostrar(a.includes("--json"));
  }
} catch (e) {
  console.error(`erro: ${e.message}`);
  process.exitCode = 1;
}
