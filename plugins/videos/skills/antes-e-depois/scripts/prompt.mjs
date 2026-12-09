#!/usr/bin/env node
// Monta o prompt de EDIÇÃO de uma foto a partir do projeto.json, com as regras que funcionaram:
//   - mesmo enquadramento, mesma posição e altura de câmera, mesma lente;
//   - cada âncora nomeada exatamente no lugar; o que muda ('muda') e o que sai ('remove');
//   - objetos pedidos só dentro dos retângulos vermelhos da guia, que não podem aparecer no resultado;
//   - estilo e região; foto realista de celular com luz natural coerente; sem pessoas; sem texto nem letras;
//   - foto que não é a mestre da área: "exatamente o mesmo projeto" de referencias/<area>.png (em vista oposta,
//     os lados se invertem);
//   - camada noite: edição do depois ao anoitecer, luzes acesas nas mesmas posições (campo opcional 'luzes');
//   - camada decor: edição do depois com móveis e decoração, sem mexer em paredes, piso e janelas
//     (campo opcional 'decoracao').
// O ramo aparece no texto pelo campo opcional 'ramo_nome' do projeto (ex.: "iluminação"); sem ele, pelo id do ramo.
// Obra pronta (foto com 'depois_original'): o depois é a foto real e não se gera; noite e decor ainda podem ser
// geradas como edição dela.
// Grava prompts/<foto>-<camada>.txt e imprime um JSON com caminhos relativos à pasta do projeto:
//   { "prompt": "prompts/<foto>-<camada>.txt", "texto": "...", "refs": [...], "saida": "geradas/<foto>-<camada>.png" }
// As refs vêm na ordem em que as imagens devem ser enviadas (o texto as chama de imagem 1, 2, 3).
// Uso: node prompt.mjs <projeto> <foto> [--camada depois|noite|decor]
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FH, FW, acharFoto, arquivo, carregarProjeto, depoisReal, garantirPasta, pastas } from "./lib/projeto.mjs";
import { aviso, executar, lerArgs, rel } from "./lib/cli.mjs";

const CAMADAS = ["depois", "noite", "decor"];
const SEM_TEXTO = "Sem pessoas. Sem texto, letras, números ou marcas d'água.";
const CAMERA = "exatamente o mesmo enquadramento, a mesma posição e altura da câmera, a mesma lente e a mesma perspectiva";

const limpa = (s) => String(s || "").trim().replace(/\s+/g, " ");
const frase = (s) => {
  const t = limpa(s);
  return !t ? "" : /[.!?]$/.test(t) ? t : `${t}.`;
};
const itens = (arr) => (Array.isArray(arr) ? arr : arr ? [arr] : []).map(limpa).filter(Boolean);

// onde fica um retângulo na foto, em palavras
function posicao([x, y, w, h]) {
  const cx = x + w / 2, cy = y + h / 2;
  const v = cy < FH / 3 ? "no alto" : cy > (2 * FH) / 3 ? "embaixo" : "no meio";
  const hz = cx < FW / 3 ? "à esquerda" : cx > (2 * FW) / 3 ? "à direita" : "no centro";
  return v === "no meio" && hz === "no centro" ? "no meio da foto" : `${v}, ${hz}`;
}

function textoGuias(guias, n) {
  const porObjeto = new Map();
  for (const g of guias) {
    const k = limpa(g.objeto) || "objeto pedido";
    if (!porObjeto.has(k)) porObjeto.set(k, []);
    porObjeto.get(k).push(g.rect);
  }
  let t;
  if (guias.length === 1) {
    const [obj] = porObjeto.keys();
    t = `Onde: o objeto pedido (${obj}) fica SOMENTE dentro do retângulo vermelho marcado na imagem ${n}; fora do retângulo esse objeto não existe.`;
  } else {
    const partes = [...porObjeto].map(([obj, rects]) =>
      rects.length === 1 ? `${obj} no retângulo ${posicao(rects[0])}` : `${obj} nos ${rects.length} retângulos (${rects.map(posicao).join("; ")})`,
    );
    t = `Onde: cada objeto pedido fica SOMENTE dentro do seu retângulo vermelho na imagem ${n}: ${partes.join("; ")}. Fora dos retângulos esses objetos não existem.`;
  }
  return `${t} Os retângulos vermelhos são só uma marcação: a imagem final não pode ter nenhum retângulo, linha ou contorno vermelho.`;
}

