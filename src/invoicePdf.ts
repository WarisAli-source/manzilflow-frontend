import { jsPDF } from 'jspdf'
import type { Company, Invoice, Shipment } from './types'
import { formatDate, formatDateTime } from './utils'

export function downloadInvoicePdf(invoice: Invoice, company: Company, shipment: Shipment): void {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageWidth = pdf.internal.pageSize.getWidth()
  const margin = 18
  const right = pageWidth - margin
  const navy: [number, number, number] = [31, 48, 96]
  const blue: [number, number, number] = [52, 88, 212]
  const gray: [number, number, number] = [102, 117, 137]
  const dark: [number, number, number] = [29, 41, 57]

  pdf.setFillColor(...navy)
  pdf.rect(0, 0, pageWidth, 51, 'F')
  pdf.setTextColor(255, 255, 255)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(19)
  pdf.text('manzilflow', margin, 21)
  pdf.setFontSize(9)
  pdf.setFont('helvetica', 'normal')
  pdf.text('LOGISTICS, MADE VISIBLE', margin, 28)
  pdf.setFontSize(17)
  pdf.setFont('helvetica', 'bold')
  pdf.text('INVOICE', right, 21, { align: 'right' })
  pdf.setFontSize(10)
  pdf.setFont('helvetica', 'normal')
  pdf.text(invoice.invoiceNumber, right, 29, { align: 'right' })

  pdf.setTextColor(...dark)
  pdf.setFontSize(10)
  pdf.setFont('helvetica', 'bold')
  pdf.text('FROM', margin, 64)
  pdf.text('BILL TO', 111, 64)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  let companyY = 71
  companyY = writeLines(pdf, [company.name, company.email, company.phone, company.address], margin, companyY, 75, gray)
  if (company.gstNumber) {
    pdf.setTextColor(...gray)
    pdf.text(`GST: ${company.gstNumber}`, margin, companyY + 1)
  }
  writeLines(pdf, [shipment.customerName, shipment.customerPhone, shipment.deliveryAddress], 111, 71, 78, gray)

  const boxY = 105
  pdf.setFillColor(246, 248, 252)
  pdf.roundedRect(margin, boxY, pageWidth - margin * 2, 27, 3, 3, 'F')
  pdf.setFontSize(8)
  pdf.setTextColor(...gray)
  pdf.setFont('helvetica', 'bold')
  pdf.text('INVOICE DATE', margin + 6, boxY + 8)
  pdf.text('DUE DATE', 58, boxY + 8)
  pdf.text('SHIPMENT REFERENCE', 91, boxY + 8)
  pdf.text('PAYMENT STATUS', 148, boxY + 8)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(10)
  pdf.setTextColor(...dark)
  pdf.text(formatDate(invoice.invoiceDate), margin + 6, boxY + 18)
  pdf.text(formatDate(invoice.dueDate), 58, boxY + 18)
  pdf.text(invoice.shipmentNumber, 91, boxY + 18)
  const statusColor: [number, number, number] = invoice.paymentStatus === 'PAID'
    ? [25, 134, 107]
    : invoice.paymentStatus === 'OVERDUE' ? [200, 76, 84] : [189, 124, 28]
  pdf.setTextColor(...statusColor)
  pdf.setFont('helvetica', 'bold')
  pdf.text(invoice.paymentStatus, 148, boxY + 18)

  const tableY = 148
  pdf.setFillColor(...navy)
  pdf.roundedRect(margin, tableY, pageWidth - margin * 2, 12, 2, 2, 'F')
  pdf.setTextColor(255, 255, 255)
  pdf.setFontSize(8)
  pdf.setFont('helvetica', 'bold')
  pdf.text('DESCRIPTION', margin + 5, tableY + 7.5)
  pdf.text('AMOUNT', right - 5, tableY + 7.5, { align: 'right' })

  pdf.setTextColor(...dark)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(10)
  pdf.text(`Shipment charges · ${invoice.shipmentNumber}`, margin + 5, tableY + 25)
  pdf.text(formatPdfAmount(invoice.amount, invoice.currencyCode), right - 5, tableY + 25, { align: 'right' })
  pdf.setDrawColor(232, 236, 243)
  pdf.line(margin, tableY + 32, right, tableY + 32)
  pdf.setTextColor(...gray)
  pdf.text('Tax', margin + 5, tableY + 42)
  pdf.text(formatPdfAmount(invoice.tax, invoice.currencyCode), right - 5, tableY + 42, { align: 'right' })
  pdf.line(margin, tableY + 49, right, tableY + 49)

  pdf.setFillColor(239, 243, 255)
  pdf.roundedRect(112, tableY + 56, right - 112, 22, 3, 3, 'F')
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(10)
  pdf.setTextColor(...navy)
  pdf.text('INVOICE TOTAL', 118, tableY + 69)
  pdf.setFontSize(14)
  pdf.setTextColor(...blue)
  pdf.text(formatPdfAmount(invoice.totalAmount, invoice.currencyCode), right - 6, tableY + 69, { align: 'right' })

  pdf.setDrawColor(232, 236, 243)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  pdf.setTextColor(...gray)
  pdf.text('Paid to date', 118, tableY + 86)
  pdf.text(formatPdfAmount(invoice.paidAmount, invoice.currencyCode), right - 6, tableY + 86, { align: 'right' })
  pdf.setFont('helvetica', 'bold')
  pdf.setTextColor(...navy)
  pdf.text('BALANCE DUE', 118, tableY + 95)
  pdf.text(formatPdfAmount(invoice.balanceDue, invoice.currencyCode), right - 6, tableY + 95, { align: 'right' })

  pdf.line(margin, 252, right, 252)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(8)
  pdf.setTextColor(...gray)
  pdf.text(`Generated ${formatDateTime(new Date().toISOString())}`, margin, 260)
  pdf.text('Thank you for your business.', right, 260, { align: 'right' })
  pdf.save(`${safeFilename(invoice.invoiceNumber)}.pdf`)
}

function writeLines(
  pdf: jsPDF,
  lines: string[],
  x: number,
  y: number,
  maxWidth: number,
  color: [number, number, number],
): number {
  pdf.setTextColor(...color)
  let cursorY = y
  for (const line of lines) {
    if (!line) continue
    const wrapped = pdf.splitTextToSize(line, maxWidth) as string[]
    pdf.text(wrapped, x, cursorY)
    cursorY += wrapped.length * 4.5
  }
  return cursorY
}

function safeFilename(value: string): string {
  return value.trim().replace(/[^a-z0-9._-]+/gi, '-').replace(/^-+|-+$/g, '') || 'invoice'
}

function formatPdfAmount(value: number, currencyCode: string): string {
  return `${currencyCode} ${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)}`
}
