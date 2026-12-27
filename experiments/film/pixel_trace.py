"""Recompute the 256 linked examples in the figures from the fitted model.

The 32-pixel crop is for display only. Inference always runs on the full
observation and both full views. Work in floating point until the final export.
"""
from pathlib import Path
import json
import sys
import numpy as np
from PIL import Image
import torch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from model import split_views
from replay import load_net, replay, rgb
from run import ROOT, jobs

X, Y = 400, 164       # zero-based origin of the 32 x 32 source crop
X2, Y2 = X // 2, Y // 2
out = ROOT / "data" / "pixel-trace.js"
prefix = "// Generated from gallery-wave-s25 by experiments/film/pixel_trace.py.\nwindow.PIXEL_TRACE = "


def field(t, full=False):
    # The same lattice in the input and each downsampled view.
    x, y, n = (X, Y, 32) if full else (X2, Y2, 16)
    return (t[:, 1, y:y+n, x:x+n] * 255).double().numpy()


def check_plate(name, array, full=False):
    img = np.asarray(Image.open(ROOT / "media" / "lesson" / (name+".webp")).convert("RGB"))
    pad = 112 if full else 56
    n = 32 if full else 16
    assert img.shape == (pad*2+n, pad*2+n, 3)
    e = np.abs(img[pad:pad+n, pad:pad+n, 1].astype(float) - array.clip(0, 255))
    assert e.max() <= 0.5002, (name, e.max())


@torch.inference_mode()
def measure():
    torch.set_num_threads(3)
    job = next(j for j in jobs("gallery") if j.image == "wave")
    _, noisy, _ = replay(job)
    net = load_net(job.key)
    both = split_views(noisy)
    residual = net(both)
    restored = both - residual
    denoised = noisy - net(noisy)
    after = split_views(denoised)
    src, clean = field(noisy, True)[0], field(denoised, True)[0]
    means, noise, small, coarse = map(field, (both, residual, restored, after))
    check_plate('input', src, True)
    check_plate('output', clean, True)
    for i, tag in enumerate(('a','b')):
        for stem, values in [('', means), ('clean-', small), ('mean-', coarse)]:
            check_plate(stem+tag, values[i])
        check_plate('noise-'+tag, 127.5 + 2*noise[i])
    # Verify displayed source integers separately from floating point estimates.
    source_rgb = rgb(noisy)[Y:Y+32, X:X+32, :]
    assert source_rgb[14:16,22:24,1].tolist() == [[207,69],[237,115]]
    def corners(block, x, y):
        return block[2*y:2*y+2, 2*x:2*x+2].ravel().tolist()
    rows = []
    for y in range(16):
        row = []
        for x in range(16):
            raw, full = corners(src, x, y), corners(clean, x, y)
            record = {'input': raw, 'denoised': full}
            for i, (tag, a, b) in enumerate((('a',1,2),('b',0,3))):
                v, f, g, d = (arr[i,y,x] for arr in (means,noise,small,coarse))
                assert abs((raw[a]+raw[b])/2-v) < .00005
                assert abs(v-f-g) < .00005
                assert abs((full[a]+full[b])/2-d) < .00005
                record[tag] = [v,f,g,d]  # input, residual, g(view), D(g(y))
            row.append({k:[round(float(z),5) for z in v] for k,v in record.items()})
        rows.append(row)
    return rows


if __name__ == '__main__':
    data = measure()
    if '--verify' in sys.argv:
        payload = out.read_text('utf8').removeprefix(prefix).strip().removesuffix(';')
        saved = json.loads(payload)
        for key in ['input','denoised','a','b']:
            def values(grid):
                return np.array([[record[key] for record in row] for row in grid])
            np.testing.assert_allclose(values(saved), values(data), atol=.002, rtol=0)
        print("Verified all 256 source blocks, both views and both loss paths.")
    else:
        out.write_bytes((prefix + json.dumps(data, separators=(',',':')) + ";\n").encode('utf8'))
    print("Row 8, column 12", data[7][11])
