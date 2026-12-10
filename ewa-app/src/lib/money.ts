/** Acompte arrondi à la centaine de FCFA supérieure (même règle qu'en SQL). */
export function depositFor(priceXof: number, percent: number): number {
  return Math.ceil((priceXof * percent) / 100 / 100) * 100
}

export function formatXof(amount: number): string {
  const n = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amount)
  return `${n.replace(/\s/g, ' ')} FCFA`
}

export function formatDuration(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (!h) return `${m} min`
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}
