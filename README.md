# Zero-Shot Noise2Noise

**[Interactive project page](https://101yang101.github.io/zero-shot-noise2noise/)** · [Original paper](https://arxiv.org/abs/2303.11253) · [One-minute film](https://101yang101.github.io/zero-shot-noise2noise/notes.html#film) · [Wave notebook](experiments/wave.ipynb) · [Reproduction instructions](experiments/README.md)

[![A noisy and denoised detail of Hokusai's Great Wave](media/preview.jpg)](https://101yang101.github.io/zero-shot-noise2noise/)

An independent visual study of *Zero-Shot Noise2Noise: Efficient Image Denoising without any Data*, by Youssef Mansour and Reinhard Heckel, CVPR 2023, pp. 14018–14027. [DOI](https://doi.org/10.1109/CVPR52729.2023.01347) · [Authors’ notebook](https://colab.research.google.com/drive/1i82nyizTdszyHkaHBuKPbWnTzao8HF9b)

The method turns neighboring pixels in one image into two training views. What happens when the views agree on the noise as well as the image? We vary the fraction of noise shared by each 2 × 2 block. Then we shift the very same noise field by one pixel along both axes. The noise values stay fixed while their alignment with the training pairs changes.

## Follow one crest of the wave

The [article](https://101yang101.github.io/zero-shot-noise2noise/) first shows the output, then retraces the work needed to produce it. Follow the foam in Hokusai’s print from four noisy pixels to a denoised image. Each drawing starts when it comes into view and holds its last frame. The diagrams, the [one-minute film](https://101yang101.github.io/zero-shot-noise2noise/notes.html#film) and the mobile edition share the same source.

* [The two diagonals](https://101yang101.github.io/zero-shot-noise2noise/#pairing) fill one pixel in each view at row 8, column 12. In the green channel the blue pair gives (69 + 237) / 2 = 153. The red pair gives (207 + 115) / 2 = 161. Each 2 × 2 block has its own pair of values. Select any of the 256 blocks with the pointer or arrow keys. Home restores the initial block.
* [Cross-prediction](https://101yang101.github.io/zero-shot-noise2noise/#prediction) uses the model’s original inputs and signed noise estimates. At the marked site it compares restored B (158.27) with noisy A (152.89). [Scale consistency](https://101yang101.github.io/zero-shot-noise2noise/#consistency) compares that same estimate with the mean after full-resolution denoising (161.58). The diagrams, text and [worked example](https://101yang101.github.io/zero-shot-noise2noise/notes.html#one-pixel) follow your selection.
* [Browser training](https://101yang101.github.io/zero-shot-noise2noise/#lab) fits a small network on a crop. The worker receives only the noisy patch. A labeled replay keeps the first example short on slow devices. Choosing a file keeps it on the device.
* [Kodak24](https://101yang101.github.io/zero-shot-noise2noise/#results) compares the six noise settings with the paper. For the ablation, the same 24 photo pairs are followed across three training budgets. Adding the consistency term helped 18 photographs after 3,000 updates. The mean gain was 0.26 dB, smaller than the 1.06 dB in the paper.
* [Shared noise](https://101yang101.github.io/zero-shot-noise2noise/#noise) compares three networks on the same wave detail at 18 saved checkpoints. A low training loss can coexist with poor restoration. Across six prints the mean output PSNR drops from 28.70 to 20.60 dB under full sharing. [Shifting the noise](https://101yang101.github.io/zero-shot-noise2noise/#neighbors) raises the mean to 23.79 dB. This comparison holds the shared fraction at 100%.

The [technical supplement](https://101yang101.github.io/zero-shot-noise2noise/notes.html#objective) includes the equations, [all 24 matched pairs](https://101yang101.github.io/zero-shot-noise2noise/notes.html#ab-data), [six contact sheets and error maps](https://101yang101.github.io/zero-shot-noise2noise/notes.html#error-study), [an exact failure case](https://101yang101.github.io/zero-shot-noise2noise/notes.html#proof) and [the learned filters’ local responses](https://101yang101.github.io/zero-shot-noise2noise/notes.html#sensitivity). The clean references are used for generating and evaluating corruptions. They never enter the training loss.

## Verify the data

The [run table](data/scores.csv) contains 282 fits, including 144 Kodak24 reproductions, 24 paired ablations, six gallery fits and 108 additional noise experiments. The [learning curves](data/trajectories.csv) contain 6,120 measured checkpoints. Every network is fitted to a single observation. A separate [CPU replication of twelve GPU fits](data/device-check.csv) reports input and initialization hashes alongside the paired scores. These checks are excluded from the main results.

```sh
python experiments/audit.py
```

The audit uses only the Python standard library. For a check using PyTorch, the [experiment guide](experiments/README.md) explains how to replay 42 saved parameter sets, train from scratch, verify browser gradients and render the film. The [wave notebook](https://colab.research.google.com/github/101yang101/zero-shot-noise2noise/blob/main/experiments/wave.ipynb) includes a worked counterexample where the identity map achieves zero training loss on a noisy input.

## View the page offline

Download the repository, extract it and open `index.html` in a modern browser. There is no build step. All display assets, fonts, training frames, the video and the browser model are local. With scripting disabled, the figures and tables remain available with a native player in the supplement. For readers who request reduced motion, the diagrams open on their conclusions. Use the motion control in the header to pause or resume. External references and Colab require a connection. To serve it over HTTP, run `python -m http.server 8000 --bind 127.0.0.1` from this directory and open [the local preview](http://127.0.0.1:8000/).

## Attribution and scope

The denoising method belongs to Mansour and Heckel. This course project supplies an independent implementation, experiments, diagrams, code and film. The print comparisons use public-domain scans from [The Metropolitan Museum of Art’s Open Access program](https://www.metmuseum.org/hubs/open-access). [Image records and credits](data/prints.json) accompany the crops. The denoising experiments concern added synthetic noise, with no claims about physical print conservation.

The [Kodak photographs](https://r0k.us/graphics/kodak/) are retrieved separately for retraining. Source Sans 3 and Source Serif 4 are included under their respective [sans](assets/fonts/sans-OFL.txt) and [serif](assets/fonts/serif-OFL.txt) SIL Open Font Licenses. The interactive figures and film were built for this study.