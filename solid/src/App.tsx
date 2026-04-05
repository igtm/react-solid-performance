import { For, Show, createMemo, createSelector, createSignal, onCleanup, onMount } from 'solid-js'
import {
  BENCHMARK_CONFIG,
  attachComputeTracker,
  computeDenseMeterValue,
  computeSparseScore,
  createBenchmarkSnapshot,
  createComputeTracker,
  createSparseCards,
  formatMetric,
  resetComputeTracker,
  type BenchmarkResult,
  type SparseCardData,
} from '../../benchmark-core/src/core.ts'
import {
  createLongTaskTracker,
  finalizeBenchmarkResult,
  publishBenchmarkResult,
  runMeasuredFrames,
} from '../../benchmark-core/src/browser.ts'
import './App.css'

const FRAMEWORK = 'solid' as const
const sparseCards = createSparseCards()
const denseIndexes = Array.from({ length: BENCHMARK_CONFIG.denseMeterCount }, (_, index) => index)

function App() {
  const initialSnapshot = createBenchmarkSnapshot(0)
  const [tick, setTick] = createSignal(initialSnapshot.tick)
  const [hotLeadId, setHotLeadId] = createSignal(initialSnapshot.hotLeadId)
  const [hotTrailId, setHotTrailId] = createSignal(initialSnapshot.hotTrailId)
  const [focusBand, setFocusBand] = createSignal(initialSnapshot.focusBand)
  const [denseValues, setDenseValues] = createSignal(initialSnapshot.denseValues)
  const [status, setStatus] = createSignal('warming up')
  const [result, setResult] = createSignal<BenchmarkResult | null>(null)
  const leadSelector = createSelector(hotLeadId)
  const trailSelector = createSelector(hotTrailId)
  const bandSelector = createSelector(focusBand)
  const denseSummary = createMemo(() => summarizeDenseValues(denseValues()))

  onMount(() => {
    let cancelled = false
    const tracker = createComputeTracker()
    const longTaskTracker = createLongTaskTracker()

    attachComputeTracker(tracker)

    const run = async () => {
      const measurement = await runMeasuredFrames(
        (nextTick) => {
          const snapshot = createBenchmarkSnapshot(nextTick)

          setTick(snapshot.tick)
          setHotLeadId(snapshot.hotLeadId)
          setHotTrailId(snapshot.hotTrailId)
          setFocusBand(snapshot.focusBand)
          setDenseValues(snapshot.denseValues)
        },
        () => {
          resetComputeTracker(tracker)
          longTaskTracker.reset()
          setStatus('measuring')
        },
      )

      if (cancelled) {
        return
      }

      attachComputeTracker(null)

      const nextResult = finalizeBenchmarkResult(
        FRAMEWORK,
        measurement.tickDurations,
        tracker.sparseComputeCalls,
        tracker.denseComputeCalls,
        longTaskTracker,
        measurement.totalDurationMs,
        measurement.latestTick,
      )

      publishBenchmarkResult(nextResult)
      setResult(nextResult)
      setStatus('completed')
      longTaskTracker.disconnect()
    }

    void run()

    onCleanup(() => {
      cancelled = true
      attachComputeTracker(null)
      longTaskTracker.disconnect()
    })
  })

  return (
    <main class="app-shell">
      <section class="hero-panel">
        <div>
          <p class="eyebrow">Vite production benchmark</p>
          <h1>Solid fine-grained build</h1>
          <p class="hero-copy">
            Sparse heavy render and dense reactive updates run together with the same shared workload.
          </p>
        </div>
        <div class="status-card">
          <div class="status-pill">{status()}</div>
          <dl class="metric-list">
            <div>
              <dt>Tick</dt>
              <dd>{tick()}</dd>
            </div>
            <div>
              <dt>Focus band</dt>
              <dd>{focusBand()}</dd>
            </div>
            <div>
              <dt>Dense avg</dt>
              <dd>{formatMetric(denseSummary().average)}</dd>
            </div>
            <div>
              <dt>Dense peak</dt>
              <dd>{formatMetric(denseSummary().peak)}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section class="summary-grid">
        <SummaryCard label="Sparse cards" value={String(BENCHMARK_CONFIG.sparseCardCount)} />
        <SummaryCard label="Dense meters" value={String(BENCHMARK_CONFIG.denseMeterCount)} />
        <SummaryCard label="Warmup ticks" value={String(BENCHMARK_CONFIG.warmupTicks)} />
        <SummaryCard label="Measured ticks" value={String(BENCHMARK_CONFIG.measuredTicks)} />
      </section>

      <section class="benchmark-panel">
        <div class="panel-header">
          <div>
            <p class="panel-kicker">Sparse heavy render</p>
            <h2>Only a few cards change state per tick</h2>
          </div>
          <p class="panel-copy">
            The heavy score computation lives in each card. Most props stay stable between ticks, which
            makes render skipping visible.
          </p>
        </div>

        <div class="card-grid">
          <For each={sparseCards}>
            {(card) => (
              <SparseCard
                card={card}
                isLeadHot={() => leadSelector(card.id)}
                isTrailHot={() => trailSelector(card.id)}
                bandFocus={() => bandSelector(card.band)}
              />
            )}
          </For>
        </div>
      </section>

      <section class="benchmark-panel">
        <div class="panel-header">
          <div>
            <p class="panel-kicker">Dense reactive updates</p>
            <h2>Every meter receives a new value every tick</h2>
          </div>
          <p class="panel-copy">
            This keeps the update fan-out high even when render skipping helps the sparse section.
          </p>
        </div>

        <div class="meter-grid">
          <For each={denseIndexes}>
            {(index) => <DenseMeter index={index} value={() => denseValues()[index]} />}
          </For>
        </div>
      </section>

      <section class="result-panel">
        <div class="panel-header">
          <div>
            <p class="panel-kicker">Current result</p>
            <h2>Latest in-app measurement</h2>
          </div>
        </div>

        <Show
          when={result()}
          fallback={<p class="placeholder-copy">Benchmark is still running.</p>}
        >
          {(currentResult) => (
            <dl class="result-grid">
              <ResultMetric label="Total duration" value={`${formatMetric(currentResult().totalDurationMs)} ms`} />
              <ResultMetric label="Tick mean" value={`${formatMetric(currentResult().tickLatencyMs.mean)} ms`} />
              <ResultMetric label="Tick p95" value={`${formatMetric(currentResult().tickLatencyMs.p95)} ms`} />
              <ResultMetric label="Dropped frames" value={String(currentResult().droppedFrames)} />
              <ResultMetric label="Sparse compute" value={String(currentResult().sparseComputeCalls)} />
              <ResultMetric label="Dense compute" value={String(currentResult().denseComputeCalls)} />
              <ResultMetric label="Long tasks" value={String(currentResult().longTaskCount)} />
              <ResultMetric label="Checksum" value={currentResult().checksum} mono />
            </dl>
          )}
        </Show>
      </section>
    </main>
  )
}

