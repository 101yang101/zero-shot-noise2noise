// Export independent WASM forward, gradient and first Adam step for comparison.
import fs from "node:fs";
import {performance} from "node:perf_hooks";
globalThis.window = {};
await import("../../assets/kernel.js");
const checks = [];
for (const source of window.ZS_KERNEL) {
  const {instance} = await WebAssembly.instantiate(Buffer.from(source,"base64"));
  const w = instance.exports;
  const buffer = (f,n) => new Float32Array(w.memory.buffer, w[f](), n);
  const pixels = w.side()**2*3;
  const input = buffer("input",pixels), params = buffer("theta",w.parameters());
  const results = [];
  for (const flag of [0,1]) {
    let seed = 17;
    const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296);
    input.set(input.map(() => rand()));
    params.set(params.map(() => .13*(rand()-.5)));
    w.prepare();
    w.differentiate(flag);
    const grads = [...buffer("gradient",params.length)];
    w.measure(flag);
    const row = {flag, input:[...input], weights:[...params], losses:[...buffer("losses",2)],
      output:[...buffer("output",pixels)], grads};
    w.train(1,flag,.001);
    row.updated=[...params];
    results.push(row);
  }
  checks.push(results);
  const t=performance.now();
  w.train(32,1,.002);
  console.log("Milliseconds per update", (performance.now()-t)/32);
}
fs.writeFileSync(process.argv[2],JSON.stringify(checks));
