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
//
// Trocar de pasta quando a atual tem dados da pessoa (clientes/, conteudo/, ramos/) é recusado: as skills deixariam de
// ler esses dados, e o garimpo esqueceria quem pediu para não ser contatado. A troca passa com uma das duas:
//   --mover    leva essas pastas para a nova (recusa se já existirem lá com arquivos; entre discos, copia, confere e
//              guarda a antiga como <nome>.movido-<data>); se algo falhar no meio, desfaz e não troca nada
//   --deixar   troca mesmo assim: os dados ficam na pasta antiga e deixam de ser lidos (decisão da pessoa)
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, rmdirSync, statSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";
import {
  CONFIG, PASTA_PADRAO, PASTAS_DE_DADOS, conferirPastaNova, dadosNaPasta, expandir, garantirSentinela, gravarConfig, lerConfig, lerSentinela, marcaGarimpo, mesmaPasta,
  pastaRamos, pastaTrabalho, ramosDaPessoa, temDadosDoGarimpo,
} from "../../antes-e-depois/scripts/lib/config.mjs";
import { lerJson } from "../../antes-e-depois/scripts/lib/projeto.mjs";

function mostrar(json) {
  const c = lerConfig();
  if (c.invalido) throw new Error(`${CONFIG} não é um JSON válido. Corrija o arquivo e rode de novo (ele guarda a pasta de trabalho e a marca dos dados do garimpo).`);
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
  console.log(`pasta de trabalho: ${guardada}${r.existe ? "" : " (não existe: foi movida, apagada ou está num disco desconectado)"}`);
  const lista = [...ramos.guias.map((n) => `${n}.md`), ...ramos.pacotes.map((n) => `${n}.mjs`)];
  console.log(`ramos criados por você: ${ramos.pasta}${lista.length ? ` (${lista.join(", ")})` : " (nenhum ainda)"}`);
}

const dentro = (pai, filho) => {
  const rel = relative(pai, filho);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
};

// nome livre para guardar a original depois de copiar entre discos: <nome>.movido-<data>, -2, -3...
function nomeGuardado(de) {
  const base = `${de}.movido-${hojeLocal()}`;
  if (!existsSync(base)) return base;
  for (let i = 2; ; i++) if (!existsSync(`${base}-${i}`)) return `${base}-${i}`;
}

// quantos pediram para não ser contatados, no registro do garimpo (null se não dá para ler)
function sairamEm(clientes) {
  try {
    const c = lerJson(join(clientes, "contatos.json"));
    return Object.values(c?.usuarios ?? {}).filter((u) => u?.saiu).length;
  } catch {
    return null;
  }
}
const sairam = (pasta) => sairamEm(join(pasta, "clientes"));

function descrever(antiga, dados) {
  return dados.map((n) => {
    let extra = "";
    if (n === "clientes") {
      const s = sairam(antiga);
      if (s) extra = ` (${s} ${s === 1 ? "pessoa pediu" : "pessoas pediram"} para não ser contatada${s === 1 ? "" : "s"})`;
    }
    return `  - ${join(antiga, n)}: ${PASTAS_DE_DADOS[n]}${extra}`;
  }).join("\n");
}

// arquivos e bytes de uma pasta, para conferir a cópia entre discos
function medir(pasta) {
  let arquivos = 0, bytes = 0;
  for (const e of readdirSync(pasta, { withFileTypes: true, recursive: true })) {
    if (!e.isFile()) continue;
    arquivos++;
    bytes += statSync(join(e.parentPath ?? e.path, e.name)).size;
  }
  return { arquivos, bytes };
}

