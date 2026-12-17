"""Records every Chinese text in the course from the pinyin shown on screen.

Voice model: Kokoro-82M v1.1-zh (Apache 2.0). Run on macOS (uses afconvert):
    pip install kokoro-onnx soundfile pypinyin
    OUT=/tmp/texts.json npx vitest run --dir scripts
    python scripts/make_audio.py /tmp/texts.json MODEL_DIR
MODEL_DIR holds kokoro-v1.1-zh.onnx, voices-v1.1-zh.bin and config.json.
Only texts that are new or whose pinyin changed are recorded again.
"""
import hashlib, json, pathlib, re, subprocess, sys, tempfile, unicodedata

from pypinyin import Style, pinyin
from pypinyin.contrib.tone_convert import to_finals_tone3, to_initials

ROOT = pathlib.Path(__file__).resolve().parent.parent
AUDIO = ROOT / 'public' / 'audio'
MANIFEST = ROOT / 'src' / 'data' / 'audio.json'
VOICE, SPEED = 'zf_001', 1.0  # slower speeds garble short words
MARKS = {'\u0304': '1', '\u0301': '2', '\u030c': '3', '\u0300': '4'}
ZH_MAP = dict(zip(
    'b p m f d t n l g k h j q x zh ch sh r z c s a o e ie ai ei ao ou an en ang eng er i u v ii iii ve ia ian iang iao in ing iong iou ong ua uai uan uang uei uen ueng uo van vn'.split(),
    'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦㄧㄨㄩㄭ十月压言阳要阴应用又中穵外万王为文瓮我元云'))
PUNCT = {'，': ',', '。': '.', '？': '?', '！': '!', '、': ',', '：': ':'}
# readings written in the course that the dictionary does not list
EXTRA_READINGS = {'谁': ['shei'], '长': ['chang'], '儿': ['r'], '儿': ['er', 'r']}


def split_marks(text):
    """'xiè' -> ('xie', '4'); ü becomes v."""
    letters, tones = '', []
    for c in unicodedata.normalize('NFD', text.lower()).replace('u\u0308', 'v'):
        if c in MARKS:
            tones.append((len(letters) - 1, MARKS[c]))
        elif c.isalpha():
            letters += c
    return letters, dict(tones)


def readings(char):
    found = {split_marks(r)[0] for r in pinyin(char, style=Style.TONE, heteronym=True)[0]}
    return found | set(EXTRA_READINGS.get(char, []))


def syllables(zh, py):
    """One (letters, tone) per Chinese character, taken from the on-screen pinyin."""
    chars = [c for c in zh if '\u4e00' <= c <= '\u9fff']
    letters, tones = split_marks(py)

    def walk(i, pos):
        if i == len(chars):
            return [] if pos == len(letters) else None
        for r in sorted(readings(chars[i]), key=len, reverse=True):
            if letters.startswith(r, pos):
                rest = walk(i + 1, pos + len(r))
                if rest is not None:
                    tone = next((tones[p] for p in range(pos, pos + len(r)) if p in tones), '5')
                    return [(r, tone)] + rest
        return None

    result = walk(0, 0)
    if result is None:
        raise ValueError(f'pinyin does not match characters: {zh} / {py}')
    return result


def zhuyin(letters, tone):
    marked = letters + tone
    initial = to_initials(marked, strict=True)
    final = to_finals_tone3(marked, strict=True, neutral_tone_with_five=True)[:-1]
    if final == 'i' and initial in ('z', 'c', 's'):
        final = 'ii'
    elif final == 'i' and initial in ('zh', 'ch', 'sh', 'r'):
        final = 'iii'
    return (ZH_MAP[initial] if initial else '') + ZH_MAP[final] + tone


def phonemes(zh, py):
    syl = syllables(zh, py)
    # a third tone before another third tone is pronounced as second
    tones = [t for _, t in syl]
    chars = [c for c in zh if '\u4e00' <= c <= '\u9fff' or c in PUNCT]
    index, groups = 0, [[]]
    for c in chars:
        if c in PUNCT:
            groups.append(PUNCT[c])
            groups.append([])
        else:
            groups[-1].append(index)
            index += 1
    for group in groups:
        if isinstance(group, list):
            for a, b in zip(group, group[1:]):
                if tones[a] == '3' and tones[b] == '3':
                    tones[a] = '2'
    out = ''
    for group in groups:
        if isinstance(group, str):
            out += group
            continue
        for i in group:
            if syl[i][0] == 'r':  # erhua, as in 哪儿
                out = out[:-1] + 'R' + out[-1]
            else:
                out += zhuyin(syl[i][0], tones[i])
    return out if out[-1] in ',.?!:' else out + '.'


def collect(items):
    """text -> pinyin, including sentence tiles that are not course words."""
    texts = {}
    for item in items:
        texts.setdefault(item['zh'], item['py'])
    for item in items:
        if 'tiles' not in item:
            continue
        syl = syllables(item['zh'], item['py'])
        pos = 0
        for tile in item['tiles']:
            part = syl[pos:pos + len(tile)]
            pos += len(tile)
            if tile not in texts:
                mark = {v: k for k, v in MARKS.items()}
                texts[tile] = ' '.join(
                    unicodedata.normalize('NFC', re.sub(r'^([^aeiouv]*[aeiouv])', lambda m: m[1] + mark.get(t, ''), s)).replace('v', 'ü')
                    for s, t in part)
    return texts


def main(texts_file, model_dir):
    import soundfile
    from kokoro_onnx import Kokoro

    model = pathlib.Path(model_dir)
    kokoro = Kokoro(str(model / 'kokoro-v1.1-zh.onnx'), str(model / 'voices-v1.1-zh.bin'), vocab_config=str(model / 'config.json'))
    texts = collect(json.loads(pathlib.Path(texts_file).read_text()))
    AUDIO.mkdir(parents=True, exist_ok=True)
    manifest = {}
    with tempfile.TemporaryDirectory() as tmp:
        wav = pathlib.Path(tmp) / 'a.wav'
        for n, (zh, py) in enumerate(sorted(texts.items()), 1):
            sounds = phonemes(zh, py)
            # the name changes with the sound, so phones never play a stale cached clip
            name = hashlib.sha1(f'{VOICE}|{SPEED}|{sounds}|{zh}'.encode()).hexdigest()[:12] + '.m4a'
            manifest[zh] = name
            if not (AUDIO / name).exists():
                samples, rate = kokoro.create(sounds, voice=VOICE, speed=SPEED, is_phonemes=True)
                soundfile.write(wav, samples, rate)
                subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '40000', str(wav), str(AUDIO / name)], check=True)
            if n % 100 == 0:
                print(n, '/', len(texts), flush=True)
    for old in AUDIO.glob('*.m4a'):
        if old.name not in manifest.values():
            old.unlink()
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, separators=(',', ':')))
    print('recorded', len(manifest), 'texts')


if __name__ == '__main__':
    main(*sys.argv[1:])
