// Roda os testes (garimpo, video-falado, efeitos-visuais e os ajustes da 0.6.1 e da 0.7.0) sem tocar em nada da pessoa: casa falsa numa pasta temporária, chaves vazias, Apify
// simulada (fetch falso) e sites em servidor local. Uso, na raiz do repositório: node dev/testes/rodar.mjs
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const base = mkdtempSync(join(tmpdir(), "garimpo-testes-"));
const casa = join(base, "casa");
mkdirSync(casa);
const env = {
  ...process.env,
  GARIMPO_SCRIPT: join(aqui, "..", "..", "plugins", "videos", "skills", "garimpo", "scripts", "garimpo.mjs"),
  TESTE_BASE: base, HOME: casa, USERPROFILE: casa,
  APIFY_TOKEN: "", GEMINI_API_KEY: "", YOUTUBE_API_KEY: "", GARIMPO_PASTA: "", CONTEUDO_PASTA: "",
};
const testes = ["garimpo.test.mjs", "graves.test.mjs", "medios.test.mjs", "video-falado.test.mjs", "efeitos.test.mjs", "ajustes-061.test.mjs", "ajustes-070.test.mjs"].map((f) => join(aqui, f));
const r = spawnSync(process.execPath, ["--test", ...testes], { env, stdio: "inherit" });
rmSync(base, { recursive: true, force: true });
process.exit(r.status ?? 1);
