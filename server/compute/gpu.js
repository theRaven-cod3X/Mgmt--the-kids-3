// Browser module for the local operator tool only. One invocation sums a single
// class/token across the reviewed examples. No floating-point reduction order.
async function train() {
  const button = document.querySelector('button');
  const status = document.querySelector('output');
  if (!button || !status) return;
  button.disabled = true;
  status.textContent = 'Checking WebGPU…';
  /** @type {GPUDevice | undefined} */
  let device;
  try {
    const adapter = await navigator.gpu?.requestAdapter();
    const fallback = adapter?.info?.isFallbackAdapter ?? null;
    if (!adapter || (fallback !== false && !button.hasAttribute('data-test'))) {
      status.textContent = 'A non-fallback WebGPU adapter is required. Check your browser and graphics driver.';
      return;
    }
    device = await adapter.requestDevice();
    // TypeScript 6 types the flag parameters but omits their global constants.
    /** @typedef {{GPUBufferUsage: Record<'STORAGE'|'COPY_DST'|'COPY_SRC'|'MAP_READ',number>, GPUMapMode: {READ:number}}} Flags */
    const { GPUBufferUsage, GPUMapMode } = /** @type {typeof window & Flags} */ (window);
    const response = await fetch('./batch', { mode: 'same-origin', credentials: 'omit', redirect: 'error' });
    if (!response.ok) throw new Error();
    /** @type {{classes:number, samples:number, width:number, rows:number[], runs:number}} */
    const { classes, samples, width, rows, runs } = await response.json();
    if (runs !== 1 && runs !== 12) throw new Error();
    const benchmark = runs > 1;
    const features = new Uint32Array(rows);
    const size = classes * width * Uint32Array.BYTES_PER_ELEMENT;
    status.textContent = 'Training the FAQ classifier…';
    device.pushErrorScope('validation');
    const input = device.createBuffer({ size: features.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    const output = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
    const readback = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const module = device.createShaderModule({ code: `
      @group(0) @binding(0) var<storage, read> features: array<u32>;
      @group(0) @binding(1) var<storage, read_write> counts: array<u32>;
      @compute @workgroup_size(64)
      fn main(@builtin(global_invocation_id) id: vec3<u32>) {
        let i = id.x;
        if (i >= arrayLength(&counts)) { return; }
        let start = (i / ${width}u) * ${samples * width}u + (i % ${width}u);
        var sum = 0u;
        for (var j = 0u; j < ${samples}u; j++) {
          sum += features[start + j * ${width}u];
        }
        counts[i] = sum;
      }` });
    const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'main' } });
    const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [
      { binding: 0, resource: { buffer: input } }, { binding: 1, resource: { buffer: output } },
    ] });
    if (await device.popErrorScope()) throw new Error();
    const times = [], results = [];
    let counts = new ArrayBuffer(size);
    for (let i = 0; i < runs; i++) {
      if (benchmark) status.textContent = i ? `Timed run ${i} of ${runs - 1}…` : 'Warming up…';
      const start = performance.now();
      device.pushErrorScope('validation');
      device.queue.writeBuffer(input, 0, features);
      const commands = device.createCommandEncoder();
      commands.clearBuffer(output); // A later dispatch cannot reuse an earlier fit.
      const pass = commands.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(Math.ceil(classes * width / 64));
      pass.end();
      commands.copyBufferToBuffer(output, 0, readback, 0, size);
      device.queue.submit([commands.finish()]);
      if (await device.popErrorScope()) throw new Error();
      await readback.mapAsync(GPUMapMode.READ);
      counts = readback.getMappedRange().slice(0);
      readback.unmap();
      if (benchmark) {
        times.push(performance.now() - start);
        results.push(Array.from(new Uint32Array(counts)));
      }
    }
    const result = await fetch(benchmark ? './benchmark' : './counts', {
      method: 'POST', mode: 'same-origin', credentials: 'omit', redirect: 'error',
      headers: { 'Content-Type': benchmark ? 'application/json' : 'application/octet-stream' },
      body: benchmark ? JSON.stringify({ fallback, times, results }) : counts,
    });
    if (!result.ok) throw new Error();
    status.textContent = benchmark ? 'Benchmark verified locally. See terminal timings. Hardware use was not verified.' :
      'Model verified locally. Close this tab and return to the terminal.';
  } catch {
    status.textContent = 'Training could not finish. Check WebGPU support and restart the local command.';
  } finally {
    device?.destroy();
  }
}

const run = document.querySelector('button');
if (run) {
  run.disabled = false;
  run.addEventListener('click', event => { if (event.isTrusted && !run.disabled) void train(); });
}
