import fs from 'node:fs/promises'
import path from 'node:path'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

type CertificatePdfInput = { studentName: string; courseName: string; issuedAt: Date; certificateNumber: string }

export async function buildCertificatePdf(input: CertificatePdfInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([900, 640])
  const regular = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const navy = rgb(0.09, 0.16, 0.25)
  const gold = rgb(0.77, 0.58, 0.33)
  const muted = rgb(0.34, 0.4, 0.47)
  const center = (text: string, fontSize: number, font = regular): number => (page.getWidth() - font.widthOfTextAtSize(text, fontSize)) / 2
  const fitSize = (text: string, maxWidth: number, target: number, min: number, font = bold): number => {
    let size = target
    while (size > min && font.widthOfTextAtSize(text, size) > maxWidth) size -= 1
    return size
  }

  page.drawRectangle({ x: 0, y: 0, width: 900, height: 640, color: rgb(0.99, 0.985, 0.965) })
  page.drawRectangle({ x: 24, y: 24, width: 852, height: 592, borderColor: navy, borderWidth: 2 })
  page.drawRectangle({ x: 34, y: 34, width: 832, height: 572, borderColor: gold, borderWidth: 1 })
  page.drawRectangle({ x: 24, y: 520, width: 852, height: 96, color: navy })

  const logoBytes = await fs.readFile(path.join(process.cwd(), 'public/images/logo.png'))
  const logo = await pdf.embedPng(logoBytes)
  const logoDims = logo.scale(0.22)
  page.drawImage(logo, { x: 64, y: 532, width: logoDims.width, height: logoDims.height })
  page.drawText('HANDS ON AI', { x: 140, y: 567, size: 22, font: bold, color: rgb(1, 1, 1) })
  page.drawText('Practical AI education for curious minds', { x: 140, y: 545, size: 11, font: regular, color: rgb(0.88, 0.91, 0.94) })

  const title = 'CERTIFICATE OF COMPLETION'
  page.drawText(title, { x: center(title, 29, bold), y: 458, size: 29, font: bold, color: navy })
  const presented = 'This certificate is proudly presented to'
  page.drawText(presented, { x: center(presented, 15), y: 410, size: 15, font: regular, color: muted })

  const studentSize = fitSize(input.studentName, 740, 38, 22)
  page.drawText(input.studentName, { x: center(input.studentName, studentSize, bold), y: 350, size: studentSize, font: bold, color: navy })
  page.drawLine({ start: { x: 126, y: 335 }, end: { x: 774, y: 335 }, thickness: 1.5, color: gold })

  const completed = 'for successfully completing the course'
  page.drawText(completed, { x: center(completed, 15), y: 300, size: 15, font: regular, color: muted })
  const courseSize = fitSize(input.courseName, 740, 24, 15)
  page.drawText(input.courseName, { x: center(input.courseName, courseSize, bold), y: 257, size: courseSize, font: bold, color: navy })

  const dateText = input.issuedAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  page.drawText('ISSUED', { x: 112, y: 150, size: 9, font: bold, color: gold })
  page.drawText(dateText, { x: 112, y: 128, size: 13, font: regular, color: navy })
  page.drawText('CERTIFICATE ID', { x: 600, y: 150, size: 9, font: bold, color: gold })
  page.drawText(input.certificateNumber, { x: 600, y: 128, size: 13, font: bold, color: navy })
  page.drawLine({ start: { x: 112, y: 112 }, end: { x: 320, y: 112 }, thickness: 1, color: gold })
  page.drawLine({ start: { x: 600, y: 112 }, end: { x: 808, y: 112 }, thickness: 1, color: gold })
  const footer = 'Hands On AI  |  Learn AI. Create with AI. Build the future.'
  page.drawText(footer, { x: center(footer, 10), y: 70, size: 10, font: regular, color: muted })
  return pdf.save()
}
