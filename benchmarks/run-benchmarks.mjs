import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import process from 'node:process'
import { chromium } from 'playwright'

const __dirname = dirname(fileURLToPath(import.meta.url))
const rootDir = resolve(__dirname, '..')

const APPS = [
  { name: 'react', dir: join(rootDir, 'react'), port: 4173 },
  { name: 'react-compiler', dir: join(rootDir, 'react-compiler'), port: 4174 },
  { name: 'solid', dir: join(rootDir, 'solid'), port: 4175 },
]

const MEASURED_RUNS = 5
const CPU_THROTTLE_RATE = 4
const REPORTS_DIR = join(rootDir, 'reports')

async function main() {
  await mkdir(REPORTS_DIR, { recursive: true })

  for (const app of APPS) {
    await runCommand('pnpm', ['build'], app.dir)
  }

  const servers = []

  try {
    for (const app of APPS) {
      const server = startPreviewServer(app)
      servers.push(server)
      await waitForServer(`http://127.0.0.1:${app.port}/`)
    }

    const browser = await chromium.launch({
      headless: true,
      args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
    })

    try {
      const rawResults = await runBenchmarks(browser)
      const report = buildReport(rawResults)
      const timestamp = new Date().toISOString().replaceAll(':', '-')

      await writeFile(
        join(REPORTS_DIR, `benchmark-results-${timestamp}.json`),
        JSON.stringify(report, null, 2),
      )
      await writeFile(
        join(REPORTS_DIR, `benchmark-report-${timestamp}.md`),
        renderMarkdown(report),
      )

      console.log(`Benchmark report written to ${REPORTS_DIR}`)
      console.log(renderConsoleSummary(report))
    } finally {
      await browser.close()
    }
  } finally {
    for (const server of servers) {
      server.kill('SIGTERM')
    }
  }
}

async function runBenchmarks(browser) {
  const byApp = Object.fromEntries(APPS.map((app) => [app.name, []]))

  for (const app of APPS) {
    await runSample(browser, app, 'warmup')
  }

  for (let round = 1; round <= MEASURED_RUNS; round += 1) {
    for (const app of APPS) {
      const sample = await runSample(browser, app, round)
      byApp[app.name].push(sample)
    }
  }

  return {
    measuredAt: new Date().toISOString(),
    cpuThrottleRate: CPU_THROTTLE_RATE,
    runsPerApp: MEASURED_RUNS,
    apps: byApp,
  }
}

async function runSample(browser, app, round) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1200 },
    deviceScaleFactor: 1,
  })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)

  try {
    await cdp.send('Performance.enable')
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_THROTTLE_RATE })

    const url = `http://127.0.0.1:${app.port}/?autorun=1&sample=${round}`
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.waitForFunction(() => window.__BENCHMARK_RESULT__?.framework, {
      timeout: 120_000,
    })

    const result = await page.evaluate(() => window.__BENCHMARK_RESULT__)
    const metricPayload = await cdp.send('Performance.getMetrics')

    return {
      round,
      result,
      browserMetrics: pickBrowserMetrics(metricPayload.metrics),
    }
  } finally {
    await context.close()
  }
}

function buildReport(rawResults) {
  const aggregates = {}

  for (const [framework, samples] of Object.entries(rawResults.apps)) {
    aggregates[framework] = summarizeSamples(samples)
  }

  return {
    ...rawResults,
    aggregates,
  }
}

function summarizeSamples(samples) {
  const appMetrics = {
    totalDurationMs: [],
    tickMeanMs: [],
    tickP95Ms: [],
    droppedFrames: [],
    sparseComputeCalls: [],
    denseComputeCalls: [],
    longTaskCount: [],
    longTaskDurationMs: [],
    taskDuration: [],
    scriptDuration: [],
    jsHeapUsedSizeMb: [],
  }

  const checksums = new Set()

  for (const sample of samples) {
    const { result, browserMetrics } = sample

    checksums.add(result.checksum)
    appMetrics.totalDurationMs.push(result.totalDurationMs)
    appMetrics.tickMeanMs.push(result.tickLatencyMs.mean)
    appMetrics.tickP95Ms.push(result.tickLatencyMs.p95)
    appMetrics.droppedFrames.push(result.droppedFrames)
    appMetrics.sparseComputeCalls.push(result.sparseComputeCalls)
    appMetrics.denseComputeCalls.push(result.denseComputeCalls)
    appMetrics.longTaskCount.push(result.longTaskCount)
    appMetrics.longTaskDurationMs.push(result.longTaskDurationMs)
    appMetrics.taskDuration.push(browserMetrics.TaskDuration ?? 0)
    appMetrics.scriptDuration.push(browserMetrics.ScriptDuration ?? 0)
    appMetrics.jsHeapUsedSizeMb.push((browserMetrics.JSHeapUsedSize ?? 0) / 1024 / 1024)
  }

  return {
    checksums: [...checksums],
    totalDurationMs: summarizeMetric(appMetrics.totalDurationMs),
    tickMeanMs: summarizeMetric(appMetrics.tickMeanMs),
    tickP95Ms: summarizeMetric(appMetrics.tickP95Ms),
    droppedFrames: summarizeMetric(appMetrics.droppedFrames),
    sparseComputeCalls: summarizeMetric(appMetrics.sparseComputeCalls),
    denseComputeCalls: summarizeMetric(appMetrics.denseComputeCalls),
    longTaskCount: summarizeMetric(appMetrics.longTaskCount),
    longTaskDurationMs: summarizeMetric(appMetrics.longTaskDurationMs),
    taskDuration: summarizeMetric(appMetrics.taskDuration),
    scriptDuration: summarizeMetric(appMetrics.scriptDuration),
    jsHeapUsedSizeMb: summarizeMetric(appMetrics.jsHeapUsedSizeMb),
  }
}

