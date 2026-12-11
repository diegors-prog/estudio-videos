#!/usr/bin/env node
// Folhas de contato com rótulos, em conferencia/, para olhar antes de seguir:
//   fotos       fotos-originais (como chegaram)            -> conferencia/fotos.jpg
//   preparadas  recorte 2:3 com borrões (o antes da IA)    -> conferencia/preparadas.jpg
//   pares       cada foto com as camadas lado a lado       -> conferencia/pares.jpg (antes | depois | noite ou decor)
//   vistas      os "depois" das fotos de uma mesma área    -> conferencia/vistas.jpg (o mesmo lugar, o mesmo projeto?)
//   realismo    recortes 1:1 e 2x de três regiões de cada  -> conferencia/realismo.jpg (ou realismo-<foto>.jpg, uma por
//               camada gerada, ao lado do antes               foto, quando passa de 6 linhas): ainda parece foto?
// Pares, vistas e realismo mostram a imagem em uso de cada camada: o composto do compor.mjs, quando houver.
// Folha grande vira várias (pares.jpg, pares-2.jpg...). Imagem que ainda não existe aparece como "falta".
// Uso: node conferir.mjs <projeto> fotos|preparadas|pares|vistas|realismo
import { carregarProjeto } from "./lib/projeto.mjs";
import { executar, lerArgs } from "./lib/cli.mjs";
import { folhaFotos, folhaPares, folhaPreparadas, folhaRealismo, folhaVistas } from "./lib/folhas.mjs";

const TIPOS = {
  fotos: { fn: folhaFotos },
  preparadas: { fn: folhaPreparadas },
  pares: { fn: folhaPares },
  vistas: { fn: folhaVistas, vazio: "Nenhuma área tem mais de uma foto: não há vistas para comparar." },
  realismo: { fn: folhaRealismo, vazio: "Nenhuma camada gerada com IA ainda: não há o que conferir." },
};

executar(async () => {
  const a = lerArgs(process.argv.slice(2));
  const [dir, tipo] = a._;
  if (!dir || !tipo) throw new Error("Uso: node conferir.mjs <projeto> fotos|preparadas|pares|vistas|realismo");
  const t = TIPOS[tipo];
  if (!t) throw new Error(`Folha desconhecida: '${tipo}'. Use fotos, preparadas, pares, vistas ou realismo.`);
  const p = carregarProjeto(dir);
  const arqs = t.fn(p);
  if (!arqs.length) {
    console.log(t.vazio || "Nada para mostrar.");
    return;
  }
  for (const f of arqs) console.log(`Folha gravada: ${f}`);
});