function montar(p, item, camada) {
  const { area, foto, mestre } = item;
  const d = pastas(p);
  const idMestre = area.mestre || area.fotos[0].id;
  const ancoras = itens(foto.ancoras);
  const guias = (foto.guias || []).filter((g) => g && Array.isArray(g.rect) && g.rect.length === 4);
  const refs = [];
  const partes = [];

  if (camada === "depois") {
    if (!limpa(foto.muda)) throw new Error(`A foto '${foto.id}' não tem 'muda': descreva o que aparece depois do projeto.`);
    const base = arquivo(p, foto.id, "antes");
    if (!existsSync(base)) aviso(`falta ${rel(p.raiz, base)}: rode preparar_fotos.mjs antes de gerar.`);
    refs.push({ arq: base, desc: "a foto original, base da edição" });
    let nGuia = 0;
    if (guias.length) {
      const g = join(d.guias, `${foto.id}.jpg`);
      if (!existsSync(g)) aviso(`falta ${rel(p.raiz, g)}: rode guia.mjs e confirme o local com o cliente antes de gerar.`);
      refs.push({ arq: g, desc: "a mesma foto com retângulos vermelhos que marcam onde cada objeto pedido pode ficar" });
      nGuia = refs.length;
    }
    let nRef = 0;
    if (!mestre) {
      const r = join(d.referencias, `${area.id}.png`);
      if (existsSync(r)) {
        refs.push({ arq: r, desc: "o projeto já aprovado desta mesma área, visto de outro ponto" });
        nRef = refs.length;
      } else {
        aviso(
          `${rel(p.raiz, r)} não existe: gere e aprove primeiro a foto mestre da área ('${idMestre}') e copie a imagem ` +
            "aprovada para lá; sem ela, as vistas da mesma área podem sair com projetos diferentes.",
        );
      }
    }
    if (!ancoras.length) aviso(`a foto '${foto.id}' não tem 'ancoras': sem elas a IA pode mudar a geometria (nomeie de 3 a 6 elementos fixos).`);
    if (!limpa(p.regiao)) aviso("o projeto.json não tem 'regiao': as plantas e materiais podem não combinar com o clima.");

    partes.push(`Tarefa: mostre a imagem 1 depois do projeto de ${limpa(p.ramo_nome) || p.ramo}${limpa(area.rotulo) ? ` (área: ${limpa(area.rotulo).toLowerCase()})` : ""}, como se a mesma foto fosse tirada de novo com a obra pronta.`);
    partes.push(`Câmera: ${CAMERA} da imagem 1. Não aproxime, não afaste, não gire e não corte a cena.`);
    if (ancoras.length) partes.push(`Ficam exatamente no mesmo lugar, com a mesma forma, cor e tamanho: ${ancoras.join("; ")}.`);
    partes.push(`O que muda: ${frase(foto.muda)}`);
    if (nGuia) partes.push(textoGuias(guias, nGuia));
    const sai = itens(foto.remove);
    if (sai.length) partes.push(`${sai.length > 1 ? "Saem" : "Sai"} da cena: ${sai.join("; ")}.`);
    if (nRef) {
      partes.push(
        `Projeto de referência: a imagem ${nRef} mostra esta mesma área já pronta, vista de outro ponto. Use exatamente o mesmo ` +
          "projeto: os mesmos materiais, cores, modelos e plantas, nas mesmas posições em relação aos muros, às paredes e ao piso. " +
          `Atenção: se esta foto foi tirada do lado oposto, o que na imagem ${nRef} aparece à esquerda aqui fica à direita, e vice-versa.`,
      );
    }
    if (limpa(p.estilo)) partes.push(`Estilo do projeto: ${frase(p.estilo)}`);
    if (limpa(p.regiao)) partes.push(`Região e clima: ${frase(p.regiao)} Tudo o que entrar precisa combinar com esse clima.`);
    partes.push("Luz: a mesma luz natural, o mesmo céu e a mesma hora do dia da imagem 1, com sombras coerentes com essa luz.");
    partes.push(`Resultado: foto realista de celular, com a mesma nitidez e as mesmas cores da original. ${SEM_TEXTO}`);
  } else {
    const base = arquivo(p, foto.id, "depois");
    if (!existsSync(base)) {
      aviso(depoisReal(foto)
        ? `falta ${rel(p.raiz, base)}: rode preparar_fotos.mjs (o depois desta foto é a foto real, e a ${camada} é edição dela).`
        : `falta ${rel(p.raiz, base)}: gere e aprove o depois desta foto primeiro (a ${camada} é edição dele).`);
    }
    refs.push({
      arq: base,
      desc: camada === "noite" ? "a foto do projeto pronto, de dia, base da edição" : "o ambiente pronto, ainda sem móveis, base da edição",
    });
    let nRef = 0;
    if (!mestre) {
      const r = arquivo(p, idMestre, camada);
      if (existsSync(r)) {
        refs.push({ arq: r, desc: camada === "noite" ? "a versão noturna já aprovada desta mesma área, vista de outro ponto" : "a decoração já aprovada desta mesma área, vista de outro ponto" });
        nRef = refs.length;
      } else {
        aviso(
          `${rel(p.raiz, r)} não existe: gere e aprove primeiro a ${camada} da mestre da área ('${idMestre}'); sem ela, ` +
            `as vistas da mesma área podem sair com ${camada === "noite" ? "luzes" : "móveis"} diferentes.`,
        );
      }
    }
    const fixos = ancoras.length ? `${ancoras.join("; ")}; ` : "";
    if (camada === "noite") {
      partes.push("Tarefa: mostre a mesma cena da imagem 1 à noite, com as luzes acesas.");
      partes.push(
        `Câmera e cena: ${CAMERA} da imagem 1. Tudo continua no mesmo lugar, sem acrescentar nem tirar nada: ${fixos}` +
          "e tudo o que o projeto acrescentou (plantas, estruturas, pisos e móveis).",
      );
      const luzes = limpa(foto.luzes);
      partes.push(
        "Só mudam a hora e a luz: anoiteceu, céu azul-escuro profundo; as luzes do projeto estão acesas, com luz quente e aconchegante, " +
          `nas mesmas posições. ${luzes ? `Luzes acesas: ${frase(luzes)}` : "Acendem as luminárias que já fazem parte da cena (arandelas, spots, fitas de LED); não invente luminárias em lugares sem apoio."}`,
      );
      if (nRef) partes.push(`Use a mesma iluminação da imagem ${nRef} (mesmas cores e intensidades nas mesmas luminárias); de outro ponto de vista, os lados podem se inverter.`);
      partes.push(`Resultado: foto noturna realista de celular. ${SEM_TEXTO}`);
    } else {
      const deco = limpa(foto.decoracao);
      const estilo = limpa(p.estilo);
      partes.push(`Tarefa: mobilie e decore o mesmo ambiente da imagem 1${estilo ? `, no estilo ${estilo}` : ""}.${deco ? ` Móveis e objetos: ${frase(deco)}` : ""}`);
      partes.push(
        `Câmera e cena: ${CAMERA} da imagem 1. Paredes, piso, teto, janelas, portas, bancadas e acabamentos ficam exatamente iguais ` +
          `e nos mesmos lugares${ancoras.length ? `: ${ancoras.join("; ")}` : ""}. Só entram móveis e objetos de decoração soltos, sem tapar janelas e portas.`,
      );
      if (nRef) partes.push(`Use a mesma decoração da imagem ${nRef} (mesmos móveis, cores e materiais); de outro ponto de vista, os lados podem se inverter.`);
      partes.push("Luz: a mesma luz natural da imagem 1, com sombras coerentes para os móveis.");
      partes.push(`Resultado: foto realista de celular. ${SEM_TEXTO}`);
    }
  }

  const cab = "Edição de foto: edite a imagem 1 (não crie uma cena nova) e devolva uma imagem em retrato 2:3 (1024x1536).";
  const lista = refs.map((r, i) => `- imagem ${i + 1} (${rel(p.raiz, r.arq)}): ${r.desc}${i === refs.length - 1 ? "." : ";"}`);
  const texto = [cab, `Imagens enviadas, nesta ordem:\n${lista.join("\n")}`, ...partes].join("\n\n");
  return { texto, refs: refs.map((r) => rel(p.raiz, r.arq)) };
}