function SparseCard(props: {
  card: SparseCardData
  isLeadHot: () => boolean
  isTrailHot: () => boolean
  bandFocus: () => boolean
}) {
  const heatLevel = createMemo(() => (props.isLeadHot() ? 2 : props.isTrailHot() ? 1 : 0))
  const score = createMemo(() => computeSparseScore(props.card, heatLevel(), props.bandFocus()))
  const toneClass = createMemo(() => {
    if (heatLevel() === 2) {
      return 'card card--lead'
    }

    if (heatLevel() === 1) {
      return 'card card--trail'
    }

    return props.bandFocus() ? 'card card--focus' : 'card'
  })
  const stateLabel = createMemo(() => {
    if (heatLevel() > 0) {
      return 'active transition'
    }

    return props.bandFocus() ? 'band focus' : 'steady idle'
  })

  return (
    <article class={toneClass()}>
      <div class="card-topline">
        <span>{props.card.label}</span>
        <span>B{props.card.band}</span>
      </div>
      <strong>{formatMetric(score())}</strong>
      <span class="card-meta">{stateLabel()}</span>
    </article>
  )
}

function DenseMeter(props: { index: number; value: () => number }) {
  const normalized = createMemo(() => computeDenseMeterValue(props.index, props.value()))
  const height = createMemo(() => `${14 + normalized() * 72}%`)

  return (
    <article class="meter">
      <div class="meter-head">
        <span>m{props.index.toString().padStart(2, '0')}</span>
        <span>{formatMetric(props.value(), 3)}</span>
      </div>
      <div class="meter-track">
        <div class="meter-fill" style={{ height: height() }} />
      </div>
    </article>
  )
}

function SummaryCard(props: { label: string; value: string }) {
  return (
    <article class="summary-card">
      <span>{props.label}</span>
      <strong>{props.value}</strong>
    </article>
  )
}

function ResultMetric(props: { label: string; value: string; mono?: boolean }) {
  return (
    <div class="result-card">
      <dt>{props.label}</dt>
      <dd class={props.mono ? 'mono' : undefined}>{props.value}</dd>
    </div>
  )
}

function summarizeDenseValues(values: number[]) {
  const total = values.reduce((sum, value) => sum + value, 0)
  const peak = values.reduce((max, value) => Math.max(max, value), -Infinity)

  return {
    average: total / values.length,
    peak,
  }
}

export default App
