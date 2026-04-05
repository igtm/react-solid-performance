# react-solid-performance

React、React Compiler、Solid の 3 つの Vite プロジェクトに対して、同じワークロードを実装し、production build を headless Chromium で実測した比較リポジトリです。

比較対象は次の 3 つです。

- `react`
- `react-compiler`
- `solid`

## 何を比較したか

比較は「見た目が同じデモ」ではなく、同じ更新パターンと同じ重い計算を各フレームワークでどう処理するかに寄せています。

ワークロードは 2 系統です。

1. `Sparse heavy render`
少数のカードだけが状態変化する一方で、各カードの render 内には重い計算があります。render skip が効くかどうかが差になりやすいケースです。

2. `Dense reactive updates`
全メーターが毎 tick 更新されます。こちらは更新ファンアウトが高く、render skip だけでは逃げにくいケースです。

共有ロジックは [`benchmark-core/src/core.ts`](./benchmark-core/src/core.ts) に寄せ、次を 3 実装で揃えています。

- データ生成
- tick ごとの snapshot 生成
- 重い計算の内容
- 統計集計
- checksum

実装差は UI と reactivity モデルだけです。特に React と React Compiler は [`react/src/App.tsx`](./react/src/App.tsx) と [`react-compiler/src/App.tsx`](./react-compiler/src/App.tsx) をほぼ同一構造にしており、差分は compiler が有効かどうかに限定しています。

## 計測条件

- 計測日時: `2026-04-05T12:45:46.635Z`
- ブラウザ: Playwright + Chromium
- ビルド: すべて `production build`
- CPU throttling: `4x`
- 計測回数: 各アプリ `5 runs`
- 実行スクリプト: [`benchmarks/run-benchmarks.mjs`](./benchmarks/run-benchmarks.mjs)

生成された最新レポート:

- [`reports/benchmark-report-2026-04-05T12-45-46.635Z.md`](./reports/benchmark-report-2026-04-05T12-45-46.635Z.md)
- [`reports/benchmark-results-2026-04-05T12-45-46.635Z.json`](./reports/benchmark-results-2026-04-05T12-45-46.635Z.json)

## 結果表

### 総合ランキング

1. `solid`
2. `react-compiler`
3. `react`

### 集計結果

| Framework | Total duration avg | Tick mean avg | Tick p95 avg | Dropped frames avg | Sparse compute avg | Dense compute avg | Heap MB avg |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `react` | 3195.18 ms | 26.47 ms | 30.10 ms | 120.40 | 57,600 | 11,520 | 6.61 |
| `react-compiler` | 2590.12 ms | 21.43 ms | 25.82 ms | 120.00 | 760 | 11,520 | 7.35 |
| `solid` | 2364.92 ms | 19.61 ms | 24.20 ms | 115.00 | 880 | 11,520 | 5.43 |

### React baseline からの改善率

| Comparison | Total duration | Tick mean |
| --- | ---: | ---: |
| `react-compiler` vs `react` | 18.9% 改善 | 19.1% 改善 |
| `solid` vs `react` | 26.0% 改善 | 25.9% 改善 |

### 整合性チェック

3 実装とも checksum は同一でした。

| Framework | Checksum |
| --- | --- |
| `react` | `1e2e1f58` |
| `react-compiler` | `1e2e1f58` |
| `solid` | `1e2e1f58` |

これは「違う仕事をして速かった」のではなく、同じ状態遷移を最後まで走ったことを示します。

## 考察

### 1. 一番差が出たのは sparse workload

`Sparse compute avg` が一番わかりやすい差です。

- `react`: `57,600`
- `react-compiler`: `760`
- `solid`: `880`

このベンチでは、重い計算を各カード側に置いています。React baseline では親の state 更新に引っ張られて多くのカードが再評価されるため、ここがそのままコストになりました。

一方で `react-compiler` はコンパイル時最適化により、変化していない props の subtree をかなり強くスキップできています。`solid` も fine-grained reactivity により、変化した依存にぶら下がる部分だけを更新できるので、同様に sparse 側が大きく効率化されています。

### 2. dense workload は差が縮む

`Dense compute avg` は 3 実装とも `11,520` で一致しています。これは毎 tick すべてのメーターに新しい値を流しているためで、ここではどの実装も「更新しない」という逃げ方がしづらいからです。

それでも `tick mean` では `solid`、次に `react-compiler` が良い値を出しています。sparse 側の無駄が減った分だけ、全体の tick 時間にも効いていると見てよいです。

### 3. React Compiler は baseline React よりかなり前進している

この結果だけを見ると `solid` が 1 位ですが、実務的には `react-compiler` の伸びもかなり大きいです。

- 既存 React コードに近い構造のまま
- total duration で約 `18.9%` 改善
- tick mean で約 `19.1%` 改善
- sparse compute は `57,600 -> 760`

つまり、React の開発体験や資産を保ったまま、sparse な更新に対してかなり強い改善が入ることが確認できました。

### 4. ただし「React は常に遅い」とは言えない

このベンチの React baseline には、`React.memo` や state 分割による手動の render 境界最適化を入れていません。理由は、`react` と `react-compiler` を同じコード構造で比較し、compiler の寄与を見たかったからです。

そのため、この README の結論は次のように読むのが正確です。

- この実装条件では `solid > react-compiler > react`
- 特に sparse heavy render では差が大きい
- ただし React を手で最適化すれば差は縮む可能性が高い

## 結論

このベンチに限ると、結論は明確です。

- 総合 1 位は `solid`
- 既存 React 路線の延長で最も効いたのは `react-compiler`
- 最も不利だったのは、手動最適化なしの `react`

性能だけでまとめるなら、

- 新規で fine-grained reactivity を素直に取りにいくなら `solid`
- React 資産を維持しつつ改善を取りにいくなら `react-compiler`
- baseline React はこの種の sparse workload では不利

という整理になります。

## 再現方法

```bash
pnpm install
pnpm run benchmark:install-browser
pnpm run benchmark
```

## リポジトリ構成

```text
benchmark-core/      shared benchmark logic
benchmarks/          Playwright benchmark runner
react/               React baseline app
react-compiler/      React Compiler app
solid/               Solid app
reports/             generated benchmark reports
```
