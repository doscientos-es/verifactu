import { describe, expect, it } from 'vitest'

import { buildVerifactuXml } from './client'
import { validateVerifactuXsd } from './schema'
import type { VerifactuSoftware } from './types'

const software: VerifactuSoftware = {
  producerName: 'Test Company S.L.',
  producerNif: 'B12345678',
  name: 'TestApp',
  id: 'D1',
  version: '1.0.0',
  installationNumber: '00000001',
  onlyVerifactu: true,
  multipleTaxpayers: false,
}

const input = {
  nif: 'B12345678',
  invoiceNumber: 'A-000001',
  invoiceType: 'F1',
  issueDate: new Date('2026-03-15T00:00:00.000Z'),
  taxAmount: 21,
  total: 121,
  previousHash: null,
  generatedAt: new Date('2026-03-15T12:00:00.000Z'),
  emisorName: 'Test Company S.L.',
  clientNif: '12345678A',
  clientName: 'Test Client',
  descriptionOperacion: 'Servicios de prueba',
  vatLines: [{ rate: 21, base: 100, tax: 21 }],
  previousInvoiceNumber: null,
  previousIssueDate: null,
}

describe('AEAT XSD validation', () => {
  it('rejects empty, malformed and DTD-bearing XML', async () => {
    for (const xml of [
      '',
      '<broken>',
      '<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><x>&e;</x>',
    ]) {
      const result = await validateVerifactuXsd(xml)
      expect(result.valid).toBe(false)
      if (!result.valid) expect(result.errors[0]?.message).toBeTruthy()
    }
  })

  it('validates concurrent submissions and recovers after failures', async () => {
    const xml = buildVerifactuXml(input, 'A'.repeat(64), software)
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => validateVerifactuXsd(i % 2 ? xml : '<broken>')),
    )
    expect(results.map((result) => result.valid)).toEqual(
      Array.from({ length: 20 }, (_, i) => Boolean(i % 2)),
    )
  })

  it('accepts the generated RegistroAlta', async () => {
    expect(await validateVerifactuXsd(buildVerifactuXml(input, 'A'.repeat(64), software))).toEqual({
      valid: true,
    })
  })

  it('accepts the XML structure for a fully discounted invoice', async () => {
    const invoice = { ...input, taxAmount: 0, total: 0, vatLines: [{ rate: 21, base: 0, tax: 0 }] }
    expect(
      await validateVerifactuXsd(buildVerifactuXml(invoice, 'A'.repeat(64), software)),
    ).toEqual({
      valid: true,
    })
  })

  it('rejects structurally invalid XML even when it is well formed', async () => {
    const xml = buildVerifactuXml(input, 'A'.repeat(64), software).replace(
      '<sf:TipoHuella>01</sf:TipoHuella>',
      '<sf:TipoHuella>99</sf:TipoHuella>',
    )
    const result = await validateVerifactuXsd(xml)
    expect(result.valid).toBe(false)
  })

  it('rejects the old invalid Incidencia placement', async () => {
    const xml = buildVerifactuXml({ ...input, incidence: true }, 'A'.repeat(64), software).replace(
      '<sf:RemisionVoluntaria><sf:Incidencia>S</sf:Incidencia></sf:RemisionVoluntaria>',
      '<sf:Incidencia>S</sf:Incidencia>',
    )
    expect((await validateVerifactuXsd(xml)).valid).toBe(false)
  })

  it('accepts a rectificative RegistroAlta with its references', async () => {
    const xml = buildVerifactuXml(
      {
        ...input,
        invoiceType: 'R1',
        rectificationType: 'S',
        rectifiedInvoices: [
          { invoiceNumber: 'A-000000', issueDate: new Date('2026-03-01T00:00:00.000Z') },
        ],
        rectificationAmounts: { base: 90, tax: 18 },
      },
      'A'.repeat(64),
      software,
    )
    expect(await validateVerifactuXsd(xml)).toEqual({ valid: true })
  })
})
