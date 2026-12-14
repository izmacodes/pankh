/**
 * Spoken narration and captions in English, Hindi and Kannada.
 * Every line the narrator speaks is also shown as a caption in the same language.
 */
export type Lang = "en" | "hi" | "kn";
export const LANG_LABEL: Record<Lang, string> = { en: "English", hi: "हिन्दी (Hindi)", kn: "ಕನ್ನಡ (Kannada)" };
export const LANG_BCP47: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", kn: "kn-IN" };

type Line = Record<Lang, string>;
const L = (en: string, hi: string, kn: string): Line => ({ en, hi, kn });

export const T = {
  welcome: L("Welcome to Pankh. Let's fly!", "पंख में आपका स्वागत है। चलिए उड़ते हैं!", "ಪಂಖ್‌ಗೆ ಸ್ವಾಗತ. ಬನ್ನಿ, ಹಾರೋಣ!"),
  discIntro: L(
    "Let's discover how you like to fly. Sit comfortably. Try each move I ask for. If a move is hard, just relax — that's okay.",
    "चलिए जानते हैं कि आप कैसे उड़ना पसंद करेंगे। आराम से बैठिए। मैं जो हरकत बताऊँ, उसे करने की कोशिश कीजिए। अगर कोई हरकत मुश्किल लगे, तो बस आराम कीजिए — कोई बात नहीं।",
    "ನೀವು ಹೇಗೆ ಹಾರಲು ಇಷ್ಟಪಡುತ್ತೀರಿ ಎಂದು ತಿಳಿಯೋಣ. ಆರಾಮವಾಗಿ ಕುಳಿತುಕೊಳ್ಳಿ. ನಾನು ಹೇಳುವ ಚಲನೆಯನ್ನು ಮಾಡಲು ಪ್ರಯತ್ನಿಸಿ. ಯಾವುದಾದರೂ ಕಷ್ಟವಾದರೆ, ಸುಮ್ಮನೆ ವಿಶ್ರಾಂತಿ ಪಡೆಯಿರಿ — ಪರವಾಗಿಲ್ಲ.",
  ),
  getReady: L("Get ready", "तैयार हो जाइए", "ಸಿದ್ಧರಾಗಿ"),
  now: L("Now!", "अब!", "ಈಗ!"),
  relax: L("Relax", "आराम कीजिए", "ವಿಶ್ರಾಂತಿ"),
  startingIn: L("Starting in {n}…", "{n} में शुरू…", "{n} ಸೆಕೆಂಡ್‌ನಲ್ಲಿ ಶುರು…"),
  noFace: L("I can't see your face — please move into the camera view", "मुझे आपका चेहरा नहीं दिख रहा — कृपया कैमरे के सामने आइए", "ನನಗೆ ನಿಮ್ಮ ಮುಖ ಕಾಣುತ್ತಿಲ್ಲ — ದಯವಿಟ್ಟು ಕ್ಯಾಮೆರಾದ ಮುಂದೆ ಬನ್ನಿ"),
  sawIt: L("I saw that!", "देख लिया!", "ನೋಡಿದೆ!"),
  discDone: L("Wonderful! Your controls are ready.", "बहुत बढ़िया! आपके कंट्रोल तैयार हैं।", "ಅದ್ಭುತ! ನಿಮ್ಮ ನಿಯಂತ್ರಣಗಳು ಸಿದ್ಧವಾಗಿವೆ."),
  discNone: L("Let's try another way to play.", "चलिए खेलने का दूसरा तरीका आज़माते हैं।", "ಆಡಲು ಬೇರೆ ವಿಧಾನವನ್ನು ಪ್ರಯತ್ನಿಸೋಣ."),
  calibIntro: L("Quick setup. Follow my voice.", "छोटा सा सेटअप। मेरी आवाज़ के साथ चलिए।", "ಸಣ್ಣ ಸಿದ್ಧತೆ. ನನ್ನ ಧ್ವನಿಯನ್ನು ಅನುಸರಿಸಿ."),
  calibCentre: L("Look at the middle of the screen", "स्क्रीन के बीच में देखिए", "ಪರದೆಯ ಮಧ್ಯಕ್ಕೆ ನೋಡಿ"),
  calibEyes: L("Look at the screen and relax your eyes", "स्क्रीन की ओर देखिए और आँखों को आराम दीजिए", "ಪರದೆಯನ್ನು ನೋಡಿ, ಕಣ್ಣುಗಳಿಗೆ ವಿಶ್ರಾಂತಿ ನೀಡಿ"),
  calibDone: L("All set! I've learned your range of movement.", "सब तैयार! मैंने आपकी हरकत की सीमा सीख ली है।", "ಎಲ್ಲಾ ಸಿದ್ಧ! ನಿಮ್ಮ ಚಲನೆಯ ವ್ಯಾಪ್ತಿಯನ್ನು ಕಲಿತಿದ್ದೇನೆ."),
  pause: L("Paused.", "खेल रुका है।", "ಆಟ ನಿಲ್ಲಿಸಲಾಗಿದೆ."),
  resume: L("Let's fly!", "चलिए उड़ें!", "ಹಾರೋಣ!"),
  faceLost: L(
    "I can't see your face, so I paused. Come back into view to continue.",
    "आपका चेहरा नहीं दिख रहा, इसलिए खेल रोक दिया है। जारी रखने के लिए कैमरे के सामने आइए।",
    "ನಿಮ್ಮ ಮುಖ ಕಾಣುತ್ತಿಲ್ಲ, ಹಾಗಾಗಿ ಆಟ ನಿಲ್ಲಿಸಿದ್ದೇನೆ. ಮುಂದುವರಿಸಲು ಕ್ಯಾಮೆರಾದ ಮುಂದೆ ಬನ್ನಿ.",
  ),
  fail: L(
    "Out of feathers. Rest a moment and try again — the sky will be gentler.",
    "पंख ख़त्म हो गए। थोड़ा आराम कीजिए और फिर कोशिश कीजिए — आसमान अब और आसान होगा।",
    "ಗರಿಗಳು ಮುಗಿದವು. ಸ್ವಲ್ಪ ವಿಶ್ರಾಂತಿ ಪಡೆದು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ — ಆಕಾಶ ಈಗ ಇನ್ನಷ್ಟು ಸುಲಭವಾಗುತ್ತದೆ.",
  ),
  rest: L(
    "You've been flying for a while. I've slowed the sky a little — take a rest whenever you like.",
    "आप काफ़ी देर से उड़ रहे हैं। मैंने आसमान थोड़ा धीमा कर दिया है — जब चाहें आराम कर लीजिए।",
    "ನೀವು ಬಹಳ ಹೊತ್ತಿನಿಂದ ಹಾರುತ್ತಿದ್ದೀರಿ. ಆಕಾಶವನ್ನು ಸ್ವಲ್ಪ ನಿಧಾನ ಮಾಡಿದ್ದೇನೆ — ಬೇಕಾದಾಗ ವಿಶ್ರಾಂತಿ ಪಡೆಯಿರಿ.",
  ),
  freed: L("A bird is free! It joins your flock.", "एक पक्षी आज़ाद हो गया! वह आपके झुंड में शामिल हो गया।", "ಒಂದು ಹಕ್ಕಿ ಬಿಡುಗಡೆಯಾಯಿತು! ಅದು ನಿಮ್ಮ ಹಿಂಡು ಸೇರಿತು."),
  sticker: L("New sticker: {x}!", "नया स्टिकर: {x}!", "ಹೊಸ ಸ್ಟಿಕರ್: {x}!"),
  howScan: L("Lanes light up one by one. Choose one with your signal.", "रास्ते एक-एक करके चमकेंगे। अपने इशारे से एक चुनिए।", "ದಾರಿಗಳು ಒಂದೊಂದಾಗಿ ಬೆಳಗುತ್ತವೆ. ನಿಮ್ಮ ಸಂಕೇತದಿಂದ ಒಂದನ್ನು ಆರಿಸಿ."),
  howVoice: L("Say left, right or boost.", "बोलिए: बाएँ, दाएँ या उड़ो।", "ಹೇಳಿ: ಎಡ, ಬಲ ಅಥವಾ ಹಾರು."),
  testVoice: L("Hello! I will guide your flight.", "नमस्ते! चलिए, साथ में उड़ते हैं।", "ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ಹಾರಾಟಕ್ಕೆ ದಾರಿ ತೋರಿಸುತ್ತೇನೆ."),
};

