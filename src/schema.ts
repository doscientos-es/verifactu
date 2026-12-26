import { readFileSync } from 'node:fs'

import type * as XmlRuntime from 'libxml2-wasm'

export type XsdValidationResult =
  | { valid: true }
  | {
      valid: false
      errors: Array<{
        message: string
        line: number | null
        column: number | null
        code: number | null
      }>
    }

function readSchema(name: string): string {
  return readFileSync(new URL(`./schemas/${name}`, import.meta.url), 'utf8')
}
const suministroInformacion = readSchema('SuministroInformacion.xsd')
const suministroLr = readSchema('SuministroLR.xsd')
const xmldsig = readSchema('xmldsig-core-schema.xsd')
export const officialVerifactuSchemas = { suministroLr, suministroInformacion, xmldsig } as const

// Load WASM only at the validation boundary, preserving synchronous package imports
// (including CommonJS consumers). Resolve imports exclusively from packaged schemas.
let runtime: Promise<typeof XmlRuntime> | undefined
function loadRuntime() {
  return (runtime ??= import('libxml2-wasm').then((xml) => {
    xml.xmlRegisterInputProvider(
      new xml.XmlBufferInputProvider({
        'SuministroInformacion.xsd': Buffer.from(suministroInformacion),
        'xmldsig-core-schema.xsd': Buffer.from(xmldsig),
      }),
    )
    return xml
  }))
}

/** Validate against the packaged official AEAT schemas, without native addons or network access. */
export async function validateVerifactuXsd(xml: string): Promise<XsdValidationResult> {
  if (typeof xml !== 'string' || xml.length === 0) {
    return {
      valid: false,
      errors: [{ message: 'XML vacío', line: null, column: null, code: null }],
    }
  }
  // Submission XML has no DTD. Reject declarations before parsing, including external entities.
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) {
    return {
      valid: false,
      errors: [{ message: 'DTD y entidades no permitidos', line: null, column: null, code: null }],
    }
  }
  try {
    const { XmlDocument, XsdValidator, ParseOption } = await loadRuntime()
    const schema = XmlDocument.fromString(suministroLr)
    try {
      const validator = XsdValidator.fromDoc(schema)
      try {
        const document = XmlDocument.fromString(xml, {
          option: ParseOption.XML_PARSE_NONET | ParseOption.XML_PARSE_NO_XXE,
        })
        try {
          validator.validate(document)
        } finally {
          document.dispose()
        }
      } finally {
        validator.dispose()
      }
    } finally {
      schema.dispose()
    }
    return { valid: true }
  } catch (error) {
    const details = (error as { details?: Array<{ message: string; line?: number; col?: number }> })
      ?.details
    return {
      valid: false,
      errors: details?.length
        ? details.map((detail) => ({
            message: detail.message,
            line: detail.line ?? null,
            column: detail.col ?? null,
            code: null,
          }))
        : [
            {
              message: error instanceof Error ? error.message : String(error),
              line: null,
              column: null,
              code: null,
            },
          ],
    }
  }
}
