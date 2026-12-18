#!/usr/bin/env node
// Monta o prompt de EDIÇÃO de uma foto a partir do projeto.json, com as regras de foto real:
//   - a 1ª linha diz o meio: edição de uma foto real de celular, sem retoque, com a imagem 1 como alvo; não é render
//     3D, CGI, ilustração, pintura nem foto de revista;
//   - os rótulos seguem o esquema da skill de imagem do Codex (Use case, Asset type, Input images, Primary request,
//     Style/medium, Constraints, Avoid), em português com o nome do esquema entre parênteses: o Codex reconhece o
//     próprio esquema e tem menos a reescrever, e o texto continua legível para quem cola no ChatGPT (modo manual);
//   - a tarefa é a mesma foto tirada de novo pelo mesmo celular, do mesmo lugar, no dia da entrega do serviço, como
//     foto de registro do dono (sem "projeto" nem "obra pronta", que puxam para render de arquitetura);
//   - "Mude só" (muda), "Remova só" (remove) e "Fica idêntico à imagem 1": as âncoras, o céu, os vizinhos (esses dois
//     só quando nenhuma âncora já fala deles), o que fica e a aparência da foto (textura, manchas, grão, nitidez,
//     contraste, exposição e balanço de branco);
//   - a mesma luz, hora e exposição; sombras tão escuras quanto as da original; o que está na sombra na foto (campo
//     opcional 'na_sombra') continua na sombra; sombra de contato no que é novo; nada acende (fogo e luminárias novos
//     ficam apagados: no teste de 10/12 o fogo de chão saiu aceso de dia);
//   - o que é novo com imperfeição de vida real e porte de entrega (texto por ramo, que vale só para o que está em
//     "Mude só" e não acrescenta nada); "Materiais e cores" (o campo estilo); região e clima; sem pessoas nem texto;
//     lista "Evite";
//   - objetos pedidos só dentro dos retângulos vermelhos da guia, que não podem aparecer no resultado;
//   - foto que não é a mestre: referencias/<area>.png serve só para o desenho (o que é e onde fica), nunca para a
//     aparência; em vista oposta, os lados se invertem;
//   - camadas noite e decor: edição do depois EM USO da foto (arquivoFinal: o composto, quando há), nunca de outra
//     camada gerada; noite como foto noturna de celular no automático, já escuro (campo opcional 'luzes'), sem as
//     sombras do sol e com o primeiro plano escuro longe das luminárias; decor com móveis e objetos de uso real (campo
//     opcional 'decoracao').
// O ramo aparece no texto pelo campo opcional 'ramo_nome' do projeto (ex.: "iluminação"); sem ele, pelo id do ramo.
// Obra pronta (foto com 'depois_original'): o depois é a foto real e não se gera; noite e decor ainda podem ser
// geradas como edição dela.
// Grava prompts/<foto>-<camada>.txt e imprime um JSON com caminhos relativos à pasta do projeto:
//   { "prompt": "prompts/<foto>-<camada>.txt", "texto": "...", "refs": [...], "saida": "geradas/<foto>-<camada>.png" }
// As refs vêm na ordem em que as imagens devem ser enviadas (o texto as chama de imagem 1, 2, 3). A saida é onde a IA
// grava (arquivo()); o composto, quando houver, sai dela pelo compor.mjs.
// Uso: node prompt.mjs <projeto> <foto> [--camada depois|noite|decor]
import { existsSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  FH,
  FW,
  acharFoto,
  arquivo,
  arquivoFinal,
  carregarProjeto,
  compostoDe,
  depoisReal,
  garantirPasta,
  pastas,
} from "./lib/projeto.mjs";
import * as lib from "./lib/projeto.mjs";
import { aviso, executar, lerArgs, rel } from "./lib/cli.mjs";

// aviso de composto velho da lib (compor.mjs), quando ela tem: a imagem da IA é mais nova que o composto, ou ele foi
// feito de outra imagem da IA. Sem a função na lib, fica só o aviso próprio deste script (composto ausente ou velho).
const avisoComposto = (p, fotoId, camada) => (typeof lib.avisoCompostoVelho === "function" ? lib.avisoCompostoVelho(p, fotoId, camada) : null);

