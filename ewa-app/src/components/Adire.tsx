import { memo } from 'react'

/**
 * Motif inspiré de l'adire, le tissu teint à l'indigo des Yoruba :
 * une grille de carreaux, chacun avec son motif (cercles, points, échelle, feuille…).
 * Le même « seed » donne toujours le même tissu, chaque salon a donc le sien.
 */
function AdireImpl({ seed, cols = 12, rows = 6, className }: { seed: number; cols?: number; rows?: number; className?: string }) {
  let s = (seed * 9301 + 49297) % 2147483647 || 1
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const T = 40
  const tiles: JSX.Element[] = []
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const kind = Math.floor(rnd() * 6)
      const rot = Math.floor(rnd() * 4) * 90
      const key = `${x}-${y}`
      const tf = `translate(${x * T + T / 2} ${y * T + T / 2}) rotate(${rot})`
      let g: JSX.Element
      switch (kind) {
        case 0:
          g = (<g><circle r="14" /><circle r="9" /><circle r="3.5" className="f" /></g>)
          break
        case 1:
          g = (<g className="f">{[-10, 0, 10].flatMap((a) => [-10, 0, 10].map((b) => <circle key={`${a}${b}`} cx={a} cy={b} r="2.6" />))}</g>)
          break
        case 2:
          g = (<g><path d="M-14 -16V16M14 -16V16" />{[-10, -3, 4, 11].map((v) => <path key={v} d={`M-14 ${v}H14`} />)}</g>)
          break
        case 3:
          g = (<g><path d="M0 -16C12 -8 12 8 0 16C-12 8 -12 -8 0 -16Z" /><path d="M0 -12V12" /></g>)
          break
        case 4:
          g = (<g><path d="M-16 -16L16 16M-6 -16L16 6M-16 -6L6 16M6 -16L16 -6M-16 6L-6 16" /></g>)
          break
        default:
          g = (<g><path d="M-15 0A15 15 0 0 1 15 0" /><path d="M-9 0A9 9 0 0 1 9 0" /><path d="M-3 0A3 3 0 0 1 3 0" /><path d="M-16 6H16" /></g>)
      }
      tiles.push(<g key={key} transform={tf}>{g}</g>)
    }
  }
  return (
    <svg className={`adire ${className ?? ''}`} viewBox={`0 0 ${cols * T} ${rows * T}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g className="grid">
        {Array.from({ length: cols + 1 }, (_, i) => <path key={`v${i}`} d={`M${i * T} 0V${rows * T}`} />)}
        {Array.from({ length: rows + 1 }, (_, i) => <path key={`h${i}`} d={`M0 ${i * T}H${cols * T}`} />)}
      </g>
      <g className="motifs">{tiles}</g>
    </svg>
  )
}

export const Adire = memo(AdireImpl)
