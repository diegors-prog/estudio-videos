// Configuração do usuário em ~/.estudio-videos.json, comum às skills do plugin:
//   { "pastaTrabalho": "<pasta>", "video_de_texto": { "pasta": "<pasta>" } }
// pastaTrabalho é guardada pela skill preparar (pasta_trabalho.mjs); video_de_texto.pasta pela video-de-texto
// (pasta.mjs). Aqui ficam as regras que as duas usam: ler e gravar sem estragar o arquivo, recusar pasta na nuvem
// ou dentro do plugin, e a pasta dos ramos criados pela pessoa (<pasta de trabalho>/ramos/).
// Só biblioteca padrão do Node (>= 22.19). Funciona em Windows e macOS.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { lerJson } from "./projeto.mjs";

export const CONFIG = join(homedir(), ".estudio-videos.json");
export const PASTA_PADRAO = join(homedir(), "estudio-videos");

export const expandir = (p) => resolve(String(p).replace(/^~(?=$|[\\/])/, homedir()));

// { existe, dados, invalido }: nunca lança; quem for gravar usa gravarConfig, que recusa arquivo inválido
export function lerConfig() {
  if (!existsSync(CONFIG)) return { existe: false, dados: {} };
  try {
    const j = lerJson(CONFIG);
    return j && typeof j === "object" && !Array.isArray(j) ? { existe: true, dados: j } : { existe: true, dados: {}, invalido: true };
  } catch {
    return { existe: true, dados: {}, invalido: true };
  }
}

// muda o arquivo sem perder os outros campos; recusa sobrescrever um arquivo que não dá para ler
export function gravarConfig(mudar) {
  const c = lerConfig();
  if (c.invalido) {
    throw new Error(`${CONFIG} não é um JSON válido, e gravar por cima apagaria o que está nele. Corrija o arquivo e rode de novo (ele guarda a pasta de trabalho e a marca dos dados do garimpo: apagar faz o garimpo pedir que você aponte os dados de novo).`);
  }
  const dados = mudar({ ...c.dados }) || c.dados;
  const tmp = `${CONFIG}.tmp-${process.pid}`;
  writeFileSync(tmp, JSON.stringify(dados, null, 2) + "\n");
  renameSync(tmp, CONFIG);
  return dados;
}

// pasta sincronizada com a nuvem? devolve o nome do serviço ou null
export function nuvem(p) {
  const n = resolve(p).toLowerCase();
  const raizes = [process.env.OneDrive, process.env.OneDriveConsumer, process.env.OneDriveCommercial]
    .filter(Boolean)
    .map((r) => resolve(r).toLowerCase());
  if (raizes.some((r) => n === r || n.startsWith(r + sep))) return "OneDrive";
  if (/[\\/]onedrive[^\\/]*([\\/]|$)/i.test(p)) return "OneDrive";
  if (/[\\/]library[\\/]cloudstorage[\\/]onedrive/i.test(p)) return "OneDrive";
  if (/[\\/]library[\\/]mobile documents[\\/]/i.test(p)) return "iCloud";
  if (/[\\/]library[\\/]cloudstorage[\\/]/i.test(p)) return "uma pasta de nuvem";
  if (/[\\/](dropbox|google drive|googledrive|meu drive|my drive)([\\/]|$)/i.test(p)) return "uma pasta de nuvem";
  return null;
}

// a pasta está dentro do plugin (instalado ou o repositório)? Projetos não se misturam com o plugin
export function dentroDoPlugin(p) {
  let d = resolve(p);
  for (let i = 0; i < 12; i++) {
    if (existsSync(join(d, ".claude-plugin", "marketplace.json")) || existsSync(join(d, ".claude-plugin", "plugin.json"))) return true;
    const pai = dirname(d);
    if (pai === d) break;
    d = pai;
  }
  return false;
}

// regra única para guardar uma pasta de projetos: fora da nuvem e fora do plugin, a não ser com --mesmo-assim
export function conferirPastaNova(pasta, mesmoAssim) {
  if (mesmoAssim) return;
  const n = nuvem(pasta);
  if (n) {
    throw new Error(`${pasta} está dentro de ${n}. A sincronização trava arquivos no render e enche a nuvem com vídeos. Escolha uma pasta fora dela (ex.: ${PASTA_PADRAO}) ou repita com --mesmo-assim.`);
  }
  if (dentroDoPlugin(pasta)) {
    throw new Error(`${pasta} fica dentro da pasta do plugin, que é trocada a cada atualização. Escolha uma pasta separada para os projetos (ex.: ${PASTA_PADRAO}) ou repita com --mesmo-assim.`);
  }
}

// pasta de trabalho guardada pela skill preparar, ou null
export function pastaTrabalho() {
  const v = lerConfig().dados.pastaTrabalho;
  return typeof v === "string" && v.trim() ? expandir(v) : null;
}

