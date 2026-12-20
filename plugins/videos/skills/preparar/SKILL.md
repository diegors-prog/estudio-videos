---
name: preparar
description: Preparar o computador para produzir os vídeos do plugin, conferir e instalar o que falta e fazer um teste rápido. Use na primeira vez, quando a pessoa pedir "prepare meu computador para os vídeos", quando um vídeo não renderizar ou depois de trocar de computador.
---

# Preparar o computador

Deixa o computador pronto para as skills do plugin (`antes-e-depois`, `gerar-imagem`, `video-de-texto`, `video-falado`
e as de conteúdo: `roteiro`, `espiao`, `maestro`, `assistir-video`, mais o `garimpo`; `espiao` e `assistir-video` pedem também a
chave do Gemini da pessoa, e o `garimpo`, o token da Apify, que ele mesmo ensina a criar): confere o que existe,
instala o que falta (sempre com aprovação da pessoa), escolhe a pasta de trabalho, vê as contas e roda um teste curto.

Os scripts ficam na pasta desta skill (o "Base directory" que aparece quando ela carrega). Nos comandos abaixo,
`<skill>` é essa pasta e `<hf>` é `<skill>/../antes-e-depois/scripts/hf.mjs`. Caminhos sempre entre aspas (a pasta do
usuário pode ter espaço). Os comandos `node ...` funcionam igual no Bash e no PowerShell. Já `npx`, `npm` e `codex`,
no Windows, são atalhos que o PowerShell bloqueia por padrão: rode-os pelo Bash (Git Bash) ou, no PowerShell, como
`npx.cmd`, `npm.cmd` e `codex.cmd`. Se a pessoa preferir liberar, com a aprovação dela:
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

Fale com a pessoa em frases curtas, sem jargão; ela pode nunca ter usado terminal.

## Já preparado e só um vídeo falhou

Rode o passo 1, resolva só o que aparece como FALTA ou AVISO ligado ao erro e volte para a skill em uso. A pasta, as
contas e o teste de fumaça ficam como estão.

## Primeira vez

Siga os passos em ordem. Cada passo só termina quando o critério dele for cumprido.

### 1. Diagnóstico

```
node "<skill>/scripts/diagnostico.mjs"
```

Mostra uma linha por item: OK, FALTA (essencial), AVISO (funciona, mas tem ressalva) ou INFO. `--json` dá o mesmo em
JSON; `--pasta "<pasta>"` mede o disco numa pasta específica. Código de saída 0 = essencial pronto. Conte à pessoa, em
poucas linhas, o que está pronto e o que falta.

Se o próprio `node` não existir ("node não é reconhecido", "command not found"), falta o Node.js: diga isso à pessoa e
vá direto ao passo 2 para instalar; depois de fechar e abrir o Claude Code, rode o diagnóstico.

**Pronto quando:** você sabe o que falta e a pessoa viu o resumo.

### 2. Instalar o que falta

Peça aprovação antes de cada instalação e diga o que ela faz. Rode uma de cada vez.

**Windows** (winget já vem no Windows 10 e 11):

| Falta | Comando |
|---|---|
| Node.js (22.19 ou mais novo) | `winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements` |
| FFmpeg e FFprobe | `winget install --id Gyan.FFmpeg -e --accept-source-agreements --accept-package-agreements` |
| Git Bash | `winget install --id Git.Git -e --accept-source-agreements --accept-package-agreements` |

O Node abre a janela do Windows pedindo permissão de administrador: avise a pessoa para clicar em Sim. Se ela não tiver
administrador, o instalador de nodejs.org (versão LTS) também serve.

**macOS:**

- Node: instalador `.pkg` da versão LTS em nodejs.org (o mais simples), ou `brew install node` se ela já usa Homebrew.
- FFmpeg: `brew install ffmpeg` (o caminho recomendado; o Homebrew se instala pelo comando da página brew.sh). Sem
  Homebrew: um FFmpeg estático para macOS (link na página de download de ffmpeg.org), com `ffmpeg` e `ffprobe` numa
  pasta fixa e as variáveis abaixo apontando para eles. O macOS bloqueia programa baixado da internet: libere a pasta
  com `xattr -dr com.apple.quarantine "<pasta do ffmpeg>"`.

**Depois de instalar:** o Claude Code aberto não enxerga o PATH novo. A pessoa precisa fechar o Claude Code inteiro
(a janela do terminal ou o app) e abrir de novo, e então pedir "continue preparando meu computador". Rode o
diagnóstico de novo.

**Se o FFmpeg continuar FALTA depois de reabrir:** o diagnóstico mostra onde ele foi instalado. Defina as variáveis
com o caminho completo de cada programa:

