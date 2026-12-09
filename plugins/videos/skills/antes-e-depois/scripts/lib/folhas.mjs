// Folhas de contato do projeto, gravadas em conferencia/: fotos, preparadas, pares e vistas.
// Usadas por conferir.mjs e novo_projeto.mjs. Só biblioteca padrão do Node (>= 22.19).
import { existsSync } from "node:fs";
import { join } from "node:path";
import { arquivo, camadas, depoisReal, fotos, pastas } from "./projeto.mjs";
import { dimensoes, emLinhas, folha } from "./imagem.mjs";

const MAX_COLUNAS = 4;

// distribui grupos (ex.: antes|depois|noite de uma foto) em linhas, sem quebrar um grupo no meio
function fluxo(grupos, max) {
  const linhas = [];
  let atual = [];
  for (const g of grupos) {
    if (atual.length && atual.length + g.length > max) {
      linhas.push(atual);
      atual = [];
    }
    if (g.length > max) {
      linhas.push(...emLinhas(g, max));
      continue;
    }
    atual.push(...g);
  }
  if (atual.length) linhas.push(atual);
  return linhas;
}

// fotos como chegaram (fotos-originais/), com o nome de chegada e o tamanho de cada uma
export function folhaFotos(p) {
  const item = (id, rel, nome) => {
    const arq = join(p.raiz, rel || "");
    let rotulo = `${id}${nome ? ` = ${nome}` : ""}`;
    if (rel && existsSync(arq)) {
      const d = dimensoes(arq, { exif: true });
      rotulo += ` (${d.w}x${d.h})`;
    }
    return { arquivo: rel ? arq : null, rotulo, orientar: true };
  };
  const itens = [];
  for (const { foto } of fotos(p)) {
    itens.push(item(foto.id, foto.original, foto.nome_original));
    if (depoisReal(foto)) itens.push(item(`${foto.id} depois`, foto.depois_original));
  }
  return folha(emLinhas(itens, MAX_COLUNAS), join(pastas(p).conferencia, "fotos.jpg"), { tw: 390, th: 520, maxLinhas: 3 });
}

// fotos preparadas (recorte 2:3 com borrões): o "antes" que vai para a IA e, na obra pronta, o depois real
export function folhaPreparadas(p) {
  const itens = [];
  for (const { area, foto } of fotos(p)) {
    itens.push({ arquivo: arquivo(p, foto.id, "antes"), rotulo: `${area.id}: ${foto.id}` });
    if (depoisReal(foto)) itens.push({ arquivo: arquivo(p, foto.id, "depois"), rotulo: `${area.id}: ${foto.id} depois` });
  }
  return folha(emLinhas(itens, MAX_COLUNAS), join(pastas(p).conferencia, "preparadas.jpg"), { tw: 340, th: 510, maxLinhas: 3 });
}

// cada foto com todas as camadas lado a lado (antes | depois | noite ou decor)
export function folhaPares(p) {
  const grupos = fotos(p).map(({ foto }) =>
    camadas(foto).map((c) => ({ arquivo: arquivo(p, foto.id, c), rotulo: `${foto.id} ${c}` })),
  );
  const max = Math.max(MAX_COLUNAS, ...grupos.map((g) => g.length));
  return folha(fluxo(grupos, max), join(pastas(p).conferencia, "pares.jpg"), { tw: 300, th: 450, maxLinhas: 3 });
}

// os "depois" das fotos de cada área lado a lado (só áreas com mais de uma foto): o mesmo lugar tem que
// ter o mesmo projeto em todas as vistas
export function folhaVistas(p) {
  const linhas = [];
  for (const a of p.areas) {
    if (a.fotos.length < 2) continue;
    const mestre = a.mestre || a.fotos[0].id;
    const itens = a.fotos.map((f) => ({
      arquivo: arquivo(p, f.id, "depois"),
      rotulo: `${a.id}: ${f.id}${f.id === mestre ? " (mestre)" : ""}`,
    }));
    linhas.push(...emLinhas(itens, MAX_COLUNAS));
  }
  if (!linhas.length) return [];
  return folha(linhas, join(pastas(p).conferencia, "vistas.jpg"), { tw: 300, th: 450, maxLinhas: 3 });
}