export const CHEERS: Record<Lang, string[]> = {
  en: ["Shabash!", "Beautiful flying!", "You're soaring!", "Wonderful!", "Keep going, you're doing great!"],
  hi: ["शाबाश!", "बहुत ख़ूब!", "क्या उड़ान है!", "कमाल कर दिया!", "ऐसे ही उड़ते रहिए!"],
  kn: ["ಶಭಾಷ್!", "ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ!", "ಅದ್ಭುತ ಹಾರಾಟ!", "ಸೂಪರ್!", "ಹೀಗೇ ಮುಂದುವರಿಸಿ!"],
};
export const COMFORT: Record<Lang, string[]> = {
  en: ["Oops! That's okay — keep flying.", "No worries, try the next one."],
  hi: ["अरे! कोई बात नहीं — उड़ते रहिए।", "चिंता मत कीजिए, अगली बार सही।"],
  kn: ["ಅಯ್ಯೋ! ಪರವಾಗಿಲ್ಲ — ಹಾರುತ್ತಿರಿ.", "ಚಿಂತೆ ಬೇಡ, ಮುಂದಿನದನ್ನು ಪ್ರಯತ್ನಿಸಿ."],
};

/** Discovery prompts: [first move, second move] per prompt id. */
export const PROMPT_TEXT: Record<string, [Line, Line]> = {
  turn: [L("Turn your head left", "सिर बाईं ओर घुमाइए", "ತಲೆಯನ್ನು ಎಡಕ್ಕೆ ತಿರುಗಿಸಿ"), L("Now turn right", "अब दाईं ओर घुमाइए", "ಈಗ ಬಲಕ್ಕೆ ತಿರುಗಿಸಿ")],
  nod: [L("Look up", "ऊपर देखिए", "ಮೇಲೆ ನೋಡಿ"), L("Now look down", "अब नीचे देखिए", "ಈಗ ಕೆಳಗೆ ನೋಡಿ")],
  brows: [L("Raise your eyebrows", "भौंहें ऊपर उठाइए", "ಹುಬ್ಬುಗಳನ್ನು ಮೇಲಕ್ಕೆ ಎತ್ತಿ"), L("Once more — eyebrows up", "एक बार फिर — भौंहें ऊपर", "ಇನ್ನೊಮ್ಮೆ — ಹುಬ್ಬು ಮೇಲೆ")],
  mouth: [L("Open your mouth", "मुँह खोलिए", "ಬಾಯಿ ತೆರೆಯಿರಿ"), L("Open it again", "फिर से खोलिए", "ಮತ್ತೆ ತೆರೆಯಿರಿ")],
  smile: [L("Give a big smile", "बड़ी सी मुस्कान दीजिए", "ದೊಡ್ಡದಾಗಿ ಮುಗುಳ್ನಗಿ"), L("Smile again", "फिर से मुस्कुराइए", "ಮತ್ತೊಮ್ಮೆ ಮುಗುಳ್ನಗಿ")],
  cheeks: [L("Puff out your cheeks", "गाल फुलाइए", "ಕೆನ್ನೆಗಳನ್ನು ಉಬ್ಬಿಸಿ"), L("Puff them again", "फिर से गाल फुलाइए", "ಮತ್ತೆ ಕೆನ್ನೆ ಉಬ್ಬಿಸಿ")],
  side: [L("Move your mouth to the left", "मुँह बाईं ओर ले जाइए", "ಬಾಯಿಯನ್ನು ಎಡಕ್ಕೆ ಸರಿಸಿ"), L("Now to the right", "अब दाईं ओर", "ಈಗ ಬಲಕ್ಕೆ")],
  blink: [L("Close your eyes and hold", "आँखें बंद करके रखिए", "ಕಣ್ಣು ಮುಚ್ಚಿ ಹಿಡಿಯಿರಿ"), L("Close them once more", "एक बार फिर आँखें बंद कीजिए", "ಇನ್ನೊಮ್ಮೆ ಕಣ್ಣು ಮುಚ್ಚಿ")],
};

