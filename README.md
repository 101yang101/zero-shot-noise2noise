# Zero-Shot Noise2Noise

**[Interactive project page](https://101yang101.github.io/zero-shot-noise2noise/)** · [Original paper](https://arxiv.org/abs/2303.11253) · [One-minute film](https://101yang101.github.io/zero-shot-noise2noise/media/study.mp4) · [Wave notebook](experiments/wave.ipynb) · [Reproduction instructions](experiments/README.md)

[![A noisy and denoised detail of Hokusai's Great Wave](media/preview.jpg)](https://101yang101.github.io/zero-shot-noise2noise/)

An independent visual study of *Zero-Shot Noise2Noise: Efficient Image Denoising without any Data*, by Youssef Mansour and Reinhard Heckel, CVPR 2023, pp. 14018–14027. [DOI](https://doi.org/10.1109/CVPR52729.2023.01347) · [Authors’ notebook](https://colab.research.google.com/drive/1i82nyizTdszyHkaHBuKPbWnTzao8HF9b)

The method turns neighboring pixels in one image into two training views. What happens when the views agree on the noise as well as the image? We vary the fraction of noise shared by each 2 × 2 block. Then we shift the very same noise field by one pixel along both axes. The noise values stay fixed while their alignment with the training pairs changes.

## Read the figures

* [Image comparison](https://101yang101.github.io/zero-shot-noise2noise/#viewer) — Drag the divider, zoom in, or switch to the digital reference. Six Hokusai prints each have their own fitted network.
* [Paired sampling](https://101yang101.github.io/zero-shot-noise2noise/#method) — Pick a pixel block, test a ramp and a checkerboard, and follow both paths of the consistency term.
* [Kodak24 reproduction](https://101yang101.github.io/zero-shot-noise2noise/#results) — Inspect the six noise settings and compare the full and ablated objectives on a photograph of your choice. Switch between 1,000, 2,000 and 3,000 updates to see when the mean difference changes sign.
* [Spatial dependence](https://101yang101.github.io/zero-shot-noise2noise/#noise) — Explore the shared-noise experiment and error maps. Compare the predicted and measured [spatial correlations](https://101yang101.github.io/zero-shot-noise2noise/#neighbors) across training views, then [differentiate the fitted networks](https://101yang101.github.io/zero-shot-noise2noise/#sensitivity) to see how each input pixel affects the restored center. [Replay 18 saved updates](https://101yang101.github.io/zero-shot-noise2noise/#replay) to compare the training objective with reference PSNR.
* [Browser experiment](https://101yang101.github.io/zero-shot-noise2noise/#lab) — Train a smaller network with WebAssembly. Input files stay in the browser. Export a restored patch or its measurements.

Select **Save SVG** under Figures 2, 4 or 5 to download a self-contained vector diagram with the selected block, photograph or print highlighted. The file includes a caption and the project URL. The sensitivity diagram exports all six noise settings at the selected scale.

## Verify the data

The [run table](data/scores.csv) contains 282 fits, including 144 Kodak24 reproductions, 24 paired ablations, six gallery fits and 108 additional noise experiments. The [learning curves](data/trajectories.csv) contain 6,120 measured checkpoints. Every network is fitted to a single observation. A separate [CPU replication of twelve GPU fits](data/device-check.csv) reports input and initialization hashes alongside the paired scores. These checks are excluded from the main results.

```sh
python experiments/audit.py
```

The audit uses only the Python standard library. For a check using PyTorch, the [experiment guide](experiments/README.md) explains how to replay 42 saved parameter sets, train from scratch, verify browser gradients and render the film. The [wave notebook](https://colab.research.google.com/github/101yang101/zero-shot-noise2noise/blob/main/experiments/wave.ipynb) includes a worked counterexample where the identity map achieves zero training loss on a noisy input.

## View the page offline

Download the repository, extract it and open `index.html` in a modern browser. There is no build step. All display assets, fonts, training frames, the video and the browser model are local. With scripting disabled, the core figures, tables and direct film link remain available. External references and Colab require a connection. To serve it over HTTP, run `python -m http.server 8000 --bind 127.0.0.1` from this directory and open [the local preview](http://127.0.0.1:8000/).

## Attribution and scope

The denoising method belongs to Mansour and Heckel. This course project supplies an independent implementation, experiments, diagrams, code and film. The print comparisons use public-domain scans from [The Metropolitan Museum of Art’s Open Access program](https://www.metmuseum.org/hubs/open-access). [Image records and credits](data/prints.json) accompany the crops. The denoising experiments concern added synthetic noise, with no claims about physical print conservation.

The [Kodak photographs](https://r0k.us/graphics/kodak/) are retrieved separately for retraining. Source Sans 3 and Source Serif 4 are included under their respective [sans](assets/fonts/sans-OFL.txt) and [serif](assets/fonts/serif-OFL.txt) SIL Open Font Licenses. The interactive figures and film were built for this study.