- Windows: `setx HYPERFRAMES_FFMPEG_PATH "C:\caminho\ffmpeg.exe"` e `setx HYPERFRAMES_FFPROBE_PATH "C:\caminho\ffprobe.exe"`.
- macOS: duas linhas `export HYPERFRAMES_FFMPEG_PATH="/caminho/ffmpeg"` (e `..._FFPROBE_PATH`) no fim de `~/.zprofile`.

Feche e abra o Claude Code de novo depois disso.

**Pronto quando:** Node, npx, FFmpeg, FFprobe (e Git Bash, no Windows) aparecem OK no diagnóstico.

### 3. Skills da HyperFrames

As skills `hyperframes`, `hyperframes-cli`, `hyperframes-registry` (o catálogo de blocos que a `hyperframes` consulta)
e `media-use` (da HeyGen, Apache-2.0) ensinam o Claude a trabalhar com a HyperFrames e trazem os efeitos sonoros.
Instale como skills avulsas, no nível do usuário, **não como plugin**, na revisão que casa com a versão da CLI travada
no `hf.mjs`. O comando certo vem pronto no diagnóstico, na linha "Skills da HyperFrames" (campo `comando` no `--json`),
com esta forma:

```
npx -y skills add https://github.com/heygen-com/hyperframes/tree/v<versão do hf.mjs> -g -a claude-code --skill hyperframes hyperframes-cli hyperframes-registry media-use --copy -y
```

(`-g` = para todos os projetos; `-a claude-code` = só para o Claude Code; `--copy` = copia em vez de criar atalho,
o que evita problema no Windows; `-y` = sem perguntas.) Leva cerca de 1 minuto. Antes de copiar, o instalador mostra
uma avaliação automática de segurança do catálogo de skills, e com `-y` ele não para: skills que rodam programas e
baixam arquivos sempre recebem alertas (WARN, CRITICAL), e a `media-use` manda dados de uso ao fornecedor. Resuma isso
para a pessoa em linguagem simples ao pedir a aprovação, antes de rodar o comando. Depois, fechar e abrir o Claude Code.

**Pronto quando:** "Skills da HyperFrames" aparece OK no diagnóstico.

### 4. Chrome do render

Antes, aqueça a CLI da HyperFrames: na primeira vez o npx baixa a CLI e o comando parece parado por alguns minutos.
Avise a pessoa e rode:

```
node "<hf>" "<pasta de trabalho ou qualquer pasta existente>" --version
```

Termina mostrando a versão travada no hf.mjs. Depois, a HyperFrames precisa de um Chrome próprio para renderizar (não usa o
Chrome da pessoa). Baixa uma vez, cerca de 0,6 GB:

```
node "<hf>" "<pasta de trabalho ou qualquer pasta existente>" browser ensure
```

Se falhar por rede, rode de novo.

**Pronto quando:** a saída termina com "Ready to render" e o diagnóstico mostra "Chrome do render" OK.

### 5. Pasta de trabalho

Pergunte uma vez onde ela quer guardar os projetos de vídeo. Sugira `~/estudio-videos` (na pasta do usuário, fora do
OneDrive e do iCloud: a sincronização trava arquivos durante o render e enche a nuvem com vídeos). Não use a pasta
onde o plugin foi extraído.

```
node "<skill>/scripts/pasta_trabalho.mjs" --definir "<pasta>"
```

Grava `{"pastaTrabalho": "<pasta>"}` em `~/.estudio-videos.json` (as outras skills leem dali) e cria a pasta. Recusa
pasta dentro do OneDrive/iCloud ou do plugin; só use `--mesmo-assim` se a pessoa insistir depois de ouvir o motivo.
Sem argumentos, o script mostra a pasta guardada e os ramos que a pessoa criou (em `<pasta>/ramos/`, que fica fora do
plugin e sobrevive às atualizações).

Trocar de pasta quando a atual já tem dados (`clientes/` do garimpo, `conteudo/`, `ramos/`) é recusado: a mensagem
lista o que ficaria para trás, inclusive quantas pessoas pediram para não ser contatadas. Repita com `--mover`
(recomendado: leva as pastas junto; entre discos, copia, confere e guarda a original como `<nome>.movido-<data>`; se
algo falhar, desfaz tudo) ou com `--deixar`, só se a pessoa decidir começar do zero sabendo o que perde. Em computador
novo, a pessoa copia a pasta de trabalho inteira antes: o `clientes/contatos.json` é a lista de quem pediu para sair.

**Pronto quando:** "Pasta de trabalho" aparece OK no diagnóstico.

### 6. Contas

Nenhuma conta é obrigatória para o teste. Explique as opções e deixe a pessoa escolher; nunca faça login por ela e
nunca abra ou mostre arquivo de credencial.

