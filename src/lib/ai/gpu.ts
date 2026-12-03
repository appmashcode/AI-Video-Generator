import "server-only";

/**
 * The GPU has 8 GB: only one local AI tool may hold it. Jobs from every tool wait in one queue, and when
 * the tool changes (talking faces → video), the previous tool's process is stopped to free its memory.
 */
type Owner = "talk" | "video";

const state = globalThis as unknown as {
  __gpu?: { queue: Promise<unknown>; holder: Owner | null; release: Partial<Record<Owner, () => void>> };
};
state.__gpu ??= { queue: Promise.resolve(), holder: null, release: {} };
const gpu = state.__gpu;

/** Registers how to stop a tool's process when another tool needs the GPU. */
export function onGpuRelease(owner: Owner, release: () => void) {
  gpu.release[owner] = release;
}

export function withGpu<T>(owner: Owner, job: () => Promise<T>): Promise<T> {
  const run = gpu.queue.then(async () => {
    if (gpu.holder && gpu.holder !== owner) gpu.release[gpu.holder]?.();
    gpu.holder = owner;
    return job();
  });
  gpu.queue = run.catch(() => undefined);
  return run;
}
