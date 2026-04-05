import {
  BENCHMARK_CONFIG,
  countDroppedFrames,
  createBenchmarkSnapshot,
  createChecksum,
  summarizeNumbers,
  type BenchmarkResult,
  type FrameworkName,
} from './core.ts'

declare global {
  interface Window {
    __BENCHMARK_RESULT__?: BenchmarkResult
  }
}

export interface LongTaskTracker {
  disconnect: () => void
  reset: () => void
  snapshot: () => {
    count: number
    durationMs: number
  }
}

export async function waitForFrame(): Promise<number> {
  return new Promise((resolve) => {
    requestAnimationFrame(resolve)
  })
}

export async function runMeasuredFrames(
  applySnapshot: (tick: number) => void,
  onWarmupComplete: () => void,
): Promise<{
  latestTick: number
  tickDurations: number[]
  totalDurationMs: number
}> {
  const totalTicks = BENCHMARK_CONFIG.warmupTicks + BENCHMARK_CONFIG.measuredTicks
  const tickDurations: number[] = []
  let measuredStart = 0

  await waitForFrame()

  for (let tick = 1; tick <= totalTicks; tick += 1) {
    const tickStart = performance.now()
    applySnapshot(tick)
    await waitForFrame()

    if (tick === BENCHMARK_CONFIG.warmupTicks) {
      onWarmupComplete()
      measuredStart = performance.now()
      continue
    }

    if (tick > BENCHMARK_CONFIG.warmupTicks) {
      tickDurations.push(performance.now() - tickStart)
    }
  }

  await waitForFrame()

  return {
    latestTick: totalTicks,
    tickDurations,
    totalDurationMs: performance.now() - measuredStart,
  }
}

export function createLongTaskTracker(): LongTaskTracker {
  if (typeof PerformanceObserver === 'undefined') {
    return createFallbackLongTaskTracker()
  }

  let count = 0
  let durationMs = 0
  let observer: PerformanceObserver | null = null

  try {
    observer = new PerformanceObserver((entries) => {
      for (const entry of entries.getEntries()) {
        count += 1
        durationMs += entry.duration
      }
    })
    observer.observe({ type: 'longtask', buffered: true })
  } catch {
    return createFallbackLongTaskTracker()
  }

  return {
    disconnect() {
      observer?.disconnect()
      observer = null
    },
    reset() {
      count = 0
      durationMs = 0
    },
    snapshot() {
      return {
        count,
        durationMs: Number(durationMs.toFixed(3)),
      }
    },
  }
}

export function finalizeBenchmarkResult(
  framework: FrameworkName,
  tickDurations: number[],
  sparseComputeCalls: number,
  denseComputeCalls: number,
  longTaskTracker: LongTaskTracker,
  totalDurationMs: number,
  latestTick: number,
): BenchmarkResult {
  const finalSnapshot = createBenchmarkSnapshot(latestTick)
  const longTasks = longTaskTracker.snapshot()

  return {
    framework,
    totalDurationMs: Number(totalDurationMs.toFixed(3)),
    measuredTicks: BENCHMARK_CONFIG.measuredTicks,
    tickLatencyMs: summarizeNumbers(tickDurations),
    droppedFrames: countDroppedFrames(tickDurations),
    sparseComputeCalls,
    denseComputeCalls,
    longTaskCount: longTasks.count,
    longTaskDurationMs: longTasks.durationMs,
    checksum: createChecksum(finalSnapshot),
    completedAt: new Date().toISOString(),
  }
}

export function publishBenchmarkResult(result: BenchmarkResult) {
  window.__BENCHMARK_RESULT__ = result
}

function createFallbackLongTaskTracker(): LongTaskTracker {
  return {
    disconnect() {},
    reset() {},
    snapshot() {
      return {
        count: 0,
        durationMs: 0,
      }
    },
  }
}
