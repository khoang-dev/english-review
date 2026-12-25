/** At most one decimal: 2, 2.5. */
export const oneDecimal = (n: number) => (Math.round(n * 10) / 10).toString()

/** A change with its sign: '+3', '-1', '0'. */
export const signed = (n: number) => `${n > 0 ? '+' : ''}${oneDecimal(n)}`

export const signedPercent = (n: number) => `${signed(n)}%`
