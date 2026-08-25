"""Insère les listes officielles de services et de postes dans la table
valeurs_predefinies, pour qu'ils apparaissent tout de suite dans les
suggestions (autocomplétion) du formulaire de demande d'achat et dans la
page Paramètres — sans attendre qu'ils soient saisis manuellement une
première fois.

À exécuter UNE FOIS sur le serveur, depuis le dossier biasa/ :

    source venv/bin/activate   # ou l'environnement utilisé
    python seed_valeurs.py

REMPLACE entièrement les anciennes listes 'service' et 'poste' (supprimées
puis réinsérées) — pensé pour le vrai démarrage avec les listes officielles
ci-dessous, pas pour un ajout incrémental au-dessus d'anciennes valeurs
approximatives.
"""
import asyncio
from sqlalchemy import select, delete
from app.db.session import AsyncSessionLocal
from app.models.models import ValeurPredéfinie

SERVICES = [
    "Anesthésie-Bloc opératoire-Salle d'endoscopie",
    "Bilans de santé & Services Interentreprises",
    "Centre de Fertilité",
    "Contrôle de Gestion",
    "Gynécologie-Obstétrique - Maternité",
    "Hospitalisation & Soins à domicile",
    "Imagerie médicale",
    "Laboratoire de Biologie Médicale",
    "Pédiatrie & Néonatologie",
    "Pharmacie",
    "Service des Moyens Généraux",
    "Service Finance & Comptabilité",
    "Service Porte, Consultations et Soins externes",
    "Service Ressources Humaines",
    "Système d'information et Maintenance",
    "Urgences et Soins Intensifs",
]

POSTES = [
    "Agent de facturation",
    "Agent de propreté",
    "Aide-comptable",
    "Aide-soignant",
    "Archiviste",
    "ARM UF Pédiatrie et Néonatologie",
    "Assistante du Directeur des Affaires Médicales et des Soins",
    "Assistante du Responsable Qualité",
    "Assistante RH",
    "Assistant Responsable Médecin UF Anesthésie-Bloc opératoire-Salle d'endoscopie",
    "Assistant Responsable Médecin UF bilan de santé et services inter entreprises",
    "Assistant Responsable Médecin UF centre de Fertilité",
    "Assistant Responsable Médecin UF Laboratoire de Biologie Médicale",
    "Assistant Responsable Médecin UF Pharmacie",
    "Assistant Responsable Médecin UF Radiologie et imagerie médicale",
    "Assistant Responsable Médecin UF Service Porte consultation soins externes",
    "Auxilliaire de Pharmacie",
    "Blanchisseur",
    "Caissière principale",
    "Chargé de communication",
    "Chargé d'hygiène et assainissement",
    "Chargée des admissions",
    "Chauffeur",
    "Chef Cellule Achats",
    "Chef division Facturation",
    "Chef division recouvrement",
    "Cheffe Service des Ressources Humaines",
    "Chef service Facturation et recouvrement",
    "Chef Service Finance et Comptabilité",
    "Comptable",
    "Contrôleur de gestion",
    "Cuisinier",
    "Directeur Administratif et Financier",
    "Directeur des Affaires Médicales et des Soins",
    "Directeur des Opérations",
    "Infirmier Auxilliaire",
    "Infirmier Diplômé d'Etat",
    "Infirmière Auxilliaire",
    "Informaticien",
    "Informaticien spécialisé en maintenance et reseau",
    "Ingénieur des Travaux en Analyses Médicales et Biologiques",
    "Kinésithérapeute",
    "Médecin Chirurgien-Orthopédiste Traumatologue",
    "Médecin généraliste",
    "Médecin généraliste (en formation)",
    "Médecin Gynecologue-Obstétricien",
    "Nutritionniste diététicienne",
    "Pharmacienne",
    "Responsable des hôtesses",
    "Responsable du Magasin",
    "Responsable Médecin UF Bilan de santé et Services Interentreprises",
    "Responsable Médecin UF Pédiatrie et Néonatologie",
    "Responsable Qualité",
    "Sage-femme d'Etat",
    "Secrétaire",
    "Secrétaire-Hôtesse",
    "Secrétaire LMB",
    "Standardiste",
    "Technicien Biomedical",
    "Technicien Polyvalent",
    "Technicien Supérieur d'Anesthésie et Réanimation",
    "Technicien Supérieur en Analyses Médicales et Biologiques",
    "Technicien Supérieur en Radiologie et Imagerie Médicale",
]


async def remplacer(db, categorie: str, valeurs: list[str]) -> int:
    await db.execute(delete(ValeurPredéfinie).where(ValeurPredéfinie.categorie == categorie))
    ajoutes = 0
    vues = set()
    for v in valeurs:
        v = v.strip()
        if not v or v.lower() in vues:
            continue
        vues.add(v.lower())
        db.add(ValeurPredéfinie(categorie=categorie, valeur=v))
        ajoutes += 1
    return ajoutes


async def main():
    async with AsyncSessionLocal() as db:
        a1 = await remplacer(db, 'service', SERVICES)
        a2 = await remplacer(db, 'poste', POSTES)
        await db.commit()
        print(f"Services : {a1} insérés (anciennes valeurs remplacées).")
        print(f"Postes   : {a2} insérés (anciennes valeurs remplacées).")


if __name__ == '__main__':
    asyncio.run(main())
