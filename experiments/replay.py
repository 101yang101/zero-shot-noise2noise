"""Reconstruct the exact print experiments from non-pickled fitted parameters.

Run from the repository root. No network, training, or external datasets needed.
The released frames display 8-bit RGB. The CSV scores use the float predictions.
"""
from __future__ import annotations
import argparse
import csv
import hashlib
from pathlib import Path

import numpy as np
from PIL import Image
import torch

from model import corrupt, estimate, psnr, residual_net, ssim
from run import ROOT, get_input, jobs

WEIGHTS = ROOT / "experiments" / "weights"


def load_net(key):
    model = residual_net()
    with np.load(WEIGHTS / f"{key}.npz", allow_pickle=False) as w:
        model.load_state_dict({k: torch.from_numpy(w[k]) for k in w.files}, strict=True)
    return model.eval()


def rgb(x):
    return x.detach().clamp(0, 1).mul(255).round().byte()[0].permute(1, 2, 0).contiguous().numpy()


@torch.no_grad()
def predict_tiled(net, image, size=224):
    """Bound memory with an exact two-pixel halo (the receptive field is 5 x 5)."""
    h,w = image.shape[-2:]
    out = torch.empty_like(image)
    for top in range(0, h, size):
        for left in range(0, w, size):
            a,b = max(0,top-2),max(0,left-2)
            y1,x1 = min(h,top+size),min(w,left+size)
            prediction = estimate(net, image[:, :, a:y1+2, b:x1+2])
            out[:, :, top:y1, left:x1] = prediction[:, :, top-a:y1-a, left-b:x1-b]
    return out


def replay(job):
    x = get_input(job, None)
    y = corrupt(x, job.sigma, job.rho, job.base, shift=job.shift, clip=job.group!='probe')
    model = load_net(job.key)
    pred = predict_tiled(model, y)
    return x, y, pred


def check(job, row):
    x,y,pred = replay(job)
    digest = hashlib.sha256(rgb(x).tobytes()).hexdigest()
    assert row['rgb_sha256'] == digest, f"Reference changed for {job.key}"
    assert sum(p.numel() for p in load_net(job.key).parameters()) == 22275
    values = {}
    for ty,im in [('input',y.clamp(0,1)), ('output',pred)]:
        values[ty+'_psnr'] = psnr(x, im)
        values[ty+'_ssim'] = ssim(x, im)
    for name,value in values.items():
        # Reductions can use a different order with a different batch, tile or backend.
        tol = 1e-4 if name.endswith('psnr') else 1e-5
        assert abs(value-float(row[name]))<tol, f"{job.key} {name}: {value} vs {row[name]}"
    condition = 5 if job.shift else round(4 * job.rho)
    name = 'gallery/'+job.image if job.group == 'gallery' else f'probe/{job.image}-{condition}'
    changed = 0
    for kind,im in [('in',y),('out',pred)]:
        stored = np.array(Image.open(ROOT/'media'/f'{name}-{kind}.webp').convert('RGB'))
        diff = np.abs(stored.astype('int16') - rgb(im))
        # Float roundoff near n+0.5 can change a channel by a single code value.
        assert diff.max() <= (kind=='out') and diff.mean() < 0.0005, job.key
        changed += np.count_nonzero(diff)
    print(f"{job.key:32} {values['output_psnr']:8.4f} dB   {values['output_ssim']:.5f} SSIM"
          f"   {changed} rounded channels differ by one", flush=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--match', default='', help='Substring of a run ID, e.g. gallery-wave or probe-fuji')
    ap.add_argument('--threads',type=int,default=3)
    args = ap.parse_args()
    torch.set_num_threads(args.threads)
    with open(ROOT/'data'/'scores.csv', encoding='utf8', newline='') as f:
        rows = {r['run_id']:r for r in csv.DictReader(f)}
    selected = [j for name in ['gallery','probe'] for j in jobs(name)
                if j.repeat == 0 and args.match in j.key]
    if not selected:
        ap.error("No matching print run.")
    for job in selected:
        check(job,rows[job.key])
    print(len(selected), "published results checked")


if __name__ == '__main__':
    main()