export const LEVEL_TEXT: Record<number, { name: Line; sub: Line; postcard: Line }> = {
  1: {
    name: L("Dawn Fields", "भोर के खेत", "ಮುಂಜಾನೆಯ ಹೊಲಗಳು"),
    sub: L("Learn to fly — you can't fail here", "उड़ना सीखिए — यहाँ आप हार नहीं सकते", "ಹಾರಲು ಕಲಿಯಿರಿ — ಇಲ್ಲಿ ಸೋಲೇ ಇಲ್ಲ"),
    postcard: L(
      "At dawn, farmers light diyas in the fields to welcome the sun. Your flight lit up the whole valley!",
      "भोर में किसान सूरज के स्वागत में खेतों में दीये जलाते हैं। आपकी उड़ान ने पूरी घाटी रोशन कर दी!",
      "ಮುಂಜಾನೆ ರೈತರು ಸೂರ್ಯನನ್ನು ಸ್ವಾಗತಿಸಲು ಹೊಲಗಳಲ್ಲಿ ದೀಪ ಹಚ್ಚುತ್ತಾರೆ. ನಿಮ್ಮ ಹಾರಾಟ ಇಡೀ ಕಣಿವೆಯನ್ನು ಬೆಳಗಿಸಿತು!",
    ),
  },
  2: {
    name: L("Festival City", "त्योहारों का शहर", "ಹಬ್ಬದ ನಗರ"),
    sub: L("Rooftops, kite strings and caged birds", "छतें, पतंग की डोरियाँ और पिंजरे में बंद पक्षी", "ಮಾಳಿಗೆಗಳು, ಗಾಳಿಪಟದ ದಾರಗಳು ಮತ್ತು ಪಂಜರದ ಹಕ್ಕಿಗಳು"),
    postcard: L(
      "On Diwali night, every rooftop in the city glows with lamps. The birds you freed are singing over the streets!",
      "दिवाली की रात शहर की हर छत दीयों से जगमगाती है। आपके आज़ाद किए पक्षी गलियों के ऊपर गा रहे हैं!",
      "ದೀಪಾವಳಿ ರಾತ್ರಿ ನಗರದ ಪ್ರತಿ ಮಾಳಿಗೆಯೂ ದೀಪಗಳಿಂದ ಹೊಳೆಯುತ್ತದೆ. ನೀವು ಬಿಡಿಸಿದ ಹಕ್ಕಿಗಳು ಬೀದಿಗಳ ಮೇಲೆ ಹಾಡುತ್ತಿವೆ!",
    ),
  },
  3: {
    name: L("Sankranti Skies", "संक्रांति का आसमान", "ಸಂಕ್ರಾಂತಿ ಆಕಾಶ"),
    sub: L("The kite festival — fly with friendly kites", "पतंग उत्सव — दोस्त पतंगों के साथ उड़िए", "ಗಾಳಿಪಟ ಹಬ್ಬ — ಸ್ನೇಹಿ ಗಾಳಿಪಟಗಳ ಜೊತೆ ಹಾರಿ"),
    postcard: L(
      "On Makar Sankranti, families fly kites from their rooftops and share til-gud sweets. Today, you flew with them!",
      "मकर संक्रांति पर परिवार छतों से पतंग उड़ाते हैं और तिल-गुड़ बाँटते हैं। आज आप भी उनके साथ उड़े!",
      "ಮಕರ ಸಂಕ್ರಾಂತಿಯಂದು ಕುಟುಂಬಗಳು ಮಾಳಿಗೆಯಿಂದ ಗಾಳಿಪಟ ಹಾರಿಸಿ ಎಳ್ಳು-ಬೆಲ್ಲ ಹಂಚುತ್ತಾರೆ. ಇಂದು ನೀವೂ ಅವರೊಂದಿಗೆ ಹಾರಿದಿರಿ!",
    ),
  },
  4: {
    name: L("Monsoon Storm", "मानसून का तूफ़ान", "ಮುಂಗಾರು ಬಿರುಗಾಳಿ"),
    sub: L("Wind gusts and lightning — the grand finale", "तेज़ हवाएँ और बिजली — आख़िरी मुक़ाबला", "ಬಿರುಗಾಳಿ ಮತ್ತು ಮಿಂಚು — ಅಂತಿಮ ಹಂತ"),
    postcard: L(
      "The monsoon brings rain to every field and river. You flew bravely through the storm — the farmers are smiling!",
      "मानसून हर खेत और नदी में बारिश लाता है। आप तूफ़ान में बहादुरी से उड़े — किसान मुस्कुरा रहे हैं!",
      "ಮುಂಗಾರು ಪ್ರತಿ ಹೊಲ ಮತ್ತು ನದಿಗೆ ಮಳೆ ತರುತ್ತದೆ. ನೀವು ಬಿರುಗಾಳಿಯಲ್ಲಿ ಧೈರ್ಯದಿಂದ ಹಾರಿದಿರಿ — ರೈತರು ನಗುತ್ತಿದ್ದಾರೆ!",
    ),
  },
};

