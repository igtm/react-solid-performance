# React vs React Compiler vs Solid benchmark

Measured at: 2026-04-05T12:44:01.038Z
CPU throttle: 4x
Measured runs per app: 5

## Aggregate results

| Framework | Total ms avg | Tick mean avg | Tick p95 avg | Dropped frames avg | Sparse compute avg | Dense compute avg | Long tasks avg | Heap MB avg |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| react | 3187.14 | 26.41 | 33.00 | 120.80 | 57600 | 11520 | 0.00 | 7.92 |
| react-compiler | 2751.24 | 22.78 | 27.60 | 120.00 | 760 | 11520 | 0.00 | 7.26 |
| solid | 2499.02 | 20.76 | 26.90 | 114.80 | 880 | 11520 | 0.00 | 5.46 |

## Checksums

- react: 1e2e1f58
- react-compiler: 1e2e1f58
- solid: 1e2e1f58

## Raw sample summaries

### react

| Run | Total ms | Tick mean | Tick p95 | Dropped frames | Sparse compute | Dense compute | Long tasks | Heap MB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 3256.50 | 26.99 | 35.60 | 121.00 | 57600 | 11520 | 0.00 | 8.86 |
| 2 | 3168.20 | 26.26 | 30.30 | 120.00 | 57600 | 11520 | 0.00 | 5.85 |
| 3 | 3299.80 | 27.34 | 37.50 | 121.00 | 57600 | 11520 | 0.00 | 8.86 |
| 4 | 3053.10 | 25.29 | 28.80 | 121.00 | 57600 | 11520 | 0.00 | 5.52 |
| 5 | 3158.10 | 26.19 | 32.80 | 121.00 | 57600 | 11520 | 0.00 | 10.50 |

### react-compiler

| Run | Total ms | Tick mean | Tick p95 | Dropped frames | Sparse compute | Dense compute | Long tasks | Heap MB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 2831.60 | 23.44 | 28.40 | 120.00 | 760 | 11520 | 0.00 | 7.17 |
| 2 | 2515.50 | 20.83 | 24.90 | 120.00 | 760 | 11520 | 0.00 | 7.15 |
| 3 | 2890.80 | 23.97 | 29.80 | 120.00 | 760 | 11520 | 0.00 | 7.18 |
| 4 | 2902.80 | 24.03 | 29.80 | 120.00 | 760 | 11520 | 0.00 | 7.61 |
| 5 | 2615.50 | 21.65 | 25.10 | 120.00 | 760 | 11520 | 0.00 | 7.19 |

### solid

| Run | Total ms | Tick mean | Tick p95 | Dropped frames | Sparse compute | Dense compute | Long tasks | Heap MB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 2447.50 | 20.27 | 26.50 | 114.00 | 880 | 11520 | 0.00 | 5.21 |
| 2 | 2276.70 | 18.92 | 24.20 | 106.00 | 880 | 11520 | 0.00 | 5.85 |
| 3 | 2626.20 | 21.84 | 28.80 | 118.00 | 880 | 11520 | 0.00 | 5.33 |
| 4 | 2413.70 | 20.02 | 25.50 | 116.00 | 880 | 11520 | 0.00 | 5.40 |
| 5 | 2731.00 | 22.74 | 29.50 | 120.00 | 880 | 11520 | 0.00 | 5.52 |

