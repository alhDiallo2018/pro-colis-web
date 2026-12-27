import { oppositeForm } from '@/features/shuttleOperator/ShuttleLinesPage'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { DeveloperExamples, ImportExamples } from './Examples'
import { section } from '@/features/transport/CatalogueDeparture'
import { previewBulkFile } from '@/features/client/CsvBulkImportDialog'
import { api } from '@/lib/api/client'

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('propose les deux modèles dans le contexte approprié', () => {
  const { rerender } = render(<ImportExamples kind="colis" limit={200} />)
  expect(screen.getByText(/jusqu’à 200/)).toBeInTheDocument()
  expect(screen.getByText('Modèle Excel').closest('a')?.href).toContain('/public/examples/colis.xlsx')
  rerender(<ImportExamples kind="navettes" limit={50} />)
  expect(screen.getByText('Modèle CSV').closest('a')?.href).toContain('/public/examples/navettes.csv')
})

it('charge le code public sans transmettre la session du client', async () => {
  const read = vi.fn().mockResolvedValue({ok:true, text:async () => 'PROCOLIS_API_KEY'})
  vi.stubGlobal('fetch',read)
  render(<DeveloperExamples />)
  await userEvent.click(screen.getByText('Java'))
  expect(await screen.findByText('ProColis.java')).toBeInTheDocument()
  expect(read).toHaveBeenCalledWith(expect.stringContaining('/public/examples/ProColis.java'), {credentials:'omit'})
})

it('conserve les valeurs Excel et bloque un fichier à corriger', async () => {
  const upload = vi.spyOn(api, 'post').mockResolvedValueOnce({ data: {
    drafts: [{line:2, data:{receiverName:'Awa',receiverPhone:'+221770000001',weight:2.5,description:'Livre', receiverEmail:'awa@example.com'}}],
    errors:[]
  }}).mockResolvedValueOnce({data:{drafts:[],errors:[{line:4,message:'poids invalide'}]}})
  const file = new File(['test'],'colis.xlsx')
  const rows = await previewBulkFile(file)
  expect(upload).toHaveBeenCalledWith('/experience/imports/preview?mode=bulk', expect.any(FormData))
  expect(rows[0]).toMatchObject({lineNumber:2, weightKg:2.5, receiverEmail:'awa@example.com',receiverPhone:'+221770000001'})
  await expect(previewBulkFile(file)).rejects.toThrow('Ligne 4')
})

it('recalcule les minutes depuis le premier arrêt du tronçon choisi', () => {
  const line = { id: 'example', operator:'aftu', number:'EX-01', direction:'aller', name:'Exemple', origin:'Dakar', destination:'Ouakam' } as const
  const stops = [0,15,35,50].map((offsetMinutes,i) => ({zoneId: String(i),offsetMinutes}))
  const selected = section({line,stops,estimated:false,first:1,last:3})
  expect(selected.map(s => s.offsetMinutes)).toEqual([0,20,35])
  expect(stops[1].offsetMinutes).toBe(15)
})

it('prépare le sens inverse sans mettre à jour la ligne d’origine', () => {
  const source = {
    id: '1', operator: 'aftu', number: '10', direction: 'aller', name: 'Ligne 10',
    origin: 'A', destination: 'C', operatorUserId: 'test', createdAt: '', updatedAt: '',
    stops: ['A','B','C'].map((zoneId, i) => ({ order: 2 * i + 1, label: zoneId, zoneId })),
  } as const
  const result = oppositeForm(source)
  expect(result).toMatchObject({ direction: 'retour', origin: 'C', destination: 'A' })
  expect(result.stops.map(s => [s.zoneId,s.order])).toEqual([['C',1],['B',2],['A',3]])
  expect(result).not.toHaveProperty('id')
  expect(source.stops[0].zoneId).toBe('A')
})
