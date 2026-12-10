export function createDeviceUtterance(text: string, preferFemale = false) {
  if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) return null;

  const utterance = new SpeechSynthesisUtterance(text);
  const english = window.speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith("en"));
  const female = preferFemale
    ? english.find((voice) => /samantha|zira|female|aria|jenny|karen|moira|tessa|veena/i.test(voice.name))
    : undefined;
  utterance.voice = female ?? english.find((voice) => voice.localService && voice.default)
    ?? english.find((voice) => voice.localService) ?? english[0] ?? null;
  utterance.lang = utterance.voice?.lang ?? "en";
  utterance.rate = .97;
  return utterance;
}
