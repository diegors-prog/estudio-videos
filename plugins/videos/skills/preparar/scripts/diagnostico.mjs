#!/usr/bin/env node
// Diagnóstico do computador para produzir os vídeos do plugin.
//
//   node diagnostico.mjs [--pasta <pasta de trabalho>] [--json]
//
// Confere sistema, memória, disco, Node e npx, FFmpeg e FFprobe, Git Bash e política do PowerShell (Windows),
// skills da HyperFrames (e se a versão delas casa com a CLI travada no hf.mjs), Codex, login da HyperFrames/HeyGen,
// pasta de trabalho, pasta da video-de-texto e versão do Claude Code. Só lê: não instala nada, não abre arquivo de
// credencial (só confere se existe) e do Codex usa apenas o código de saída do 'login status'.
// Fica sem depender das outras skills: roda mesmo com o plugin incompleto (e diz o que falta).
//
// Saída: linhas OK / FALTA / AVISO / INFO. Com --json, um objeto só.
// Código de saída: 0 = o essencial está pronto; 1 = falta algo essencial (linhas FALTA).
// Só biblioteca padrão do Node. Funciona em Windows e macOS (e Linux, sem garantia).
import { existsSync, readFileSync, readdirSync, statSync, statfsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { homedir, platform, release, arch, totalmem, freemem, cpus, version as osVersion } from "node:os";
import { delimiter, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const WIN = platform() === "win32";
const MAC = platform() === "darwin";
const HOME = homedir();
const SKILL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SKILLS_DIR = resolve(SKILL_DIR, "..");
const CONFIG = join(HOME, ".estudio-videos.json");
const PASTA_PADRAO = join(HOME, "estudio-videos");
const NODE_MIN = [22, 19, 0];
const DISCO_MIN_GB = 5;
const RAM_REC_GB = 8;
const SKILLS_HF = ["hyperframes", "hyperframes-cli", "media-use"];
// lock das skills avulsas instaladas pelo 'npx skills add' (traz o "ref" de onde cada uma veio)
const SKILL_LOCK = join(HOME, ".agents", ".skill-lock.json");

// versão da CLI travada no hf.mjs (a mesma conta que ele faz: HF_VERSAO no ambiente ganha)
function versaoCli() {
  if (process.env.HF_VERSAO) return process.env.HF_VERSAO;
  try {
    const t = readFileSync(join(SKILLS_DIR, "antes-e-depois", "scripts", "hf.mjs"), "utf8");
    const m = /VERSAO\s*=\s*process\.env\.HF_VERSAO\s*\|\|\s*"([^"]+)"/.exec(t);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

// comando que instala as skills da HyperFrames na revisão da CLI travada (sem versão conhecida, a do ramo principal)
function comandoSkills(v) {
  const fonte = v ? `https://github.com/heygen-com/hyperframes/tree/v${v}` : "heygen-com/hyperframes";
  return `npx -y skills add ${fonte} -g -a claude-code --skill hyperframes hyperframes-cli hyperframes-registry media-use --copy -y`;
}

// JSON tolerando o BOM que o PowerShell 5.1 grava
function lerJson(arq) {
  return JSON.parse(readFileSync(arq, "utf8").replace(/^\uFEFF/, ""));
}

// ---------- utilidades ----------

function args() {
  const a = process.argv.slice(2);
  const o = { json: false, pasta: null };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === "--json") o.json = true;
    else if (a[i] === "--pasta" && a[i + 1]) o.pasta = a[++i];
    else if (a[i] === "-h" || a[i] === "--help") o.ajuda = true;
  }
  return o;
}

const expandir = (p) => resolve(String(p).replace(/^~(?=$|[\\/])/, HOME));
const gb = (bytes) => Math.round((bytes / 1024 ** 3) * 10) / 10;

function versaoNum(txt) {
  const m = String(txt || "").match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3] || 0)] : null;
}
function versaoMaiorIgual(v, min) {
  for (let i = 0; i < 3; i++) {
    if (v[i] > min[i]) return true;
    if (v[i] < min[i]) return false;
  }
  return true;
}

