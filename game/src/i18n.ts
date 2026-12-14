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
  calibRelax: L("Relax your face", "चेहरे को आराम दीजिए", "ಮುಖಕ್ಕೆ ವಿಶ್ರಾಂತಿ ನೀಡಿ"),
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
  newSticker: L("You earned a new sticker!", "आपको एक नया स्टिकर मिला!", "ನಿಮಗೆ ಹೊಸ ಸ್ಟಿಕರ್ ಸಿಕ್ಕಿದೆ!"),
  howScan: L("Lanes light up one by one. Choose one with your signal.", "रास्ते एक-एक करके चमकेंगे। अपने इशारे से एक चुनिए।", "ದಾರಿಗಳು ಒಂದೊಂದಾಗಿ ಬೆಳಗುತ್ತವೆ. ನಿಮ್ಮ ಸಂಕೇತದಿಂದ ಒಂದನ್ನು ಆರಿಸಿ."),
  howVoice: L("Say left, right or boost.", "बोलिए: बाएँ, दाएँ या उड़ो।", "ಹೇಳಿ: ಎಡ, ಬಲ ಅಥವಾ ಹಾರು."),
  testVoice: L("Hello! I will guide your flight.", "नमस्ते! चलिए, साथ में उड़ते हैं।", "ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ಹಾರಾಟಕ್ಕೆ ದಾರಿ ತೋರಿಸುತ್ತೇನೆ."),
};

export const CHEERS: Line[] = [
  L("Shabash!", "शाबाश!", "ಶಭಾಷ್!"),
  L("Beautiful flying!", "बहुत ख़ूब!", "ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ!"),
  L("You're soaring!", "क्या उड़ान है!", "ಅದ್ಭುತ ಹಾರಾಟ!"),
  L("Wonderful!", "कमाल कर दिया!", "ಸೂಪರ್!"),
  L("Keep going, you're doing great!", "ऐसे ही उड़ते रहिए!", "ಹೀಗೇ ಮುಂದುವರಿಸಿ!"),
];
export const COMFORT: Line[] = [
  L("Oops! That's okay — keep flying.", "अरे! कोई बात नहीं — उड़ते रहिए।", "ಅಯ್ಯೋ! ಪರವಾಗಿಲ್ಲ — ಹಾರುತ್ತಿರಿ."),
  L("No worries, try the next one.", "चिंता मत कीजिए, अगली बार सही।", "ಚಿಂತೆ ಬೇಡ, ಮುಂದಿನದನ್ನು ಪ್ರಯತ್ನಿಸಿ."),
];
export const COMPLETE: Line[] = [1, 2, 3].map((n) => L(
  `Lantern gate reached! ${n} ${n === 1 ? "star" : "stars"}.`,
  `लालटेन द्वार तक पहुँच गए! ${n} ${n === 1 ? "सितारा" : "सितारे"}।`,
  `ಲಾಟೀನು ದ್ವಾರ ತಲುಪಿದಿರಿ! ${n} ${n === 1 ? "ನಕ್ಷತ್ರ" : "ನಕ್ಷತ್ರಗಳು"}.`,
));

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

export const completeLine = (stars: number): Line => COMPLETE[Math.max(1, Math.min(3, stars)) - 1];

export function tr(line: Line, lang: Lang, vars: Record<string, string | number> = {}): string {
  return Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), line[lang] ?? line.en);
}

export const pick = <X,>(arr: X[]) => arr[Math.floor(Math.random() * arr.length)];

