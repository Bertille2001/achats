import { useEffect, useState } from 'react'
import client from '../../api/client'
import { afficherAlerte, demanderConfirmation, messageErreur } from '../../store/modal'

type Role = 'demandeur' | 'responsable' | 'daf' | 'acheteur' | 'admin' | 'pharmacien'

interface User {
  id: number
  nom: string
  prenom: string
  username: string
  email: string | null
  poste: string | null
  service: string | null
  role: Role
  actif: boolean
  verrouille_jusqua: string | null
}

interface MdpOublie {
  id: number
  nom: string
  prenom: string
  username: string
  service: string | null
  demande_le: string
}

const fmtRelatif = (iso: string) => {
  const heures = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 3600000))
  if (heures < 1) return "il y a moins d'une heure"
  if (heures === 1) return 'il y a 1 heure'
  if (heures < 24) return `il y a ${heures} heures`
  const jours = Math.round(heures / 24)
  return jours === 1 ? 'il y a 1 jour' : `il y a ${jours} jours`
}

const ROLES: Role[] = ['demandeur', 'responsable', 'daf', 'acheteur', 'pharmacien', 'admin']
const ROLE_LABELS: Record<Role, string> = {
  demandeur: 'Demandeur', responsable: 'Directeur des Opérations et des Services (DOS)', daf: 'Directeur Administratif et Financier (DAF)',
  acheteur: 'Acheteur', pharmacien: 'Pharmacien', admin: 'Admin',
}
const ROLE_COLORS: Record<Role, string> = {
  demandeur: '#647186', responsable: '#8e5cd9', daf: '#d68910',
  acheteur: '#0e7c86', pharmacien: '#c0398f', admin: '#0B3C7A',
}

const inp: React.CSSProperties = {
  width: '100%', fontSize: 13.5, padding: '7px 10px',
  border: '1px solid var(--border)', borderRadius: 6,
  background: 'var(--bg-primary)', color: 'var(--text-primary)',
  boxSizing: 'border-box' as const,
}

const formVide = () => ({
  nom: '', prenom: '', username: '', email: '', mot_de_passe: '',
  poste: '', service: '', role: 'demandeur' as Role,
})

