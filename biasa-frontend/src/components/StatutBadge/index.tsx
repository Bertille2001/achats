import { STATUT_LABELS, STATUT_COLORS, type StatutDA } from '../../types'

// Convertit une couleur hex (#rrggbb) en rgba(...) pour créer un fond teinté
// doux à partir de la même couleur que le texte — pas besoin de maintenir
// une deuxième palette de couleurs de fond en plus de STATUT_COLORS.
function teinte(hex: string, alpha: number) {
  const h = hex.replace('#', '')
  const r = parseInt(h.substring(0, 2), 16)
  const g = parseInt(h.substring(2, 4), 16)
  const b = parseInt(h.substring(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

// Chip coloré pour le statut d'une DA — remplace l'ancien pattern
// "petit point + texte coloré" par un badge avec fond teinté, dans le style
// des tags colorés (À faire / En cours / Terminé) qu'on retrouve dans les
// outils de gestion modernes.
export default function StatutBadge({ statut, taille = 'normal' }: { statut: StatutDA | string; taille?: 'normal' | 'petit' }) {
  const couleur = STATUT_COLORS[statut as StatutDA] || '#888'
  const label = STATUT_LABELS[statut as StatutDA] || statut
  const petit = taille === 'petit'
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      fontSize: petit ? 11 : 12.5, fontWeight: 600,
      padding: petit ? '2px 8px' : '3px 10px',
      borderRadius: 20,
      background: teinte(couleur, 0.12),
      border: `1px solid ${teinte(couleur, 0.3)}`,
      color: couleur,
      whiteSpace: 'nowrap' as const,
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: couleur, flexShrink: 0 }} />
      {label}
    </span>
  )
}
