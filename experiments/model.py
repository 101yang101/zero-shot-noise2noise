"""Independent PyTorch implementation of Mansour & Heckel, CVPR 2023, Sec. 3.2.

The authors' public notebook fixes the channel count, activation and Adam schedule.
https://colab.research.google.com/drive/1i82nyizTdszyHkaHBuKPbWnTzao8HF9b
"""
from __future__ import annotations
import math
import torch
from torch import nn
import torch.nn.functional as F

NHWC = torch.channels_last


def residual_net(width=48):
    """Predict noise in an RGB image. The final projection has no activation."""
    return nn.Sequential(
        nn.Conv2d(3, width, 3, padding=1), nn.LeakyReLU(0.2, inplace=True),
        nn.Conv2d(width, width, 3, padding=1), nn.LeakyReLU(0.2, inplace=True),
        nn.Conv2d(width, 3, 1)
    ).to(memory_format=NHWC)


def split_views(y):
    """Return D1 and D2 in the batch dimension. No overlap across blocks."""
    if y.size(-1) % 2 or y.size(-2) % 2:
        raise ValueError("Both dimensions must be even.")
    first = (y[:, :, ::2, 1::2] + y[:, :, 1::2, ::2]) * 0.5
    second = (y[:, :, ::2, ::2] + y[:, :, 1::2, 1::2]) * 0.5
    return torch.cat((first, second), dim=0).contiguous(memory_format=NHWC)


def objective(net, y, *, consistency=True, views=None, targets=None):
    """Eqs. 4 and 6. Batch means already include the factor of one half."""
    if views is None:
        views = split_views(y)
    if targets is None:
        targets = torch.cat(views.chunk(2)[::-1], dim=0)
    g_small = views - net(views)
    pair_loss = F.mse_loss(g_small, targets)
    if consistency:
        g_full = y - net(y)
        # Both paths carry gradients. No detach and no clipping during training.
        scale_loss = F.mse_loss(g_small, split_views(g_full))
    else:
        scale_loss = y.new_zeros(())
    return pair_loss, scale_loss


@torch.no_grad()
def estimate(net, y):
    return (y - net(y)).clamp(0, 1)


def fit(y, *, seed, steps=3000, consistency=True, patch=None, report=None,
        checkpoints=()):
    """The only data argument is the noisy image. There is no validation selection."""
    torch.manual_seed(seed)
    # Initialize on the CPU from the same generator for all backends.
    net = residual_net().to(device=y.device)
    assert sum(p.numel() for p in net.parameters()) == 22275
    opt = torch.optim.Adam(net.parameters(), lr=1e-3)
    lr = torch.optim.lr_scheduler.StepLR(opt, step_size=1000, gamma=0.5)
    if patch:
        coords = torch.Generator().manual_seed(seed + 104729)
        # Even origins keep a fixed downsampling grid across all updates.
        yy = (2 * torch.randint((y.size(2) - patch)//2 + 1, (steps,), generator=coords)).tolist()
        xx = (2 * torch.randint((y.size(3) - patch)//2 + 1, (steps,), generator=coords)).tolist()
    else:
        views = split_views(y)
        targets = torch.cat(views.chunk(2)[::-1], dim=0)
    for t in range(1, steps + 1):
        if patch:
            top, left = yy[t-1], xx[t-1]
            frame = y[:, :, top:top+patch, left:left+patch].contiguous(memory_format=NHWC)
            parts = objective(net, frame, consistency=consistency)
        else:
            parts = objective(net, y, consistency=consistency, views=views, targets=targets)
        opt.zero_grad(set_to_none=True)
        (parts[0] + parts[1]).backward()
        opt.step()
        lr.step()
        if y.device.type == 'xpu' and t % 100 == 0:
            torch.xpu.synchronize()
        if report is not None and (t in checkpoints or t == steps):
            # Evaluate after t updates. Scoring never changes the parameters.
            with torch.no_grad():
                report(t, net)
    return net


def corrupt(x, sigma, rho, seed, *, shift=0, clip=True):
    """Mix independent RGB noise with one common RGB draw per 2-by-2 block.

    rho is the pre-clipping fraction of noise variance that is shared.
    A periodic (1,1) shift moves the noise grid while leaving image and D fixed.
    """
    rng = torch.Generator().manual_seed(seed)
    independent = torch.randn(x.shape, generator=rng)
    block_shape = (*x.shape[:2], x.shape[2]//2, x.shape[3]//2)
    shared = torch.randn(block_shape, generator=rng)
    shared = shared.repeat_interleave(2, 2).repeat_interleave(2, 3)
    if shift:
        shared = torch.roll(shared, shifts=(shift, shift), dims=(2, 3))
    e = (sigma / 255) * (math.sqrt(1 - rho)*independent + math.sqrt(rho)*shared)
    obs = x + e
    return (obs.clamp(0, 1) if clip else obs).contiguous(memory_format=NHWC)


def psnr(x, y):
    return -10 * math.log10((x.double() - y.double()).square().mean().item())


@torch.no_grad()
def ssim(x, y):
    """Wang et al. SSIM. Valid 11x11 Gaussian, sigma 1.5, population moments."""
    a, b = x.double(), y.double()
    u = torch.arange(-5, 6, dtype=torch.float64)
    g = torch.exp(-0.5 * (u / 1.5).square())
    g /= g.sum()
    # Separable valid filtering across channels, no border padding.
    v = torch.cat((a, b, a*a, b*b, a*b), dim=0).flatten(0, 1)[:, None]
    v = F.conv2d(v, g[None, None, None, :])
    v = F.conv2d(v, g[None, None, :, None])
    ma, mb, aa, bb, ab = v.chunk(5)
    num = (2*ma*mb + 0.01**2) * (2*(ab - ma*mb) + 0.03**2)
    den = (ma*ma + mb*mb + 0.01**2) * (aa + bb - ma*ma - mb*mb + 0.03**2)
    return (num / den).mean().item()
