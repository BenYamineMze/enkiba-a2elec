import { expect, it } from 'vitest'
import { lightest, STEPS } from './photo'

const encoder = (weigh: (size: number, quality: number) => number) => {
  const tried: string[] = []
  return { tried, encode: async (size: number, quality: number) => { tried.push(`${size}/${quality}`); return { size: weigh(size, quality) } } }
}

it("garde la meilleure qualité qui tient dans le poids visé, puis réduit", async () => {
  const light = encoder(() => 20_000)
  expect(await lightest(light.encode, 30_000)).toEqual({ size: 20_000 })
  expect(light.tried).toEqual(['480/0.75'])
  const heavy = encoder((size, quality) => size * size * quality * 0.35)
  expect((await lightest(heavy.encode, 30_000))!.size).toBeLessThanOrEqual(30_000)
  expect(heavy.tried.at(-1)).toBe('400/0.45')
})
it('rend le plus léger si rien ne tient, et null si le format est inconnu', async () => {
  const huge = encoder((size, quality) => size * size * quality)
  expect((await lightest(huge.encode, 1))!.size).toBe(320 * 320 * 0.3)
  expect(huge.tried).toHaveLength(STEPS.length)
  expect(await lightest(async () => null)).toBeNull()
})