/** Tutorial lines, keyed by the English text used in levels.ts. */
export const TUTORIAL_TEXT: Record<string, Line> = {
  "Steer toward the glowing diyas to collect them": L("Steer toward the glowing diyas to collect them", "चमकते दीयों की ओर उड़कर उन्हें इकट्ठा कीजिए", "ಹೊಳೆಯುವ ದೀಪಗಳ ಕಡೆ ಹಾರಿ ಅವುಗಳನ್ನು ಸಂಗ್ರಹಿಸಿ"),
  "Fly through the wind rings — boost inside them for bonus points": L("Fly through the wind rings — boost inside them for bonus points", "हवा के छल्लों के बीच से उड़िए — अंदर बूस्ट करने पर बोनस अंक मिलेंगे", "ಗಾಳಿಯ ಉಂಗುರಗಳ ಮೂಲಕ ಹಾರಿ — ಒಳಗೆ ಬೂಸ್ಟ್ ಮಾಡಿದರೆ ಬೋನಸ್ ಅಂಕಗಳು"),
  "Storm clouds ahead — steer around them": L("Storm clouds ahead — steer around them", "आगे तूफ़ानी बादल हैं — उनसे बचकर उड़िए", "ಮುಂದೆ ಬಿರುಗಾಳಿ ಮೋಡಗಳಿವೆ — ಅವುಗಳನ್ನು ತಪ್ಪಿಸಿ ಹಾರಿ"),
  "Reach the lantern gate!": L("Reach the lantern gate!", "लालटेन वाले द्वार तक पहुँचिए!", "ಲಾಟೀನು ದ್ವಾರವನ್ನು ತಲುಪಿ!"),
  "Free the caged birds — they join your flock and pull diyas closer": L("Free the caged birds — they join your flock and pull diyas closer", "पिंजरे के पक्षियों को आज़ाद कीजिए — वे आपके झुंड में शामिल होकर दीयों को पास खींचेंगे", "ಪಂಜರದ ಹಕ್ಕಿಗಳನ್ನು ಬಿಡಿಸಿ — ಅವು ನಿಮ್ಮ ಹಿಂಡು ಸೇರಿ ದೀಪಗಳನ್ನು ಹತ್ತಿರ ತರುತ್ತವೆ"),
  "Watch for kite strings — fly through the gap": L("Watch for kite strings — fly through the gap", "पतंग की डोरियों से सावधान — खाली जगह से निकलिए", "ಗಾಳಿಪಟದ ದಾರಗಳ ಬಗ್ಗೆ ಎಚ್ಚರ — ಖಾಲಿ ಜಾಗದಲ್ಲಿ ಹಾರಿ"),
  "Friendly kites fill the sky — follow their trail of diyas": L("Friendly kites fill the sky — follow their trail of diyas", "आसमान दोस्त पतंगों से भरा है — उनके दीयों के रास्ते पर चलिए", "ಆಕಾಶ ತುಂಬಾ ಸ್ನೇಹಿ ಗಾಳಿಪಟಗಳು — ಅವುಗಳ ದೀಪಗಳ ದಾರಿಯನ್ನು ಅನುಸರಿಸಿ"),
  "Wind gusts push you sideways — lean against them": L("Wind gusts push you sideways — lean against them", "तेज़ हवा आपको किनारे की ओर धकेलेगी — उल्टी दिशा में झुकिए", "ಗಾಳಿ ನಿಮ್ಮನ್ನು ಪಕ್ಕಕ್ಕೆ ತಳ್ಳುತ್ತದೆ — ಎದುರು ದಿಕ್ಕಿಗೆ ಬಾಗಿ"),
};

export function complete(lang: Lang, stars: number): string {
  if (lang === "hi") return `लालटेन द्वार तक पहुँच गए! ${stars} ${stars === 1 ? "सितारा" : "सितारे"}।`;
  if (lang === "kn") return `ಲಾಟೀನು ದ್ವಾರ ತಲುಪಿದಿರಿ! ${stars} ${stars === 1 ? "ನಕ್ಷತ್ರ" : "ನಕ್ಷತ್ರಗಳು"}.`;
  return `Lantern gate reached! ${stars} ${stars === 1 ? "star" : "stars"}.`;
}

export function tr(line: Line, lang: Lang, vars: Record<string, string | number> = {}): string {
  return Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), line[lang] ?? line.en);
}

export const pick = <X,>(arr: X[]) => arr[Math.floor(Math.random() * arr.length)];