// procura um programa no PATH (no Windows, com as extensões de PATHEXT); devolve o caminho ou null
function acharNoPath(nome) {
  const dirs = (process.env.PATH || process.env.Path || "").split(delimiter).filter(Boolean);
  const exts = WIN ? (process.env.PATHEXT || ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean) : [""];
  for (const d of dirs) {
    for (const e of exts) {
      const c = join(d.replace(/^"|"$/g, ""), nome + e.toLowerCase());
      try {
        if (existsSync(c) && statSync(c).isFile()) return c;
      } catch {
        /* sem acesso: segue */
      }
    }
  }
  return null;
}

function citarWin(s) {
  return /[\s&()^%!,;=]/.test(s) ? `"${s}"` : s;
}

// roda um programa sem mostrar nada; devolve { ok, codigo, saida } (saida = stdout+stderr, só para extrair versão)
function rodar(caminho, argumentos, { timeout = 20000 } = {}) {
  const precisaShell = WIN && /\.(cmd|bat)$/i.test(caminho);
  const opcoes = { encoding: "utf8", timeout, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 8 * 1024 * 1024 };
  let r;
  try {
    r = precisaShell
      ? spawnSync([citarWin(caminho), ...argumentos].join(" "), { ...opcoes, shell: true })
      : spawnSync(caminho, argumentos, opcoes);
  } catch (e) {
    return { ok: false, codigo: null, saida: "", erro: e.message };
  }
  if (r.error) return { ok: false, codigo: null, saida: "", erro: r.error.code === "ETIMEDOUT" ? "demorou demais" : r.error.message };
  return { ok: r.status === 0, codigo: r.status, saida: `${r.stdout || ""}\n${r.stderr || ""}` };
}

function primeiraLinha(s) {
  return String(s || "").split(/\r?\n/).map((l) => l.trim()).find(Boolean) || "";
}

// ---------- itens ----------

const itens = [];
function item(id, nome, status, detalhe, extra = {}) {
  itens.push({ id, nome, status, detalhe, ...extra });
}

function sistema() {
  let nomeSo = osVersion ? osVersion() : platform();
  if (MAC) {
    const r = rodar("sw_vers", ["-productVersion"]);
    nomeSo = `macOS ${r.ok ? primeiraLinha(r.saida) : release()}`;
  }
  const info = { plataforma: platform(), nome: nomeSo, versao: release(), arquitetura: arch(), cpus: cpus().length };
  item("sistema", "Sistema", "INFO", `${nomeSo} (${release()}), ${arch()}, ${info.cpus} núcleos`, { valor: info });
  return info;
}

function memoria() {
  const total = gb(totalmem());
  const livre = gb(freemem());
  const st = total < RAM_REC_GB - 0.5 ? "AVISO" : "OK";
  const dica = st === "AVISO" ? ` Menos de ${RAM_REC_GB} GB: renderize em rascunho, feche outros programas e use render_leve no projeto.` : "";
  item("ram", "Memória (RAM)", st, `${total} GB no total, ${livre} GB livres agora.${dica}`, { valor: { totalGB: total, livreGB: livre } });
}

function lerConfig() {
  if (!existsSync(CONFIG)) return { existe: false, dados: {} };
  try {
    const j = lerJson(CONFIG);
    return { existe: true, dados: j && typeof j === "object" ? j : {} };
  } catch {
    return { existe: true, dados: {}, invalido: true };
  }
}

