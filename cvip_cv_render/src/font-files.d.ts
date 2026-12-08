/** Font and image files imported as base64 text (esbuild `base64` loader). */
declare module '*.ttf' {
  /** Content of the font file, in base64. */
  const base64: string
  export default base64
}

declare module '*.png' {
  /** Content of the image file, in base64. */
  const base64: string
  export default base64
}
