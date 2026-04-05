import { useEffect, useMemo, useState } from 'react'
import {
  BENCHMARK_CONFIG,
  attachComputeTracker,
  computeDenseMeterValue,
  computeSparseScore,
  createBenchmarkSnapshot,
  createComputeTracker,
  createSparseCards,
  formatMetric,
  isFocusBand,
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

const FRAMEWORK = 'react-compiler' as const
const sparseCards = createSparseCards()

function App() {
  const [snapshot, setSnapshot] = useState(() => createBenchmarkSnapshot(0))
  const [status, setStatus] = useState('warming up')
  const [result, setResult] = useState<BenchmarkResult | null>(null)

  const denseSummary = useMemo(() => summarizeDenseValues(snapshot.denseValues), [snapshot.denseValues])

  useEffect(() => {
    let cancelled = false
    const tracker = createComputeTracker()
    const longTaskTracker = createLongTaskTracker()

    attachComputeTracker(tracker)

    const run = async () => {
      const measurement = await runMeasuredFrames(
        (tick) => {
          setSnapshot(createBenchmarkSnapshot(tick))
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

    return () => {
      cancelled = true
      attachComputeTracker(null)
      longTaskTracker.disconnect()
    }
  }, [])

  return (
    <main className="app-shell">
      <section className="hero-panel">
        <div>
          <p className="eyebrow">Vite production benchmark</p>
          <h1>React Compiler build</h1>
          <p className="hero-copy">
            Sparse heavy render and dense reactive updates run together with the same shared workload.
          </p>
        </div>
        <div className="status-card">
          <div className="status-pill">{status}</div>
          <dl className="metric-list">
            <div>
              <dt>Tick</dt>
              <dd>{snapshot.tick}</dd>
            </div>
            <div>
              <dt>Focus band</dt>
              <dd>{snapshot.focusBand}</dd>
            </div>
            <div>
              <dt>Dense avg</dt>
              <dd>{formatMetric(denseSummary.average)}</dd>
            </div>
            <div>
              <dt>Dense peak</dt>
              <dd>{formatMetric(denseSummary.peak)}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="summary-grid">
        <SummaryCard label="Sparse cards" value={String(BENCHMARK_CONFIG.sparseCardCount)} />
        <SummaryCard label="Dense meters" value={String(BENCHMARK_CONFIG.denseMeterCount)} />
        <SummaryCard label="Warmup ticks" value={String(BENCHMARK_CONFIG.warmupTicks)} />
        <SummaryCard label="Measured ticks" value={String(BENCHMARK_CONFIG.measuredTicks)} />
      </section>

      <section className="benchmark-panel">
        <div className="panel-header">
          <div>
            <p className="panel-kicker">Sparse heavy render</p>
            <h2>Only a few cards change state per tick</h2>
          </div>
          <p className="panel-copy">
            The heavy score computation lives in each card. Most props stay stable between ticks, which
            makes render skipping visible.
          </p>
        </div>

        <div className="card-grid">
          {sparseCards.map((card) => (
            <SparseCard
              key={card.id}
              card={card}
              isLeadHot={card.id === snapshot.hotLeadId}
              isTrailHot={card.id === snapshot.hotTrailId}
              bandFocus={isFocusBand(card, snapshot.focusBand)}
            />
          ))}
        </div>
      </section>

      <section className="benchmark-panel">
        <div className="panel-header">
          <div>
            <p className="panel-kicker">Dense reactive updates</p>
            <h2>Every meter receives a new value every tick</h2>
          </div>
          <p className="panel-copy">
            This keeps the update fan-out high even when render skipping helps the sparse section.
          </p>
        </div>

        <div className="meter-grid">
          {snapshot.denseValues.map((value, index) => (
            <DenseMeter key={index} index={index} value={value} />
          ))}
        </div>
      </section>

      <section className="result-panel">
        <div className="panel-header">
          <div>
            <p className="panel-kicker">Current result</p>
            <h2>Latest in-app measurement</h2>
          </div>
        </div>

        {result ? (
          <dl className="result-grid">
            <ResultMetric label="Total duration" value={`${formatMetric(result.totalDurationMs)} ms`} />
            <ResultMetric label="Tick mean" value={`${formatMetric(result.tickLatencyMs.mean)} ms`} />
            <ResultMetric label="Tick p95" value={`${formatMetric(result.tickLatencyMs.p95)} ms`} />
            <ResultMetric label="Dropped frames" value={String(result.droppedFrames)} />
            <ResultMetric label="Sparse compute" value={String(result.sparseComputeCalls)} />
            <ResultMetric label="Dense compute" value={String(result.denseComputeCalls)} />
            <ResultMetric label="Long tasks" value={String(result.longTaskCount)} />
            <ResultMetric label="Checksum" value={result.checksum} mono />
          </dl>
        ) : (
          <p className="placeholder-copy">Benchmark is still running.</p>
        )}
      </section>
    </main>
  )
}

function SparseCard({
  card,
  isLeadHot,
  isTrailHot,
  bandFocus,
}: {
  card: SparseCardData
  isLeadHot: boolean
  isTrailHot: boolean
  bandFocus: boolean
}) {
  const heatLevel = isLeadHot ? 2 : isTrailHot ? 1 : 0
  const score = computeSparseScore(card, heatLevel, bandFocus)
  const toneClass = heatLevel === 2 ? 'card card--lead' : heatLevel === 1 ? 'card card--trail' : bandFocus ? 'card card--focus' : 'card'

  return (
    <article className={toneClass}>
      <div className="card-topline">
        <span>{card.label}</span>
        <span>B{card.band}</span>
      </div>
      <strong>{formatMetric(score)}</strong>
      <span className="card-meta">{heatLevel > 0 ? 'active transition' : bandFocus ? 'band focus' : 'steady idle'}</span>
    </article>
  )
}

function DenseMeter({ index, value }: { index: number; value: number }) {
  const normalized = computeDenseMeterValue(index, value)
  const height = `${14 + normalized * 72}%`

  return (
    <article className="meter">
      <div className="meter-head">
        <span>m{index.toString().padStart(2, '0')}</span>
        <span>{formatMetric(value, 3)}</span>
      </div>
      <div className="meter-track">
        <div className="meter-fill" style={{ height }} />
      </div>
    </article>
  )
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <article className="summary-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  )
}

function ResultMetric({
  label,
  value,
  mono = false,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="result-card">
      <dt>{label}</dt>
      <dd className={mono ? 'mono' : undefined}>{value}</dd>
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
