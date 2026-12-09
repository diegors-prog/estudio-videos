// Espião completo, para rodar de madrugada: busca nos radares, disseca os melhores vídeos ainda sem molde e escreve o
// relatório do dia em conteudo/relatorios/AAAA-MM-DD.md (uma segunda rodada no mesmo dia entra no fim do mesmo arquivo).
// Uso: node "<skill>/scripts/noturno.mjs" <conta> [<conta>...] [--top 3] [--modelo gemini-pro-latest]
// <conta> = radar/<conta>.json dentro de <pasta de trabalho>/conteudo/ (ou o caminho de um radar).
// Sai com código 2 se algum radar, busca ou dissecação falhou (o relatório registra qual).
import { mkdirSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pasta, argumentos, ehPrincipal, hoje, moldesSalvos, sair, rodar, caminho, lerJson, escreverJson, escreverArquivo, semSegredo } from "./lib.mjs";
import { buscar } from "./buscar.mjs";
import { dissecar } from "./dissecar.mjs";

const celula = (s, max = 60) => String(s ?? "").replace(/[|[\]\n]/g, " ").slice(0, max);

if (ehPrincipal(import.meta.url)) await rodar(async () => {
  const { pos, op } = argumentos();
  if (!pos.length) sair("uso: node noturno.mjs <conta> [<conta>...] [--top 3] [--modelo gemini-pro-latest]");
  const top = +(op.top ?? 3), modelo = op.modelo || "gemini-pro-latest", data = hoje(), pastaRel = pasta("relatorios");
  mkdirSync(pastaRel, { recursive: true });
  const hora = new Date().toTimeString().slice(0, 5);
  const partes = [];
  let falhas = 0;

  for (const arq of pos) {
    let radar;
    try {
      radar = lerJson(caminho(arq));
    } catch (e) {
      falhas++;
      partes.push(`## ${arq}`, "", `Radar ilegível ou não encontrado: ${semSegredo(e.message)}`, "");
      continue;
    }
    partes.push(`## ${radar.conta}: ${radar.descricao || ""}`, "");
    let r;
    try {
      r = await buscar(radar);
    } catch (e) {
      falhas++;
      partes.push(`Busca falhou: ${semSegredo(e.message)}`, "");
      continue;
    }
    escreverJson(join(pastaRel, `${data}-${radar.conta}-candidatos.json`), r);
    if (r.falhas.length) { falhas++; partes.push(...r.falhas.map((f) => `Consulta que falhou: ${semSegredo(f)}`), ""); }
    partes.push(
      `${r.total} vídeos curtos com pelo menos ${radar.min_views ?? 1000} views nas últimas ${r.janela_horas} h (cota usada: ~${r.unidades} unidades).`, "",
      "| # | Views/h | Views | x inscritos | Duração | Canal | Vídeo |", "|---|---|---|---|---|---|---|",
      ...r.videos.slice(0, 10).map((v, i) => `| ${i + 1} | ${v.views_por_hora} | ${v.views} | ${v.outlier ?? "?"} | ${v.duracao_s} s | ${celula(v.canal, 30)} | [${celula(v.titulo)}](${v.url}) |`),
      "",
    );
    const comMolde = new Set(moldesSalvos().map((m) => m.molde.fonte?.video_id).filter(Boolean));
    const novos = r.videos.filter((v) => !comMolde.has(v.id)).slice(0, top);
    if (!novos.length) partes.push("Nenhum vídeo novo para dissecar.", "");
    for (const v of novos) {
      try {
        const m = await dissecar(v.url, { conta: radar.conta, candidato: v, modelo });
        const a = m.analise;
        partes.push(
          `### Molde novo: ${m.id}`, "",
          `[${celula(v.titulo, 120)}](${v.url}) · ${v.canal} · ${v.views_por_hora} views por hora · ${a.segue_metodo ? "segue o método" : "fora do método"}`, "",
          `- Gancho (${a.gancho?.familia}): ${a.gancho?.fala || a.gancho?.texto_na_tela || a.gancho?.imagem}`,
          `- Por que funciona: ${a.por_que_funciona}`,
          `- Receita: \`${a.receita?.skill}\`. ${a.receita?.como}`,
          `- Ideia para ${radar.conta}: ${a.ideia}`,
          ...(a.avisos || []).map((x) => `- Aviso: ${x}`),
          `- Arquivo: moldes/${m.id}/molde.md`, "",
        );
      } catch (e) {
        falhas++;
        partes.push(`Dissecar ${v.url} falhou: ${semSegredo(e.message)}`, "");
      }
    }
  }

  const saida = join(pastaRel, `${data}.md`);
  const anterior = existsSync(saida) ? readFileSync(saida, "utf8").trimEnd() + "\n\n---\n\n" : `# Espião, ${data}\n\n`;
  escreverArquivo(saida, `${anterior}Rodada das ${hora}\n\n${partes.join("\n")}`);
  console.log(`relatório: ${saida}${falhas ? ` · ${falhas} falha(s)` : ""}`);
  process.exit(falhas ? 2 : 0);
});
