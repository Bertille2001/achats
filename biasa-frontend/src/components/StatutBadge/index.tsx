import { STATUT_LABELS, STATUT_COLORS, type StatutDA } from '../../types'

// Chip coloré pour le statut d'une DA — pastille pleine (fond de couleur,
// texte blanc), dans le style des tags "Livré / Annulé" bien saturés qu'on
// retrouve dans les outils de gestion modernes, plutôt qu'un simple texte
// coloré.
export default function StatutBadge({ statut, taille = 'normal' }: { statut: StatutDA | string; taille?: 'normal' | 'petit' }) {
  const couleur = STATUT_COLORS[statut as StatutDA] || '#888'
  const label = STATUT_LABELS[statut as StatutDA] || statut
  const petit = taille === 'petit'
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      fontSize: petit ? 11 : 12.5, fontWeight: 700,
      padding: petit ? '3px 9px' : '4px 11px',
      borderRadius: 20,
      background: couleur,
      color: '#fff',
      whiteSpace: 'nowrap' as const,
    }}>
      {label}
    </span>
  )
}
