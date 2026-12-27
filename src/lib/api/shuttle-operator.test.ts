import { beforeEach, expect, it, vi } from 'vitest'
import { api } from './client'
import { createLine, getOverview, listLines, listVehicles } from './shuttle-operator'

beforeEach(() => vi.restoreAllMocks())

it('lit les réponses à la racine, comme les envoie l’API', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => ({
    data: { success: true, lineCount: 2, lines: [{ id: 'l1' }], vehicles: [{ id: String(url) }] },
  }))
  vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true, line: { id: 'l2' } } })
  expect((await getOverview()).lineCount).toBe(2)
  expect(await listLines()).toEqual([{ id: 'l1' }])
  expect(await listVehicles()).toHaveLength(1)
  expect(await createLine({} as Parameters<typeof createLine>[0])).toEqual({ id: 'l2' })
})

it('accepte encore l’ancien format et une réponse vide', async () => {
  vi.spyOn(api, 'get').mockResolvedValueOnce({ data: { data: { lines: [{ id: 'l1' }] } } }).mockResolvedValueOnce({ data: {} })
  expect(await listLines()).toEqual([{ id: 'l1' }])
  expect(await listLines()).toEqual([])
})
