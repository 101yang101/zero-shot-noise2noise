"""Reproduce the independent runs, with one directory per fitted image.

See README.md for data provenance, exact experiment presets and commands.
Output is resumable. Use a new output directory if changing the protocol.
"""
from __future__ import annotations
import argparse
import dataclasses
from dataclasses import dataclass
import hashlib
import json
from pathlib import Path
import time

import numpy as np
from PIL import Image
import torch

from model import NHWC, corrupt, estimate, fit, objective, psnr, split_views, ssim

ROOT = Path(__file__).resolve().parents[1]
SCENES = ['wave', 'fuji', 'wheel', 'wind', 'bay', 'fisher']
CHECKPOINTS = (1, 2, 5, 10, 20, 30, 50, 75, 100, 150, 200, 300, 400, 500, 750,
               1000, 1250, 1500, 1750, 2000, 2250, 2500, 2750, 3000)


@dataclass(frozen=True)
class Job:
    group: str
    image: str
    base: int
    sigma: int = 25
    steps: int = 3000
    rho: float = 0.
    shift: int = 0
    consistency: bool = True
    patch: int | None = None
    repeat: int = 0

    @property
    def key(self):
        if self.group == "poisson":
            return f"poisson-{self.image}-l{self.sigma}-full"
        if self.group == "kodak":
            return f"kodak-{self.image}-s{self.sigma}-" + ("full" if self.consistency else "pair")
        if self.group == "probe":
            return f"probe-{self.image}-r{int(100*self.rho):03}-d{self.shift}-n{self.repeat}"
        return f"{self.group}-{self.image}-s{self.sigma}"


def jobs(preset):
    if preset.startswith('poisson'):
        for i in range(1, 25):
            # sigma stores the count scale lambda for this family only.
            yield Job('poisson', f'kodim{i:02}', 20000 + 10*i, sigma=int(preset[7:]))
    elif preset in ('kodak', 'ablation', 'low', 'high'):
        sigma = {'low': 10, 'high': 50}.get(preset, 25)
        for i in range(1, 25):
            yield Job("kodak", f"kodim{i:02}", 20000 + 10*i, sigma=sigma,
                      consistency=preset != 'ablation')
    elif preset == 'gallery':
        for i, name in enumerate(SCENES):
            yield Job('gallery', name, 30000 + 10*i, patch=128)
    elif preset == 'probe':
        for r in range(3):
            for i, name in enumerate(SCENES):
                for rho, shift in [(0., 0), (.25, 0), (.5, 0), (.75, 0), (1., 0), (1., 1)]:
                    yield Job('probe', name, 40000 + 100*i + 10*r, steps=1500,
                              rho=rho, shift=shift, repeat=r)
    else:
        raise ValueError(preset)


def read_image(path):
    im = Image.open(path).convert("RGB")
    return torch.from_numpy(np.asarray(im).copy()).permute(2, 0, 1)[None].to(torch.float32) / 255


def write_image(path, pixels):
    pixels = (pixels.detach().clamp(0, 1) * 255).round().byte()
    Image.fromarray(pixels[0].permute(1, 2, 0).numpy()).save(path, compress_level=7)


