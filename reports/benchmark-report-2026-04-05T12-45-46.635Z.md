# React vs React Compiler vs Solid benchmark

Measured at: 2026-04-05T12:45:46.635Z
CPU throttle: 4x
Measured runs per app: 5

## Aggregate results

| Framework | Total ms avg | Tick mean avg | Tick p95 avg | Dropped frames avg | Sparse compute avg | Dense compute avg | Long tasks avg | Heap MB avg |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| react | 3195.18 | 26.47 | 30.10 | 120.40 | 57600 | 11520 | 0.00 | 6.61 |
| react-compiler | 2590.12 | 21.43 | 25.82 | 120.00 | 760 | 11520 | 0.00 | 7.35 |
| solid | 2364.92 | 19.61 | 24.20 | 115.00 | 880 | 11520 | 0.00 | 5.43 |

## Checksums

- react: 1e2e1f58
- react-compiler: 1e2e1f58
- solid: 1e2e1f58

## Raw sample summaries

### react

| Run | Total ms | Tick mean | Tick p95 | Dropped frames | Sparse compute | Dense compute | Long tasks | Heap MB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 3187.90 | 26.40 | 30.80 | 120.00 | 57600 | 11520 | 0.00 | 5.46 |
| 2 | 3190.80 | 26.45 | 30.40 | 120.00 | 57600 | 11520 | 0.00 | 11.83 |
| 3 | 3073.20 | 25.47 | 28.40 | 121.00 | 57600 | 11520 | 0.00 | 5.49 |
| 4 | 3321.10 | 27.52 | 31.20 | 121.00 | 57600 | 11520 | 0.00 | 5.18 |
| 5 | 3202.90 | 26.52 | 29.70 | 120.00 | 57600 | 11520 | 0.00 | 5.11 |

### react-compiler

| Run | Total ms | Tick mean | Tick p95 | Dropped frames | Sparse compute | Dense compute | Long tasks | Heap MB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 2683.10 | 22.21 | 26.90 | 120.00 | 760 | 11520 | 0.00 | 7.18 |
| 2 | 2548.70 | 21.09 | 24.90 | 120.00 | 760 | 11520 | 0.00 | 7.18 |
| 3 | 2628.00 | 21.73 | 27.20 | 120.00 | 760 | 11520 | 0.00 | 7.57 |
| 4 | 2522.20 | 20.86 | 25.00 | 120.00 | 760 | 11520 | 0.00 | 7.18 |
| 5 | 2568.60 | 21.25 | 25.10 | 120.00 | 760 | 11520 | 0.00 | 7.61 |

### solid

| Run | Total ms | Tick mean | Tick p95 | Dropped frames | Sparse compute | Dense compute | Long tasks | Heap MB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 2598.50 | 21.60 | 26.40 | 119.00 | 880 | 11520 | 0.00 | 5.87 |
| 2 | 2338.50 | 19.39 | 24.40 | 116.00 | 880 | 11520 | 0.00 | 5.21 |
| 3 | 2275.20 | 18.82 | 23.90 | 113.00 | 880 | 11520 | 0.00 | 5.20 |
| 4 | 2322.80 | 19.30 | 22.80 | 117.00 | 880 | 11520 | 0.00 | 5.44 |
| 5 | 2289.60 | 18.96 | 23.50 | 110.00 | 880 | 11520 | 0.00 | 5.43 |

