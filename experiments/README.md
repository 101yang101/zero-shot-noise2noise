# Reproducing the measurements

This is an independent implementation of Mansour and Heckel, [Zero-Shot Noise2Noise](https://ieeexplore.ieee.org/document/10203304/), CVPR 2023. See the [authors’ notebook](https://colab.research.google.com/drive/1i82nyizTdszyHkaHBuKPbWnTzao8HF9b) for their code. The [project page](https://101yang101.github.io/zero-shot-noise2noise/) separates the Kodak24 replication from the print gallery and the controlled noise experiment.

Run commands from the repository root. No package installation is needed to view the site. To inspect the published measurements with Python 3.10 or newer and its standard library, run

```sh
python experiments/audit.py
```

This checks that the tabular data, browser records, seeds, paired conditions and saved checkpoints agree. It recomputes all six Kodak24 means, the paired ablation and the shared-noise results.

## Reconstruct a published result

Start with the [wave notebook](wave.ipynb) or [open it in Colab](https://colab.research.google.com/github/101yang101/zero-shot-noise2noise/blob/main/experiments/wave.ipynb). It derives an exact failure case, checks a displacement control and visualizes the error. The notebook uses Matplotlib in addition to the packages below. Its default path replays the released networks on CPU. Enable `REFIT` to train from scratch.

The image data and the 42 parameter sets behind the interactive comparisons are included. Each parameter set belongs to one observation. The trained networks are useful for checking the displayed results on those observations.

For the Python experiments, use an isolated environment. We used Python 3.12 with the versions in [requirements.txt](requirements.txt). Install the appropriate PyTorch build for your platform from [PyTorch](https://pytorch.org/get-started/locally/) if necessary.

```sh
python -m pip install -r experiments/requirements.txt
python experiments/test_model.py
python experiments/replay.py --match gallery-wave
python experiments/replay.py --match probe-wave
python experiments/replay.py
```

The first replay checks the large wave image. The second checks the six conditions on the 128 × 128 wave detail. The last checks every displayed print reconstruction, all 72 error maps and their mean absolute errors. It regenerates the noise, opens the numeric arrays with pickling disabled, runs the network and compares the scores and pixels to the published files. A two-pixel halo around each inference tile covers the network’s full receptive field. The checks allow small floating-point differences across convolution implementations.

## Fit from scratch

A single 128 × 128 experiment needs no download. The following example creates a separate output folder.

```sh
python experiments/run.py probe --match probe-wave-r100-d1-n0 --out example
```

To train all conditions, first fetch the [Kodak Lossless True Color Image Suite](https://r0k.us/graphics/kodak/). The loader verifies each original file against [kodak-sources.json](../data/kodak-sources.json). If the host is unavailable, put the matching 24 PNG files in `kodak/` and rerun the verification. The original photographs stay with their source.

```sh
python experiments/prepare.py kodak
python experiments/run.py low high poisson50 poisson25 poisson10 --device xpu --threads 2
python experiments/run.py kodak ablation --device xpu --threads 2
python experiments/run.py gallery probe --threads 3
python experiments/dependence.py
python experiments/export.py runs
python experiments/sensitivity.py
python experiments/audit.py
```

The commands above match the hardware used for our experiments on Intel Arc 130T (Kodak24, Python 3.12.7, PyTorch 2.12.1+xpu) and CPU (prints, Python 3.12.13, PyTorch 2.12.1+cpu). For a CPU-only run, remove both `--device xpu` flags. A compatible CUDA build can use `--device cuda`. The seeds and initial parameters are generated on CPU. Exact final scores can vary with hardware, PyTorch version and parallel reductions. Keep both sides of an ablation on the same backend. The device of every published fit is recorded in [scores.csv](../data/scores.csv).

A full run involves 282 separate optimizations. Inspect the queue with `--list`, filter run IDs with `--match`, or take a disjoint range with `--start` and `--limit`. A completed fit is marked by an atomically written `metrics.json`. Rerunning the same command skips completed settings. Use a fresh `--out` when changing code, input data or protocols. Avoid launching two writers for the same run ID.

| Preset | Observations | Noise | Updates per fit | Training area |
| --- | ---: | --- | ---: | --- |
| `low`, `kodak`, `high` | 24 each | Gaussian σ = 10, 25, 50 | 3,000 | 256 × 256 center crop |
| `poisson50`, `poisson25`, `poisson10` | 24 each | Poisson λ = 50, 25, 10 | 3,000 | 256 × 256 center crop |
| `ablation` | 24 | Gaussian σ = 25, residual loss alone | 3,000 | Same observations and initializations as `kodak` |
| `gallery` | 6 | Gaussian σ = 25 | 3,000 | One random 128 × 128 window per update |
| `probe` | 6 × 3 trials × 6 conditions | Gaussian σ = 25, shared variance and grid offset | 1,500 | 128 × 128 print detail |

### Optional cross-device check

We ran 12 additional CPU fits on Kodak images 01–12 at Gaussian σ = 25. They use the full objective and identical random seeds. These runs are stored separately from the main 282 fits. To reproduce this check after the main runs, use a CPU build of PyTorch for the first two commands, then the XPU build for the last three. Both environments should use the same data paths.

```sh
python experiments/run.py kodak --limit 12 --threads 6 --out cpu-check
python experiments/fingerprints.py cpu-check/cpu-initial.csv
python experiments/fingerprints.py cpu-check/xpu-initial.csv
python experiments/export.py runs --cpu-check cpu-check
python experiments/audit.py
```

The fingerprint script regenerates the observation and initial weights on CPU in each environment. It hashes contiguous little-endian float32 bytes. The export checks that the hashes match and records the [paired results](../data/device-check.csv) and [288 CPU checkpoints](../data/device-steps.csv). This comparison describes numerical differences between the two sets of runs. It does not estimate run-to-run variation on either device.

### Network and objective

[model.py](model.py) implements the two diagonal means using strided slices. For each block in row-major order `a, b, c, d`, the views are `A = (b + c)/2` and `B = (a + d)/2`. The CNN estimates noise with three convolutions, 3→48 (3 × 3), 48→48 (3 × 3) and 48→3 (1 × 1). All have biases. The first two use LeakyReLU with negative slope 0.2. The network contains 22,275 parameters.

For the estimate `g(z) = z − f(z)`, the residual loss (Eq. 4) compares `g(A)` to `B` and `g(B)` to `A`. The consistency loss (Eq. 6) compares the denoised views to the corresponding diagonal means of `g(y)`. Each term averages the two MSE values, implemented by stacking the directions along the batch dimension. The terms have equal weight and both paths carry gradients. The unit tests compare the loss values and gradients with an explicit grouped-convolution implementation.

Adam starts at 0.001 with default moment parameters. StepLR halves the rate after every 1,000 updates. Every reported reconstruction uses the last update. The clean reference is available only for synthesizing observations and evaluation. It never enters the optimizer, and there is no early stopping or test-time ensemble.

### Noise and evaluation

* RGB values lie in [0, 1]. Gaussian σ is measured in eight-bit units. The benchmark and gallery clip Gaussian observations before fitting. Poisson observations are drawn as Poisson(λx)/λ and remain unbounded during fitting.
* The probe keeps Gaussian observations unbounded to preserve the specified noise covariance. The five aligned conditions mix white noise and an independent draw shared by four pixels. The respective variance fractions are 1 − ρ and ρ. The sixth condition shifts the fully shared field one pixel along both axes, with periodic wraparound. The sampling grid and the reference never move.
* Input and output scores use clipped floating-point RGB values. PSNR is −10 log₁₀(MSE) for unit range. SSIM uses valid 11 × 11 separable Gaussian windows with standard deviation 1.5, population moments and constants 0.01² and 0.03². We average windows and channels, then give each image equal weight. Display assets are rounded to eight bits only after scoring. For the optional error maps in the supplement, we take absolute differences between those displayed bytes and the reference, divide by 255 and average RGB channels. A fixed ramp saturates at 0.20. The accompanying MAE averages all values without saturating them. The notebook uses the corresponding floating-point arrays before rounding.
* Within each print and trial, the six probe conditions share the underlying noise draws and initialization. Figures average the three trials of each print before computing the sample standard deviation across the six print means. The displayed images always use trial 1 (index 0). The probe is a controlled example of spatial dependence. It cannot characterize all camera noise.

### Cross-view correlations

[dependence.py](dependence.py) regenerates the noise fields of the 18 aligned and 18 displaced observations at ρ = 1. It performs no optimization. In [dependence.csv](../data/dependence.csv), each compass heading gives the Pearson correlation between the noise in A and the noise at that displacement in B. We use periodic boundaries, pool RGB samples within a field and average the 18 per-field correlations for display.

After a one-pixel shift in each dimension, the two diagonal means sample disjoint draws at matching positions. Each cardinal neighbor in B shares one draw with the center of A. The corresponding correlations are 0 and ½. Let T be the noise at the center in A, and S the sum of the four cardinal neighbors in B. The two draws in T enter S twice each. Its other four draws enter once each. The variances of T and S are s²/2 and 3s², with covariance s². Predicting T by S/3 gives an expected squared error of s²/6. The `reduction` column is one minus the ratio of that predictor’s empirical MSE to the empirical mean square of T in each field. For the aligned control, this same four-neighbor rule increases MSE in expectation by 4/9. This is an analysis of synthetic noise alone.

### Which pixels influence the trained model?

[sensitivity.py](sensitivity.py) uses the 36 stored networks for trial 1 of the print study. It evaluates the unbounded restored image `g(z) = z - f(z)` with weights held fixed. For an interior position p, channel c and displacement d, the quantity is the signed derivative of `g(z)[p,c]` with respect to `z[p+d,c]`. It includes the skip connection. Offsets are relative to the output, positive down and right. Only same-channel derivatives are included. The displayed map averages RGB channels, spatial positions and six prints equally. The two downsampled views also have equal weight. Each scale uses its own pixel units.

Two 3 × 3 convolutions and a pointwise head limit spatial support to 5 × 5. Grouping outputs at stride five keeps the receptive fields disjoint. Three channels and 25 lattice phases cover all interior outputs exactly, with no Monte Carlo estimation. The script checks this method against one backward pass per output on a small tensor and a directional finite difference. [sensitivity.csv](../data/sensitivity.csv) records the 25 coefficients per print, condition and scale. These signed local slopes can cancel. They describe the response to infinitesimal changes at one input, conditional on fixed weights. They do not measure the effect of refitting, describe a global convolution kernel or recover the physical source of the noise.

### Files and provenance

* [scores.csv](../data/scores.csv) gives one row per fit. `level` means σ for Gaussian noise or λ for Poisson noise. `rho` is the common variance fraction. `shift` is the displacement in each axis. A zero `patch` means full-observation training. `raw_input_psnr` scores the tensor used for fitting before any *evaluation* clipping. `pair_corr` is the Pearson correlation of the two downsampled noise fields. `rgb_sha256` hashes the reference as contiguous H × W × 3 unsigned bytes.
* The ablation plot holds the axes and 24 matched pairs fixed while switching between 1,000, 2,000 and 3,000 updates. Positive differences favor the full loss. A full update evaluates the network on the two views and the original image. Equal update counts therefore have different computational costs. The default comparison and tabulated final values use 3,000 updates.
* The stopping-rule diagnostic first compares the same fits at fixed budgets of 1,000, 2,000 and 3,000 steps. We count changes from step 2,000 to the end outside a descriptive ±0.10 dB band. An additional comparison uses the 24 saved states of each full Kodak24 run. It reports the mean, across images, of each image’s maximum saved PSNR. This uses the clean reference for model selection and appears solely as a leakage diagnostic. Every comparison to the paper uses step 3,000.
* [trajectories.csv](../data/trajectories.csv) records PSNR and both loss terms **after** the indicated update. The columns `pair_loss` and `consistency_loss` correspond to the residual and consistency losses, respectively. For gallery fits, these diagnostics are evaluated on the complete 1,120 × 624 observation, while each optimizer update samples a patch with even origin. Window coordinates use the initialization seed plus 104729.
* The sampling animation takes a 32 × 32 crop around the same center as the 128 × 128 probe. Each 2 × 2 block becomes a pixel in each 16 × 16 view. The diagonal means are computed from the displayed RGB bytes. The green-channel example preserves half-integers before display rounding. Block 12 of row 8 gives 153 and 161. The real-valued training views use the unrounded observation.
* [prints.json](../data/prints.json) records the six public-domain Hokusai prints, accession numbers, source files, hashes, crop boxes and detail centers. These scans come from [The Metropolitan Museum of Art, Open Access](https://www.metmuseum.org/hubs/open-access). The included reference crops in `media/plates` and `media/details` suffice for all runs. To rebuild from the museum files, use `python experiments/prepare.py prints`. The crop uses left and top inclusive, right and bottom exclusive coordinates, followed by Lanczos resampling.
* [export.py](export.py) writes lossless WebP comparisons, the measured frames used by the film, numeric data for the browser, parameter archives and both CSV files. The default export requires all 282 fits.

## Training in the article

[train.c](browser/train.c) implements convolution, backpropagation and Adam for the 16-channel demonstration. A Web Worker receives a single noisy 96 × 96 patch. It trains 2,819 parameters using both loss terms, a fixed learning rate of 0.002 and 1,000 updates. A seeded Gaussian draw with standard deviation 25/255 is added to the eight-bit reference crop. Inputs stay unclipped during training. Error figures use clipped RGB. The signed residual is displayed as 0.5 plus twice the network output. The formal experiments above use a separate 48-channel PyTorch model.

The first visit to the figure begins a fit automatically. If the first ten worker steps take over 290 ms, the wave example continues with a labeled replay of 40 saved states produced from the same model, seed and crop. On these devices, “Train here” still runs the full fit. With no working WebAssembly or worker support, only the recording and its replay control are available. A user-selected picture always trains locally. No picture is transmitted. The default example reaches 25.92437 dB from 21.19605 dB. With reduced motion the page opens with the saved result.

To compare the scalar and SIMD WebAssembly modules with PyTorch, use Node.js 20+ and the Python environment above. The check covers both loss choices, gradients and an Adam step at a shared test rate of 0.001. Only rebuilding the modules requires Zig 0.13.0. Set `NODE` and `ZIG` to point to alternate executables.

```sh
python experiments/browser/check.py
node experiments/browser/live-still.cjs --verify
```

To rebuild the modules, run `python experiments/browser/build.py`, then `node experiments/browser/live-still.cjs` to regenerate three stills, the 40-frame sheet and the score trace.

## Rebuilding the visual explanation

From the repository root, install Playwright locally or use an existing Node environment with Playwright available. Chromium and FFmpeg with libx264 and libvpx-vp9 are needed for encoding. The `BROWSER_EXECUTABLE` and `FFMPEG` variables select local binaries.

```sh
npm install --no-save playwright
npx playwright install chromium
python experiments/film/plates.py
python experiments/film/pixel_trace.py
node experiments/film/render.cjs --figures --movie
python experiments/browser/tables.py
node experiments/browser/reading.cjs
```

[plates.py](film/plates.py) replays the gallery model without optimizing it. Both orderings of the scale figure use the same parameters, without clipping between operations. Four selected channels in each hidden layer are stretched separately for display. The two diagonal averages in the small numerical illustration use the rounded green-channel bytes at the indicated positions. See [the drawing code](../assets/illustrations.js) and [the two layouts](../assets/film.js).

[pixel_trace.py](film/pixel_trace.py) evaluates the gallery model on the complete observation and views. It records both noisy diagonal means, both residuals, both restored views and both downsampled full-resolution estimates for all 256 positions in the example. It also checks the displayed crops. For a read-only check run `python experiments/film/pixel_trace.py --verify`. The link [row 11, column 12](https://101yang101.github.io/zero-shot-noise2noise/?cell=12,11#prediction) shows a prediction above 255. Displayed RGB clips at 255, while the reported residual arithmetic stays unclipped.

The renderer supplies the 15-second sampling clip, the 60-second silent film in 1920 × 1080 and 1080 × 1920, VP9 alternatives, English captions and a transcript. The main article draws the figures directly at the current scale. The appendix can also draw the film when playback is unavailable. The font licenses are in [assets/fonts](../assets/fonts). Run `node experiments/film/render.cjs --review` in a scratch directory using the script’s full path to inspect representative frames without encoding. The flags `--portrait` and `--captions` rebuild the vertical film or text alone.

## Reviewing a release

```sh
python experiments/browser/tables.py --verify
node experiments/browser/reading.cjs --verify
node experiments/browser/page-test.cjs --timings
node experiments/browser/trace-test.cjs
```

The first check compares all six rows of the main table and verifies eight numerical sections in the appendix. The second verifies four SVGs for wide and narrow screens and two diagrams of spatial correlation in the static article. The browser test exercises the animated sequence, keyboard and pointer input, pause and resume, local files, all 144 image and score combinations in the contact sheets, both derivative scales, the film and reading without JavaScript. It also checks layouts at 14 widths from 320 to 1,920 pixels. The optional `--timings` checks that figures do not begin while only partially visible. The trace test checks all 256 positions in both layouts, verifies the displayed values in both losses, and follows a custom example into the notes and back. Use `BROWSER_ENGINE` to select a Playwright engine or `PROJECT_URL` to test a hosted site.
