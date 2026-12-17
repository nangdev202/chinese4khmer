"""Records every English text in the app.

Voice model: Kokoro-82M v1.0 (Apache 2.0). Run on macOS (uses afconvert):
    pip install kokoro-onnx soundfile
    OUT=/tmp/texts.json npx vitest run --dir scripts
    python scripts/make_audio.py /tmp/texts.json MODEL_DIR
MODEL_DIR holds kokoro-v1.0.onnx and voices-v1.0.bin.
"""
import hashlib, json, pathlib, subprocess, sys, tempfile

import numpy as np
import soundfile
from kokoro_onnx import Kokoro

ROOT = pathlib.Path(__file__).resolve().parent.parent
AUDIO, MANIFEST = ROOT / 'public' / 'audio', ROOT / 'src' / 'data' / 'audio.json'
VOICE, SPEED = 'af_heart', 0.95
# words that came out clearer another way: {text: [voice, speed, what to read]}
OVERRIDES = ROOT / 'scripts' / 'voice_overrides.json'


def polish(samples, rate):
    """Same loudness for every clip, with little silence around the speech."""
    loud = np.flatnonzero(np.abs(samples) > 0.02 * np.abs(samples).max())
    samples = samples[max(0, loud[0] - int(0.04 * rate)):loud[-1] + int(0.18 * rate)].copy()
    voiced = samples[np.abs(samples) > 0.02]
    return samples * min(0.16 / np.sqrt(np.mean(voiced ** 2)), 0.95 / np.abs(samples).max())


def main(texts_file, model_dir):
    model = pathlib.Path(model_dir)
    kokoro = Kokoro(str(model / 'kokoro-v1.0.onnx'), str(model / 'voices-v1.0.bin'))
    texts = json.loads(pathlib.Path(texts_file).read_text())
    AUDIO.mkdir(parents=True, exist_ok=True)
    previous = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    manifest = {}
    overrides = json.loads(OVERRIDES.read_text()) if OVERRIDES.exists() else {}
    with tempfile.TemporaryDirectory() as tmp:
        wav = pathlib.Path(tmp) / 'a.wav'
        for key, spoken in texts.items():
            voice, speed, spoken = overrides.get(key, (VOICE, SPEED, spoken))
            name = hashlib.sha1(key.encode()).hexdigest()[:12] + '.m4a'
            manifest[key] = f"{name}?v={hashlib.sha1(f'{voice}|{speed}|{spoken}'.encode()).hexdigest()[:8]}"
            if previous.get(key) != manifest[key] or not (AUDIO / name).exists():
                samples, rate = kokoro.create(spoken, voice=voice, speed=speed, lang='en-us')
                soundfile.write(wav, polish(samples, rate), rate)
                subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '40000', str(wav), str(AUDIO / name)], check=True)
    MANIFEST.write_text(json.dumps(manifest, separators=(',', ':')))
    print('recorded', len(manifest), 'texts')


if __name__ == '__main__':
    main(*sys.argv[1:])
