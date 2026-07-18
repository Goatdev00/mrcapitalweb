import { describe, expect, it } from 'vitest'
import { detectContactLeak, normalizeForDetection } from './detector'
import { NEGATIVE_CASES, POSITIVE_CASES } from './test-cases'

describe('normalizeForDetection', () => {
  it('quita tildes y pasa a minúsculas', () => {
    expect(normalizeForDetection('Llámame MAÑANA al Teléfono')).toBe('llamame manana al telefono')
  })

  it('conserva dígitos y símbolos', () => {
    expect(normalizeForDetection('Calle 45 # 13-20')).toBe('calle 45 # 13-20')
  })
})

describe('detectContactLeak — casos que DEBEN bloquearse', () => {
  it.each(POSITIVE_CASES.map((c) => [c.content, c.reason] as const))(
    'bloquea: "%s" (%s)',
    (content) => {
      const hits = detectContactLeak(content)
      expect(hits.length, `esperaba detección para: ${content}`).toBeGreaterThan(0)
    },
  )
})

describe('detectContactLeak — casos legítimos que NO deben bloquearse', () => {
  it.each(NEGATIVE_CASES.map((c) => [c.content, c.reason] as const))(
    'permite: "%s" (%s)',
    (content) => {
      const hits = detectContactLeak(content)
      expect(hits, `falso positivo [${hits.join(', ')}] para: ${content}`).toEqual([])
    },
  )
})

describe('detectContactLeak — etiquetas específicas', () => {
  it('clasifica un celular como telefono', () => {
    expect(detectContactLeak('3015554433')).toContain('telefono')
  })

  it('clasifica un dictado en palabras', () => {
    const hits = detectContactLeak('tres cero uno cinco cinco cinco cuatro cuatro tres tres')
    expect(hits).toContain('telefono_en_palabras')
    expect(hits).toContain('numero_en_palabras')
  })

  it('clasifica correo ofuscado', () => {
    expect(detectContactLeak('juan (arroba) gmail (punto) com')).toContain('email_ofuscado')
  })

  it('detecta varios patrones a la vez', () => {
    const hits = detectContactLeak('escríbeme al whatsapp o al 3015554433')
    expect(hits).toEqual(expect.arrayContaining(['red_social', 'telefono', 'frase_contacto']))
  })

  it('devuelve [] para contenido vacío', () => {
    expect(detectContactLeak('')).toEqual([])
  })

  it('cobertura mínima exigida por la spec', () => {
    expect(POSITIVE_CASES.length).toBeGreaterThanOrEqual(25)
    expect(NEGATIVE_CASES.length).toBeGreaterThanOrEqual(15)
  })
})
