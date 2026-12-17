"""Records the Khmer letters and their example words.

Voice: Microsoft km-KH neural voice through edge-tts, which needs the internet. Run on macOS:
    pip install edge-tts numpy soundfile kokoro-onnx
    KM_OUT=/tmp/khmer.json npx vitest run --dir scripts
    python scripts/make_khmer_audio.py /tmp/khmer.json
To use a person's voice instead, replace the files in public/audio named in src/data/khmer-audio.json.
"""
import asyncio, hashlib, json, pathlib, subprocess, sys, tempfile

import edge_tts
import soundfile

from make_audio import AUDIO, ROOT, polish

MANIFEST = ROOT / 'src' / 'data' / 'khmer-audio.json'
VOICE, RATE = 'km-KH-SreymomNeural', '-40%'
# the voice answers some lone letters with silence: {text key: what to say instead}
OVERRIDES = {'km:ឌ': 'ឌ ឌ'}


async def record(text, path):
    """The service drops a request now and then, so try a few times."""
    for attempt in range(10):
        try:
            return await edge_tts.Communicate(text, VOICE, rate=RATE).save(str(path))
        except edge_tts.exceptions.EdgeTTSException:
            if attempt == 9:
                raise
            await asyncio.sleep(min(20, 2 * (attempt + 1)))


async def main(texts_file):
    texts = json.loads(pathlib.Path(texts_file).read_text())
    previous = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    manifest = {}

    def save():
        MANIFEST.write_text(json.dumps({**previous, **manifest}, ensure_ascii=False, separators=(',', ':')))

    with tempfile.TemporaryDirectory() as tmp:
        mp3, wav = pathlib.Path(tmp) / 'a.mp3', pathlib.Path(tmp) / 'a.wav'
        for key, spoken in texts.items():
            spoken = OVERRIDES.get(key, spoken)
            name = 'km-' + hashlib.sha1(key.encode()).hexdigest()[:12] + '.m4a'
            manifest[key] = f"{name}?v={hashlib.sha1(f'{VOICE}|{RATE}|{spoken}'.encode()).hexdigest()[:8]}"
            if previous.get(key) == manifest[key] and (AUDIO / name).exists():
                continue
            await record(spoken, mp3)
            subprocess.run(['afconvert', '-f', 'WAVE', '-d', 'LEI16', str(mp3), str(wav)], check=True)
            samples, rate = soundfile.read(wav)
            if abs(samples).max() < 0.1:
                raise SystemExit(f'{key}: the voice returned silence; add an entry to OVERRIDES')
            soundfile.write(wav, polish(samples, rate), rate)
            subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '48000', str(wav), str(AUDIO / name)], check=True)
            save()  # so that a run that stops part way carries on from here
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, separators=(',', ':')))
    print('recorded', len(manifest), 'Khmer texts')


if __name__ == '__main__':
    asyncio.run(main(*sys.argv[1:]))
