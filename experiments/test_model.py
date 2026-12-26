"""Scientific checks independent of the study's aggregate output files."""
import math
import unittest
import torch
from torch.nn import functional as F
from model import residual_net, split_views, objective, corrupt, psnr, ssim, fit, estimate


def convolutional_views(y):
    kernels = y.new_tensor([[[0., .5], [.5, 0.]], [[.5, 0.], [0., .5]]])
    return [F.conv2d(y, k[None, None].repeat(3, 1, 1, 1), stride=2, groups=3)
            for k in kernels]


class StudyChecks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(2)
        torch.manual_seed(54)

    def test_pair_order_and_mean(self):
        x = torch.tensor([[[[10., 12.], [20., 42.]]]])
        a, b = split_views(x).flatten().tolist()
        self.assertEqual((a,b), (16., 26.))
        self.assertEqual((a+b)/2, x.mean().item())

    def test_plane_rejects_common_noise_in_pair_difference(self):
        row = torch.arange(32).float()
        x = (0.2 + row[:, None]*.002 + row[None, :]*.006)[None, None].expand(1, 3, -1, -1)
        y = corrupt(x, 25, 1, 27, clip=False)
        a, b = split_views(y).chunk(2)
        torch.testing.assert_close(a, b)
        # A zero noise prediction is a global optimum on this exact counterexample.
        p, c = objective(torch.zeros_like, y)
        self.assertLess((p + c).item(), 1e-13)
        self.assertLess(psnr(x, y), 22.)

    def test_reference_loss_and_gradients(self):
        net = residual_net().double()
        self.assertEqual(sum(p.numel() for p in net.parameters()), 22275)
        y = torch.rand(1, 3, 18, 26, dtype=torch.float64)
        ours = objective(net, y)
        a, b = convolutional_views(y)
        sa, sb = a-net(a), b-net(b)
        da, db = convolutional_views(y - net(y))
        refs = (0.5*(F.mse_loss(sa,b)+F.mse_loss(sb,a)),
                0.5*(F.mse_loss(sa,da)+F.mse_loss(sb,db)))
        for left, right in zip(ours, refs):
            torch.testing.assert_close(left, right, rtol=1e-11, atol=1e-13)
        ga = torch.autograd.grad(sum(ours), tuple(net.parameters()))
        gb = torch.autograd.grad(sum(refs), tuple(net.parameters()))
        for a, b in zip(ga, gb):
            torch.testing.assert_close(a,b,rtol=1e-9,atol=1e-11)
        self.assertEqual(objective(net, y, consistency=False)[1].item(), 0)

    def test_statistics(self):
        x = torch.zeros(1, 3, 640, 640)
        for frac in [0., .25, .5, .75, 1.]:
            e = corrupt(x, 25, frac, 701, clip=False)
            a,b = split_views(e).flatten(1)
            self.assertAlmostEqual(float(e.std()), 25/255, delta=.001)
            self.assertAlmostEqual(float((a-b).var()), (25/255)**2*(1-frac), delta=.00012)
            self.assertAlmostEqual(float(torch.corrcoef(torch.stack([a,b]))[0,1]),
                                   2*frac/(1+frac), delta=.008)
        moved = corrupt(x, 25, 1., 701, shift=1, clip=False)
        torch.testing.assert_close(moved, torch.roll(e,(1,1),(2,3)))
        self.assertLess(abs(float(torch.corrcoef(split_views(moved).flatten(1))[0,1])), .008)

    def test_metrics(self):
        x = torch.rand(1,3,32,32)
        self.assertAlmostEqual(ssim(x,x), 1., places=10)
        self.assertAlmostEqual(psnr(x, x+.1), 20., places=5)
        black = torch.zeros_like(x)
        self.assertAlmostEqual(ssim(black, black+.1), .0001/(.01+.0001), places=7)

    def test_smoke(self):
        y = torch.rand(1,3,32,32)
        m1 = fit(y, seed=1, steps=4)
        m2 = fit(y, seed=1, steps=4)
        torch.testing.assert_close(estimate(m1,y), estimate(m2,y))


if __name__ == "__main__":
    unittest.main(verbosity=2)