export const mesmaPasta = (a, b) => {
  const x = resolve(a), y = resolve(b);
  return process.platform === "win32" ? x.toLowerCase() === y.toLowerCase() : x === y;
};

export const avisoPastaSumiu = (p) =>
  `a pasta de trabalho guardada não existe mais: ${p} (movida, apagada ou num disco desconectado). Nada foi criado no lugar dela, para nenhuma skill recomeçar do zero ali. Se ela mudou de lugar, aponte o novo com a skill preparar (pasta_trabalho.mjs --definir "<pasta nova>").`;

// Pasta de trabalho guardada, exigindo que exista: recriar uma pasta movida à mão faria as skills (e o garimpo, que
// guarda quem pediu para não ser contatado) recomeçarem do zero no lugar antigo. null se nada foi guardado ainda.
export function exigirPastaTrabalho() {
  const p = pastaTrabalho();
  if (p && !existsSync(p)) throw new Error(avisoPastaSumiu(p));
  return p;
}

// Para quem recebe um caminho pronto (ex.: novo_projeto <pasta>): recusa criar algo dentro da pasta guardada que sumiu.
export function conferirDestino(destino) {
  const p = pastaTrabalho();
  if (!p || existsSync(p)) return;
  const rel = relative(p, resolve(destino));
  if (rel === "" || (!rel.startsWith("..") && !isAbsolute(rel))) throw new Error(avisoPastaSumiu(p));
}

// Identidade dos dados do garimpo: <clientes>/garimpo-id.txt guarda um id aleatório, repetido na marca garimpo.id do
// ~/.estudio-videos.json. Pasta vazia, recriada ou de outra pessoa não tem o mesmo id: o garimpo recusa em vez de
// recomeçar do zero (o que esqueceria quem pediu para não ser contatado).
export const SENTINELA_GARIMPO = "garimpo-id.txt";
// config.json sozinho não conta: não guarda quem saiu nem o gasto, e a pessoa pode criá-lo à mão
const ARQS_GARIMPO = ["contatos.json", "gastos.json"];
export function lerSentinela(pasta) {
  try {
    const id = readFileSync(join(pasta, SENTINELA_GARIMPO), "utf8").trim();
    return /^[a-f0-9]{8,64}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
export const temDadosDoGarimpo = (pasta) => ARQS_GARIMPO.some((n) => existsSync(join(pasta, n)));
// grava a sentinela se faltar (dados que já são do garimpo) e devolve o id
export function garantirSentinela(pasta) {
  const id = lerSentinela(pasta);
  if (id) return id;
  const novo = randomBytes(8).toString("hex");
  try {
    writeFileSync(join(pasta, SENTINELA_GARIMPO), `${novo}\n`, { flag: "wx" });
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
    const outro = lerSentinela(pasta); // outro comando criou no mesmo instante
    if (outro) return outro;
    throw e;
  }
  return novo;
}
export function marcaGarimpo() {
  const g = lerConfig().dados.garimpo;
  if (!g || typeof g !== "object" || typeof g.pasta !== "string" || !g.pasta.trim()) return null;
  return { pasta: expandir(g.pasta), id: typeof g.id === "string" ? g.id : null };
}

// Dados da pessoa que vivem na pasta de trabalho: se ela mudar sem levá-los, as skills deixam de ler (e o garimpo
// esqueceria quem pediu para sair). O pasta_trabalho --definir confere isto antes de trocar.
export const PASTAS_DE_DADOS = Object.freeze({
  clientes: "garimpo: quem já foi abordado, quem pediu para não ser contatado e o gasto do mês",
  conteudo: "conteúdo: negócio, radares, moldes, posts e roteiros",
  ramos: "ramos e pacotes visuais criados por você",
});
export function dadosNaPasta(pasta) {
  return Object.keys(PASTAS_DE_DADOS).filter((n) => {
    const dir = join(pasta, n);
    // clientes/ só conta se for do garimpo: uma pasta "clientes" de documentos da pessoa não é dado do plugin
    if (n === "clientes") return !!lerSentinela(dir) || temDadosDoGarimpo(dir);
    try {
      return readdirSync(dir).length > 0;
    } catch {
      return false;
    }
  });
}

// ramos e pacotes visuais criados pela pessoa: <pasta de trabalho>/ramos/ (fora do plugin, sobrevive às atualizações)
export function pastaRamos() {
  return join(pastaTrabalho() || PASTA_PADRAO, "ramos");
}

// arquivos de uma extensão na pasta de ramos da pessoa (nomes sem a extensão)
export function ramosDaPessoa(ext) {
  try {
    return readdirSync(pastaRamos()).filter((f) => f.toLowerCase().endsWith(ext)).map((f) => f.slice(0, -ext.length)).sort();
  } catch {
    return [];
  }
}