function pastaSincronizada(p) {
  const n = p.toLowerCase();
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

// a pasta está dentro do próprio repositório do plugin? (não misturar projetos com o plugin)
function dentroDoPlugin(p) {
  let d = resolve(p);
  for (let i = 0; i < 12; i++) {
    if (existsSync(join(d, ".claude-plugin", "marketplace.json")) || existsSync(join(d, ".claude-plugin", "plugin.json"))) return true;
    const pai = dirname(d);
    if (pai === d) break;
    d = pai;
  }
  return false;
}

function pastaTrabalho(pastaArg) {
  const cfg = lerConfig();
  let pasta, origem;
  if (pastaArg) {
    pasta = expandir(pastaArg);
    origem = "informada com --pasta";
  } else if (typeof cfg.dados.pastaTrabalho === "string" && cfg.dados.pastaTrabalho.trim()) {
    pasta = expandir(cfg.dados.pastaTrabalho);
    origem = `guardada em ${CONFIG}`;
  } else {
    pasta = null;
    origem = "ainda não escolhida";
  }
  const nuvem = pasta ? pastaSincronizada(pasta) : null;
  const plugin = pasta ? dentroDoPlugin(pasta) : false;
  const existe = pasta ? existsSync(pasta) : false;
  let st = "OK";
  let det;
  if (!pasta) {
    st = "AVISO";
    det = `ainda não escolhida. Sugestão: ${PASTA_PADRAO} (guardar com pasta_trabalho.mjs --definir).`;
  } else {
    det = `${pasta} (${origem}${existe ? "" : "; ainda não existe"})`;
    if (nuvem) {
      st = "AVISO";
      det += `. Está dentro de ${nuvem}: a sincronização trava arquivos no render e enche a nuvem. Escolha uma pasta fora dela, ex.: ${PASTA_PADRAO}`;
    } else if (plugin) {
      st = "AVISO";
      det += ". Está dentro da pasta do plugin: escolha outra, separada, para os projetos.";
    }
  }
  if (cfg.invalido) det += ` (${CONFIG} não é um JSON válido)`;
  item("pasta", "Pasta de trabalho", st, det, { valor: { pasta, origem, existe, nuvem, dentroDoPlugin: plugin, config: CONFIG } });

  // a video-de-texto pode guardar uma pasta própria, que vale mais que a de trabalho para os vídeos de texto
  const vt = cfg.dados.video_de_texto;
  if (vt && typeof vt === "object" && typeof vt.pasta === "string" && vt.pasta.trim()) {
    const pv = expandir(vt.pasta);
    const nv = pastaSincronizada(pv);
    const dentro = dentroDoPlugin(pv);
    let dv = `${pv} (guardada pela skill video-de-texto; vale para os vídeos de texto)`;
    if (nv) dv += `. Está dentro de ${nv}: a sincronização trava arquivos no render. Guarde outra com: node video-de-texto/scripts/pasta.mjs --definir "<pasta>"`;
    else if (dentro) dv += ". Está dentro da pasta do plugin: guarde outra, separada.";
    item("pasta_video_texto", "Pasta da video-de-texto", nv || dentro ? "AVISO" : "OK", dv, { valor: { pasta: pv, nuvem: nv, dentroDoPlugin: dentro } });
  }
  return pasta;
}

function disco(pasta) {
  // mede na pasta (ou na primeira pasta acima dela que existe), senão na home
  let d = pasta ? resolve(pasta) : HOME;
  while (!existsSync(d)) {
    const pai = dirname(d);
    if (pai === d) {
      d = HOME;
      break;
    }
    d = pai;
  }
  try {
    const s = statfsSync(d);
    const livre = gb(Number(s.bavail) * Number(s.bsize));
    const st = livre < DISCO_MIN_GB ? "FALTA" : livre < DISCO_MIN_GB * 2 ? "AVISO" : "OK";
    const dica =
      st === "FALTA"
        ? ` Precisa de pelo menos ${DISCO_MIN_GB} GB (Chrome do render ~0,6 GB, mais uns 0,3 a 0,5 GB por projeto). Libere espaço ou escolha outro disco.`
        : st === "AVISO"
          ? " Dá para começar, mas cada projeto ocupa de 0,3 a 0,5 GB."
          : "";
    item("disco", "Disco livre", st, `${livre} GB livres em ${d}.${dica}`, { valor: { livreGB: livre, medidoEm: d }, essencial: true });
  } catch (e) {
    item("disco", "Disco livre", "AVISO", `não consegui medir em ${d}: ${e.message}`, { valor: null });
  }
}

function node() {
  const v = versaoNum(process.versions.node);
  const ok = v && versaoMaiorIgual(v, NODE_MIN);
  const noPath = acharNoPath("node");
  let det = `v${process.versions.node} (${process.execPath})`;
  if (!ok) det += `. Precisa do ${NODE_MIN.join(".")} ou mais novo (instale o Node LTS).`;
  item("node", "Node.js", ok ? "OK" : "FALTA", det, { valor: { versao: process.versions.node, caminho: process.execPath, noPath }, essencial: true });

  const npx = acharNoPath("npx");
  if (!npx) {
    item("npx", "npx", "FALTA", "não achei o npx no PATH. Ele vem com o Node: reinstale o Node LTS e feche e abra o Claude Code.", { essencial: true });
    return;
  }
  const r = rodar(npx, ["--version"]);
  item("npx", "npx", r.ok ? "OK" : "FALTA", r.ok ? `${primeiraLinha(r.saida)} (${npx})` : `achei ${npx}, mas não rodou (${r.erro || "código " + r.codigo}).`, {
    valor: { caminho: npx, versao: r.ok ? primeiraLinha(r.saida) : null },
    essencial: true,
  });
}

// lugares comuns onde o FFmpeg fica quando não está no PATH (só para sugerir)
function ffmpegForaDoPath(nome) {
  const achados = [];
  if (WIN) {
    const la = process.env.LOCALAPPDATA;
    if (la) {
      const links = join(la, "Microsoft", "WinGet", "Links", `${nome}.exe`);
      if (existsSync(links)) achados.push(links);
      const pk = join(la, "Microsoft", "WinGet", "Packages");
      try {
        for (const p of readdirSync(pk).filter((x) => /ffmpeg/i.test(x))) {
          const base = join(pk, p);
          for (const s of readdirSync(base)) {
            const c = join(base, s, "bin", `${nome}.exe`);
            if (existsSync(c)) achados.push(c);
          }
        }
      } catch {
        /* sem winget */
      }
    }
    for (const c of [join("C:\\", "ffmpeg", "bin", `${nome}.exe`), join(process.env.ProgramFiles || "C:\\Program Files", "ffmpeg", "bin", `${nome}.exe`)]) {
      if (existsSync(c)) achados.push(c);
    }
  } else {
    for (const c of [`/opt/homebrew/bin/${nome}`, `/usr/local/bin/${nome}`, `/opt/local/bin/${nome}`]) if (existsSync(c)) achados.push(c);
  }
  return [...new Set(achados)];
}

function ffmpeg(nome, variavel) {
  const rotulo = nome === "ffmpeg" ? "FFmpeg" : "FFprobe";
  const env = process.env[variavel];
  let caminho = null;
  let origem = null;
  if (env) {
    if (existsSync(env)) {
      caminho = env;
      origem = `variável ${variavel}`;
    } else {
      item(nome, rotulo, "FALTA", `a variável ${variavel} aponta para ${env}, que não existe. Corrija o caminho (até o ${nome}${WIN ? ".exe" : ""}).`, { essencial: true });
      return;
    }
  } else {
    caminho = acharNoPath(nome);
    origem = "PATH";
  }
  if (!caminho) {
    const sug = ffmpegForaDoPath(nome);
    const dica = sug.length
      ? ` Ele está instalado em ${sug[0]}, mas fora do PATH: feche e abra o Claude Code; se continuar, defina ${variavel} com esse caminho.`
      : WIN
        ? " Instale com: winget install Gyan.FFmpeg (depois feche e abra o Claude Code)."
        : " Instale com: brew install ffmpeg (ou um FFmpeg estático) e abra o Claude Code de novo.";
    item(nome, rotulo, "FALTA", `não achei.${dica}`, { valor: { sugestoes: sug }, essencial: true });
    return;
  }
  const r = rodar(caminho, ["-version"]);
  if (!r.ok) {
    item(nome, rotulo, "FALTA", `achei ${caminho} (${origem}), mas não rodou (${r.erro || "código " + r.codigo}). No Windows 11, o Smart App Control pode bloquear; reinstale pelo winget.`, { essencial: true });
    return;
  }
  const v = (primeiraLinha(r.saida).match(/version\s+(\S+)/i) || [])[1] || "?";
  item(nome, rotulo, "OK", `${v} (${origem}: ${caminho})`, { valor: { versao: v, caminho, origem }, essencial: true });
}

// PowerShell com execução de scripts bloqueada (padrão de Windows novo): npx, npm e codex do Node são atalhos .ps1
// e não rodam nele; npx.cmd, npm.cmd e codex.cmd rodam, e no Git Bash nada disso acontece
function politicaPowerShell() {
  if (!WIN) return;
  const r = rodar("powershell", ["-NoProfile", "-NonInteractive", "-Command", "Get-ExecutionPolicy"], { timeout: 20000 });
  if (!r.ok) return;
  const pol = primeiraLinha(r.saida);
  const bloqueia = /^(Restricted|AllSigned|Undefined)$/i.test(pol);
  item(
    "powershell",
    "PowerShell (scripts)",
    bloqueia ? "AVISO" : "OK",
    bloqueia
      ? `a política é ${pol}: no PowerShell, npx, npm e codex não rodam. Rode esses comandos pelo Git Bash, ou no PowerShell como npx.cmd, npm.cmd e codex.cmd. Com a aprovação da pessoa: Set-ExecutionPolicy -Scope CurrentUser RemoteSigned.`
      : `política ${pol}`,
    { valor: { politica: pol, bloqueia } },
  );
}

function gitBash() {
  if (!WIN) return;
  const cands = [];
  if (process.env.CLAUDE_CODE_GIT_BASH_PATH) cands.push(process.env.CLAUDE_CODE_GIT_BASH_PATH);
  const git = acharNoPath("git");
  if (git) {
    // ...\Git\cmd\git.exe ou ...\Git\bin\git.exe ou ...\Git\mingw64\bin\git.exe
    let d = dirname(git);
    for (let i = 0; i < 3; i++) {
      cands.push(join(d, "bin", "bash.exe"));
      d = dirname(d);
    }
  }
  const pf = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Programs")].filter(Boolean);
  for (const p of pf) cands.push(join(p, "Git", "bin", "bash.exe"));
  const bash = cands.find((c) => existsSync(c));
  if (bash) item("gitbash", "Git Bash", "OK", bash, { valor: { caminho: bash, git }, essencial: true });
  else
    item("gitbash", "Git Bash", "FALTA", "não achei o Git for Windows. Sem ele o Claude Code fica só com o PowerShell, que bloqueia o npx. Instale: winget install Git.Git (depois feche e abra o Claude Code).", {
      valor: { git },
      essencial: true,
    });
}

function claudeDir() {
  return process.env.CLAUDE_CONFIG_DIR ? expandir(process.env.CLAUDE_CONFIG_DIR) : join(HOME, ".claude");
}

function subpastas(d) {
  try {
    return readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(d, e.name));
  } catch {
    return [];
  }
}

