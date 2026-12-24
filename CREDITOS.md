# Créditos e licença

## Este plugin

Código, textos e exemplos deste repositório estão sob a licença **Creative Commons Atribuição-NãoComercial 4.0
Internacional (CC BY-NC 4.0)**. O texto completo está em [LICENSE](LICENSE).

- **Pode:** usar, copiar, adaptar e repassar de graça, citando a autoria (diegors-prog) e a licença.
- **Não pode:** vender o plugin, partes dele ou versões adaptadas, nem cobrar pelo acesso a eles.
- **Permissão adicional do autor**, além da licença: use o plugin para produzir vídeos, roteiros e materiais, para o
  seu próprio negócio ou para clientes, inclusive cobrando pelo serviço (freelancer, agência). Os vídeos e textos que
  você produz com ele são seus. O que continua proibido é vender ou cobrar pelo plugin em si.

## De terceiros, cada um com a própria licença

- **HyperFrames** (CLI e skills), da HeyGen: Apache-2.0. Não vem neste repositório: a skill `preparar` instala da fonte
  oficial.
- **Fonte Permanent Marker** (Font Diner): Apache-2.0, com o `LICENSE.txt` ao lado dela em
  `plugins/videos/skills/antes-e-depois/assets/fonts/`.
- **Efeitos sonoros**: vêm da skill `media-use` da HyperFrames, instalada à parte (também no `video-falado`). A trilha
  é baixada pela pessoa, que responde pela licença dela.
- **Transcrição da fala** (`video-falado`): Parakeet (NVIDIA, modelo parakeet-tdt-0.6b-v3 pelo sherpa-onnx, licença
  CC BY 4.0) ou Whisper (whisper.cpp, MIT), baixados e rodados pela própria HyperFrames no computador da pessoa.
- **Fontes Inter e JetBrains Mono** (`video-falado`): SIL Open Font License; vêm embutidas na HyperFrames, não neste
  repositório.
- **Efeitos visuais** (`efeitos-visuais`): os exemplos são deste repositório. Os itens do registry da HyperFrames que o
  catálogo cita (zoom-through-transition, camera-dolly-zoom, device-frame-stage, before-after-wipe e outros) são
  Apache-2.0, baixados do repositório oficial da HeyGen quando a pessoa usa; alguns trazem fonte ou biblioteca com a
  própria licença (Archivo e Caveat, SIL OFL; Three.js, MIT), anotada no catálogo.
- **Recorte da pessoa sem fundo verde**: `remove-background` da HyperFrames (Apache-2.0), com o modelo u2net_human_seg
  (Apache-2.0), baixado e rodado no computador da pessoa.
- **Voz-guia** (`roteiro`): a voz do próprio sistema (System.Speech no Windows, `say` no Mac, espeak-ng no Linux, que
  a pessoa instala se quiser). O áudio é só para ensaio e não vai para o vídeo.
- **FFmpeg** (tela verde, medição, mix): LGPL ou GPL conforme a compilação; não vem neste repositório, a pessoa instala
  (a skill `preparar` explica).

## Serviços usados com a conta da própria pessoa

Google Gemini e YouTube Data API (`espiao`, `assistir-video`), Apify (`garimpo`), ChatGPT e Codex da OpenAI
(`gerar-imagem`) e HeyGen (render na nuvem, opcional). Cada um segue os termos do próprio serviço, e as chaves ficam no
computador da pessoa.

## Método de roteiro

O kishotenketsu é uma estrutura narrativa clássica do Leste Asiático, em quatro tempos. O texto do método
(`plugins/videos/skills/roteiro/references/metodo.md`) foi escrito para este plugin, com palavras e exemplos próprios.
A leitura que inspirou a abordagem é o livro *Kishotenketsu: o método narrativo que vende sem parecer venda*, de Klayver
Carvalho (Hard Editora, 2026).
