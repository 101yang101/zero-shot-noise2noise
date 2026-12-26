"""Compile the local training demonstration. Requires Zig 0.13.0 on PATH."""
from base64 import b64encode
from pathlib import Path
import os, subprocess, tempfile

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "assets" / "kernel.js"
with tempfile.TemporaryDirectory() as tmp:
    blobs = []
    for variant in (['-msimd128'], []):
        wasm = Path(tmp) / 'kernel.wasm'
        subprocess.run([os.environ.get('ZIG','zig'), 'cc', '-target', 'wasm32-freestanding',
            '-O3', '-fno-builtin', '-nostdlib', '-ffp-contract=off', '-Wl,--no-entry',
            '-Wl,--export-memory', '-Wl,--strip-all', *variant, str(HERE/'train.c'),
            '-o', str(wasm)], check=True)
        blobs.append(b64encode(wasm.read_bytes()).decode('ascii'))
        print(variant, wasm.stat().st_size)
    OUT.write_text('// Compiled from experiments/browser/train.c. SIMD and scalar builds.\n'
                   'window.ZS_KERNEL = ["' + '","'.join(blobs) + '"];\n', encoding='ascii')