// onde está a skill: avulsa (~/.claude/skills ou ~/.agents/skills) ou dentro de um plugin (cache)
function acharSkill(nome) {
  const env = process.env[`SKILL_${nome.replace(/-/g, "_").toUpperCase()}_DIR`];
  const avulsas = [];
  if (env) avulsas.push(env);
  avulsas.push(join(claudeDir(), "skills", nome), join(HOME, ".agents", "skills", nome));
  const a = avulsas.find((c) => existsSync(join(c, "SKILL.md")));
  if (a) return { tipo: "avulsa", caminho: a };
  const cache = join(claudeDir(), "plugins", "cache");
  for (const m of subpastas(cache)) for (const pl of subpastas(m)) for (const v of subpastas(pl)) {
    const c = join(v, "skills", nome);
    if (existsSync(join(c, "SKILL.md"))) return { tipo: "plugin", caminho: c };
  }
  return null;
}

function skillsHyperFrames() {
  const res = {};
  const faltam = [];
  const comoPlugin = [];
  for (const n of SKILLS_HF) {
    const r = acharSkill(n);
    res[n] = r;
    if (!r) faltam.push(n);
    else if (r.tipo === "plugin") comoPlugin.push(n);
  }
  const versao = versaoCli();
  const cmd = comandoSkills(versao);
  // de que revisão vieram (o lock do 'npx skills add' guarda o "ref"); só dá para saber na instalação avulsa
  let ref;
  try {
    const lock = existsSync(SKILL_LOCK) ? lerJson(SKILL_LOCK) : null;
    const s = lock && lock.skills && lock.skills.hyperframes;
    if (s) ref = s.ref || "";
  } catch {
    ref = undefined;
  }
  const esperado = versao ? `v${versao}` : null;
  if (faltam.length) {
    item("skills_hf", "Skills da HyperFrames", "FALTA", `faltam: ${faltam.join(", ")}. Instale como skills avulsas: ${cmd} (depois feche e abra o Claude Code).`, {
      valor: res,
      essencial: true,
      comando: cmd,
    });
  } else if (comoPlugin.length) {
    item("skills_hf", "Skills da HyperFrames", "AVISO", `instaladas como plugin (${comoPlugin.join(", ")}). Funciona para ler, mas o recomendado é a instalação avulsa: ${cmd}`, {
      valor: res,
      essencial: true,
      comando: cmd,
    });
  } else if (esperado && ref !== undefined && ref !== esperado) {
    item("skills_hf", "Skills da HyperFrames", "AVISO", `instaladas, mas de outra revisão (${ref || "ramo principal, sem versão"}); o plugin usa a CLI ${versao}, e as skills podem citar comandos que ela não tem. Instale de novo: ${cmd}`, {
      valor: { ...res, ref, esperado },
      essencial: true,
      comando: cmd,
    });
  } else {
    item("skills_hf", "Skills da HyperFrames", "OK", SKILLS_HF.map((n) => `${n} (${res[n].caminho})`).join("; ") + (ref ? ` (revisão ${ref})` : ""), { valor: { ...res, ref }, essencial: true });
  }
}