/** Sticker names and descriptions. */
export const STICKER_TEXT: Record<string, { name: Line; desc: Line }> = {
  discovery: { name: L("I know my moves", "मुझे अपनी हरकतें पता हैं", "ನನ್ನ ಚಲನೆಗಳು ನನಗೆ ಗೊತ್ತು"), desc: L("Finished Ability Discovery", "एबिलिटी डिस्कवरी पूरी की", "ಸಾಮರ್ಥ್ಯ ಅನ್ವೇಷಣೆ ಮುಗಿಸಿದಿರಿ") },
  first: { name: L("First flight", "पहली उड़ान", "ಮೊದಲ ಹಾರಾಟ"), desc: L("Finished any sky", "कोई भी आसमान पूरा किया", "ಯಾವುದಾದರೂ ಒಂದು ಆಕಾಶ ಮುಗಿಸಿದಿರಿ") },
  lamp50: { name: L("Lamp lighter", "दीया जलाने वाले", "ದೀಪ ಹಚ್ಚುವವರು"), desc: L("Collected 50 diyas", "50 दीये इकट्ठा किए", "50 ದೀಪಗಳನ್ನು ಸಂಗ್ರಹಿಸಿದಿರಿ") },
  lamp250: { name: L("Festival of lights", "रोशनी का त्योहार", "ಬೆಳಕಿನ ಹಬ್ಬ"), desc: L("Collected 250 diyas", "250 दीये इकट्ठा किए", "250 ದೀಪಗಳನ್ನು ಸಂಗ್ರಹಿಸಿದಿರಿ") },
  friend: { name: L("Bird friend", "पक्षियों के दोस्त", "ಹಕ್ಕಿಗಳ ಗೆಳೆಯ"), desc: L("Freed a caged bird", "पिंजरे से एक पक्षी आज़ाद किया", "ಪಂಜರದಿಂದ ಒಂದು ಹಕ್ಕಿಯನ್ನು ಬಿಡಿಸಿದಿರಿ") },
  flock: { name: L("Flock leader", "झुंड के नेता", "ಹಿಂಡಿನ ನಾಯಕ"), desc: L("Freed 10 birds in total", "कुल 10 पक्षी आज़ाद किए", "ಒಟ್ಟು 10 ಹಕ್ಕಿಗಳನ್ನು ಬಿಡಿಸಿದಿರಿ") },
  combo10: { name: L("Smooth glider", "सधी हुई उड़ान", "ಸರಾಗ ಹಾರಾಟ"), desc: L("Collected 10 diyas in a row", "लगातार 10 दीये इकट्ठा किए", "ಸತತವಾಗಿ 10 ದೀಪಗಳನ್ನು ಸಂಗ್ರಹಿಸಿದಿರಿ") },
  light: { name: L("Feather-light", "पंख जैसे हल्के", "ಗರಿಯಷ್ಟು ಹಗುರ"), desc: L("Finished Festival City or a later sky without a bump", "त्योहारों का शहर या आगे का आसमान बिना टकराए पूरा किया", "ಹಬ್ಬದ ನಗರ ಅಥವಾ ಮುಂದಿನ ಆಕಾಶವನ್ನು ಡಿಕ್ಕಿ ಇಲ್ಲದೆ ಮುಗಿಸಿದಿರಿ") },
  stars3: { name: L("Star flyer", "सितारा उड़ाका", "ನಕ್ಷತ್ರ ಹಾರಾಟಗಾರ"), desc: L("Earned 3 stars", "3 सितारे जीते", "3 ನಕ್ಷತ್ರಗಳನ್ನು ಗಳಿಸಿದಿರಿ") },
  kites: { name: L("Kite friend", "पतंगों के दोस्त", "ಗಾಳಿಪಟಗಳ ಗೆಳೆಯ"), desc: L("Finished Sankranti Skies", "संक्रांति का आसमान पूरा किया", "ಸಂಕ್ರಾಂತಿ ಆಕಾಶ ಮುಗಿಸಿದಿರಿ") },
  storm: { name: L("Storm rider", "तूफ़ान के सवार", "ಬಿರುಗಾಳಿ ಸವಾರ"), desc: L("Finished Monsoon Storm", "मानसून का तूफ़ान पूरा किया", "ಮುಂಗಾರು ಬಿರುಗಾಳಿ ಮುಗಿಸಿದಿರಿ") },
  explorer: { name: L("Sky explorer", "आसमान के खोजी", "ಆಕಾಶ ಅನ್ವೇಷಕ"), desc: L("Finished all four skies", "चारों आसमान पूरे किए", "ನಾಲ್ಕೂ ಆಕಾಶಗಳನ್ನು ಮುಗಿಸಿದಿರಿ") },
  team: { name: L("Kite and Charkhi", "पतंग और चरखी", "ಗಾಳಿಪಟ ಮತ್ತು ಚರಕಿ"), desc: L("Finished a co-op flight", "साथ मिलकर एक उड़ान पूरी की", "ಜೊತೆಯಾಗಿ ಒಂದು ಹಾರಾಟ ಮುಗಿಸಿದಿರಿ") },
  calm: { name: L("Calm skies", "शांत आसमान", "ಶಾಂತ ಆಕಾಶ"), desc: L("Flew 5 minutes in Free Flight", "फ़्री फ़्लाइट में 5 मिनट उड़े", "ಉಚಿತ ಹಾರಾಟದಲ್ಲಿ 5 ನಿಮಿಷ ಹಾರಿದಿರಿ") },
};

/** Captions for sound effects (so the screen never mixes languages). */
export const SFX: Record<string, Line> = {
  chime: L("chime — diya collected", "घंटी — दीया मिला", "ಗಂಟೆ — ದೀಪ ಸಿಕ್ಕಿತು"),
  ring: L("whoosh — wind ring", "सर्र — हवा का छल्ला", "ಸುಯ್ — ಗಾಳಿಯ ಉಂಗುರ"),
  ringBoost: L("whoosh — boosted ring bonus!", "सर्र — बूस्ट बोनस!", "ಸುಯ್ — ಬೂಸ್ಟ್ ಬೋನಸ್!"),
  free: L("chirp chirp — a bird is free!", "चीं चीं — पक्षी आज़ाद!", "ಚಿಂವ್ ಚಿಂವ್ — ಹಕ್ಕಿ ಬಿಡುಗಡೆ!"),
  hit: L("thud — bumped a storm cloud", "धप — तूफ़ानी बादल से टकराए", "ಡಬ್ — ಬಿರುಗಾಳಿ ಮೋಡಕ್ಕೆ ತಾಕಿತು"),
  string: L("twang — tangled in a kite string", "टन — पतंग की डोर में उलझे", "ಟಣ್ — ಗಾಳಿಪಟದ ದಾರಕ್ಕೆ ಸಿಕ್ಕಿತು"),
  boost: L("swoosh — boost!", "फ़्श — बूस्ट!", "ಸುಯ್ — ಬೂಸ್ಟ್!"),
  thunder: L("rumble — thunder", "गड़गड़ — बादल गरजे", "ಗುಡುಗು"),
  gustL: L("wind gust pushing you left", "तेज़ हवा बाईं ओर धकेल रही है", "ಗಾಳಿ ಎಡಕ್ಕೆ ತಳ್ಳುತ್ತಿದೆ"),
  gustR: L("wind gust pushing you right", "तेज़ हवा दाईं ओर धकेल रही है", "ಗಾಳಿ ಬಲಕ್ಕೆ ತಳ್ಳುತ್ತಿದೆ"),
  gate: L("fanfare — lantern gate reached!", "धुन — लालटेन द्वार आ गया!", "ಸಂಗೀತ — ಲಾಟೀನು ದ್ವಾರ ತಲುಪಿದಿರಿ!"),
  warmup: L("chime — warm-up complete", "घंटी — वॉर्म-अप पूरा", "ಗಂಟೆ — ಅಭ್ಯಾಸ ಮುಗಿಯಿತು"),
  fail: L("soft tones — out of feathers", "धीमी धुन — पंख ख़त्म", "ಮೃದು ಧ್ವನಿ — ಗರಿಗಳು ಮುಗಿದವು"),
};

