import { Component, type ReactNode } from 'react'

interface Props { children: ReactNode }
interface State { erreur: Error | null }

// Filet de sécurité : si une erreur inattendue survient n'importe où dans
// l'appli (un bug non prévu), React "démonte" toute la page et on se
// retrouve avec un écran blanc, sans aucun message — l'utilisateur ne sait
// même pas qu'il y a eu un problème. Cette boundary rattrape ces erreurs et
// affiche un message clair avec un bouton pour recharger, au lieu du blanc.
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { erreur: null }

  static getDerivedStateFromError(erreur: Error) {
    return { erreur }
  }

  componentDidCatch(erreur: Error, info: React.ErrorInfo) {
    console.error('Erreur non gérée :', erreur, info)
  }

  render() {
    if (this.state.erreur) {
      return (
        <div style={{
          minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'var(--bg-page, #f4f6f9)', padding: 24,
        }}>
          <div style={{
            background: '#fff', border: '1px solid rgba(11,60,122,0.14)', borderRadius: 12,
            boxShadow: '0 4px 14px rgba(16,24,40,0.09)', padding: '28px 32px', maxWidth: 420, textAlign: 'center' as const,
          }}>
            <div style={{ fontSize: 17, fontWeight: 600, color: '#0B2C4F', marginBottom: 8 }}>
              Une erreur inattendue s'est produite
            </div>
            <div style={{ fontSize: 13.5, color: '#647186', marginBottom: 20, lineHeight: 1.5 }}>
              Rechargez la page pour continuer. Si le problème persiste, signalez-le avec le détail ci-dessous.
            </div>
            <button
              onClick={() => window.location.reload()}
              style={{ padding: '9px 20px', background: '#0B3C7A', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13.5, fontWeight: 600, cursor: 'pointer' }}
            >
              Recharger la page
            </button>
            <div style={{ fontSize: 11, color: '#9aa6b5', marginTop: 18, wordBreak: 'break-word' as const }}>
              {this.state.erreur.message}
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
