// Alvos de som do vídeo final, fonte única para o medir.mjs (antes-e-depois) e o master.mjs (video-de-texto).
// Os apps normalizam perto de -14 LUFS: abaixo da faixa o vídeo soa fraco, acima o app abaixa e pode distorcer.
// O pico verdadeiro (ebur128, em dBTP) fica com 1 dB de folga para a recompressão do app.
export const LOUDNESS = { min: -16, max: -14, alvo: -15, tolerancia: 0.3 }; // LUFS integrado; o master mira 'alvo'
export const PICO_MAX = -1; // dBTP
