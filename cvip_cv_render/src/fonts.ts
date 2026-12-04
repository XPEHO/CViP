/** Fonts bundled with the renderer, so that no CV rendering ever downloads a font from the internet. */
import { getWebFontSource } from '@reactive-resume/fonts'
import manrope400 from '../fonts/manrope/Manrope-400.ttf'
import manrope600 from '../fonts/manrope/Manrope-600.ttf'
import manrope700 from '../fonts/manrope/Manrope-700.ttf'

/** Font family of the CViP CVs. */
export const CV_FONT_FAMILY = 'Manrope'

// The renderer asks for fonts by their Google Fonts address: each bundled file (base64) answers the address of its weight.
const BUNDLED = new Map<string, string>(
  (
    [
      ['400', manrope400],
      ['600', manrope600],
      ['700', manrope700],
    ] as const
  ).flatMap(([weight, base64]) => {
    const source = getWebFontSource(CV_FONT_FAMILY, weight)
    return source ? [[source, base64] as const] : []
  }),
)

/** Bytes of a bundled font; any other font is refused (the PDF then draws that text with a built-in face). */
export const readBundledFont = (source: string): Promise<Uint8Array> => {
  const base64 = BUNDLED.get(source)
  return base64
    ? Promise.resolve(new Uint8Array(Buffer.from(base64, 'base64')))
    : Promise.reject(new Error(`Police non embarquée : ${source}`))
}

/** Base64 data URI of the bundled font answering `source`, or `undefined`. */
const dataUri = (source: string): string | undefined => {
  const base64 = BUNDLED.get(source)
  return base64 && `data:font/ttf;base64,${base64}`
}

/**
 * Rewrites the `@font-face` rules of a page: bundled fonts are inlined, the others are dropped,
 * so that the reader's browser never contacts a font host.
 */
export const inlineFontFaces = (html: string): string =>
  html.replaceAll(/@font-face\{[^}]*src:url\("([^"]+)"\)\}/g, (rule, source: string) => {
    const inline = dataUri(decodeURI(source))
    return inline ? rule.replace(`url("${source}")`, `url("${inline}")`) : ''
  })
