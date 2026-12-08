/** Fonts bundled with the renderer, so that no CV rendering ever downloads a font from the internet. */
import robotoBold from '../fonts/roboto/Roboto-Bold.ttf'
import robotoItalic from '../fonts/roboto/Roboto-Italic.ttf'
import robotoRegular from '../fonts/roboto/Roboto-Regular.ttf'

/** Font family of the CViP CVs, that of the XPEHO "Dossier de compétences". */
export const CV_FONT_FAMILY = 'Roboto'

/** Bundled faces of the CV font, with their TTF file in base64. */
const FONT_FILES = [
  { weight: 400, style: 'normal', base64: robotoRegular },
  { weight: 400, style: 'italic', base64: robotoItalic },
  { weight: 700, style: 'normal', base64: robotoBold },
] as const

/** `@font-face` rules of the HTML page, the files inlined as data URIs. */
export const fontFaceCss = (): string =>
  FONT_FILES.map(
    ({ weight, style, base64 }) =>
      `@font-face{font-family:"${CV_FONT_FAMILY}";font-style:${style};font-weight:${weight};font-display:swap;src:url("data:font/ttf;base64,${base64}") format("truetype")}`,
  ).join('')

/** Fonts handed to the PDF engine, as bytes, decoded once for every PDF. */
export const PDF_FONTS: {
  family: string
  src: Uint8Array
  fontWeight: number
  fontStyle: 'normal' | 'italic'
}[] = FONT_FILES.map(({ weight, style, base64 }) => ({
  family: CV_FONT_FAMILY,
  src: Buffer.from(base64, 'base64'),
  fontWeight: weight,
  fontStyle: style,
}))
