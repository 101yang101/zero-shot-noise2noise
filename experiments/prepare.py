"""Acquire the cited source data. No third-party weights are needed."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import urllib.request
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PRINTS = json.loads((ROOT / 'data' / 'prints.json').read_text(encoding='utf-8'))


def fetch(url, path, digest):
    if not path.exists():
        print("Downloading", url, flush=True)
        req = urllib.request.Request(url, headers={"User-Agent": "ZS-N2N-study/1.0 (research reproduction)"})
        with urllib.request.urlopen(req, timeout=120) as resp:
            data = resp.read()
        if hashlib.sha256(data).hexdigest() != digest:
            raise RuntimeError("Source has changed. Check the cited record before using " + url)
        with Image.open(io.BytesIO(data)) as im:
            im.verify()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise RuntimeError("Local image does not match source " + str(path))


def kodak(folder):
    spec = json.loads((ROOT / 'data' / 'kodak-sources.json').read_text(encoding='utf-8'))
    for name, item in spec.items():
        fetch(item['url'], folder / name, item['sha256'])


def prints(folder):
    for entry in PRINTS:
        name = entry['id']
        p = folder / f"{entry['met_id']}.jpg"
        fetch(entry['source'], p, entry['source_sha256'])
        plate = Image.open(p).convert('RGB').crop(entry['crop']).resize((1120,624), Image.Resampling.LANCZOS)
        x,y = entry['detail_center']
        detail = plate.crop((x-64,y-64,x+64,y+64))
        for sub, im in [('plates',plate),('details',detail)]:
            out = ROOT / 'media' / sub
            out.mkdir(exist_ok=True, parents=True)
            im.save(out / (name+'.png'),compress_level=8)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('collection', choices=['kodak','prints'])
    parser.add_argument('--folder', type=Path, help='Cache of original files')
    args = parser.parse_args()
    (kodak if args.collection == 'kodak' else prints)(args.folder or Path(args.collection))