- **Imagem** (para o antes e depois): ou o Codex CLI logado na conta do ChatGPT dela (Plus ou superior; as imagens
  saem da cota do plano), ou o modo manual (ela gera no ChatGPT do navegador e salva onde o Claude indicar). Se ela
  quiser o Codex e ele não estiver instalado: `npm install -g @openai/codex` (no PowerShell, `npm.cmd`). O login ela
  mesma faz, digitando no Claude Code `! codex login` (no PowerShell, `! codex.cmd login`; abre o navegador). Os
  detalhes ficam na skill `gerar-imagem`.
- **Trilha**: ou ela baixa uma música da Pixabay Music (licença grátis, inclusive para uso comercial; conferindo a
  página da faixa) e o Claude usa o arquivo, ou entra na conta da HeyGen para buscar no catálogo, digitando
  `! node "<hf>" "<pasta de trabalho>" auth login`. Na conta grátis da HeyGen, o uso pode ser só pessoal: para vídeo do
  negócio dela, prefira a Pixabay (detalhes em `<skill>/../antes-e-depois/references/som.md`). O plugin não traz música
  nenhuma.

**Pronto quando:** a pessoa sabe qual modo de imagem e qual fonte de trilha vai usar (pode ser "manual" e "Pixabay").

### 7. Teste de fumaça

Monta um vídeo curto de exemplo (1 cena e o final, cerca de 12 s) sem gastar imagem. `<ad>` é
`<skill>/../antes-e-depois/scripts` e `<proj>` é `<pasta de trabalho>/teste-rapido` (se já existir, use
`teste-rapido-2`).

1. `node "<ad>/novo_projeto.mjs" "<proj>" --exemplo teste-rapido`
2. `node "<ad>/build.mjs" "<proj>"`: termina com "ok: video/index.html ...".
3. `node "<hf>" "<proj>/video" check`: termina com "Check passed".
4. `node "<hf>" "<proj>/video" snapshot --at 1.5,8`: abra o `contact-sheet.jpg` indicado na saída e confira que
   aparecem a foto, a etiqueta e o texto final (nada preto, nada cortado).
5. Render em rascunho, **em segundo plano** (use a opção de rodar em background da ferramenta), anotando a hora de
   início e mandando a saída para um arquivo:
   `node "<hf>" "<proj>/video" render --quality draft --workers 2 -o renders/fumaca.mp4 > "<proj>/video/renders-fumaca.log" 2>&1`
   Confira pelo arquivo, não só pelo aviso de fim: o render acabou quando `renders/fumaca.mp4` existe e o passo 6
   consegue ler o vídeo com duração perto de 12 s (enquanto o arquivo está incompleto, o ffprobe não lê). Se o render
   falhar, leia o fim do log.
6. Meça: `node "<ad>/medir.mjs" "<proj>/video/renders/fumaca.mp4"`. Valem a resolução (1080x1920), os 30 fps e
   "sem quadro preto"; o volume pode reprovar neste teste (não tem trilha) e tudo bem.
7. Calcule a velocidade: segundos de render divididos pelos segundos de vídeo. Referência medida: um servidor de 4
   núcleos sem placa de vídeo fez este teste em 1 min 49 s (uns 9 por segundo de vídeo). Acima de 10 (mais de 2
   minutos para este teste), o computador é fraco: recomende `render_leve: true` nos projetos, `--workers 2`, rascunho
   durante o trabalho e o render final com o computador na tomada e sem outros programas abertos.

**Pronto quando:** o `fumaca.mp4` existe, abre e o `medir.mjs` aprova resolução, fps e quadros pretos.

### 8. Resumo

Termine com uma lista curta: o que está pronto, o que ficou opcional (Codex, login HeyGen), a pasta de trabalho, o
tempo do teste e o que a pessoa pode pedir agora (por exemplo: "quero um antes e depois de paisagismo com estas
fotos", "gere uma imagem de...", "transforme este texto num vídeo").

## Se travar

Na terceira falha do mesmo erro, pare e peça para a pessoa mandar a quem passou o plugin:

1. um print da tela com o erro;
2. a saída de `node "<skill>/scripts/diagnostico.mjs" --json` (não tem senha nem conteúdo de credencial; tem os
   caminhos das pastas do computador).

## Regras

- Nunca instale nada sem aprovação.
- Comandos da HyperFrames só pelo `hf.mjs` (a versão da CLI fica travada ali), nunca `npx hyperframes` direto nem o
  `plugin-cli.mjs` que a skill `hyperframes` cita (`<skill>/../antes-e-depois/references/render-e-verificacao.md`).
- Nunca leia `~/.codex/auth.json`, `~/.hyperframes/credentials` ou qualquer token. Login é a pessoa quem faz.
- Não renderize o vídeo completo de nenhum projeto aqui: o teste é só o `teste-rapido`.
