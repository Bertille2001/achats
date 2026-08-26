import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../store/auth'
import { useEffect, useState, useCallback, useRef, type ReactNode } from 'react'
import { demandesApi } from '../../api/demandes'
import client from '../../api/client'
import { etatNotifications, activerNotifications, desactiverNotifications, type EtatNotifications } from '../../notifications'
import { afficherAlerte } from '../../store/modal'

const TITRE_BASE = 'Clinique BIASA - Achats'

function jouerSonAlerte() {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext
    const ctx = new Ctx()
    const jouerNote = (freq: number, debut: number, duree: number) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + debut)
      gain.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + debut + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + debut + duree)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(ctx.currentTime + debut)
      osc.stop(ctx.currentTime + debut + duree)
    }
    jouerNote(880, 0, 0.14)
    jouerNote(1175, 0.15, 0.18)
  } catch { /* audio indisponible, tant pis */ }
}

export default function Layout({ children }: { children: ReactNode }) {
  const { utilisateur, logout } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const [nbAValider, setNbAValider] = useState(0)
  const [nbMessages, setNbMessages] = useState(0)
  const [nbMdpOublies, setNbMdpOublies] = useState(0)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [largeurFenetre, setLargeurFenetre] = useState(window.innerWidth)
  const [menuMobileOuvert, setMenuMobileOuvert] = useState(false)
  const [etatNotifs, setEtatNotifs] = useState<EtatNotifications>('inactives')
  const [chargementNotifs, setChargementNotifs] = useState(false)
  const [sonActif, setSonActif] = useState(() => localStorage.getItem('biasa_son_alertes') !== 'false')
  const premierChargementRef = useRef(true)
  const totalPrecedentRef = useRef(0)
  const estMobile = largeurFenetre < 860

  useEffect(() => { etatNotifications().then(setEtatNotifs) }, [])

  const basculerNotifications = async () => {
    setChargementNotifs(true)
    try {
      if (etatNotifs === 'actives') {
        await desactiverNotifications()
        setEtatNotifs('inactives')
      } else {
        const resultat = await activerNotifications()
        setEtatNotifs(resultat)
        if (resultat === 'refusees') afficherAlerte("Les notifications ont été bloquées dans les réglages du navigateur. Autorise-les pour ce site pour les activer.")
        if (resultat === 'indisponibles') afficherAlerte("Les notifications ne sont pas disponibles sur ce navigateur (ou le serveur n'a pas encore été configuré pour les envoyer).")
      }
    } catch {
      afficherAlerte("Erreur lors de l'activation des notifications.")
    } finally {
      setChargementNotifs(false)
    }
  }

  useEffect(() => {
    const onResize = () => setLargeurFenetre(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => { setMenuMobileOuvert(false) }, [location.pathname])

  // Déconnexion automatique après 5 min sans interaction (données sensibles)
  useEffect(() => {
    const DUREE = 5 * 60 * 1000
    let t: ReturnType<typeof setTimeout>
    const reset = () => { clearTimeout(t); t = setTimeout(() => { logout(); navigate('/login') }, DUREE) }
    const evts = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart']
    evts.forEach(e => window.addEventListener(e, reset))
    reset()
    return () => { clearTimeout(t); evts.forEach(e => window.removeEventListener(e, reset)) }
  }, [])

  const role = utilisateur?.role
  const estValidateur = role && ['responsable', 'daf'].includes(role)
  const estAcheteur = role && ['acheteur', 'admin'].includes(role)
  const estAdmin = role === 'admin'
  const estPharmacien = role === 'pharmacien'

  // Compter les messages non lus sur toutes les DA visibles. On exclut
  // toujours les messages envoyés par l'utilisateur connecté lui-même : un
  // message qu'on vient d'écrire ne doit jamais apparaître comme "nouveau"
  // à ses propres yeux, même si le marqueur "vu" n'est pas encore à jour.
  const compterMessagesNonLus = useCallback((das: any[]) => {
    const monId = utilisateur?.id
    let total = 0
    for (const da of das) {
      if (!da.messages) continue
      const vus = Number(localStorage.getItem(`messages_vus_${da.id}`) || 0)
      const nouveaux = da.messages.slice(vus)
      total += nouveaux.filter((m: any) => m.auteur?.id !== monId).length
    }
    return total
  }, [utilisateur?.id])

  const charger = useCallback(async () => {
    try {
      if (role === 'demandeur') {
        // Le demandeur ne voit que ses propres DA : le badge Messagerie ne
        // porte donc que sur celles-ci.
        const mes = await demandesApi.mesDemandes().catch(() => [])
        setNbMessages(compterMessagesNonLus(mes))
        return
      }

      // Acheteur, Admin, Responsable et DAF ont tous une vision complète sur
      // toutes les DA (décision client du 2026-06). Le badge Messagerie doit
      // donc toujours porter sur TOUTES les DA, pour que n'importe quel rôle
      // voie qu'un message est arrivé, même s'il n'a pas encore d'action à
      // faire dessus. Avant, seuls l'acheteur et responsable/DAF avaient un
      // calcul (partiel), et l'admin n'avait jamais aucun badge.
      const all = await demandesApi.toutesDemandesAcheteur().catch(() => [])
      setNbMessages(compterMessagesNonLus(all))

      if (estAcheteur && !estAdmin) {
        // Le badge "à traiter" de l'acheteur reflète les DA APPROUVÉES pas
        // encore entièrement traitées (BC créé -> commande passée ->
        // livraison reçue). Seul le demandeur confirme la réception finale,
        // le rôle de l'acheteur s'arrête à la livraison. Les DA encore en
        // attente du responsable/DAF ne concernent pas encore l'acheteur.
        const aTraiter = all.filter((da: any) =>
          da.statut === 'approuvee' &&
          (!da.bc_cree_le || !da.commande_le || !da.livre_le)
        )
        setNbAValider(aTraiter.length)
      } else if (estValidateur) {
        const val = await demandesApi.aValider().catch(() => [])
        setNbAValider(val.length)
      }

      if (estAdmin) {
        const en_attente = await client.get<any[]>('/admin/mdp-oublies-en-attente').catch(() => ({ data: [] }))
        setNbMdpOublies(en_attente.data.length)
      }
    } catch { /* ignore */ }
  }, [role])

  useEffect(() => {
    charger()
    const interval = setInterval(charger, 15000) // rafraîchit toutes les 15s
    return () => clearInterval(interval)
  }, [charger])

  // Recharger quand on quitte une fiche DA (les messages sont peut-être marqués lus)
  useEffect(() => {
    if (!location.pathname.includes('/demandes/')) charger()
  }, [location.pathname])

  // Recharger immédiatement après une action (valider/rejeter/BC créé/commande
  // passée/livraison reçue/confirmation...), même si on reste sur la fiche DA.
  // Avant, il fallait attendre le sondage de 15s ou changer de page pour voir
  // le badge se mettre à jour.
  useEffect(() => {
    const onRefresh = () => charger()
    window.addEventListener('biasa:refresh-badges', onRefresh)
    return () => window.removeEventListener('biasa:refresh-badges', onRefresh)
  }, [charger])

  // Titre d'onglet + son : permet de repérer une nouvelle alerte (DA à
  // valider, message, mot de passe oublié) sans email ni notification
  // système — il suffit de garder l'onglet BIASA ouvert en arrière-plan.
  useEffect(() => {
    const total = nbAValider + nbMessages + nbMdpOublies
    document.title = total > 0 ? `(${total}) ${TITRE_BASE}` : TITRE_BASE
    if (premierChargementRef.current) {
      premierChargementRef.current = false
    } else if (sonActif && total > totalPrecedentRef.current) {
      jouerSonAlerte()
    }
    totalPrecedentRef.current = total
  }, [nbAValider, nbMessages, nbMdpOublies, sonActif])

  const basculerSon = () => {
    setSonActif(actif => {
      const nouveau = !actif
      localStorage.setItem('biasa_son_alertes', String(nouveau))
      return nouveau
    })
  }

  const initiales = utilisateur
    ? `${utilisateur.prenom?.[0] ?? ''}${utilisateur.nom?.[0] ?? ''}`.toUpperCase()
    : '?'

  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg-secondary)', position: 'relative' }}>

      {confirmLogout && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200 }}>
          <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border)', borderRadius: 12, padding: '24px 28px', width: 320, maxWidth: '90vw' }}>
            <div style={{ fontSize: 15.5, fontWeight: 500, color: '#0B3C7A', marginBottom: 6 }}>Se déconnecter</div>
            <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginBottom: 20 }}>Voulez-vous vraiment vous déconnecter ?</div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={() => setConfirmLogout(false)} style={{ padding: '6px 14px', fontSize: 13.5, border: '1px solid var(--border)', borderRadius: 6, background: 'transparent', cursor: 'pointer', color: 'var(--text-secondary)' }}>Annuler</button>
              <button onClick={() => { logout(); navigate('/login') }} style={{ padding: '6px 14px', fontSize: 13.5, border: 'none', borderRadius: 6, background: '#c0392b', color: '#fff', cursor: 'pointer', fontWeight: 500 }}>Se déconnecter</button>
            </div>
          </div>
        </div>
      )}

      {estMobile && menuMobileOuvert && (
        <div onClick={() => setMenuMobileOuvert(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 90 }} />
      )}

      {/* SIDEBAR — fond marine plein (couleur de marque), pour que la nav se
          détache franchement du contenu blanc plutôt que de s'y fondre. */}
      <aside className="no-print" style={{
        width: 208, minWidth: 208,
        background: 'linear-gradient(180deg, #0B2C55, #0B3C7A)',
        display: 'flex', flexDirection: 'column',
        ...(estMobile ? {
          position: 'fixed', top: 0, left: 0, height: '100vh', zIndex: 95,
          transform: menuMobileOuvert ? 'translateX(0)' : 'translateX(-100%)',
          transition: 'transform 0.2s ease',
        } : {
          position: 'sticky', top: 0, height: '100vh', flexShrink: 0,
        }),
      }}>
        {/* Logo */}
        <div style={{ padding: '18px 16px 14px', borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
          <div style={{ background: '#fff', borderRadius: 8, padding: '5px 9px', display: 'inline-block', marginBottom: 8 }}>
            <img src="/logo_biasa.png" alt="Clinique BIASA" style={{ height: 22, objectFit: 'contain', display: 'block' }} onError={e => { (e.target as HTMLImageElement).style.display = 'none' }} />
          </div>
          <div style={{ fontSize: 14.5, fontWeight: 600, color: '#fff' }}>Clinique BIASA</div>
          <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.55)', marginTop: 1 }}>Gestion des achats</div>
        </div>

        {/* Nav */}
        <nav style={{ padding: '8px', flex: 1, overflowY: 'auto' as const, minHeight: 0 }}>
          <NavItem to="/" label="Tableau de bord" icone="accueil" exact />
          <NavItem to="/mes-demandes" label="Mes demandes" icone="document" />

          {/* Rejetées — accès direct pour tous, sauf l'acheteur qui a sa propre
              entrée plus bas (vue "Toutes les DA", données de tout le circuit) */}
          {!(estAcheteur && !estAdmin) && (
            <NavItem to="/mes-demandes?statut=rejetee" label="Rejetées" icone="croix" />
          )}

          {/* Messagerie — toujours visible, badge si non lus */}
          <NavItem to="/mes-demandes?vue=messagerie" label="Messagerie" icone="message" badge={nbMessages > 0 ? nbMessages : undefined} badgeCouleur="#c0392b" />

          {(estValidateur || (estAcheteur && !estAdmin)) && (
            <NavItem
              to="/a-valider"
              label={estAcheteur && !estAdmin ? 'Toutes les DA' : 'À valider'}
              icone="validation"
              badge={nbAValider}
              badgeCouleur="#e24b4a"
            />
          )}

          {/* Réceptions et Rejetées — accès direct pour acheteur, sur la même
              page "Toutes les DA" (données de tout le circuit, pas juste ses
              propres demandes) */}
          {(estAcheteur && !estAdmin) && (
            <>
              <NavItem to="/a-valider?statut=receptions" label="Réceptions" icone="colis" />
              <NavItem to="/a-valider?statut=rejetee" label="Rejetées" icone="croix" />
            </>
          )}

          {(estAcheteur || estPharmacien) && <NavItem to="/pharmacie" label="Pharmacie" icone="pharmacie" />}

          {estValidateur && <NavItem to="/historique-validations" label="Historique" icone="horloge" />}
          {estValidateur && (
            <NavItem
              to="/code-signature"
              label={utilisateur?.code_signature_defini ? 'Code de signature' : '⚠ Code de signature'}
              icone="cle"
            />
          )}

          {estAdmin && (
            <>
              <div style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.4)', padding: '14px 10px 5px', letterSpacing: '0.8px', textTransform: 'uppercase' as const }}>Administration</div>
              <NavItem to="/admin" label="Tableau de bord" icone="accueil" />
              <NavItem to="/admin/toutes-da" label="Toutes les DA / Rapports" icone="graphique" />
              <NavItem to="/gestion-users" label="Utilisateurs" icone="utilisateurs" badge={nbMdpOublies > 0 ? nbMdpOublies : undefined} badgeCouleur="#c0392b" />
              <NavItem to="/parametres" label="Paramètres" icone="reglages" />
              <NavItem to="/config-email" label="Config. email" icone="mail" />
              <NavItem to="/journal-audit" label="Journal d'audit" icone="liste" />
              <NavItem to="/services" label="Services" icone="batiment" />
            </>
          )}
        </nav>

        {/* User + déconnexion — toujours visible grâce au sticky */}
        <div style={{ padding: '12px 12px', borderTop: '1px solid rgba(255,255,255,0.12)' }}>
          {/* Badge messages dans le profil si non lus */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 10 }}>
            <div style={{ position: 'relative' as const, flexShrink: 0 }}>
              <div className="avatar-rond" style={{ width: 30, height: 30, background: '#fff', color: '#0B3C7A' }}>{initiales}</div>
              {nbMessages > 0 && (
                <span style={{ position: 'absolute' as const, top: -3, right: -3, background: '#e24b4a', color: '#fff', fontSize: 9, fontWeight: 700, width: 14, height: 14, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1.5px solid #0B3C7A' }}>{nbMessages > 9 ? '9+' : nbMessages}</span>
              )}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{utilisateur?.prenom} {utilisateur?.nom}</div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)', textTransform: 'capitalize' as const }}>{utilisateur?.role}</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
            <button
              onClick={basculerSon}
              title={sonActif ? "Couper le son d'alerte (nouvelle DA, message...)" : "Activer le son d'alerte (nouvelle DA, message...)"}
              style={{
                flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                padding: '7px 4px', fontSize: 11, fontWeight: 500,
                border: `1px solid ${sonActif ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.16)'}`, borderRadius: 7,
                background: sonActif ? 'rgba(255,255,255,0.14)' : 'transparent',
                color: sonActif ? '#fff' : 'rgba(255,255,255,0.55)',
                cursor: 'pointer',
              }}
            >
              <IconVolume off={!sonActif} />
              Son
            </button>
            {etatNotifs !== 'indisponibles' && (
              <button
                onClick={basculerNotifications}
                disabled={chargementNotifs}
                title={etatNotifs === 'actives' ? 'Désactiver les notifications de message sur ce poste' : 'Activer les notifications de message sur ce poste'}
                style={{
                  flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                  padding: '7px 4px', fontSize: 11, fontWeight: 500,
                  border: `1px solid ${etatNotifs === 'actives' ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.16)'}`, borderRadius: 7,
                  background: etatNotifs === 'actives' ? 'rgba(255,255,255,0.14)' : 'transparent',
                  color: etatNotifs === 'actives' ? '#fff' : 'rgba(255,255,255,0.55)',
                  cursor: chargementNotifs ? 'wait' : 'pointer',
                }}
              >
                <IconBell off={etatNotifs !== 'actives'} />
                {chargementNotifs ? '…' : 'Alertes'}
              </button>
            )}
          </div>
          <button
            onClick={() => setConfirmLogout(true)}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              padding: '7px 8px', fontSize: 12, fontWeight: 500,
              border: '1px solid rgba(255,255,255,0.16)', borderRadius: 7,
              background: 'transparent', cursor: 'pointer', color: '#ff9d97',
            }}
          >
            <IconLogOut />
            Déconnexion
          </button>
        </div>
      </aside>

      {/* CONTENT — le zoom d'agrandissement s'applique uniquement ici (pas sur
          la barre latérale), pour que "Déconnexion" et le reste du menu
          restent toujours visibles sans avoir à scroller, quelle que soit la
          taille choisie pour le contenu des pages. */}
      <div className="zone-contenu" style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, width: estMobile ? '100%' : undefined, zoom: 1 }}>
        {/* Topbar */}
        <div className="no-print" style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border)', padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            {estMobile && (
              <button onClick={() => setMenuMobileOuvert(true)} aria-label="Ouvrir le menu" style={{ border: '1px solid var(--border)', borderRadius: 6, background: 'transparent', cursor: 'pointer', padding: '5px 9px', fontSize: 14.5, color: '#0B3C7A', flexShrink: 0 }}>Menu</button>
            )}
            <div className="hide-mobile" style={{ fontSize: 12.5, color: 'var(--text-muted)', textTransform: 'capitalize' as const, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{today}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            {nbMessages > 0 && (
              <button
                onClick={() => navigate('/mes-demandes?vue=messagerie')}
                style={{ fontSize: 12.5, color: '#fff', background: '#c0392b', borderRadius: 20, padding: '2px 10px', whiteSpace: 'nowrap' as const, fontWeight: 600, border: 'none', cursor: 'pointer' }}
              >
                {nbMessages} message{nbMessages > 1 ? 's' : ''} non lu{nbMessages > 1 ? 's' : ''}
              </button>
            )}
            {nbAValider > 0 && (
              <button
                onClick={() => navigate('/a-valider')}
                style={{ fontSize: 12.5, color: '#a32d2d', background: '#fcebeb', border: '1px solid #f09595', borderRadius: 20, padding: '2px 8px', whiteSpace: 'nowrap' as const, cursor: 'pointer' }}
              >
                {nbAValider} en attente
              </button>
            )}
            <span className="hide-mobile" style={{ fontSize: 13.5, color: '#0B3C7A', fontWeight: 500, whiteSpace: 'nowrap' as const }}>{utilisateur?.prenom} {utilisateur?.nom}</span>
          </div>
        </div>

        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {children}
        </main>
      </div>
    </div>
  )
}

