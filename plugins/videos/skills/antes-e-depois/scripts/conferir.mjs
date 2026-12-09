#!/usr/bin/env node
// Folhas de contato com rótulos, em conferencia/, para olhar antes de seguir:
//   fotos       fotos-originais (como chegaram)            -> conferencia/fotos.jpg
//   preparadas  recorte 2:3 com borrões (o antes da IA)    -> conferencia/preparadas.jpg
//   pares       cada foto com as camadas lado a lado       -> conferencia/pares.jpg (antes | depois | noite ou decor)
//   vistas      os "depois" das fotos de uma mesma área    -> conferencia/vistas.jpg (o mesmo lugar, o mesmo projeto?)
// Folha grande vira várias (pares.jpg, pares-2.jpg...). Imagem que ainda não existe aparece como "falta".
// Uso: node conferir.mjs <projeto> fotos|preparadas|pares|vistas
import { carregarProjeto } from "./lib/projeto.mjs";
import { executar, lerArgs } from "./lib/cli.mjs";
import { folhaFotos, folhaPares, folhaPreparadas, folhaVistas } from "./lib/folhas.mjs";

const TIPOS = { fotos: folhaFotos, preparadas: folhaPreparadas, pares: folhaPares, vistas: folhaVistas };

executar(async () => {
  const a = lerArgs(process.argv.slice(2));
  const [dir, tipo] = a._;
  if (!dir || !tipo) throw new Error("Uso: node conferir.mjs <projeto> fotos|preparadas|pares|vistas");
  const fn = TIPOS[tipo];
  if (!fn) throw new Error(`Folha desconhecida: '${tipo}'. Use fotos, preparadas, pares ou vistas.`);
  const p = carregarProjeto(dir);
  const arqs = fn(p);
  if (!arqs.length) {
    console.log("Nenhuma área tem mais de uma foto: não há vistas para comparar.");
    return;
  }
  for (const f of arqs) console.log(`Folha gravada: ${f}`);
});