function hojeLocal() {
  const d = new Date(), z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

// Move as pastas de dados. Mesmo disco: renomear (instantâneo). Outro disco: copiar, conferir e renomear a antiga para
// <nome>.movido-<data> (nada é apagado). Se uma falhar, desfaz as que já foram e não troca a pasta guardada.
function moverDados(antiga, nova, dados) {
  const dentroDeDados = dados.find((n) => dentro(join(antiga, n), nova));
  if (dentroDeDados) throw new Error(`a pasta nova fica dentro de ${join(antiga, dentroDeDados)}, que é uma das pastas a mover; nada foi movido. Escolha uma pasta fora dela.`);
  const conflitos = dados.filter((n) => existsSync(join(nova, n)) && readdirSync(join(nova, n)).length > 0);
  if (conflitos.length) {
    throw new Error(`a pasta nova já tem ${conflitos.map((n) => `${n}/`).join(", ")} com arquivos; para não misturar nem sobrescrever, nada foi movido. Junte as pastas à mão ou escolha outra pasta nova.`);
  }
  const feitos = [];
  let emCopia = null; // cópia que este comando está fazendo agora (apagada se falhar: o original fica)
  try {
    for (const n of dados) {
      const de = join(antiga, n), para = join(nova, n);
      if (existsSync(para)) rmdirSync(para); // pasta vazia no caminho (o conflito com arquivos foi recusado acima)
      try {
        renameSync(de, para);
        feitos.push({ tipo: "renomeada", de, para });
      } catch (e) {
        if (e.code !== "EXDEV") throw e;
        emCopia = para;
        const antes = medir(de);
        cpSync(de, para, { recursive: true, errorOnExist: true, force: false, preserveTimestamps: true });
        const depois = medir(para);
        if (antes.arquivos !== depois.arquivos || antes.bytes !== depois.bytes) {
          throw new Error(`a cópia de ${de} não conferiu (${antes.arquivos} arquivos e ${antes.bytes} bytes na origem; ${depois.arquivos} e ${depois.bytes} na cópia)`);
        }
        const guardada = nomeGuardado(de);
        renameSync(de, guardada);
        emCopia = null;
        feitos.push({ tipo: "copiada", de, para, guardada });
      }
    }
  } catch (e) {
    if (emCopia) rmSync(emCopia, { recursive: true, force: true });
    const naoDesfeitos = [];
    for (const f of feitos.reverse()) {
      try {
        if (f.tipo === "renomeada") renameSync(f.para, f.de);
        else {
          renameSync(f.guardada, f.de); // o original volta a valer...
          rmSync(f.para, { recursive: true, force: true }); // ...e a cópia feita por este comando sai
        }
      } catch (d) {
        naoDesfeitos.push(`${f.de} ficou em ${f.tipo === "renomeada" ? f.para : f.guardada} (${d.code ?? d.message})`);
      }
    }
    const preso = ["EBUSY", "EPERM", "EACCES"].includes(e.code) ? " (um arquivo pode estar aberto em outro programa)" : "";
    const estado = naoDesfeitos.length
      ? `ATENÇÃO, não deu para desfazer tudo: ${naoDesfeitos.join("; ")}. Ponha essas pastas de volta em ${antiga} antes de usar as skills`
      : "Desfiz o que já tinha movido";
    throw new Error(`não deu para mover os dados: ${e.message}${preso}. ${estado}; a pasta de trabalho guardada continua ${antiga}.`);
  }
  return feitos;
}

function definir(p, { mesmoAssim, mover, deixar }) {
  const pasta = expandir(p);
  conferirPastaNova(pasta, mesmoAssim);
  if (mover && deixar) throw new Error("use --mover ou --deixar, não os dois");
  const antiga = pastaTrabalho();
  const dados = antiga && !mesmaPasta(antiga, pasta) && existsSync(antiga) ? dadosNaPasta(antiga) : [];
  if (dados.length && !mover && !deixar) {
    throw new Error([
      `a pasta de trabalho atual tem dados que as skills deixariam de ler se a pasta mudar para ${pasta}:`,
      descrever(antiga, dados),
      "Nada foi trocado. Repita com uma destas opções:",
      `  --mover   leva essas pastas para ${pasta} (recomendado)`,
      `  --deixar  troca mesmo assim; os dados ficam em ${antiga} e deixam de ser lidos${dados.includes("clientes") ? " (quem pediu para não ser contatado volta a aparecer nas próximas buscas do garimpo)" : ""}`,
    ].join("\n"));
  }
  // clientes/ do garimpo na pasta nova com OUTRA identidade (pasta trocada, cópia de outros dados): adotar calado faria o
  // garimpo esquecer quem pediu para sair. Só com --deixar, que é a decisão de deixar os dados marcados para trás.
  const clientesNova = join(pasta, "clientes");
  const marcaAntes = marcaGarimpo();
  const levaClientes = mover && dados.includes("clientes");
  const idNaNova = existsSync(clientesNova) ? lerSentinela(clientesNova) : null;
  if (!levaClientes && !deixar && marcaAntes?.id && (idNaNova || temDadosDoGarimpo(clientesNova)) && idNaNova !== marcaAntes.id) {
    const aqui = sairamEm(clientesNova), la = existsSync(marcaAntes.pasta) ? sairamEm(marcaAntes.pasta) : null;
    throw new Error([
      `${clientesNova} tem dados do garimpo, mas não os que estavam em uso (${marcaAntes.pasta}${existsSync(marcaAntes.pasta) ? "" : ", que não existe mais"}).`,
      `Pediram para não ser contatados: ${aqui ?? "?"} nesta pasta${la !== null ? `, ${la} nos dados em uso` : ""}.`,
      "Nada foi trocado. Ponha a pasta certa no lugar, ou repita com --deixar para usar esta e deixar os outros dados para trás.",
    ].join("\n"));
  }
  mkdirSync(pasta, { recursive: true });
  const feitos = dados.length && mover ? moverDados(antiga, pasta, dados) : [];
  // Marca dos dados do garimpo (garimpo.pasta e garimpo.id, o id do clientes/garimpo-id.txt): segue os dados movidos,
  // adota o clientes/ da pasta nova só se ele for do garimpo (identidade ou arquivos dele) e só é apagada com --deixar
  // (começar do zero foi decisão da pessoa). clientes/ que não é do garimpo nunca é adotado.
  const doGarimpo = existsSync(clientesNova) && (lerSentinela(clientesNova) || temDadosDoGarimpo(clientesNova));
  const idNova = doGarimpo ? garantirSentinela(clientesNova) : null;
  let marca = null, avisoMarca = "", adotou = false;
  gravarConfig((c) => {
    const n = { ...c, pastaTrabalho: pasta };
    const g = c.garimpo && typeof c.garimpo === "object" ? { ...c.garimpo } : {};
    const antes = typeof g.pasta === "string" && g.pasta.trim() ? expandir(g.pasta) : null;
    if (doGarimpo) {
      marca = clientesNova;
      adotou = !antes || !mesmaPasta(antes, clientesNova) || g.id !== idNova;
      g.pasta = clientesNova;
      g.id = idNova;
    } else if (deixar) {
      delete g.pasta;
      delete g.id;
    } else marca = antes;
    if (marca && !doGarimpo) {
      avisoMarca = mesmaPasta(marca, clientesNova)
        ? `aviso: ${clientesNova} não tem os dados do garimpo que estavam em uso (o ${"garimpo-id.txt"} sumiu ou é de outros dados); o garimpo só volta a rodar com eles de volta nessa pasta, ou com --deixar para começar do zero.`
        : `aviso: os dados do garimpo estão em ${marca}${existsSync(marca) ? "" : " (que não existe mais)"}; o garimpo só volta a rodar com eles em ${clientesNova}, ou com --deixar para começar do zero.`;
    }
    if (!doGarimpo && existsSync(clientesNova) && readdirSync(clientesNova).length) {
      avisoMarca += `${avisoMarca ? "\n" : ""}aviso: ${clientesNova} já existe e não é do garimpo; ele não vai usar essa pasta (renomeie, se for usar o garimpo aqui).`;
    }
    if (Object.keys(g).length) n.garimpo = g;
    else delete n.garimpo;
    return n;
  });
  console.log(`pasta de trabalho guardada: ${pasta}`);
  console.log(`(em ${CONFIG})`);
  for (const f of feitos) {
    console.log(f.tipo === "renomeada" ? `movida: ${f.de} -> ${f.para}` : `copiada e conferida: ${f.de} -> ${f.para} (a original ficou como ${f.guardada}; pode apagar depois de conferir)`);
  }
  if (dados.length && deixar) console.log(`aviso: os dados continuam em ${antiga} e não são mais lidos:\n${descrever(antiga, dados)}`);
  if (adotou) console.log(`dados do garimpo: ${clientesNova}`);
  if (avisoMarca) console.log(avisoMarca);
}

try {
  const a = process.argv.slice(2);
  const i = a.indexOf("--definir");
  if (i >= 0) {
    if (!a[i + 1] || a[i + 1].startsWith("--")) throw new Error('falta a pasta: --definir "<pasta>"');
    definir(a[i + 1], { mesmoAssim: a.includes("--mesmo-assim"), mover: a.includes("--mover"), deixar: a.includes("--deixar") });
  } else if (a.includes("-h") || a.includes("--help")) {
    console.log('Uso: node pasta_trabalho.mjs [--json] | --definir "<pasta>" [--mover | --deixar] [--mesmo-assim]');
  } else {
    mostrar(a.includes("--json"));
  }
} catch (e) {
  console.error(`erro: ${e.message}`);
  process.exitCode = 1;
}
