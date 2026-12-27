# Zero-Shot Noise2Noise

**[Project page](https://101yang101.github.io/zero-shot-noise2noise/)** · [Published paper on IEEE Xplore](https://ieeexplore.ieee.org/document/10203304/) · [One-minute video](https://101yang101.github.io/zero-shot-noise2noise/notes.html#film) · [Worked example](experiments/wave.ipynb) · [Reproduction guide](experiments/README.md)

[![A noisy and denoised detail of Hokusai's Great Wave](media/preview.jpg)](https://101yang101.github.io/zero-shot-noise2noise/)

An independent reproduction and analysis of *Zero-Shot Noise2Noise: Efficient Image Denoising without any Data* by Youssef Mansour and Reinhard Heckel. CVPR 2023, pp. 14018–14027. [DOI](https://doi.org/10.1109/CVPR52729.2023.01347) · [Authors’ code](https://colab.research.google.com/drive/1i82nyizTdszyHkaHBuKPbWnTzao8HF9b)

Zero-Shot Noise2Noise (ZS-N2N) fits a denoiser to a single noisy image. The method constructs two views of the scene from disjoint sets of pixels and uses each view to supervise predictions from the other. We reproduced the Kodak24 experiments and studied what happens when the noise in one view becomes predictable from the other.

## From a pixel pair to a denoised image

The [illustrated example](https://101yang101.github.io/zero-shot-noise2noise/#pairing) follows one location on the crest of Hokusai’s *Under the Wave off Kanagawa*. The same location is marked throughout the sampling diagram, the two loss calculations and the [numerical example](https://101yang101.github.io/zero-shot-noise2noise/notes.html#one-pixel). Select any of the 256 blocks with the pointer or arrow keys. Home restores the original selection.

* **Downsampling.** Each diagonal of a 2 × 2 block contributes one RGB pixel to its corresponding view. At row 8, column 12, the displayed green values are (69 + 237) / 2 = 153 in A and (207 + 115) / 2 = 161 in B. Before rounding the four inputs, the means are approximately 152.89 and 161.13.
* **Training objective.** For the B-to-A prediction, the [residual loss](https://101yang101.github.io/zero-shot-noise2noise/#prediction) compares the denoised value in B (158.27) with the noisy value in A (152.89). The [consistency loss](https://101yang101.github.io/zero-shot-noise2noise/#consistency) compares that same estimate with the mean of the corresponding pixels denoised at full resolution (161.58). Both terms also apply in the other direction.
* **[Browser demonstration](https://101yang101.github.io/zero-shot-noise2noise/#lab).** A smaller network trains on one 96 × 96 patch. Only the noisy patch enters the optimizer. The page labels prerecorded results on slower devices. Images chosen from the reader’s device stay local.

## Experimental results

* **[Kodak24 reproduction](https://101yang101.github.io/zero-shot-noise2noise/#results).** Across six noise settings, the mean absolute difference between our mean PSNR values and those in Table 1 was 0.18 dB. For Gaussian noise at σ = 25, after 3,000 updates, adding the consistency loss improved PSNR for 18 of 24 images, with a mean gain of 0.26 dB across all 24 pairs. The corresponding difference in Supplementary Table 5 was 1.06 dB.
* **[Spatially correlated noise](https://101yang101.github.io/zero-shot-noise2noise/#noise).** We held the marginal noise variance fixed and varied the fraction shared by pixels in each 2 × 2 block. Across six prints, mean PSNR fell from 28.70 dB under independent noise to 20.60 dB with fully shared noise. A [one-pixel shift along each axis](https://101yang101.github.io/zero-shot-noise2noise/#neighbors) of the same shared noise field raised the mean to 23.79 dB. Each print contributes three paired trials.

The [technical supplement](https://101yang101.github.io/zero-shot-noise2noise/notes.html#objective) includes the equations, [all 24 matched pairs](https://101yang101.github.io/zero-shot-noise2noise/notes.html#ab-data), [six contact sheets and error maps](https://101yang101.github.io/zero-shot-noise2noise/notes.html#error-study), [an exact failure case](https://101yang101.github.io/zero-shot-noise2noise/notes.html#proof) and [the local sensitivity of the denoiser](https://101yang101.github.io/zero-shot-noise2noise/notes.html#sensitivity). The clean references are used for generating and evaluating corruptions. They never enter the training loss.

## Verify the data

The [run table](data/scores.csv) contains 282 fits, including 144 Kodak24 reproductions, 24 paired ablations, six gallery fits and 108 additional noise experiments. The [learning curves](data/trajectories.csv) contain 6,120 measured checkpoints. Every network is fitted to a single observation. A separate [CPU replication of twelve GPU fits](data/device-check.csv) reports input and initialization hashes alongside the paired scores. These checks are excluded from the main results.

```sh
python experiments/audit.py
```

The audit uses only the Python standard library. For a check using PyTorch, the [experiment guide](experiments/README.md) explains how to replay 42 saved parameter sets, train from scratch, verify browser gradients and render the video. The [wave notebook](https://colab.research.google.com/github/101yang101/zero-shot-noise2noise/blob/main/experiments/wave.ipynb) includes a worked counterexample where the identity map achieves zero training loss on a noisy input.

## View the page offline

Download the repository, extract it and open `index.html` in a modern browser. There is no build step. All display assets, fonts, training frames, the video and the browser model are local. With scripting disabled, the figures and tables remain available with a native player in the supplement. For readers who request reduced motion, the diagrams open on their conclusions. Use the motion control in the header to pause or resume. External references and Colab require a connection. To serve it over HTTP, run `python -m http.server 8000 --bind 127.0.0.1` from this directory and open [the local preview](http://127.0.0.1:8000/).

## Attribution and scope

The denoising method belongs to Mansour and Heckel. This course project supplies an independent implementation, experiments, diagrams, code and video. The print comparisons use public-domain scans from [The Metropolitan Museum of Art’s Open Access program](https://www.metmuseum.org/hubs/open-access). [Image records and credits](data/prints.json) accompany the crops. The denoising experiments concern added synthetic noise, with no claims about physical print conservation.

The [Kodak photographs](https://r0k.us/graphics/kodak/) are retrieved separately for retraining. Source Sans 3 and Source Serif 4 are included under their respective [sans](assets/fonts/sans-OFL.txt) and [serif](assets/fonts/serif-OFL.txt) SIL Open Font Licenses. The interactive figures and video were built for this study.