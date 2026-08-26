import { create } from 'zustand'

// Modal d'alerte/confirmation "maison", pour remplacer window.alert() et
// window.confirm() : ces derniers affichent une popup gérée par le
// navigateur avec la mention "localhost dit" / "cette page dit", que l'on
// ne veut plus voir. afficherAlerte() et demanderConfirmation() ouvrent à
// la place notre propre modal (mêmes styles que le reste de l'appli) et
// renvoient une Promise, à utiliser avec await.

type TypeModal = 'alert' | 'confirm'

interface ModalState {
  ouvert: boolean
  type: TypeModal
  titre: string
  message: string
  resolve: ((v: boolean) => void) | null
}

export const useModalStore = create<ModalState>(() => ({
  ouvert: false,
  type: 'alert',
  titre: '',
  message: '',
  resolve: null,
}))

function ouvrir(type: TypeModal, message: string, titre: string): Promise<boolean> {
  return new Promise<boolean>(resolve => {
    useModalStore.setState({
      ouvert: true,
      type,
      titre,
      message,
      resolve: (v: boolean) => {
        resolve(v)
        useModalStore.setState({ ouvert: false, resolve: null })
      },
    })
  })
}

export function afficherAlerte(message: string, titre = 'Information'): Promise<void> {
  return ouvrir('alert', message, titre).then(() => undefined)
}

export function demanderConfirmation(message: string, titre = 'Confirmation'): Promise<boolean> {
  return ouvrir('confirm', message, titre)
}

// Extrait un message d'erreur affichable (string) depuis une erreur Axios.
// Le backend renvoie deux formats différents selon le cas :
//  - nos erreurs "métier" (HTTPException) : { detail: "un message texte" }
//  - les erreurs de validation Pydantic/FastAPI (422) : { detail: [{type, loc,
//    msg, input, ctx}, ...] } — une LISTE d'objets, pas une chaîne.
// Passer directement `detail` à afficherAlerte() plantait toute la page en
// écran blanc dans le second cas (React ne peut pas afficher un objet comme
// enfant). Cette fonction ramène toujours une chaîne de caractères lisible.
export function messageErreur(e: any, repli = 'Erreur'): string {
  const detail = e?.response?.data?.detail
  if (typeof detail === 'string' && detail.trim()) return detail
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((d: any) => {
        if (typeof d === 'string') return d
        const champ = Array.isArray(d?.loc) ? d.loc[d.loc.length - 1] : null
        return champ ? `${champ} : ${d?.msg ?? 'valeur invalide'}` : (d?.msg ?? 'valeur invalide')
      })
      .join(' — ')
  }
  if (typeof e?.message === 'string' && e.message) return e.message
  return repli
}
