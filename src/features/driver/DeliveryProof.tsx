import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button, Dialog, Textarea, Toast } from '@/ds'
import { api } from '@/lib/api/client'
import { uploadParcelPhoto } from '@/lib/api/uploads'

export function DeliveryProof({ id }: { id: string }) {
  const cache = useQueryClient()
  const [open, show] = useState(false)
  const [photo, choose] = useState<File>()
  const [note, describe] = useState('')
  const [uploaded, store] = useState<string>()
  const submit = useMutation({
    retry: false,
    mutationFn: async () => {
      // En cas de refus du deuxième appel, réutiliser la photo déjà envoyée
      // jusqu'à son remplacement ou la fermeture de la fiche.
      const photoUrl = uploaded ?? (photo ? await uploadParcelPhoto(photo, photo.name, id) : null)
      if (photo && !photoUrl) throw Error('La photo n’a pas pu être envoyée.')
      if (photoUrl) store(photoUrl)
      await api.post('/driver/parcels/' + encodeURIComponent(id) + '/proof', {
        note: note.trim() || null,
        photoUrl,
      })
    },
    onSuccess: () => {
      describe('')
      choose(undefined)
      store(undefined)
      show(false)
      for (const queryKey of [
        ['driver', 'parcels'],
        ['experience', id],
        ['parcel', id],
      ])
        void cache.invalidateQueries({ queryKey })
    },
  })
  return (
    <>
      <Button
        variant="secondary"
        icon="add_a_photo"
        onClick={() => {
          submit.reset()
          show(true)
        }}
      >
        Ajouter une preuve de livraison
      </Button>
      {submit.isSuccess && <Toast tone="success" message="Preuve de livraison enregistrée." />}
      {open && (
        <Dialog
          open
          title="Preuve de livraison"
          onClose={() => {
            if (!submit.isPending) {
              show(false)
              choose(undefined)
              store(undefined)
            }
          }}
        >
          <div style={{ display: 'grid', gap: 16 }}>
            <label>
              Photo de la remise
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                style={{ width: '100%' }}
                disabled={submit.isPending}
                onChange={(e) => {
                  choose(e.target.files?.[0])
                  store(undefined)
                }}
              />
            </label>
            <Textarea
              label="Note de livraison"
              maxLength={1000}
              value={note}
              disabled={submit.isPending}
              onChange={(e) => describe(e.target.value)}
            />
            {submit.isError && <Toast tone="error" message={submit.error.message} />}
            <Button
              loading={submit.isPending}
              disabled={!photo && !note.trim()}
              onClick={() => submit.mutate()}
            >
              Enregistrer la preuve
            </Button>
          </div>
        </Dialog>
      )}
    </>
  )
}