const CAMADAS = ["depois", "noite", "decor"];
const CABECALHO =
  "Edição de uma foto real de celular, sem retoque: a imagem 1 é o alvo da edição (não crie uma cena nova) e o " +
  "resultado sai em retrato 2:3 (1024x1536). Não é render 3D, CGI, ilustração, pintura nem foto de revista.";
const CAMERA =
  "Câmera: exatamente o mesmo enquadramento, a mesma posição e altura da câmera, a mesma lente e a mesma perspectiva " +
  "da imagem 1. Não aproxime, não afaste, não gire e não corte a cena.";
const FOTO_DE_DIA =
  "Tipo de imagem (Style/medium): foto de celular comum, sem filtro e sem edição, com o mesmo grão, a mesma nitidez, " +
  "o mesmo contraste e as mesmas cores da imagem 1 (nem mais nítida, nem mais suave).";
const RESTRICOES = "Restrições (Constraints): sem pessoas; sem texto, letras, números ou marcas d'água.";
const EVITE =
  "aparência de render, CGI, 3D, ilustração, pintura ou desenho; HDR; saturação ou nitidez exageradas; brilho de " +
  "plástico; luz de cinema; aspecto de banco de imagem ou de revista";

// o jeito de foto real do que é novo, por ramo (o 'muda' diz o quê; isto diz como fica de verdade no dia da entrega).
// Ramo sem texto próprio usa o padrão; o vocabulário específico dele vai no 'muda' (references/ramos/novo-ramo.md).
const NOVO = {
  paisagismo: {
    aparencia:
      "mudas de tamanhos um pouco diferentes, com terra ou casca aparente entre elas e pontas secas aqui e ali; grama, " +
      "se houver, em placas com emendas e variação de tom; deck, pergolado e móveis de madeira, se houver, com veio " +
      "aparente e pequenas diferenças de tom entre as tábuas. Porte de entrega, nada de jardim de catálogo",
    evite: "grama uniforme como carpete; plantas repetidas, todas iguais; madeira lisa e brilhante",
  },
  reforma: {
    aparencia:
      "pequenas variações de tom e de brilho entre as peças, rejunte e emendas visíveis, recortes e arremates feitos à " +
      "mão; parede pintada, se houver, com pintura fosca que deixa ver as pequenas ondulações. Nada de acabamento de catálogo",
    evite: "superfícies lisas e perfeitas demais",
  },
};
const NOVO_PADRAO = {
  aparencia:
    "materiais com pequenas variações de tom, emendas e marcas leves, recortes e arremates feitos à mão. Nada de " +
    "acabamento de catálogo",
  evite: "superfícies lisas e perfeitas demais",
};

// palavras que puxam para catálogo e render: o vocabulário dos ramos descreve como fica de verdade na entrega
const CATALOGO =
  /\b(perfeit[oa]s?|impecáve(?:l|is)|uniformes?|florid[oa]s?|aconchegantes?|luxuos[oa]s?|exuberantes?|deslumbrantes?|de revista|de catálogo)\b/gi;

const limpa = (s) => String(s || "").trim().replace(/\s+/g, " ");
const frase = (s) => {
  const t = limpa(s);
  return !t ? "" : /[.!?]$/.test(t) ? t : `${t}.`;
};
const itens = (arr) => (Array.isArray(arr) ? arr : arr ? [arr] : []).map(limpa).filter(Boolean);

// o que está na sombra na foto (campo opcional 'na_sombra'): sem isso a IA tende a pôr sol ali (no teste da 0.4.0, o
// muro na sombra do quintal saiu ao sol)
function textoSombra(foto) {
  const s = itens(foto.na_sombra);
  return s.length ? ` Estão na sombra na imagem 1 e continuam na sombra, tão escuros quanto lá, mesmo perto do que é novo: ${s.join("; ")}.` : "";
}

function conferirVocabulario(campos) {
  const achadas = new Set();
  for (const [nome, valor] of campos) {
    for (const m of limpa(valor).matchAll(CATALOGO)) achadas.add(`"${m[1].toLowerCase()}" em '${nome}'`);
  }
  if (achadas.size) {
    aviso(
      `palavras de catálogo no projeto.json (${[...achadas].join(", ")}): descreva como fica de verdade no dia da ` +
        "entrega, com imperfeição real (veja o arquivo do ramo).",
    );
  }
}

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

