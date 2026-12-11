// Folhas de contato do projeto, gravadas em conferencia/: fotos, preparadas, pares, vistas e realismo.
// Usadas por conferir.mjs e novo_projeto.mjs. Só biblioteca padrão do Node (>= 22.19).
// Pares, vistas e realismo mostram a imagem EM USO de cada camada (arquivoFinal: o composto, quando houver).
import { existsSync } from "node:fs";
import { join } from "node:path";
import { arquivo, arquivoFinal, camadas, depoisReal, fotos, pastas } from "./projeto.mjs";
import { aviso, rel } from "./cli.mjs";
import { dimensoes, emLinhas, folha, mosaico } from "./imagem.mjs";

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

// a camada em uso é o composto do compor.mjs? (então o rótulo diz)
function rotuloCamada(p, fotoId, camada) {
  return arquivoFinal(p, fotoId, camada) !== arquivo(p, fotoId, camada) ? `${camada} (composto)` : camada;
}

// fotos como chegaram (fotos-originais/), com o nome de chegada e o tamanho de cada uma
export function folhaFotos(p) {
  const item = (id, caminho, nome) => {
    const arq = join(p.raiz, caminho || "");
    let rotulo = `${id}${nome ? ` = ${nome}` : ""}`;
    if (caminho && existsSync(arq)) {
      const d = dimensoes(arq, { exif: true });
      rotulo += ` (${d.w}x${d.h})`;
    }
    return { arquivo: caminho ? arq : null, rotulo, orientar: true };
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

// cada foto com todas as camadas lado a lado (antes | depois | noite ou decor), na imagem em uso
export function folhaPares(p) {
  const grupos = fotos(p).map(({ foto }) =>
    camadas(foto).map((c) => ({ arquivo: arquivoFinal(p, foto.id, c), rotulo: `${foto.id} ${rotuloCamada(p, foto.id, c)}` })),
  );
  const max = Math.max(MAX_COLUNAS, ...grupos.map((g) => g.length));
  const longo = grupos.some((g) => g.some((it) => it.rotulo.length > 20));
  return folha(fluxo(grupos, max), join(pastas(p).conferencia, "pares.jpg"), { tw: 300, th: 450, maxLinhas: 3, tamanho: longo ? 20 : 24 });
}

// os "depois" das fotos de cada área lado a lado (só áreas com mais de uma foto): o mesmo lugar tem que
// ter o mesmo projeto em todas as vistas
export function folhaVistas(p) {
  const linhas = [];
  for (const a of p.areas) {
    if (a.fotos.length < 2) continue;
    const mestre = a.mestre || a.fotos[0].id;
    const itens = a.fotos.map((f) => {
      const composto = arquivoFinal(p, f.id, "depois") !== arquivo(p, f.id, "depois");
      return {
        arquivo: arquivoFinal(p, f.id, "depois"),
        rotulo: `${a.id}: ${f.id}${f.id === mestre ? " (mestre)" : ""}${composto ? " (composto)" : ""}`,
      };
    });
    linhas.push(...emLinhas(itens, MAX_COLUNAS));
  }
  if (!linhas.length) return [];
  const longo = linhas.some((l) => l.some((it) => it.rotulo.length > 20));
  return folha(linhas, join(pastas(p).conferencia, "vistas.jpg"), { tw: 300, th: 450, maxLinhas: 3, tamanho: longo ? 20 : 24 });
}

// Realismo: recortes 1:1 e ampliados 2x (o meio do recorte) de três regiões de cada camada gerada, lado a lado com o
// antes, para ver se céu, parede e chão continuam com textura de foto do mesmo celular (sem pincel, traço de caneta ou
// serrilhado). Regiões: foto.conferencia_recortes [[x, y, l, a]] (px da preparada) ou, sem ele, 320x320 no alto, no
// meio e embaixo, no centro da largura. Grava conferencia/realismo.jpg; com mais de 6 linhas, uma folha por foto
// (conferencia/realismo-<foto>.jpg).
const LADO_REALISMO = 320;
const REGIOES_PADRAO = [["alto", 96], ["meio", 608], ["embaixo", 1120]];
const MAX_LINHAS_REALISMO = 6;

function regioesRealismo(foto) {
  if (Array.isArray(foto.conferencia_recortes) && foto.conferencia_recortes.length) {
    return foto.conferencia_recortes.map(([x, y, l, a], i) => ({ nome: `recorte ${i + 1}`, x, y, l, a }));
  }
  return REGIOES_PADRAO.map(([nome, y]) => ({ nome, x: (1024 - LADO_REALISMO) / 2, y, l: LADO_REALISMO, a: LADO_REALISMO }));
}

export function folhaRealismo(p) {
  const blocos = [];
  for (const { foto } of fotos(p)) {
    const antes = arquivo(p, foto.id, "antes");
    const linhas = [];
    for (const c of camadas(foto).slice(1)) {
      if (c === "depois" && depoisReal(foto)) continue; // foto real da obra pronta: não há IA para conferir
      const emUso = arquivoFinal(p, foto.id, c);
      if (!existsSync(antes) || !existsSync(emUso)) {
        aviso(`realismo: falta ${rel(p.raiz, existsSync(antes) ? emUso : antes)}; a camada '${c}' da foto '${foto.id}' ficou fora.`);
        continue;
      }
      const nome = rotuloCamada(p, foto.id, c);
      for (const r of regioesRealismo(foto)) {
        const meio = [r.x + Math.floor(r.l / 4), r.y + Math.floor(r.a / 4), Math.floor(r.l / 2), Math.floor(r.a / 2)];
        linhas.push([
          { arquivo: antes, recorte: [r.x, r.y, r.l, r.a], rotulo: `${foto.id} ${r.nome}: antes` },
          { arquivo: emUso, recorte: [r.x, r.y, r.l, r.a], rotulo: nome },
          { arquivo: antes, recorte: meio, escala: 2, rotulo: "antes 2x" },
          { arquivo: emUso, recorte: meio, escala: 2, rotulo: `${c} 2x` },
        ]);
      }
    }
    if (linhas.length) blocos.push({ id: foto.id, linhas });
  }
  const total = blocos.reduce((s, b) => s + b.linhas.length, 0);
  if (!total) return [];
  const d = pastas(p).conferencia;
  if (total <= MAX_LINHAS_REALISMO) return mosaico(blocos.flatMap((b) => b.linhas), join(d, "realismo.jpg"));
  return blocos.flatMap((b) => mosaico(b.linhas, join(d, `realismo-${b.id}.jpg`)));
}
