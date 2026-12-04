/** Responses carrying a rendered CV (HTML page or PDF): never cached, never indexed, never referred. */
import type { Response } from 'express'

/** Headers of every rendered CV. */
const PRIVATE_DOCUMENT = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
}

/** Sends a rendered CV page (or a page of the shared space). */
export const sendCvHtml = (res: Response, html: string, status = 200): void => {
  res.status(status).set(PRIVATE_DOCUMENT).type('html').send(html)
}

/** Sends a CV as a PDF download; any file name is accepted, non-ASCII ones included. */
export const sendCvPdf = (res: Response, pdf: Uint8Array, fileName: string): void => {
  res.set(PRIVATE_DOCUMENT).attachment(fileName).type('pdf').send(Buffer.from(pdf))
}