/** Stable key of a recorded voice clip: FNV-1a hash of "lang|text". */
export function voiceKey(lang: Lang, text: string): string {
  let h = 0x811c9dc5;
  const s = `${lang}|${text}`;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

/** Every line the narrator can speak — the voice pack is generated from this list. */
export function allSpokenLines(): Line[] {
  const spoken = Object.entries(T).filter(([k]) => !["startingIn", "now", "sawIt", "getReady", "relax"].includes(k)).map(([, v]) => v);
  return [
    ...spoken, ...CHEERS, ...COMFORT, ...COMPLETE,
    ...Object.values(PROMPT_TEXT).flat(),
    ...Object.values(LEVEL_TEXT).flatMap((x) => [x.name, x.sub, x.postcard]),
    ...Object.values(TUTORIAL_TEXT),
    ...Object.values(STICKER_TEXT).map((x) => x.name),
  ];
}

export type { Line };

/** On-screen text for the player-facing screens (technical screens stay in English). */
export const UI = {
  tagline: L("The game that learns your body. Sit back — PANKH discovers what you can move and builds the controls around you.", "वह खेल जो आपके शरीर को समझता है। आराम से बैठिए — पंख पता लगाता है कि आप क्या हिला सकते हैं और उसी से कंट्रोल बनाता है।", "ನಿಮ್ಮ ದೇಹವನ್ನು ಅರಿಯುವ ಆಟ. ಆರಾಮವಾಗಿ ಕುಳಿತುಕೊಳ್ಳಿ — ನೀವು ಏನನ್ನು ಚಲಿಸಬಲ್ಲಿರಿ ಎಂದು ಪಂಖ್ ಕಂಡುಹಿಡಿದು ಅದರಿಂದಲೇ ನಿಯಂತ್ರಣ ರೂಪಿಸುತ್ತದೆ."),
  discover: L("Discover my controls", "मेरे कंट्रोल खोजिए", "ನನ್ನ ನಿಯಂತ್ರಣಗಳನ್ನು ಹುಡುಕಿ"),
  discoverSub: L("A short warm-up flight · your camera stays on this device", "छोटी सी अभ्यास उड़ान · कैमरा इसी डिवाइस पर रहता है", "ಸಣ್ಣ ಅಭ್ಯಾಸ ಹಾರಾಟ · ಕ್ಯಾಮೆರಾ ಈ ಸಾಧನದಲ್ಲೇ ಇರುತ್ತದೆ"),
  flyMine: L("Fly with my controls", "मेरे कंट्रोल से उड़िए", "ನನ್ನ ನಿಯಂತ್ರಣದಿಂದ ಹಾರಿ"),
  choose: L("Choose how to play", "खेलने का तरीका चुनिए", "ಆಡುವ ವಿಧಾನ ಆರಿಸಿ"),
  chooseSub: L("Head · eyes · voice · one switch · keys · audio-first", "सिर · आँखें · आवाज़ · एक स्विच · कीबोर्ड · ऑडियो", "ತಲೆ · ಕಣ್ಣು · ಧ್ವನಿ · ಒಂದು ಸ್ವಿಚ್ · ಕೀಬೋರ್ಡ್ · ಆಡಿಯೋ"),
  coop: L("Kite & Charkhi co-op", "पतंग और चरखी — साथ में", "ಗಾಳಿಪಟ ಮತ್ತು ಚರಕಿ — ಜೊತೆಯಾಟ"),
  coopSub: L("One steers, one holds the string — win together", "एक पतंग चलाए, दूसरा डोर थामे — साथ में जीतिए", "ಒಬ್ಬರು ಹಾರಿಸುತ್ತಾರೆ, ಇನ್ನೊಬ್ಬರು ದಾರ ಹಿಡಿಯುತ್ತಾರೆ — ಜೊತೆಯಾಗಿ ಗೆಲ್ಲಿ"),
  journey: L("Journey", "सफ़र", "ಪಯಣ"),
  playingWith: L("Playing with", "खेल रहे हैं", "ಆಡುತ್ತಿರುವುದು"),
  myBird: L("My bird", "मेरा पक्षी", "ನನ್ನ ಹಕ್ಕಿ"),
  stickers: L("Sticker book", "स्टिकर बुक", "ಸ್ಟಿಕರ್ ಪುಸ್ತಕ"),
  stickersOf: L("{n} of {m} stickers", "{m} में से {n} स्टिकर", "{m} ರಲ್ಲಿ {n} ಸ್ಟಿಕರ್‌ಗಳು"),
  bodies: L("Same game, different bodies", "एक खेल, अलग-अलग शरीर", "ಒಂದೇ ಆಟ, ಬೇರೆ ಬೇರೆ ದೇಹಗಳು"),
  bodiesSub: L("See Ability Discovery adapt to 3 players", "देखिए कैसे यह 3 खिलाड़ियों के हिसाब से ढलता है", "3 ಆಟಗಾರರಿಗೆ ಇದು ಹೇಗೆ ಹೊಂದಿಕೊಳ್ಳುತ್ತದೆ ನೋಡಿ"),
  leaderboards: L("Leaderboards", "लीडरबोर्ड", "ಲೀಡರ್‌ಬೋರ್ಡ್"),
  leaderSub: L("Fair: ranked per control channel", "निष्पक्ष: हर कंट्रोल तरीके की अलग रैंकिंग", "ನ್ಯಾಯಯುತ: ಪ್ರತಿ ನಿಯಂತ್ರಣ ವಿಧಾನಕ್ಕೆ ಪ್ರತ್ಯೇಕ ಶ್ರೇಣಿ"),
  settings: L("Settings & accessibility", "सेटिंग्स और सुगमता", "ಸೆಟ್ಟಿಂಗ್‌ಗಳು ಮತ್ತು ಸುಲಭ ಬಳಕೆ"),
  settingsSub: L("Voice, language, text size, contrast, speed…", "आवाज़, भाषा, अक्षर का आकार, कंट्रास्ट, गति…", "ಧ್ವನಿ, ಭಾಷೆ, ಅಕ್ಷರ ಗಾತ್ರ, ಕಾಂಟ್ರಾಸ್ಟ್, ವೇಗ…"),
  engine: L("Intel Engine panel", "इंटेल इंजन पैनल", "ಇಂಟೆಲ್ ಎಂಜಿನ್ ಫಲಕ"),
  report: L("Caregiver progress report", "देखभाल करने वालों के लिए प्रगति रिपोर्ट", "ಆರೈಕೆದಾರರಿಗೆ ಪ್ರಗತಿ ವರದಿ"),
  about: L("About PANKH & privacy", "पंख और गोपनीयता के बारे में", "ಪಂಖ್ ಮತ್ತು ಗೌಪ್ಯತೆ ಬಗ್ಗೆ"),
  back: L("Back", "वापस", "ಹಿಂದೆ"),
  // how to play
  everyChannel: L("Every action works through every channel. You can change this any time.", "हर काम हर तरीके से हो सकता है। आप इसे कभी भी बदल सकते हैं।", "ಪ್ರತಿ ಕ್ರಿಯೆ ಪ್ರತಿ ವಿಧಾನದಲ್ಲೂ ಕೆಲಸ ಮಾಡುತ್ತದೆ. ಇದನ್ನು ಯಾವಾಗ ಬೇಕಾದರೂ ಬದಲಿಸಬಹುದು."),
  chHead: L("Head + long blink", "सिर + लंबी पलक", "ತಲೆ + ದೀರ್ಘ ಕಣ್ಣುಮುಚ್ಚು"),
  chHeadSub: L("Steer with small head turns; boost with a long blink (12-second setup)", "सिर हल्का घुमाकर दिशा बदलिए; लंबी पलक से बूस्ट (12 सेकंड का सेटअप)", "ತಲೆಯನ್ನು ಸ್ವಲ್ಪ ತಿರುಗಿಸಿ ದಿಕ್ಕು ಬದಲಿಸಿ; ದೀರ್ಘ ಕಣ್ಣುಮುಚ್ಚಿನಿಂದ ಬೂಸ್ಟ್ (12 ಸೆಕೆಂಡ್ ಸಿದ್ಧತೆ)"),
  chEyes: L("Eyes only", "सिर्फ़ आँखें", "ಕಣ್ಣುಗಳು ಮಾತ್ರ"),
  chEyesSub: L("Lanes light up in turn; a long blink chooses", "रास्ते बारी-बारी चमकते हैं; लंबी पलक से चुनिए", "ದಾರಿಗಳು ಸರದಿಯಲ್ಲಿ ಬೆಳಗುತ್ತವೆ; ದೀರ್ಘ ಕಣ್ಣುಮುಚ್ಚಿನಿಂದ ಆರಿಸಿ"),
  chVoice: L("Voice", "आवाज़", "ಧ್ವನಿ"),
  chSwitch: L("One switch", "एक स्विच", "ಒಂದು ಸ್ವಿಚ್"),
  chSwitchSub: L("Any single key, mouse button or touch · hold to pause", "कोई भी एक बटन, माउस या टच · रोकने के लिए दबाए रखिए", "ಯಾವುದೇ ಒಂದು ಕೀ, ಮೌಸ್ ಅಥವಾ ಸ್ಪರ್ಶ · ನಿಲ್ಲಿಸಲು ಒತ್ತಿ ಹಿಡಿಯಿರಿ"),
  chKeys: L("Keyboard / gamepad", "कीबोर्ड / गेमपैड", "ಕೀಬೋರ್ಡ್ / ಗೇಮ್‌ಪ್ಯಾಡ್"),
  chKeysSub: L("Arrows or WASD + Space · stick + A", "तीर या WASD + स्पेस · स्टिक + A", "ಬಾಣಗಳು ಅಥವಾ WASD + ಸ್ಪೇಸ್ · ಸ್ಟಿಕ್ + A"),
  chAudio: L("Audio-first", "आवाज़ से खेलिए", "ಧ್ವನಿ ಆಧಾರಿತ"),
  chAudioSub: L("3D sound beacons + narration — playable with your eyes closed", "3D ध्वनि संकेत + कथन — आँखें बंद करके भी खेलिए", "3D ಧ್ವನಿ ಸಂಕೇತಗಳು + ನಿರೂಪಣೆ — ಕಣ್ಣು ಮುಚ್ಚಿಯೂ ಆಡಬಹುದು"),
  // discovery
  discTitle: L("Ability Discovery", "क्षमता की खोज", "ಸಾಮರ್ಥ್ಯ ಅನ್ವೇಷಣೆ"),
  discAbout: L("In about {s} seconds the bird will ask you to try 8 small moves. PANKH watches which ones you can do comfortably and builds your controls from them.", "लगभग {s} सेकंड में पक्षी आपसे 8 छोटी हरकतें करने को कहेगा। पंख देखता है कि आप कौन-सी आराम से कर पाते हैं, और उन्हीं से आपके कंट्रोल बनाता है।", "ಸುಮಾರು {s} ಸೆಕೆಂಡುಗಳಲ್ಲಿ ಹಕ್ಕಿ ನಿಮಗೆ 8 ಸಣ್ಣ ಚಲನೆಗಳನ್ನು ಮಾಡಲು ಹೇಳುತ್ತದೆ. ನೀವು ಯಾವುದನ್ನು ಆರಾಮವಾಗಿ ಮಾಡಬಲ್ಲಿರಿ ಎಂದು ಪಂಖ್ ಗಮನಿಸಿ, ಅವುಗಳಿಂದಲೇ ನಿಯಂತ್ರಣ ರೂಪಿಸುತ್ತದೆ."),
  tipLight: L("Light on your face; avoid a bright window behind you", "चेहरे पर रोशनी रखिए; पीछे तेज़ रोशनी वाली खिड़की न हो", "ಮುಖದ ಮೇಲೆ ಬೆಳಕಿರಲಿ; ಹಿಂದೆ ಪ್ರಕಾಶಮಾನ ಕಿಟಕಿ ಬೇಡ"),
  tipCam: L("Camera at eye level, about an arm's length away", "कैमरा आँखों की ऊँचाई पर, लगभग एक हाथ की दूरी पर", "ಕ್ಯಾಮೆರಾ ಕಣ್ಣಿನ ಮಟ್ಟದಲ್ಲಿ, ಸುಮಾರು ಒಂದು ಕೈ ದೂರದಲ್ಲಿ"),
  tipRelax: L("If a move is hard, just stay relaxed. That's fine!", "अगर कोई हरकत मुश्किल हो, तो बस आराम कीजिए। कोई बात नहीं!", "ಯಾವುದಾದರೂ ಚಲನೆ ಕಷ್ಟವಾದರೆ ಆರಾಮವಾಗಿರಿ. ಪರವಾಗಿಲ್ಲ!"),
  tipPrivate: L("The video stays on this device; nothing is recorded", "वीडियो इसी डिवाइस पर रहता है; कुछ भी रिकॉर्ड नहीं होता", "ವೀಡಿಯೊ ಈ ಸಾಧನದಲ್ಲೇ ಇರುತ್ತದೆ; ಏನೂ ದಾಖಲಾಗುವುದಿಲ್ಲ"),
  paceStd: L("Standard pace", "सामान्य गति", "ಸಾಮಾನ್ಯ ವೇಗ"),
  paceRelaxed: L("Relaxed pace (more time per move)", "आरामदायक गति (हर हरकत के लिए ज़्यादा समय)", "ನಿಧಾನ ವೇಗ (ಪ್ರತಿ ಚಲನೆಗೆ ಹೆಚ್ಚು ಸಮಯ)"),
  ready: L("I'm ready — start", "मैं तैयार हूँ — शुरू कीजिए", "ನಾನು ಸಿದ್ಧ — ಶುರು ಮಾಡಿ"),
  sees: L("What PANKH sees: 14 face signals", "पंख क्या देखता है: चेहरे के 14 संकेत", "ಪಂಖ್ ನೋಡುವುದು: ಮುಖದ 14 ಸಂಕೇತಗಳು"),
  seesNote: L("Bars show movement away from your resting face. The outlined bars are the ones this move asks for.", "पट्टियाँ दिखाती हैं कि चेहरा आराम की स्थिति से कितना हिला। घेरे वाली पट्टियाँ इस हरकत के लिए हैं।", "ವಿಶ್ರಾಂತ ಮುಖದಿಂದ ಎಷ್ಟು ಚಲನೆ ಆಯಿತು ಎಂದು ಪಟ್ಟಿಗಳು ತೋರಿಸುತ್ತವೆ. ಗೆರೆ ಇರುವ ಪಟ್ಟಿಗಳು ಈ ಚಲನೆಗೆ ಸಂಬಂಧಿಸಿದವು."),
  moveOf: L("Move {n} of {m}", "हरकत {n} / {m}", "ಚಲನೆ {n} / {m}"),
  // controls card
  yourControls: L("Your Controls", "आपके कंट्रोल", "ನಿಮ್ಮ ನಿಯಂತ್ರಣಗಳು"),
  fly: L("Fly!", "उड़िए!", "ಹಾರಿ!"),
  redo: L("Redo warm-up", "अभ्यास दोबारा कीजिए", "ಅಭ್ಯಾಸ ಮತ್ತೆ ಮಾಡಿ"),
  adjust: L("Adjust controls", "कंट्रोल बदलिए", "ನಿಯಂತ್ರಣ ಬದಲಿಸಿ"),
  // levels
  chooseSky: L("Choose a sky", "आसमान चुनिए", "ಆಕಾಶ ಆರಿಸಿ"),
  free: L("Free Flight", "खुली उड़ान", "ಮುಕ್ತ ಹಾರಾಟ"),
  challenge: L("Challenge", "चुनौती", "ಸವಾಲು"),
  modeJourney: L("Journey: difficulty adapts to keep you at about 70% success.", "सफ़र: कठिनाई अपने आप बदलती है ताकि आप लगभग 70% सफल रहें।", "ಪಯಣ: ನೀವು ಸುಮಾರು 70% ಯಶಸ್ಸಿನಲ್ಲಿರುವಂತೆ ಕಷ್ಟ ತಾನಾಗಿ ಬದಲಾಗುತ್ತದೆ."),
  modeFree: L("Free Flight: relaxed, no fail — great for gentle movement practice.", "खुली उड़ान: आराम से, हार नहीं — हल्के अभ्यास के लिए बढ़िया।", "ಮುಕ್ತ ಹಾರಾಟ: ಆರಾಮವಾಗಿ, ಸೋಲಿಲ್ಲ — ಮೃದು ಅಭ್ಯಾಸಕ್ಕೆ ಉತ್ತಮ."),
  modeChallenge: L("Challenge: fixed difficulty, ranked against players using the same channel.", "चुनौती: तय कठिनाई, उसी तरीके से खेलने वालों के साथ रैंकिंग।", "ಸವಾಲು: ಸ್ಥಿರ ಕಷ್ಟ, ಅದೇ ವಿಧಾನದ ಆಟಗಾರರೊಂದಿಗೆ ಶ್ರೇಣಿ."),
  best: L("Best score", "सबसे अच्छा स्कोर", "ಅತ್ಯುತ್ತಮ ಅಂಕ"),
  // pause / hud / results
  paused: L("Paused", "खेल रुका है", "ಆಟ ನಿಂತಿದೆ"),
  where: L("Where did you go?", "आप कहाँ गए?", "ನೀವು ಎಲ್ಲಿ ಹೋದಿರಿ?"),
  resumeHow: L("Resume with any channel: press Space, hold your switch, say “go”, or hold your action signal.", "किसी भी तरीके से फिर शुरू कीजिए: स्पेस दबाइए, स्विच दबाए रखिए, “चलो” बोलिए या अपना इशारा रोके रखिए।", "ಯಾವುದೇ ವಿಧಾನದಿಂದ ಮುಂದುವರಿಸಿ: ಸ್ಪೇಸ್ ಒತ್ತಿ, ಸ್ವಿಚ್ ಹಿಡಿಯಿರಿ, “ಹೋಗು” ಎನ್ನಿ ಅಥವಾ ನಿಮ್ಮ ಸಂಕೇತ ಹಿಡಿದಿಡಿ."),
  faceGone: L("I can't see your face. Come back into view and the game resumes by itself.", "मुझे आपका चेहरा नहीं दिख रहा। कैमरे के सामने आइए, खेल अपने आप चल पड़ेगा।", "ನಿಮ್ಮ ಮುಖ ಕಾಣುತ್ತಿಲ್ಲ. ಕ್ಯಾಮೆರಾದ ಮುಂದೆ ಬನ್ನಿ, ಆಟ ತಾನಾಗಿ ಮುಂದುವರಿಯುತ್ತದೆ."),
  resume: L("Resume", "फिर शुरू कीजिए", "ಮುಂದುವರಿಸಿ"),
  restart: L("Restart sky", "आसमान फिर से", "ಆಕಾಶ ಮತ್ತೆ ಆರಂಭಿಸಿ"),
  quit: L("Quit to menu", "मेन्यू पर जाइए", "ಮೆನುಗೆ ಹಿಂದಿರುಗಿ"),
  pause: L("Pause", "रोकिए", "ನಿಲ್ಲಿಸಿ"),
  assist: L("ASSIST", "मदद", "ಸಹಾಯ"),
  noFail: L("practice — no fail", "अभ्यास — हार नहीं", "ಅಭ್ಯಾಸ — ಸೋಲಿಲ್ಲ"),
  boostReady: L("boost ready", "बूस्ट तैयार", "ಬೂಸ್ಟ್ ಸಿದ್ಧ"),
  boostCharging: L("boost recharging…", "बूस्ट भर रहा है…", "ಬೂಸ್ಟ್ ತುಂಬುತ್ತಿದೆ…"),
  boosting: L("BOOST!", "बूस्ट!", "ಬೂಸ್ಟ್!"),
  laneLit: L("{lane} lane is lit — press to choose", "{lane} रास्ता चमक रहा है — चुनने के लिए दबाइए", "{lane} ದಾರಿ ಬೆಳಗುತ್ತಿದೆ — ಆರಿಸಲು ಒತ್ತಿ"),
  laneL: L("Left", "बायाँ", "ಎಡ"), laneM: L("Middle", "बीच का", "ಮಧ್ಯದ"), laneR: L("Right", "दायाँ", "ಬಲ"),
  complete: L("{sky} complete!", "{sky} पूरा!", "{sky} ಪೂರ್ಣ!"),
  outOfFeathers: L("Out of feathers", "पंख ख़त्म", "ಗರಿಗಳು ಮುಗಿದವು"),
  postcardFrom: L("Postcard from {sky}", "{sky} से पोस्टकार्ड", "{sky} ಇಂದ ಅಂಚೆ ಕಾರ್ಡ್"),
  next: L("Next sky →", "अगला आसमान →", "ಮುಂದಿನ ಆಕಾಶ →"),
  again: L("Fly again", "फिर उड़िए", "ಮತ್ತೆ ಹಾರಿ"),
  tryAgain: L("Try again", "फिर कोशिश कीजिए", "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ"),
  menu: L("Menu", "मेन्यू", "ಮೆನು"),
  score: L("score", "स्कोर", "ಅಂಕ"), diyas: L("diyas", "दीये", "ದೀಪಗಳು"), birdsFreed: L("birds freed", "आज़ाद पक्षी", "ಬಿಡಿಸಿದ ಹಕ್ಕಿಗಳು"),
  rings: L("wind rings", "हवा के छल्ले", "ಗಾಳಿ ಉಂಗುರಗಳು"), combo: L("best streak", "सबसे लंबी लड़ी", "ಅತ್ಯುತ್ತಮ ಸರಣಿ"), time: L("flight time", "उड़ान का समय", "ಹಾರಾಟದ ಸಮಯ"),
  adapted: L("How the game adapted to you", "खेल आपके हिसाब से कैसे बदला", "ಆಟ ನಿಮಗೆ ಹೇಗೆ ಹೊಂದಿಕೊಂಡಿತು"),
  // stickers / bird
  collected: L("{n} of {m} collected · {d} diyas lit · {f} birds freed", "{m} में से {n} मिले · {d} दीये जले · {f} पक्षी आज़ाद", "{m} ರಲ್ಲಿ {n} ಸಿಕ್ಕಿವೆ · {d} ದೀಪಗಳು · {f} ಹಕ್ಕಿಗಳು ಬಿಡುಗಡೆ"),
  notYet: L("Not yet", "अभी नहीं", "ಇನ್ನೂ ಇಲ್ಲ"),
  birdNote: L("Choose your colours — your bird is flying behind this panel.", "अपने रंग चुनिए — आपका पक्षी इस पैनल के पीछे उड़ रहा है।", "ನಿಮ್ಮ ಬಣ್ಣಗಳನ್ನು ಆರಿಸಿ — ನಿಮ್ಮ ಹಕ್ಕಿ ಈ ಫಲಕದ ಹಿಂದೆ ಹಾರುತ್ತಿದೆ."),
  name: L("Name", "नाम", "ಹೆಸರು"),
  noAI: L("No camera AI in use", "कैमरा AI बंद है", "ಕ್ಯಾಮೆರಾ AI ಬಳಕೆಯಲ್ಲಿಲ್ಲ"),
};

/** Labels used on the "Your Controls" card. */
export const SIGNAL_TEXT: Record<string, Line> = {
  headYaw: L("Head turn", "सिर घुमाना", "ತಲೆ ತಿರುಗಿಸುವುದು"), headPitch: L("Head nod", "सिर हिलाना (ऊपर-नीचे)", "ತಲೆ ಮೇಲೆ-ಕೆಳಗೆ"), headRoll: L("Head tilt", "सिर झुकाना", "ತಲೆ ಓರೆ ಮಾಡುವುದು"),
  browUp: L("Eyebrows", "भौंहें", "ಹುಬ್ಬುಗಳು"), browOuterL: L("Left eyebrow", "बाईं भौंह", "ಎಡ ಹುಬ್ಬು"), browOuterR: L("Right eyebrow", "दाईं भौंह", "ಬಲ ಹುಬ್ಬು"),
  jawOpen: L("Mouth open", "मुँह खोलना", "ಬಾಯಿ ತೆರೆಯುವುದು"), mouthShift: L("Mouth sideways", "मुँह दाएँ-बाएँ", "ಬಾಯಿ ಪಕ್ಕಕ್ಕೆ"),
  smileL: L("Smile (left)", "मुस्कान (बाईं)", "ಮುಗುಳ್ನಗೆ (ಎಡ)"), smileR: L("Smile (right)", "मुस्कान (दाईं)", "ಮುಗುಳ್ನಗೆ (ಬಲ)"),
  cheekPuff: L("Cheek puff", "गाल फुलाना", "ಕೆನ್ನೆ ಉಬ್ಬಿಸುವುದು"), gazeH: L("Eyes left/right", "आँखें दाएँ-बाएँ", "ಕಣ್ಣು ಎಡ-ಬಲ"),
  blinkL: L("Long blink (left eye)", "लंबी पलक (बाईं आँख)", "ದೀರ್ಘ ಕಣ್ಣುಮುಚ್ಚು (ಎಡ)"), blinkR: L("Long blink", "लंबी पलक", "ದೀರ್ಘ ಕಣ್ಣುಮುಚ್ಚು"),
};
export const ROLE_TEXT: Record<string, Line> = {
  "Steer ←→": L("Steer ←→", "दिशा ←→", "ದಿಕ್ಕು ←→"), Height: L("Height", "ऊँचाई", "ಎತ್ತರ"), Boost: L("Boost", "बूस्ट", "ಬೂಸ್ಟ್"),
  Steer: L("Steer", "दिशा", "ದಿಕ್ಕು"), "Choose lane": L("Choose lane", "रास्ता चुनना", "ದಾರಿ ಆರಿಸುವುದು"),
  Automatic: L("Automatic", "अपने आप", "ಸ್ವಯಂಚಾಲಿತ"), "Lanes light up in turn": L("Lanes light up in turn", "रास्ते बारी-बारी चमकते हैं", "ದಾರಿಗಳು ಸರದಿಯಲ್ಲಿ ಬೆಳಗುತ್ತವೆ"),
  " (hold to climb)": L(" (hold to climb)", " (ऊपर जाने के लिए रोके रखिए)", " (ಮೇಲೇರಲು ಹಿಡಿದಿಡಿ)"),
};
export const MODE_TEXT: Record<string, Line> = {
  full3d: L("Full 3D flight", "पूरी 3D उड़ान", "ಸಂಪೂರ್ಣ 3D ಹಾರಾಟ"), lanes2d: L("2D lanes · automatic height", "2D रास्ते · ऊँचाई अपने आप", "2D ದಾರಿಗಳು · ಎತ್ತರ ಸ್ವಯಂಚಾಲಿತ"),
  scan: L("One-signal scanning", "एक इशारे से चुनाव", "ಒಂದೇ ಸಂಕೇತದ ಆಯ್ಕೆ"), none: L("No reliable face signal", "चेहरे का कोई भरोसेमंद इशारा नहीं", "ವಿಶ್ವಾಸಾರ್ಹ ಮುಖ ಸಂಕೇತ ಇಲ್ಲ"),
};
export const CHANNEL_TEXT: Record<string, Line> = {
  face: L("Face (discovered)", "चेहरा (खोजा गया)", "ಮುಖ (ಕಂಡುಹಿಡಿದದ್ದು)"), head: UI.chHead, eyes: UI.chEyes, voice: UI.chVoice,
  switch: UI.chSwitch, keys: UI.chKeys, audio: UI.chAudio, coop: UI.coop,
};

export const BODIES_TEXT = {
  intro: L("These are simulated warm-up recordings (with sensor noise) run through the real Ability Discovery algorithm — the same code that runs on your camera. Each body gets a different, complete control scheme.",
    "ये नकली (सिम्युलेटेड) अभ्यास रिकॉर्डिंग हैं, जिन्हें असली एबिलिटी डिस्कवरी एल्गोरिद्म से चलाया गया है — वही कोड जो आपके कैमरे पर चलता है। हर शरीर को एक अलग, पूरा कंट्रोल तरीका मिलता है।",
    "ಇವು ಅನುಕರಿಸಿದ ಅಭ್ಯಾಸ ದಾಖಲೆಗಳು; ನಿಜವಾದ ಸಾಮರ್ಥ್ಯ ಅನ್ವೇಷಣೆ ಅಲ್ಗಾರಿದಮ್ ಮೂಲಕ ಓಡಿಸಲಾಗಿದೆ — ನಿಮ್ಮ ಕ್ಯಾಮೆರಾದಲ್ಲಿ ಓಡುವ ಅದೇ ಕೋಡ್. ಪ್ರತಿ ದೇಹಕ್ಕೂ ಬೇರೆಯದೇ, ಸಂಪೂರ್ಣ ನಿಯಂತ್ರಣ ವಿಧಾನ ಸಿಗುತ್ತದೆ."),
  rerun: L("Re-run with new noise", "नए शोर के साथ फिर चलाइए", "ಹೊಸ ಶಬ್ದದೊಂದಿಗೆ ಮತ್ತೆ ಓಡಿಸಿ"),
  tryIt: L("Try it with your body", "अपने शरीर से आज़माइए", "ನಿಮ್ಮ ದೇಹದಿಂದ ಪ್ರಯತ್ನಿಸಿ"),
  personas: [
    { name: L("Arjun, 14", "अर्जुन, 14", "ಅರ್ಜುನ್, 14"), desc: L("Cerebral palsy, limited hand control, good head control. Mouth open is reliable; blinks are not.", "सेरेब्रल पाल्सी, हाथों पर कम नियंत्रण, सिर पर अच्छा नियंत्रण। मुँह खोलना भरोसेमंद है; पलकें नहीं।", "ಸೆರೆಬ್ರಲ್ ಪಾಲ್ಸಿ, ಕೈಗಳ ಮೇಲೆ ಕಡಿಮೆ ನಿಯಂತ್ರಣ, ತಲೆಯ ಮೇಲೆ ಉತ್ತಮ ನಿಯಂತ್ರಣ. ಬಾಯಿ ತೆರೆಯುವುದು ವಿಶ್ವಾಸಾರ್ಹ; ಕಣ್ಣುಮುಚ್ಚು ಅಲ್ಲ.") },
    { name: L("Neck held still", "गर्दन स्थिर", "ಕುತ್ತಿಗೆ ಸ್ಥಿರ"), desc: L("Cannot turn the head (for example after a spinal injury), but face muscles work: mouth sideways, eyebrows, cheeks, long blinks.", "सिर नहीं घुमा सकते (जैसे रीढ़ की चोट के बाद), पर चेहरे की मांसपेशियाँ काम करती हैं: मुँह दाएँ-बाएँ, भौंहें, गाल, लंबी पलक।", "ತಲೆ ತಿರುಗಿಸಲು ಆಗುವುದಿಲ್ಲ (ಉದಾ: ಬೆನ್ನುಹುರಿ ಗಾಯದ ನಂತರ), ಆದರೆ ಮುಖದ ಸ್ನಾಯುಗಳು ಕೆಲಸ ಮಾಡುತ್ತವೆ: ಬಾಯಿ ಪಕ್ಕಕ್ಕೆ, ಹುಬ್ಬು, ಕೆನ್ನೆ, ದೀರ್ಘ ಕಣ್ಣುಮುಚ್ಚು.") },
    { name: L("One eyebrow", "एक भौंह", "ಒಂದು ಹುಬ್ಬು"), desc: L("Very limited movement — only the left eyebrow lifts reliably.", "बहुत कम हरकत — सिर्फ़ बाईं भौंह भरोसे से उठती है।", "ತುಂಬಾ ಕಡಿಮೆ ಚಲನೆ — ಎಡ ಹುಬ್ಬು ಮಾತ್ರ ವಿಶ್ವಾಸಾರ್ಹವಾಗಿ ಏರುತ್ತದೆ.") },
  ],
};
