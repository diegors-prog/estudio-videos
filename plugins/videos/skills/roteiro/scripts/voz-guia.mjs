#!/usr/bin/env node
// Voz-guia: lê a fala com a voz do próprio computador, para ouvir o ritmo antes de gravar (onde a frase emperra, onde
// falta pausa). Não vai para o vídeo: é só ensaio. Windows: as vozes do sistema (System.Speech, pelo PowerShell);
// Mac: o "say"; Linux: o espeak-ng, se estiver instalado. Nada é baixado nem enviado para fora.
//   node voz-guia.mjs <arquivo> [--frases 1-2] [--saida <guia.wav>] [--voz "<nome>"] [--velocidade -2..2] [--vozes]
//     <arquivo>     .txt ou .md (uma fala por linha) ou roteiro.json / frases.json, como o cara-de-ia.mjs
//     --frases      só essas frases, na ordem do arquivo (o gancho sozinho: --frases 1-2)
//     --saida       padrão: <arquivo>-guia.wav (no Mac, .aiff)
//     --voz         nome de uma voz instalada (--vozes lista); padrão: a primeira em português, se houver
//     --velocidade  de -2 (mais devagar) a 2 (mais rápido); padrão 0
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { numerosFalados } from "./lib/narracao.mjs";
import { lerFala } from "./lib/sinais.mjs";

const args = process.argv.slice(2);
const valor = (k) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : null;
};
const SO = process.platform;

const PS_LISTAR = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name + ' | ' + $_.VoiceInfo.Culture.Name }`;
const PS_FALAR = `param($entrada, $saida, $voz, $vel)
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
if ($voz) { $s.SelectVoice($voz) } else {
  $pt = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like 'pt*' } | Select-Object -First 1
  if ($pt) { $s.SelectVoice($pt.VoiceInfo.Name) } else { Write-Output 'aviso: nenhuma voz em portugues instalada; usando a padrao.' }
}
$s.Rate = [int]$vel
$s.SetOutputToWaveFile($saida)
$s.Speak([System.IO.File]::ReadAllText($entrada, [System.Text.Encoding]::UTF8))
Write-Output ('voz: ' + $s.Voice.Name)
$s.Dispose()`;

try {
  if (args.includes("--vozes")) {
    if (SO === "win32") console.log(spawnSync("powershell", ["-NoProfile", "-Command", PS_LISTAR], { encoding: "utf8" }).stdout);
    else if (SO === "darwin") console.log(spawnSync("say", ["-v", "?"], { encoding: "utf8" }).stdout);
    else console.log(spawnSync("espeak-ng", ["--voices=pt"], { encoding: "utf8" }).stdout || "espeak-ng não encontrado.");
  } else {
    const arq = args.find((a, i) => !a.startsWith("--") && !["--saida", "--voz", "--velocidade", "--frases"].includes(args[i - 1]));
    if (!arq) throw new Error('Uso: node voz-guia.mjs <arquivo> [--frases 1-2] [--saida <guia.wav>] [--voz "<nome>"] [--velocidade -2..2] [--vozes]');
    const caminho = resolve(arq);
    if (!existsSync(caminho)) throw new Error(`não achei ${caminho}.`);
    let frases = lerFala(readFileSync(caminho, "utf8"), /\.json$/i.test(caminho)).map((l) => l.texto);
    // --frases 1-2: só esse trecho (as frases contam na ordem, sem título nem linha vazia), para ouvir o gancho sozinho
    const so = valor("--frases");
    if (so) {
      const m = String(so).match(/^(\d+)(?:-(\d+))?$/);
      if (!m) throw new Error("--frases pede um número ou um intervalo, como 1-2.");
      frases = frases.slice(Number(m[1]) - 1, Number(m[2] || m[1]));
    }
    // uma frase por parágrafo: a voz faz a pausa entre elas; número e dinheiro por extenso, como no narracao.mjs
    const texto = frases.filter((f) => f.trim()).map((f) => numerosFalados(f).texto).map((f) => (/[.!?…]$/.test(f.trim()) ? f.trim() : `${f.trim()}.`)).join("\n\n");
    if (!texto) throw new Error("o arquivo não tem fala.");
    const vel = Math.max(-2, Math.min(2, Number(valor("--velocidade") || 0)));
    const ext = SO === "darwin" ? ".aiff" : ".wav";
    const saida = resolve(valor("--saida") || join(dirname(caminho), `${basename(caminho, extname(caminho))}-guia${ext}`));
    const tmp = mkdtempSync(join(tmpdir(), "voz-guia-"));
    try {
      const txt = join(tmp, "fala.txt");
      writeFileSync(txt, texto);
      let r;
      if (SO === "win32") {
        const ps = join(tmp, "falar.ps1");
        writeFileSync(ps, "\uFEFF" + PS_FALAR);
        r = spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps, txt, saida, valor("--voz") || "", String(vel * 3)], { encoding: "utf8" });
      } else if (SO === "darwin") {
        const a = ["-f", txt, "-o", saida, "-r", String(Math.round(175 * (1 + vel * 0.15)))];
        if (valor("--voz")) a.unshift("-v", valor("--voz"));
        else a.unshift("-v", "Luciana");
        r = spawnSync("say", a, { encoding: "utf8" });
      } else {
        r = spawnSync("espeak-ng", ["-v", valor("--voz") || "pt-br", "-s", String(Math.round(165 * (1 + vel * 0.15))), "-f", txt, "-w", saida], { encoding: "utf8" });
        if (r.error) throw new Error("no Linux a voz-guia usa o espeak-ng (sudo apt install espeak-ng).");
      }
      if (r.error || r.status !== 0 || !existsSync(saida)) throw new Error(`a voz do sistema não gerou o áudio: ${String((r.stderr || r.error?.message || "")).trim().split("\n").pop()}`);
      if (r.stdout && r.stdout.trim()) console.log(r.stdout.trim());
      console.log(`voz-guia: ${saida} (${frases.length} ${frases.length === 1 ? "frase" : "frases"}). Ouça com o roteiro na mão: onde a voz do computador emperra, a sua também vai.`);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
} catch (e) {
  console.error(`erro: ${e.message}`);
  process.exitCode = 1;
}