function IconVolume({ off }: { off?: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <polygon points="3 9 3 15 8 15 13 20 13 4 8 9 3 9" fill="currentColor" stroke="none" />
      {!off ? (
        <>
          <path d="M16.2 8.8a5 5 0 0 1 0 6.4" />
          <path d="M18.8 6.2a9 9 0 0 1 0 11.6" />
        </>
      ) : (
        <>
          <line x1="16" y1="9" x2="21.5" y2="14.5" />
          <line x1="21.5" y1="9" x2="16" y2="14.5" />
        </>
      )}
    </svg>
  )
}

function IconBell({ off }: { off?: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      {off && <line x1="3" y1="3" x2="21" y2="21" />}
    </svg>
  )
}

function IconLogOut() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  )
}

type NomIcone =
  | 'accueil' | 'document' | 'croix' | 'message' | 'validation' | 'colis'
  | 'pharmacie' | 'horloge' | 'cle' | 'graphique' | 'utilisateurs' | 'reglages'
  | 'mail' | 'liste' | 'batiment'

// Icônes de navigation — traits fins monochromes (currentColor), dans le
// même esprit que le reste de l'appli : sobre, pas de couleurs criardes,
// juste de quoi repérer chaque section d'un coup d'œil.
function NavIcon({ nom }: { nom: NomIcone }) {
  const props = { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, style: { flexShrink: 0 } }
  switch (nom) {
    case 'accueil':
      return <svg {...props}><path d="M3 9.5 12 3l9 6.5" /><path d="M5 10v10a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V10" /></svg>
    case 'document':
      return <svg {...props}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="8" y1="13" x2="16" y2="13" /><line x1="8" y1="17" x2="16" y2="17" /></svg>
    case 'croix':
      return <svg {...props}><circle cx="12" cy="12" r="9" /><line x1="9" y1="9" x2="15" y2="15" /><line x1="15" y1="9" x2="9" y2="15" /></svg>
    case 'message':
      return <svg {...props}><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></svg>
    case 'validation':
      return <svg {...props}><polyline points="9 11 12 14 22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg>
    case 'colis':
      return <svg {...props}><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="M3.3 7 12 12l8.7-5" /><line x1="12" y1="22" x2="12" y2="12" /></svg>
    case 'pharmacie':
      return <svg {...props}><rect x="9" y="2" width="6" height="20" rx="1.5" /><rect x="2" y="9" width="20" height="6" rx="1.5" /></svg>
    case 'horloge':
      return <svg {...props}><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" /></svg>
    case 'cle':
      return <svg {...props}><circle cx="8" cy="15" r="4" /><path d="M10.85 12.15 19 4" /><path d="M16 7l2 2" /><path d="M13 10l2 2" /></svg>
    case 'graphique':
      return <svg {...props}><line x1="6" y1="20" x2="6" y2="12" /><line x1="12" y1="20" x2="12" y2="6" /><line x1="18" y1="20" x2="18" y2="14" /></svg>
    case 'utilisateurs':
      return <svg {...props}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
    case 'reglages':
      return <svg {...props}><line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" /><line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" /><line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" /><line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" /></svg>
    case 'mail':
      return <svg {...props}><path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" /><polyline points="22 6 12 13 2 6" /></svg>
    case 'liste':
      return <svg {...props}><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" /></svg>
    case 'batiment':
      return <svg {...props}><rect x="4" y="3" width="9" height="18" /><rect x="15" y="9" width="5" height="12" /><line x1="7" y1="7.5" x2="7" y2="7.51" /><line x1="10" y1="7.5" x2="10" y2="7.51" /><line x1="7" y1="11.5" x2="7" y2="11.51" /><line x1="10" y1="11.5" x2="10" y2="11.51" /></svg>
  }
}