function pluginIntegro() {
  // As 9 skills e os módulos que umas importam das outras (pela pasta irmã): faltando um, o erro do Node em inglês
  // apareceria antes de qualquer mensagem do plugin.
  const lib = (n) => join("scripts", "lib", n);
  const esperado = {
    "antes-e-depois": ["SKILL.md", join("scripts", "hf.mjs"), join("scripts", "build.mjs"), join("scripts", "novo_projeto.mjs"),
      lib("config.mjs"), lib("projeto.mjs"), lib("cli.mjs"), lib("som.mjs")],
    "gerar-imagem": ["SKILL.md", join("scripts", "gerar.mjs")],
    "video-de-texto": ["SKILL.md", join("scripts", "pasta.mjs"), join("scripts", "efeitos.mjs"), join("scripts", "master.mjs")],
    roteiro: ["SKILL.md", join("references", "metodo.md")],
    espiao: ["SKILL.md", join("scripts", "lib.mjs"), join("scripts", "dissecar.mjs"), join("scripts", "buscar.mjs"), join("scripts", "biblioteca.mjs")],
    maestro: ["SKILL.md"],
    "assistir-video": ["SKILL.md", join("scripts", "assistir.mjs")],
    garimpo: ["SKILL.md", join("scripts", "garimpo.mjs")],
    preparar: ["SKILL.md", join("scripts", "diagnostico.mjs"), join("scripts", "pasta_trabalho.mjs")],
  };
  const faltam = [];
  for (const [s, arqs] of Object.entries(esperado)) for (const a of arqs) if (!existsSync(join(SKILLS_DIR, s, a))) faltam.push(`${s}/${a.replace(/\\/g, "/")}`);
  item(
    "plugin",
    "Arquivos do plugin",
    faltam.length ? "FALTA" : "OK",
    faltam.length ? `faltam: ${faltam.join(", ")}. Reinstale ou atualize o plugin.` : `completo (${SKILLS_DIR})`,
    { valor: { pasta: SKILLS_DIR, faltam }, essencial: true },
  );
}

