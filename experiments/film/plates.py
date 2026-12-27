"""Make the illustrated forward passes from the fitted Great Wave network.

Run from the repository root. Nothing is optimized here. The two paths in the
consistency figure use the same weights, before any clipping or quantization.
Only display copies are converted to eight-bit RGB.
"""
from pathlib import Path
import sys
import numpy as np
from PIL import Image
import torch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from replay import replay, load_net, rgb
from model import split_views
from run import ROOT, jobs

dest = ROOT / 'media' / 'lesson'
x, y = 416, 180
half = 128


def cut(im, scale=2):
    return im[..., (y-half)//scale:(y+half)//scale, (x-half)//scale:(x+half)//scale]


def image(key, array):
    Image.fromarray(array).save(dest/(key+'.webp'), lossless=True, method=6)


@torch.inference_mode()
def render():
    torch.set_num_threads(3)
    dest.mkdir(parents=True, exist_ok=True)
    job = next(j for j in jobs("gallery") if j.image == "wave")
    _, observation, _ = replay(job)
    net = load_net(job.key)
    views = split_views(observation)
    cleaned = observation - net(observation)
    small = views - net(views)
    coarse = split_views(cleaned)
    image('input', rgb(cut(observation, 1)))
    image('output', rgb(cut(cleaned, 1)))
    sample = rgb(cut(observation, 1))[126:128,134:136,1]
    assert sample.tolist() == [[207,69],[237,115]], sample
    for j, tag in enumerate(('a', 'b')):
        im = views[j:j+1]
        image(tag, rgb(cut(im)))
        image('clean-'+tag, rgb(cut(small[j:j+1])))
        image('mean-'+tag, rgb(cut(coarse[j:j+1])))
        # Only the signed residual display is amplified, for legibility.
        image('noise-'+tag, rgb(.5+2*cut(net(im))))
        # Four actual channels per hidden layer. Each map has its own
        # 2nd--98th percentile contrast stretch for illustration.
        for layer, act in enumerate((net[:2](im),net[:4](im))):
            f = cut(act)[0].numpy()
            order = np.argsort(-f.std(axis=(1,2)))[:4]
            back = []
            for k in order:
                z = f[k]
                a, b = np.percentile(z,[2,98])
                coeff = np.clip((z-a)/max(1e-9,b-a),0,1)[...,None]
                back.append((np.array([24,57,82])*coeff+np.array([251,246,228])*(1-coeff)).round().astype('uint8'))
            image('layer'+str(layer+1)+'-'+tag, np.concatenate(back, axis=1))
            print(tag,layer+1,order.tolist())
    # Check the downsampling origin independently in both directions.
    d = cut(observation,1)
    for v, manual in zip(cut(views), ((d[:,:,1::2,::2]+d[:,:,::2,1::2])/2,(d[:,:,::2,::2]+d[:,:,1::2,1::2])/2)):
        torch.testing.assert_close(v, manual[0], rtol=0,atol=0)
    y8 = rgb(observation)
    displayed = np.asarray(Image.open(ROOT/'media/gallery/wave-in.webp').convert('RGB'))
    assert np.array_equal(y8, displayed)
    print("Input, block location, both paths and view alignment checked.")


if __name__ == '__main__':
    render()