// a referência da mestre (referencias/<area>.png) precisa ser cópia da imagem em uso da mestre (o composto, quando há):
// mais velha que ela, ou de outro tamanho (a imagem em uso trocou para um arquivo mais velho, como no "usar": false),
// não é a cópia atual
function conferirReferencia(p, r, idMestre) {
  const emUso = arquivoFinal(p, idMestre, "depois");
  try {
    const su = existsSync(emUso) ? statSync(emUso) : null, sr = statSync(r);
    if (su && (su.mtimeMs > sr.mtimeMs || su.size !== sr.size)) {
      aviso(
        `${rel(p.raiz, r)} não é a cópia atual da imagem em uso da mestre (${rel(p.raiz, emUso)}): copie a imagem em uso ` +
          "para lá de novo antes de gerar.",
      );
    }
  } catch {
    // arquivo sumiu no meio: sem aviso
  }
}

function montar(p, item, camada) {
  const { area, foto, mestre } = item;
  const d = pastas(p);
  const idMestre = area.mestre || area.fotos[0].id;
  const ancoras = itens(foto.ancoras);
  const guias = (foto.guias || []).filter((g) => g && Array.isArray(g.rect) && g.rect.length === 4);
  const refs = [];
  const tipo = []; // Use case e Asset type: vêm antes da lista de imagens
  const partes = [];
  let maisImagens = "";

  if (camada === "depois") {
    if (!limpa(foto.muda)) throw new Error(`A foto '${foto.id}' não tem 'muda': descreva o que aparece depois do serviço.`);
    const base = arquivo(p, foto.id, "antes");
    if (!existsSync(base)) aviso(`falta ${rel(p.raiz, base)}: rode preparar_fotos.mjs antes de gerar.`);
    refs.push({ arq: base, desc: "alvo da edição, a foto real tirada com celular" });
    let nGuia = 0;
    if (guias.length) {
      const g = join(d.guias, `${foto.id}.jpg`);
      if (!existsSync(g)) aviso(`falta ${rel(p.raiz, g)}: rode guia.mjs e confirme o local com o cliente antes de gerar.`);
      refs.push({ arq: g, desc: "a mesma foto com retângulos vermelhos, só para marcar onde cada objeto pedido pode ficar" });
      nGuia = refs.length;
    }
    let nRef = 0;
    if (!mestre) {
      const r = join(d.referencias, `${area.id}.png`);
      if (existsSync(r)) {
        refs.push({ arq: r, desc: "esta mesma área com o serviço feito e aprovado, vista de outro ponto, só como referência do desenho" });
        nRef = refs.length;
        conferirReferencia(p, r, idMestre);
      } else {
        aviso(
          `${rel(p.raiz, r)} não existe: gere e aprove primeiro a foto mestre da área ('${idMestre}') e copie a imagem ` +
            "aprovada em uso (o composto, quando houver) para lá; sem ela, as vistas da mesma área podem sair com projetos diferentes.",
        );
      }
    }
    if (!ancoras.length) aviso(`a foto '${foto.id}' não tem 'ancoras': sem elas a IA pode mudar a geometria (nomeie de 3 a 6 elementos fixos).`);
    if (!limpa(p.regiao)) aviso("o projeto.json não tem 'regiao': as plantas e materiais podem não combinar com o clima.");
    conferirVocabulario([["muda", foto.muda], ["estilo", p.estilo]]);

    const ramo = limpa(p.ramo_nome) || p.ramo;
    const rotulo = limpa(area.rotulo) ? ` (área: ${limpa(area.rotulo).toLowerCase()})` : "";
    const novo = NOVO[p.ramo] || NOVO_PADRAO;
    tipo.push(
      'Tipo de edição (Use case): precise-object-edit (mudar só o que está em "Mude só" e "Remova só" e manter todo ' +
        "o resto da foto real).",
    );
    tipo.push(
      "Uso da imagem (Asset type): foto de registro do dono, tirada com o celular no dia da entrega do serviço; não é " +
        "foto de divulgação, de catálogo nem de revista.",
    );
    maisImagens =
      `Se vier mais alguma imagem depois ${refs.length > 1 ? "destas" : "desta"}, ela é referência de outra área: serve ` +
      "só para o desenho (o que é e onde fica), nunca para a aparência.";
    partes.push(`Pedido (Primary request): a mesma foto tirada de novo pelo mesmo celular, do mesmo lugar, no dia da entrega do serviço de ${ramo}${rotulo}.`);
    partes.push(FOTO_DE_DIA);
    partes.push(CAMERA);
    partes.push(`Mude só: ${frase(foto.muda)}`);
    if (nGuia) partes.push(textoGuias(guias, nGuia));
    const sai = itens(foto.remove);
    if (sai.length) partes.push(`Remova só: ${sai.join("; ")}.`);
    if (limpa(p.estilo)) partes.push(`Materiais e cores: ${frase(p.estilo)}`);
    if (limpa(p.regiao)) partes.push(`Região e clima: ${frase(p.regiao)} Tudo o que entrar precisa combinar com esse clima.`);
    if (nRef) {
      partes.push(
        `Referência (imagem ${nRef}): mostra esta mesma área com o serviço feito, vista de outro ponto. Use-a só para o ` +
          "desenho: as mesmas plantas, materiais e modelos, nas mesmas posições em relação aos muros, às paredes e ao piso. " +
          "Não copie a aparência dela: textura, nitidez, luz e cores vêm da imagem 1. Se esta foto foi tirada do lado " +
          `oposto, o que na imagem ${nRef} aparece à esquerda aqui fica à direita, e vice-versa.`,
      );
    }
    // céu e vizinhos entram só quando nenhuma âncora já fala deles (senão a lista repete)
    const ficam = [
      ...ancoras,
      ...(ancoras.some((x) => /\bc[ée]u\b/i.test(x)) ? [] : ["o céu e as nuvens"]),
      ...(ancoras.some((x) => /vizinh/i.test(x)) ? [] : ["as casas e prédios vizinhos"]),
      'as plantas, os pisos e os objetos que não estão em "Mude só" nem em "Remova só"',
    ];
    partes.push(
      `Fica idêntico à imagem 1, no mesmo lugar e com a mesma forma e o mesmo tamanho: ${ficam.join("; ")}. Nessas ` +
        "áreas fica idêntica também a aparência: textura, manchas, sujeira, grão, nitidez, contraste, exposição e " +
        "balanço de branco. Não redesenhe, não limpe e não realce essas áreas." +
        (ancoras.length ? ' Se um item desta lista também aparece em "Mude só", ele continua no mesmo lugar e muda só no que foi pedido.' : ""),
    );
    partes.push(
      "Luz: a mesma luz, a mesma hora e a mesma exposição da imagem 1. As sombras ficam tão escuras quanto as da " +
        `original, sem clarear as áreas escuras.${textoSombra(foto)} O que é novo recebe essa mesma luz, com sombra de ` +
        "contato na mesma direção e com a mesma dureza das sombras que já existem. Nada acende: fogo, lareira, " +
        "braseiro, velas e luminárias novos ficam apagados, e as luminárias da imagem 1 ficam como estão.",
    );
    partes.push(
      'Aparência do que é novo (só do que está em "Mude só"; esta lista não acrescenta nada): como fica de verdade no dia ' +
        `da entrega, com imperfeição de vida real: ${novo.aparencia}.`,
    );
    partes.push(RESTRICOES);
    partes.push(
      `Evite (Avoid): ${EVITE}; céu, nuvens ou hora do dia diferentes dos da imagem 1; sol ou claridade nova no que está ` +
        `na sombra na imagem 1; fogo, chama ou brasa acesos; luminária acesa que está apagada na imagem 1; ${novo.evite}.`,
    );
  } else {
    const noite = camada === "noite";
    // a base é o depois EM USO (o composto, quando há): a camada extra nunca parte de outra camada gerada
    const base = arquivoFinal(p, foto.id, "depois");
    const bruto = arquivo(p, foto.id, "depois");
    if (!existsSync(base)) {
      aviso(depoisReal(foto)
        ? `falta ${rel(p.raiz, base)}: rode preparar_fotos.mjs (o depois desta foto é a foto real, e a ${camada} é edição dela).`
        : `falta ${rel(p.raiz, base)}: gere e aprove o depois desta foto primeiro (a ${camada} é edição dele).`);
    } else if (!depoisReal(foto) && !(foto.composicao && foto.composicao.usar === false)) {
      const velho = avisoComposto(p, foto.id, "depois");
      if (velho) {
        aviso(velho);
        aviso(`até isso se resolver, a ${camada} parte de ${rel(p.raiz, base)}.`);
      } else if (base === bruto) {
        aviso(
          `a base da ${camada} é a imagem da IA inteira (${rel(p.raiz, bruto)}): ` +
            (existsSync(compostoDe(p, foto.id, "depois")) ? "o composto está mais velho que ela; refaça a composição" : "falta a composição") +
            ` desta foto (compor.mjs) para a ${camada} partir da foto real. Se a composição não serve para esta foto, ` +
            'marque "composicao": { "usar": false } no projeto.json.',
        );
      }
    }
    refs.push({ arq: base, desc: noite ? "alvo da edição, a foto de dia com o serviço entregue" : "alvo da edição, o cômodo pronto, ainda sem móveis" });
    let nRef = 0;
    if (!mestre) {
      const r = arquivoFinal(p, idMestre, camada);
      if (existsSync(r)) {
        const velhoRef = noite ? null : avisoComposto(p, idMestre, camada);
        if (velhoRef) aviso(velhoRef);
        refs.push({
          arq: r,
          desc: noite
            ? "a versão noturna já aprovada desta mesma área, vista de outro ponto, só como referência das luzes"
            : "a decoração já aprovada desta mesma área, vista de outro ponto, só como referência dos móveis",
        });
        nRef = refs.length;
      } else {
        aviso(
          `${rel(p.raiz, r)} não existe: gere e aprove primeiro a ${camada} da mestre da área ('${idMestre}'); sem ela, ` +
            `as vistas da mesma área podem sair com ${noite ? "luzes" : "móveis"} diferentes.`,
        );
      }
    }
    const fixos = ancoras.length ? `${ancoras.join("; ")}; ` : "";
    if (noite) {
      const luzes = limpa(foto.luzes);
      conferirVocabulario([["luzes", foto.luzes]]);
      tipo.push("Tipo de edição (Use case): lighting-weather (mudar só a hora e a luz da imagem 1 e manter todo o resto).");
      tipo.push(
        "Uso da imagem (Asset type): foto de registro do dono, tirada à noite com o mesmo celular, do mesmo lugar; não é " +
          "foto de divulgação, de catálogo nem de revista.",
      );
      partes.push("Pedido (Primary request): a mesma foto da imagem 1, tirada de novo pelo mesmo celular, do mesmo lugar, à noite, já escuro, com as luminárias acesas.");
      partes.push(
        "Tipo de imagem (Style/medium): foto noturna de celular no modo automático: céu azul-acinzentado escuro com " +
          "pouco detalhe, ruído visível nas sombras, pontos de luz um pouco estourados, com halo.",
      );
      partes.push(CAMERA);
      partes.push(
        `Mude só a hora e a luz. ${luzes
          ? `Acendem só estas luminárias, nas mesmas posições: ${frase(luzes)}`
          : "Acendem só as luminárias que já estão na imagem 1 (arandelas, espetos, balizadores, fitas de LED), nas mesmas posições; não invente luminária em lugar sem apoio."}`,
      );
      partes.push(
        "Luz: luz quente (2700 a 3000 K) só nas luminárias acesas, iluminando o que está perto delas. A luz cai rápido " +
          "com a distância: longe delas a cena fica escura, e o primeiro plano, perto da câmera e longe das luminárias, " +
          "fica escuro, quase preto, como numa foto noturna comum, sem luz de preenchimento. À noite não há sol: somem " +
          "todas as sombras e manchas de sol da imagem 1 (listras de sombra no piso, recortes de luz nas paredes e no " +
          "chão); as únicas sombras são as que as luminárias fazem.",
      );
      if (nRef) {
        partes.push(
          `Referência (imagem ${nRef}): a versão noturna já aprovada desta mesma área, vista de outro ponto. Use-a só ` +
            "para saber quais luminárias acendem e com que cor e intensidade; não copie a aparência dela: textura, " +
            "nitidez e cores vêm da imagem 1. De outro ponto de vista, os lados podem se inverter.",
        );
      }
      partes.push(
        `Fica idêntico à imagem 1, no mesmo lugar, sem acrescentar nem tirar nada: ${fixos}tudo o que o serviço ` +
          "acrescentou (plantas, estruturas, pisos e móveis). Texturas, plantas e enquadramento ficam idênticos; não " +
          "redesenhe nada e não realce as cores.",
      );
      partes.push(RESTRICOES);
      partes.push(
        `Evite (Avoid): ${EVITE}; céu azul-escuro limpo de cartão-postal; luz quente espalhada pela cena inteira; ` +
          "sombra de sol ou listras de luz e sombra no piso; primeiro plano claro sem luminária perto; cores mais " +
          "fortes que as da imagem 1.",
      );
    } else {
      const deco = limpa(foto.decoracao);
      conferirVocabulario([["decoracao", foto.decoracao], ["estilo", p.estilo]]);
      tipo.push(
        "Tipo de edição (Use case): precise-object-edit (acrescentar só móveis e objetos soltos e manter todo o resto " +
          "da imagem 1).",
      );
      tipo.push(
        "Uso da imagem (Asset type): foto de registro do dono, com o cômodo já em uso; não é foto de catálogo, de " +
          "anúncio nem de revista de decoração.",
      );
      partes.push(
        "Pedido (Primary request): o mesmo cômodo da imagem 1, agora mobiliado e em uso, fotografado de novo pelo mesmo " +
          "celular, do mesmo lugar, com a mesma luz.",
      );
      partes.push(FOTO_DE_DIA);
      partes.push(CAMERA);
      partes.push(`Mude só: entram móveis e objetos soltos, sem tapar janelas e portas.${deco ? ` Móveis e objetos: ${frase(deco)}` : ""}`);
      if (limpa(p.estilo)) partes.push(`Materiais e cores: ${frase(p.estilo)}`);
      if (nRef) {
        partes.push(
          `Referência (imagem ${nRef}): a decoração já aprovada desta mesma área, vista de outro ponto. Use-a só para ` +
            "saber quais móveis e objetos entram e onde ficam; não copie a aparência dela: textura, nitidez, luz e " +
            "cores vêm da imagem 1. De outro ponto de vista, os lados podem se inverter.",
        );
      }
      partes.push(
        "Fica idêntico à imagem 1, nos mesmos lugares: paredes, piso, teto, janelas, portas, bancadas e acabamentos; " +
          `a vista da janela${ancoras.length ? `; ${ancoras.join("; ")}` : ""}. Fica idêntica também a aparência: ` +
          "textura, manchas, grão, nitidez, contraste, exposição e balanço de branco. Não redesenhe, não limpe e não " +
          "realce essas áreas.",
      );
      partes.push(
        "Luz: a mesma luz, a mesma hora e a mesma exposição da imagem 1, sem luz nova: abajur, luminária, vela e lareira " +
          `que entram ficam apagados.${textoSombra(foto)} Os móveis e ` +
          "objetos recebem essa luz, com sombra de contato no piso na mesma direção e com a mesma dureza das sombras " +
          "que já existem.",
      );
      partes.push(
        "Aparência dos móveis e objetos: de uso real, como numa casa onde alguém mora: tecido que cai e amassa, " +
          "almofadas um pouco fora do lugar, marcas leves de uso, poucos objetos. Não é catálogo nem render de decoração.",
      );
      partes.push(RESTRICOES);
      partes.push(
        `Evite (Avoid): ${EVITE}; móveis de catálogo arrumados demais; luz de fim de tarde ou de estúdio que não está ` +
          "na imagem 1.",
      );
    }
  }

  const lista = refs.map((r, i) => `- imagem ${i + 1} (${rel(p.raiz, r.arq)}): ${r.desc}${i === refs.length - 1 ? "." : ";"}`);
  const imagens = `Imagens (Input images), nesta ordem:\n${lista.join("\n")}${maisImagens ? `\n${maisImagens}` : ""}`;
  const texto = [CABECALHO, ...tipo, imagens, ...partes].join("\n\n");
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
  // a saída é onde a IA grava; o que o vídeo e as camadas seguintes usam é o arquivoFinal() (o composto, quando há)
  const saida = rel(p.raiz, arquivo(p, item.foto.id, camada));
  console.log(JSON.stringify({ prompt: rel(p.raiz, arq), texto, refs, saida }, null, 2));
});