function renderMarkdown(report) {
  const frameworks = ['react', 'react-compiler', 'solid']
  const lines = [
    '# React vs React Compiler vs Solid benchmark',
    '',
    `Measured at: ${report.measuredAt}`,
    `CPU throttle: ${report.cpuThrottleRate}x`,
    `Measured runs per app: ${report.runsPerApp}`,
    '',
    '## Aggregate results',
    '',
    '| Framework | Total ms avg | Tick mean avg | Tick p95 avg | Dropped frames avg | Sparse compute avg | Dense compute avg | Long tasks avg | Heap MB avg |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ]

  for (const framework of frameworks) {
    const aggregate = report.aggregates[framework]
    lines.push(
      `| ${framework} | ${format(aggregate.totalDurationMs.mean)} | ${format(aggregate.tickMeanMs.mean)} | ${format(aggregate.tickP95Ms.mean)} | ${format(aggregate.droppedFrames.mean)} | ${format(aggregate.sparseComputeCalls.mean, 0)} | ${format(aggregate.denseComputeCalls.mean, 0)} | ${format(aggregate.longTaskCount.mean)} | ${format(aggregate.jsHeapUsedSizeMb.mean)} |`,
    )
  }

  lines.push('', '## Checksums', '')

  for (const framework of frameworks) {
    const checksums = report.aggregates[framework].checksums.join(', ')
    lines.push(`- ${framework}: ${checksums}`)
  }

  lines.push('', '## Raw sample summaries', '')

  for (const framework of frameworks) {
    lines.push(`### ${framework}`, '')
    lines.push('| Run | Total ms | Tick mean | Tick p95 | Dropped frames | Sparse compute | Dense compute | Long tasks | Heap MB |')
    lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')

    for (const sample of report.apps[framework]) {
      lines.push(
        `| ${sample.round} | ${format(sample.result.totalDurationMs)} | ${format(sample.result.tickLatencyMs.mean)} | ${format(sample.result.tickLatencyMs.p95)} | ${format(sample.result.droppedFrames)} | ${format(sample.result.sparseComputeCalls, 0)} | ${format(sample.result.denseComputeCalls, 0)} | ${format(sample.result.longTaskCount)} | ${format((sample.browserMetrics.JSHeapUsedSize ?? 0) / 1024 / 1024)} |`,
      )
    }

    lines.push('')
  }

  return `${lines.join('\n')}\n`
}

function renderConsoleSummary(report) {
  const frameworks = ['react', 'react-compiler', 'solid']

  return frameworks
    .map((framework) => {
      const aggregate = report.aggregates[framework]

      return [
        framework,
        `  total: ${format(aggregate.totalDurationMs.mean)} ms`,
        `  tick mean: ${format(aggregate.tickMeanMs.mean)} ms`,
        `  tick p95: ${format(aggregate.tickP95Ms.mean)} ms`,
        `  dropped frames: ${format(aggregate.droppedFrames.mean)}`,
        `  sparse compute: ${format(aggregate.sparseComputeCalls.mean, 0)}`,
        `  dense compute: ${format(aggregate.denseComputeCalls.mean, 0)}`,
      ].join('\n')
    })
    .join('\n')
}

function pickBrowserMetrics(metrics) {
  const names = ['TaskDuration', 'ScriptDuration', 'JSHeapUsedSize', 'LayoutDuration', 'RecalcStyleDuration']
  return Object.fromEntries(
    metrics.filter((metric) => names.includes(metric.name)).map((metric) => [metric.name, metric.value]),
  )
}

function summarizeMetric(values) {
  const sorted = [...values].sort((left, right) => left - right)
  const total = sorted.reduce((sum, value) => sum + value, 0)

  return {
    min: Number((sorted[0] ?? 0).toFixed(3)),
    max: Number((sorted.at(-1) ?? 0).toFixed(3)),
    mean: Number((total / Math.max(sorted.length, 1)).toFixed(3)),
    median: Number((sorted[Math.floor(sorted.length / 2)] ?? 0).toFixed(3)),
  }
}

function format(value, digits = 2) {
  return Number(value).toFixed(digits)
}

function runCommand(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      stdio: 'inherit',
      shell: false,
    })

    child.on('exit', (code) => {
      if (code === 0) {
        resolve()
        return
      }

      reject(new Error(`${command} ${args.join(' ')} failed with exit code ${code}`))
    })
    child.on('error', reject)
  })
}

function startPreviewServer(app) {
  return spawn(
    process.execPath,
    [
      join(app.dir, 'node_modules', 'vite', 'bin', 'vite.js'),
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      String(app.port),
    ],
    {
      cwd: app.dir,
      stdio: 'inherit',
      shell: false,
    },
  )
}

async function waitForServer(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    try {
      const response = await fetch(url)

      if (response.ok) {
        return
      }
    } catch {
      // Ignore connection errors while the preview server starts.
    }

    await new Promise((resolve) => {
      setTimeout(resolve, 250)
    })
  }

  throw new Error(`Timed out waiting for ${url}`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
