const femaleVoice = /samantha|zira|female|aria|jenny|karen|moira|tessa|veena/i;
const highQuality = /premium|enhanced|natural|neural/i;

export function createDeviceUtterance(text: string, preferFemale = false) {
  if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) return null;

  const utterance = new SpeechSynthesisUtterance(text);
  const voices = window.speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith("en"));
  const matching = preferFemale ? voices.filter((voice) => femaleVoice.test(voice.name)) : voices;
  utterance.voice = matching.find((voice) => highQuality.test(voice.name))
    ?? matching.find((voice) => voice.localService)
    ?? matching[0]
    ?? voices.find((voice) => voice.default)
    ?? voices[0]
    ?? null;
  utterance.lang = utterance.voice?.lang ?? "en-US";
  utterance.rate = .95;
  return utterance;
}