def get_input(job, kodak):
    if job.group in ('kodak', 'poisson'):
        img = read_image(kodak / (job.image + ".png"))
        row, col = [(s-256)//2 for s in img.shape[2:]]
        img = img[:, :, row:row+256, col:col+256]
    else:
        folder = 'plates' if job.group == 'gallery' else 'details'
        img = read_image(ROOT / "media" / folder / (job.image + ".png"))
    return img.contiguous(memory_format=NHWC)


def run(job, kodak, out, device='cpu'):
    dest = out / job.key
    dest.mkdir(exist_ok=True, parents=True)
    record = dest / "metrics.json"
    if record.exists():
        if json.loads(record.read_text(encoding="utf8"))["setting"] != dataclasses.asdict(job):
            raise RuntimeError(f"Incompatible cached settings in {record}")
        return
    x = get_input(job, kodak)
    if job.group == 'poisson':
        rng = torch.Generator().manual_seed(job.base)
        y = (torch.poisson(x*job.sigma, generator=rng)/job.sigma).contiguous(memory_format=NHWC)
    else:
        y = corrupt(x, job.sigma, job.rho, job.base, shift=job.shift, clip=job.group != 'probe')
    rgb = (255*x[0]).round().byte().permute(1, 2, 0).contiguous().numpy()
    sha = hashlib.sha256(rgb.tobytes()).hexdigest()
    e1, e2 = split_views(y - x).flatten(1).double()
    corr = torch.corrcoef(torch.stack([e1, e2]))[0, 1].item()
    baseline = y.clamp(0, 1)
    row = dict(key=job.key, device=device, setting=dataclasses.asdict(job), noise_seed=job.base,
               init_seed=job.base+1, size=list(x.shape[2:]), rgb_sha256=sha,
               input_psnr=psnr(x, baseline), input_ssim=ssim(x, baseline),
               raw_input_psnr=psnr(x, y), pair_corr=corr, trace=[])
    save_media = job.group in ('gallery', 'probe') and job.repeat == 0
    if save_media:
        write_image(dest / "input.png", baseline)
    print(f"> {job.key}  {time.strftime('%H:%M:%S')}  input {row['input_psnr']:.3f}", flush=True)
    start = time.monotonic()
    train_y = y.to(device)

    @torch.no_grad()
    def log(t, network):
        pred = estimate(network, train_y).cpu()
        pair, scale = objective(network, train_y, consistency=job.consistency)
        score = psnr(x, pred)
        row["trace"].append(dict(step=t, psnr=score, pair=pair.item(), scale=scale.item()))
        if t % 500 == 0 or t == 100:
            print(f"  step {t:4}: {score:6.3f} dB, {time.monotonic()-start:.1f}s", flush=True)
        if save_media and (job.group == 'probe' or job.image == 'wave'):
            if job.group == 'gallery':
                # Store only the sampled detail at intermediate steps.
                h, w = x.shape[2:]
                pred_detail = pred[:,:,h//2-96:h//2+96, w//3-96:w//3+96]
            else:
                pred_detail = pred
            write_image(dest / f"step-{t:04}.png", pred_detail)
        if t == job.steps:
            row.update(output_psnr=score, output_ssim=ssim(x, pred))
            if save_media:
                write_image(dest / "output.png", pred)
                np.save(dest / 'float-output.npy', pred.cpu().numpy())

    net = fit(train_y, seed=job.base+1, steps=job.steps, consistency=job.consistency,
              patch=job.patch, report=log, checkpoints=CHECKPOINTS)
    if save_media:
        # Numeric tensors only. Browser assets never load pickled objects.
        np.savez_compressed(dest / 'weights.npz', **{k: v.cpu().numpy() for k,v in net.state_dict().items()})
    tmp = record.with_suffix('.tmp')
    tmp.write_text(json.dumps(row, indent=2), encoding='utf8')
    tmp.replace(record)
    print(f"  done {job.key}, {row['output_psnr']:.4f} dB", flush=True)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('preset', nargs='+', choices=['kodak','ablation','gallery','probe','low','high','poisson50','poisson25','poisson10'])
    cli.add_argument('--out', type=Path, default=Path('runs'))
    cli.add_argument('--kodak', type=Path, default=Path('kodak'))
    cli.add_argument('--threads', type=int, default=6)
    cli.add_argument('--device', choices=['cpu', 'xpu', 'cuda'], default='cpu')
    cli.add_argument('--start', type=int, default=0, help='Skip the first n matching jobs')
    cli.add_argument('--match', default='', help="Run keys containing this string")
    cli.add_argument('--limit', type=int)
    cli.add_argument('--list', action='store_true')
    args = cli.parse_args()
    torch.set_num_threads(args.threads)
    torch.set_num_interop_threads(1)
    queue = [j for p in args.preset for j in jobs(p) if args.match in j.key]
    for job in queue[args.start:][:args.limit]:
        if args.list:
            print(job.key)
        else:
            run(job, args.kodak, args.out, args.device)


if __name__ == '__main__':
    main()