function chromeRender() {
  const d = join(HOME, ".cache", "hyperframes", "chrome");
  const tem = subpastas(d).length > 0;
  item("chrome", "Chrome do render", tem ? "OK" : "AVISO", tem ? `baixado (${d})` : "ainda não baixado. O passo 'browser ensure' baixa (~0,6 GB, uma vez).", { valor: { pasta: d, baixado: tem } });
}

function codex() {
  const c = acharNoPath("codex");
  if (!c) {
    item("codex", "Codex (imagem)", "AVISO", "não instalado. Opcional: sem ele as imagens são geradas à mão (modo manual).", { valor: { instalado: false, logado: false } });
    return;
  }
  const v = rodar(c, ["--version"]);
  const versao = v.ok ? primeiraLinha(v.saida).replace(/^codex(-cli)?\s*/i, "") : null;
  // só o código de saída; a saída do comando não é lida nem mostrada
  const l = rodar(c, ["login", "status"], { timeout: 20000 });
  const logado = l.codigo === 0;
  item(
    "codex",
    "Codex (imagem)",
    logado ? "OK" : "AVISO",
    logado ? `instalado${versao ? " (" + versao + ")" : ""} e logado` : `instalado${versao ? " (" + versao + ")" : ""}, mas sem login. Para usar: codex login (com a conta ChatGPT da própria pessoa). Sem isso, modo manual.`,
    { valor: { instalado: true, versao, logado, caminho: c } },
  );
}