export default function GestionUsersPage() {
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editUser, setEditUser] = useState<User | null>(null)
  const [form, setForm] = useState(formVide())
  const [saving, setSaving] = useState(false)
  const [recherche, setRecherche] = useState('')
  const [services, setServices] = useState<string[]>([])
  const [postes, setPostes] = useState<string[]>([])
  const [mdpOublies, setMdpOublies] = useState<MdpOublie[]>([])

  const charger = async () => {
    setLoading(true)
    try {
      const [u, s, p, m] = await Promise.all([
        client.get<User[]>('/users/'),
        client.get<string[]>('/autocomplete/services'),
        client.get<string[]>('/autocomplete/postes'),
        client.get<MdpOublie[]>('/admin/mdp-oublies-en-attente').catch(() => ({ data: [] as MdpOublie[] })),
      ])
      setUsers(u.data)
      setServices(s.data)
      setPostes(p.data)
      setMdpOublies(m.data)
    } finally {
      setLoading(false)
    }
  }

  const mdpOublieParUser = new Map(mdpOublies.map(m => [m.id, m]))

  useEffect(() => { charger() }, [])

  const ouvrirCreation = () => {
    setEditUser(null)
    setForm(formVide())
    setShowModal(true)
  }

  const ouvrirEdition = (u: User) => {
    setEditUser(u)
    setForm({ nom: u.nom, prenom: u.prenom, username: u.username, email: u.email || '', mot_de_passe: '', poste: u.poste || '', service: u.service || '', role: u.role })
    setShowModal(true)
  }

  const sauvegarder = async () => {
    setSaving(true)
    try {
      if (editUser) {
        const payload: any = { ...form }
        if (!payload.mot_de_passe) delete payload.mot_de_passe
        await client.patch(`/users/${editUser.id}`, payload)
      } else {
        await client.post('/users/', form)
      }
      setShowModal(false)
      charger()
    } catch (e: any) {
      afficherAlerte(messageErreur(e))
    } finally {
      setSaving(false)
    }
  }

  const desactiver = async (u: User) => {
    if (!(await demanderConfirmation(`Désactiver ${u.prenom} ${u.nom} ?`))) return
    await client.delete(`/users/${u.id}`)
    charger()
  }

  const reactiver = async (u: User) => {
    await client.patch(`/users/${u.id}`, { actif: true })
    charger()
  }

  const deverrouiller = async (u: User) => {
    await client.post(`/admin/users/${u.id}/deverrouiller`)
    charger()
  }

  const genererMotDePasse = () => {
    const caracteres = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
    let mdp = ''
    for (let i = 0; i < 10; i++) mdp += caracteres[Math.floor(Math.random() * caracteres.length)]
    set('mot_de_passe', mdp)
  }

  const estVerrouille = (u: User) => u.verrouille_jusqua && new Date(u.verrouille_jusqua) > new Date()

  const filtres = users.filter(u =>
    `${u.nom} ${u.prenom} ${u.username} ${u.email || ''} ${u.service} ${u.role}`.toLowerCase().includes(recherche.toLowerCase())
  )

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Gestion des utilisateurs</h1>
          <div className="page-sub">{users.length} compte{users.length > 1 ? 's' : ''} enregistré{users.length > 1 ? 's' : ''}</div>
        </div>
        <button onClick={ouvrirCreation} className="btn btn-primary">+ Nouvel utilisateur</button>
      </div>

      <div style={{ padding: '20px 22px' }}>
        {/* Demandes de mot de passe oublié en attente */}
        {mdpOublies.length > 0 && (
          <div className="carte" style={{ marginBottom: 16, border: '1px solid #f0b8b3', background: '#fcebeb', padding: '12px 16px' }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: '#a32d2d', marginBottom: 6 }}>
              ⏳ {mdpOublies.length} demande{mdpOublies.length > 1 ? 's' : ''} de mot de passe oublié en attente
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {mdpOublies.map(m => {
                const u = users.find(x => x.id === m.id)
                return (
                  <div key={m.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5, color: '#7a2020' }}>
                    <span><strong>{m.prenom} {m.nom}</strong> ({m.username}){m.service ? ` · ${m.service}` : ''} — {fmtRelatif(m.demande_le)}</span>
                    {u && (
                      <button onClick={() => ouvrirEdition(u)} className="btn btn-sm" style={{ border: '1px solid #d99', background: '#fff', color: '#a32d2d' }}>
                        Réinitialiser
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Recherche */}
        <div style={{ marginBottom: 14 }}>
          <input
            placeholder="Rechercher par nom, identifiant, service, rôle…"
            value={recherche}
            onChange={e => setRecherche(e.target.value)}
            style={{ ...inp, maxWidth: 360 }}
          />
        </div>

        <div className="carte" style={{ overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-secondary)' }}>Chargement…</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="tbl">
                <thead>
                  <tr>
                    {['Nom', "Nom d'utilisateur", 'Service', 'Poste', 'Rôle', 'Statut', ''].map(h => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtres.map(u => (
                    <tr key={u.id} style={{ opacity: u.actif ? 1 : 0.5 }}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                          <div className="avatar-rond">{`${u.prenom?.[0] ?? ''}${u.nom?.[0] ?? ''}`.toUpperCase()}</div>
                          <span style={{ fontWeight: 500 }}>{u.prenom} {u.nom}</span>
                          {mdpOublieParUser.has(u.id) && (
                            <span title="Mot de passe oublié en attente" style={{ fontSize: 11 }}>⏳</span>
                          )}
                        </div>
                      </td>
                      <td>{u.username}</td>
                      <td>{u.service || '-'}</td>
                      <td>{u.poste || '-'}</td>
                      <td>
                        <span className="chip" style={{ color: ROLE_COLORS[u.role], borderColor: ROLE_COLORS[u.role] + '4d', background: ROLE_COLORS[u.role] + '1f' }}>
                          {ROLE_LABELS[u.role]}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: 11.5, fontWeight: 600, color: u.actif ? '#1e8f5f' : '#a3403d', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: u.actif ? '#1e8f5f' : '#a3403d' }} />
                          {u.actif ? 'Actif' : 'Désactivé'}
                        </span>
                        {estVerrouille(u) && (
                          <div style={{ fontSize: 10.5, color: '#a32d2d', marginTop: 2 }}>Verrouillé</div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button onClick={() => ouvrirEdition(u)} className="btn btn-ghost btn-sm">Modifier</button>
                          {estVerrouille(u) && (
                            <button onClick={() => deverrouiller(u)} className="btn btn-ghost btn-sm" style={{ color: 'var(--accent)' }}>Déverrouiller</button>
                          )}
                          {u.actif
                            ? <button onClick={() => desactiver(u)} className="btn btn-danger btn-sm">Désactiver</button>
                            : <button onClick={() => reactiver(u)} className="btn btn-ghost btn-sm" style={{ color: '#1e8f5f' }}>Réactiver</button>
                          }
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal création / édition */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(11,44,79,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div className="carte" style={{ width: '100%', maxWidth: 480, boxShadow: 'var(--shadow-md)' }}>
            <div style={{ padding: '15px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: 15.5, fontWeight: 600 }}>{editUser ? 'Modifier l\'utilisateur' : 'Nouvel utilisateur'}</div>
              <button onClick={() => setShowModal(false)} style={{ width: 26, height: 26, border: '1px solid var(--border)', borderRadius: 7, background: 'transparent', cursor: 'pointer', fontSize: 15.5, color: 'var(--text-secondary)' }}>×</button>
            </div>

            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <Field label="Prénom"><input style={inp} value={form.prenom} onChange={e => set('prenom', e.target.value)} /></Field>
                <Field label="Nom"><input style={inp} value={form.nom} onChange={e => set('nom', e.target.value)} /></Field>
              </div>
              <Field label="Nom d'utilisateur"><input style={inp} value={form.username} onChange={e => set('username', e.target.value)} /></Field>
              <Field label="Email (optionnel, pour les notifications)"><input type="email" style={inp} value={form.email} onChange={e => set('email', e.target.value)} /></Field>
              <Field label={editUser ? 'Nouveau mot de passe (laisser vide = inchangé)' : 'Mot de passe provisoire'}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input type="text" style={inp} value={form.mot_de_passe} onChange={e => set('mot_de_passe', e.target.value)} placeholder={editUser ? '••••••••' : ''} />
                  <button type="button" onClick={genererMotDePasse} className="btn btn-ghost" style={{ padding: '0 12px' }}>Générer</button>
                </div>
                {!editUser && (
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                    Communiquez ce mot de passe à la personne, elle devra le changer à sa première connexion.
                  </div>
                )}
              </Field>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <Field label="Service">
                  <input style={inp} value={form.service} onChange={e => set('service', e.target.value)} list="services-list" />
                  <datalist id="services-list">{services.map(s => <option key={s} value={s} />)}</datalist>
                </Field>
                <Field label="Poste / Fonction">
                  <select style={inp} value={form.poste} onChange={e => set('poste', e.target.value)}>
                    <option value="">— Choisir —</option>
                    {/* Si le poste actuel n'est pas (encore) dans la liste officielle,
                        on l'affiche quand même pour ne pas l'effacer silencieusement. */}
                    {form.poste && !postes.includes(form.poste) && <option value={form.poste}>{form.poste}</option>}
                    {postes.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Rôle">
                <select style={inp} value={form.role} onChange={e => set('role', e.target.value)}>
                  {ROLES.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </select>
              </Field>
            </div>

            <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button onClick={() => setShowModal(false)} className="btn btn-ghost">Annuler</button>
              <button onClick={sauvegarder} disabled={saving} className="btn btn-primary">
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 4 }}>{label}</label>
      {children}
    </div>
  )
}