executar(async () => {
  const a = lerArgs(process.argv.slice(2), { valores: ["camada"] });
  if (a._.length !== 2) throw new Error("Uso: node prompt.mjs <projeto> <foto> [--camada depois|noite|decor]");
  const camada = a.camada || "depois";
  if (camada === "antes") throw new Error("O antes é a foto preparada (preparar_fotos.mjs); não se gera com IA.");
  if (!CAMADAS.includes(camada)) throw new Error(`Camada desconhecida: '${camada}'. Use depois, noite ou decor.`);
  const p = carregarProjeto(a._[0]);
  const item = acharFoto(p, a._[1]);
  if (camada === "depois" && depoisReal(item.foto)) {
    throw new Error(
      `A foto '${item.foto.id}' é de obra pronta: o depois é a foto real (${item.foto.depois_original}), preparada por ` +
        "preparar_fotos.mjs, e não se gera com IA. Só a noite ou a decor, se houver, saem do prompt.mjs.",
    );
  }
  const doProjeto = item.foto.camadas && item.foto.camadas.length ? item.foto.camadas : ["depois"];
  if (!doProjeto.includes(camada)) {
    aviso(`a foto '${item.foto.id}' não tem a camada '${camada}' em 'camadas'; acrescente no projeto.json se ela for entrar no vídeo.`);
  }
  const { texto, refs } = montar(p, item, camada);
  const arq = join(garantirPasta(pastas(p).prompts), `${item.foto.id}-${camada}.txt`);
  writeFileSync(arq, `${texto}\n`, "utf8");
  const saida = rel(p.raiz, arquivo(p, item.foto.id, camada));
  console.log(JSON.stringify({ prompt: rel(p.raiz, arq), texto, refs, saida }, null, 2));
});
