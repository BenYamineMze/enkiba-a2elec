import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sortMembers, type Member } from './admin'
import { HttpError } from './http'
import { checkPin, disablePin, enablePin, hasPin, isTooSimple, shouldLock, TIMEOUT_MS } from './pin'
import { authMessage, cleanPhone, memberProblem, messageOf, parseCode, passwordProblem, phoneAdvice, serverMessage, shopProblem, UserError } from './rules'
import { setSession, type Session } from './session'

describe('règles de saisie', () => {
  it('mot de passe et code reçu', () => {
    expect(passwordProblem('court', 'court')).toContain('au moins 8')
    expect(passwordProblem('assez-long', 'autre-chose')).toContain('différents')
    expect(passwordProblem('assez-long', 'assez-long')).toBeNull()
    expect(parseCode(' 123 456 ')).toBe('123456')
    expect(parseCode('12345')).toBeNull()
    expect(parseCode('123456789')).toBeNull()
  })
  it('boutique, membre et téléphone', () => {
    const shop = { name: 'Port', address: '', phone: '', email: '' }
    expect(shopProblem(shop)).toBeNull()
    expect(shopProblem({ ...shop, name: '  ' })).toContain('obligatoire')
    expect(shopProblem({ ...shop, email: 'port@' })).toContain('invalide')
    const member = { firstName: 'Ali', lastName: 'Moussa', phone: '3211234', email: 'ali@exemple.km', password: '' }
    expect(memberProblem(member, false)).toBeNull()
    expect(memberProblem(member, true)).toContain('mot de passe')
    expect(memberProblem({ ...member, password: 'court' }, false)).toContain('mot de passe')
    expect(memberProblem({ ...member, phone: ' ' }, false)).toContain('téléphone')
    expect(cleanPhone('+269 (321) 12-34 abc')).toBe('+269 321 12-34 ')
    expect(phoneAdvice(null)).toContain('Ajoutez un téléphone')
    expect(phoneAdvice('0612345678')).toContain('+269')
    expect(phoneAdvice('+269 321 12 34')).toBeNull()
  })
})

describe("messages d'erreur", () => {
  it('base et fonctions', () => {
    expect(serverMessage(400, '{"message":"last_admin","code":"P0001"}')).toContain('au moins un admin')
    expect(serverMessage(400, '{"error":"create_failed","detail":"User already registered"}')).toContain('déjà utilisée')
    expect(serverMessage(403, '{"error":"forbidden"}')).toContain('pas le droit')
    expect(serverMessage(502, '<html>')).toContain('502')
    expect(serverMessage(500, 'null')).toContain('500')
  })
  it('authentification', () => {
    expect(authMessage(403, '{"error_code":"otp_expired","msg":"Token has expired or is invalid"}')).toContain('Code incorrect')
    expect(authMessage(422, '{"error_code":"same_password"}')).toContain('différent')
    expect(authMessage(400, '{"error_code":"invalid_credentials","msg":"Invalid login credentials"}')).toContain('actuel incorrect')
    expect(authMessage(429, '')).toContain('Trop de demandes')
  })
  it('un message prévu passe tel quel, le reste est traduit', () => {
    expect(messageOf(new UserError('Tel quel'))).toBe('Tel quel')
    expect(messageOf(new HttpError(403, ''))).toContain('pas le droit')
    expect(messageOf(new TypeError('x is undefined'))).not.toContain('undefined')
  })
})

it("l'équipe : admins, puis actifs, puis ordre alphabétique", () => {
  const m = (firstName: string, role: Member['role'], active = true): Member => ({ id: firstName, firstName, lastName: '', phone: '', email: '', role, active })
  expect(sortMembers([m('Zoé', 'seller'), m('Ali', 'seller', false), m('Éva', 'seller'), m('Omar', 'admin')]).map((x) => x.id)).toEqual(['Omar', 'Éva', 'Zoé', 'Ali'])
})

describe('code PIN', () => {
  const store = new Map<string, string>()
  const session = (userId: string) => ({ userId }) as Session
  beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) })
    setSession(session('awa'))
  })
  afterEach(() => { setSession(null); vi.unstubAllGlobals() })

  it('refuse les codes trop simples', () => {
    expect(['0000', '1234', '9876'].every(isTooSimple)).toBe(true)
    expect(['1357', '2580', '1123'].some(isTooSimple)).toBe(false)
  })
  it('se verrouille après deux minutes, ou si l\'horloge a reculé', () => {
    expect(shouldLock(1000, 1000 + TIMEOUT_MS - 1)).toBe(false)
    expect(shouldLock(1000, 1000 + TIMEOUT_MS)).toBe(true)
    expect(shouldLock(1000, 500)).toBe(true)
  })
  it('compte les erreurs, repart de zéro après un bon code, bloque à la cinquième', async () => {
    await enablePin('2580')
    expect([...store.values()].join()).not.toContain('2580')
    expect(await checkPin('1111')).toBe(4)
    expect(await checkPin('2580')).toBeNull()
    for (const left of [4, 3, 2, 1, 0]) expect(await checkPin('1111')).toBe(left)
    expect(await checkPin('2580')).toBe(0) // trop tard, même avec le bon code
  })
  it('appartient à un compte et part avec la session', async () => {
    await enablePin('2580')
    setSession(session('ali'))
    expect(hasPin()).toBe(false)
    setSession(session('awa'))
    expect(hasPin()).toBe(true)
    setSession(null)
    setSession(session('awa'))
    expect(hasPin()).toBe(false)
    await enablePin('2580')
    disablePin()
    expect(hasPin()).toBe(false)
  })
})