function loginHyperFrames() {
  const arq = join(HOME, ".hyperframes", "credentials");
  const tem = existsSync(arq);
  item("heygen", "Login HyperFrames/HeyGen (trilha)", tem ? "OK" : "INFO", tem ? "há login salvo" : "sem login. Opcional: a trilha pode vir da Pixabay Music, baixada à mão.", {
    valor: { logado: tem },
  });
}

function claudeCode() {
  const c = acharNoPath("claude");
  if (!c) {
    item("claude", "Claude Code", "AVISO", "não achei o comando 'claude' no PATH (se você está no app, tudo bem).", { valor: null });
    return;
  }
  const r = rodar(c, ["--version"]);
  const v = r.ok ? primeiraLinha(r.saida) : null;
  item("claude", "Claude Code", v ? "OK" : "AVISO", v ? `${v} (${c})` : `achei ${c}, mas 'claude --version' não respondeu.`, { valor: { versao: v, caminho: c } });
}

// ---------- principal ----------

function main() {
  const o = args();
  if (o.ajuda) {
    console.log("Uso: node diagnostico.mjs [--pasta <pasta de trabalho>] [--json]");
    return 0;
  }
  const info = sistema();
  memoria();
  const pasta = pastaTrabalho(o.pasta);
  disco(pasta);
  node();
  ffmpeg("ffmpeg", "HYPERFRAMES_FFMPEG_PATH");
  ffmpeg("ffprobe", "HYPERFRAMES_FFPROBE_PATH");
  gitBash();
  politicaPowerShell();
  skillsHyperFrames();
  pluginIntegro();
  chromeRender();
  codex();
  loginHyperFrames();
  claudeCode();

  const faltas = itens.filter((i) => i.status === "FALTA");
  const pronto = faltas.length === 0;
  if (o.json) {
    const obj = {
      pronto,
      faltam: faltas.map((i) => i.id),
      sistema: info,
      claudeConfigDir: claudeDir(),
      itens: Object.fromEntries(itens.map(({ id, ...r }) => [id, r])),
    };
    console.log(JSON.stringify(obj, null, 2));
  } else {
    const larg = Math.max(...itens.map((i) => i.nome.length));
    for (const i of itens) console.log(`${i.status.padEnd(5)}  ${i.nome.padEnd(larg)}  ${i.detalhe}`);
    console.log("");
    console.log(pronto ? "Resumo: o essencial está pronto." : `Resumo: falta ${faltas.map((i) => i.nome).join(", ")}.`);
  }
  return pronto ? 0 : 1;
}

try {
  process.exitCode = main();
} catch (e) {
  console.error(`erro no diagnóstico: ${e.message}`);
  process.exitCode = 2;
}
