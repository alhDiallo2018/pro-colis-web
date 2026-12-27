import { ApiError } from './client'

export function incompleteResponse(section: string) {
  return new ApiError(
    'Les données reçues pour ' + section + ' sont incomplètes. Actualisez la page ou réessayez plus tard.',
    'INCOMPLETE_RESPONSE',
    502,
  )
}

// Une collection absente peut signaler un serveur plus ancien ou une réponse
// tronquée. Une liste vide explicite est valide. Ne jamais confondre les deux
// quand l’utilisateur peut ensuite modifier un dossier ou décider d’une course.
export function requireLists<T extends object>(data: T, section: string, ...keys: (keyof T)[]): T {
  if (
    !data ||
    keys.some(
      (key) =>
        !Array.isArray(data[key]) ||
        data[key].some((item: unknown) => typeof item !== 'object' || !item || Array.isArray(item)),
    )
  ) {
    throw incompleteResponse(section)
  }
  return data
}
