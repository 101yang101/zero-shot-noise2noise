"""Check the CPU inputs and starting weights used by the first twelve Kodak fits.

Run once in each environment. No optimization or accelerator device is needed.
"""
import argparse
import csv
import hashlib
from pathlib import Path
import torch

from model import corrupt, residual_net
from run import get_input, jobs


def digest(*tensors):
    h = hashlib.sha256()
    for x in tensors:
        h.update(x.detach().cpu().contiguous().numpy().astype('<f4', copy=False).tobytes())
    return h.hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--kodak', type=Path, default=Path('kodak'))
    args = parser.parse_args()
    torch.set_num_threads(1)
    with args.output.open('w', encoding='utf8', newline='') as dest:
        fields = ['image','observation_sha256','initial_parameters_sha256']
        writer = csv.DictWriter(dest, fieldnames=fields, lineterminator='\n')
        writer.writeheader()
        for j in list(jobs('kodak'))[:12]:
            x = get_input(j, args.kodak)
            y = corrupt(x, j.sigma, j.rho, j.base)
            torch.manual_seed(j.base+1)
            net = residual_net()
            writer.writerow(dict(image=j.image, observation_sha256=digest(y),
                                 initial_parameters_sha256=digest(*net.parameters())))
    print(torch.__version__, 'wrote', args.output)


if __name__ == '__main__':
    main()
