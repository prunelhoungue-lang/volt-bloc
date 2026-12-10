/**
 * Numéros béninois : 10 chiffres commençant par 01 depuis la migration de 2024.
 * Accepte aussi l'ancien format à 8 chiffres et le préfixe +229 / 00229.
 * Renvoie "+229XXXXXXXXXX" ou null.
 */
export function normalizeBeninPhone(input: string): string | null {
  let d = input.replace(/\D/g, '')
  if (d.startsWith('00229')) d = d.slice(5)
  else if (d.startsWith('229') && d.length > 10) d = d.slice(3)
  if (d.length === 8) d = `01${d}`
  return /^01\d{8}$/.test(d) ? `+229${d}` : null
}

export function formatBeninPhone(e164: string): string {
  const d = e164.replace(/^\+229/, '')
  return `+229 ${d.replace(/(\d{2})(?=\d)/g, '$1 ')}`
}
