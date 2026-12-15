# Voice pack

Every line PANKH speaks has a recorded clip at
`game/public/voice/<lang>/<key>.mp3`. These clips ship with the game, so narration sounds
identical on every PC and needs neither an installed voice nor the internet.

- **Voice:** AI4Bharat Indic Parler-TTS (Apache-2.0), Indian English speaker (Mary).
- **Quality checks (automatic):** each clip is trimmed and loudness-normalised. It's then
  transcribed back with Whisper and has to pass four checks:
  - the transcription matches the sentence;
  - its length suits the sentence (no cut-off endings or babbling);
  - there's no pause longer than 0.5 s inside the sentence;
  - there's no distortion.

  A clip that fails is regenerated with a new seed. Results are in `game/public/voice/qa_report.csv`.
- **Keys:** a clip's file name is a hash of language and text (`voiceKey` in `game/src/i18n.ts`). When
  a sentence changes, its old clip stops being used and the game never plays a mismatched recording.

Regenerate after editing any spoken text:

```bash
cd game && node scripts/export-voice-lines.mjs && cd ..
python3.11 -m venv .venv-tts && .venv-tts/bin/pip install torch soundfile lameenc protobuf sentencepiece "git+https://github.com/huggingface/parler-tts.git"
.venv-tts/bin/hf auth login            # the model is gated: accept its terms on huggingface.co first
.venv-tts/bin/python tools/voicepack/generate.py          # only missing or failed clips
.venv-tts/bin/python tools/voicepack/generate.py --redo   # everything
```
