export type FrameworkName = 'react' | 'react-compiler' | 'solid'

export interface SparseCardData {
  id: number
  label: string
  band: number
  seed: number
  waveform: number[]
}

export interface BenchmarkSnapshot {
  tick: number
  hotLeadId: number
  hotTrailId: number
  focusBand: number
  denseValues: number[]
}

export interface StatsSummary {
  min: number
  max: number
  mean: number
  p50: number
  p95: number
  count: number
}

export interface BenchmarkResult {
  framework: FrameworkName
  totalDurationMs: number
  measuredTicks: number
  tickLatencyMs: StatsSummary
  droppedFrames: number
  sparseComputeCalls: number
  denseComputeCalls: number
  longTaskCount: number
  longTaskDurationMs: number
  checksum: string
  completedAt: string
}

export interface ComputeTracker {
  sparseComputeCalls: number
  denseComputeCalls: number
}

export const BENCHMARK_CONFIG = {
  warmupTicks: 30,
  measuredTicks: 120,
  sparseCardCount: 480,
  denseMeterCount: 96,
  bandCount: 12,
  frameBudgetMs: 16.7,
}

let activeTracker: ComputeTracker | null = null

export function attachComputeTracker(tracker: ComputeTracker | null) {
  activeTracker = tracker
}

export function resetComputeTracker(tracker: ComputeTracker) {
  tracker.sparseComputeCalls = 0
  tracker.denseComputeCalls = 0
}

export function createComputeTracker(): ComputeTracker {
  return {
    sparseComputeCalls: 0,
    denseComputeCalls: 0,
  }
}

export function createSparseCards(
  count = BENCHMARK_CONFIG.sparseCardCount,
): SparseCardData[] {
  return Array.from({ length: count }, (_, id) => {
    const seed = ((id + 1) * 7919) % 104_729
    const waveform = Array.from({ length: 12 }, (_, index) => {
      const angle = seed * 0.00013 + index * 0.91
      return Math.sin(angle) * 0.7 + Math.cos(angle * 1.7) * 0.3
    })

    return {
      id,
      label: `node-${id.toString().padStart(3, '0')}`,
      band: id % BENCHMARK_CONFIG.bandCount,
      seed,
      waveform,
    }
  })
}

export function createBenchmarkSnapshot(
  tick: number,
  denseMeterCount = BENCHMARK_CONFIG.denseMeterCount,
): BenchmarkSnapshot {
  const hotLeadId = tick % BENCHMARK_CONFIG.sparseCardCount
  const hotTrailId =
    (hotLeadId + BENCHMARK_CONFIG.sparseCardCount - 1) %
    BENCHMARK_CONFIG.sparseCardCount

  return {
    tick,
    hotLeadId,
    hotTrailId,
    focusBand: Math.floor(tick / 24) % BENCHMARK_CONFIG.bandCount,
    denseValues: createDenseValues(tick, denseMeterCount),
  }
}

export function isFocusBand(card: SparseCardData, focusBand: number) {
  return card.band === focusBand
}

export function computeSparseScore(
  card: SparseCardData,
  heatLevel: number,
  bandFocus: boolean,
): number {
  if (activeTracker) {
    activeTracker.sparseComputeCalls += 1
  }

  let acc = card.seed * 0.000017 + heatLevel * 0.41 + (bandFocus ? 0.63 : 0.19)

  for (let pass = 0; pass < 40; pass += 1) {
    const sample = card.waveform[(pass * 5 + heatLevel) % card.waveform.length]
    acc += Math.sin(sample + pass * 0.17 + acc) * Math.cos(acc * 0.31 + sample)
    acc = Math.sqrt(Math.abs(acc) + card.seed * 0.000002 + pass * 0.01)
  }

  return Number((acc % 9.9).toFixed(4))
}

export function computeDenseMeterValue(index: number, value: number): number {
  if (activeTracker) {
    activeTracker.denseComputeCalls += 1
  }

  let acc = value + index * 0.021

  for (let pass = 0; pass < 14; pass += 1) {
    acc += Math.sin(acc * 0.7 + pass) * 0.33
    acc = Math.abs(Math.cos(acc * 0.23) + Math.sin(value * (pass + 1))) + acc * 0.12
  }

  return Number((acc % 1).toFixed(4))
}

export function summarizeNumbers(values: number[]): StatsSummary {
  if (values.length === 0) {
    return {
      min: 0,
      max: 0,
      mean: 0,
      p50: 0,
      p95: 0,
      count: 0,
    }
  }

  const sorted = [...values].sort((left, right) => left - right)
  const total = sorted.reduce((sum, value) => sum + value, 0)

  return {
    min: round(sorted[0]),
    max: round(sorted.at(-1) ?? 0),
    mean: round(total / sorted.length),
    p50: percentile(sorted, 0.5),
    p95: percentile(sorted, 0.95),
    count: sorted.length,
  }
}

export function countDroppedFrames(
  values: number[],
  frameBudgetMs = BENCHMARK_CONFIG.frameBudgetMs,
): number {
  return values.reduce((sum, value) => {
    if (value <= frameBudgetMs) {
      return sum
    }

    return sum + Math.max(1, Math.round(value / frameBudgetMs) - 1)
  }, 0)
}

export function formatMetric(value: number, digits = 2) {
  return value.toFixed(digits)
}

export function createChecksum(snapshot: BenchmarkSnapshot): string {
  let acc = 17 + snapshot.tick * 31 + snapshot.focusBand * 13

  for (let index = 0; index < snapshot.denseValues.length; index += 8) {
    const scaled = Math.round(snapshot.denseValues[index] * 10_000)
    acc = (acc * 131 + scaled + index) % 1_000_000_007
  }

  acc = (acc * 131 + snapshot.hotLeadId) % 1_000_000_007
  acc = (acc * 131 + snapshot.hotTrailId) % 1_000_000_007

  return acc.toString(16)
}

function createDenseValues(tick: number, count: number): number[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = tick * 0.14 + index * 0.21
    const carrier = Math.sin(angle) * 0.62 + Math.cos(angle * 0.73 + index * 0.1) * 0.38
    const envelope = Math.sin(tick * 0.03 + index * 0.07) * 0.15

    return Number((carrier + envelope).toFixed(4))
  })
}

function percentile(sorted: number[], ratio: number): number {
  const lastIndex = sorted.length - 1
  const target = Math.min(lastIndex, Math.max(0, Math.ceil(lastIndex * ratio)))

  return round(sorted[target])
}

function round(value: number): number {
  return Number(value.toFixed(3))
}
