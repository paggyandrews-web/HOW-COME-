/* "42-ാം" is an ordinal written with a bare vowel sign after the hyphen, which
 * browsers draw with a dotted circle or in another font. Show it as "42-ആം".
 * Display only: the stored text keeps PSC's spelling. */
export const fixOrdinals = text => String(text ?? '').replace(/([-–] ?)\u0D3E(?=[\u0D02\u0D2E])/g, '$1\u0D06')