function NavItem({ to, label, icone, badge, badgeCouleur = '#e24b4a', exact }: {
  to: string; label: string; icone: NomIcone; badge?: number; badgeCouleur?: string; exact?: boolean
}) {
  // React Router's NavLink only compares pathnames, so it ignores the query
  // string entirely — "Mes demandes" (/mes-demandes), "Rejetées"
  // (/mes-demandes?statut=rejetee) and "Messagerie" all share the same
  // pathname and used to light up together no matter which one was clicked.
  // We compare the full pathname + search instead so only the item matching
  // the current URL exactly (including its query string) is marked active.
  const location = useLocation()
  const [toPath, toSearch = ''] = to.split('?')
  const isActive = exact
    ? location.pathname === toPath && !toSearch
    : location.pathname === toPath && location.search.replace(/^\?/, '') === toSearch

  return (
    <NavLink
      to={to}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '8px 10px', fontSize: 13.5, borderRadius: 7,
        color: isActive ? '#fff' : 'rgba(255,255,255,0.62)',
        fontWeight: isActive ? 600 : 400,
        background: isActive ? 'rgba(255,255,255,0.14)' : 'transparent',
        textDecoration: 'none', margin: '1px 0', gap: 8,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
        <span style={{ color: isActive ? '#fff' : 'rgba(255,255,255,0.5)', display: 'flex' }}><NavIcon nom={icone} /></span>
        <span>{label}</span>
      </div>
      {badge != null && badge > 0 && (
        <span style={{ background: badgeCouleur, color: '#fff', fontSize: 10.5, fontWeight: 600, padding: '1px 5px', borderRadius: 8, minWidth: 16, textAlign: 'center' as const }}>
          {badge}
        </span>
      )}
    </NavLink>
  )
}
