#!/usr/bin/env node
/**
 * Regenerates i18n/fr.js and i18n/de.js from the current dictionaries + EXTRA pairs.
 * FR = plain strings; DE = { text, source } with source === exact FR text.
 * Usage: node scripts/build-i18n-dicts.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

globalThis.GCI18N_DICTS = {};
require('../i18n/fr.js');
require('../i18n/de.js');
const frIn = { ...globalThis.GCI18N_DICTS.fr };
const deIn = { ...globalThis.GCI18N_DICTS.de };

/** Extra / override pairs: [key, fr, de] — Swiss DE (Sie, ss), glossary terms. */
const EXTRA = [
  // --- contact marker used by drafts.js bodyWithContactLink ---
  ['draft.contact_marker', '⟦CONTACT⟧', '⟦CONTACT⟧'],

  // --- login / gate (index + access) ---
  ['login.eyebrow', 'Canevas de scénarios XR', 'XR-Szenario-Canvas'],
  ['login.title', 'Connexion', 'Anmeldung'],
  ['login.intro', 'Connectez-vous avec votre adresse e-mail.', 'Melden Sie sich mit Ihrer E-Mail-Adresse an.'],
  ['login.email', 'E-mail', 'E-Mail'],
  ['login.password', 'Mot de passe', 'Passwort'],
  ['login.submit', 'Se connecter', 'Anmelden'],
  ['login.create_account', 'Créer un compte', 'Konto erstellen'],
  ['login.forgot', 'Mot de passe oublié', 'Passwort vergessen'],
  ['login.hint_auth', 'Mot de passe vérifié par Supabase Auth (données hébergées à Zurich) et jamais conservé sur cet appareil.', 'Passwort durch Supabase Auth geprüft (Daten in Zürich gehostet) und nie auf diesem Gerät gespeichert.'],
  ['nav.aria', 'Sections du canevas', 'Canvas-Abschnitte'],
  ['nav.users', 'Utilisateurs et accès', 'Benutzer und Zugriffe'],
  ['guide.version_line', 'Version de travail interne', 'Interne Arbeitsversion'],
  ['login.please_wait', 'Veuillez patienter…', 'Bitte warten…'],
  ['login.cloud_missing', 'La connexion à la base de l’équipe n’a pas pu se charger. Actualisez la page.', 'Die Verbindung zur Team-Datenbank konnte nicht geladen werden. Aktualisieren Sie die Seite.'],
  ['login.passwords_mismatch', 'Les deux mots de passe ne correspondent pas.', 'Die beiden Passwörter stimmen nicht überein.'],
  ['login.logout_fail', 'Déconnexion impossible : {error}', 'Abmeldung unmöglich: {error}'],
  ['login.code_sent_if', 'Si un compte existe pour cette adresse, un code vient d’y être envoyé.', 'Falls ein Konto für diese Adresse existiert, wurde soeben ein Code dorthin gesendet.'],
  ['login.code_sent_new', 'Si cette adresse n’a pas encore de compte, un code de confirmation vient d’y être envoyé.', 'Falls diese Adresse noch kein Konto hat, wurde soeben ein Bestätigungscode dorthin gesendet.'],
  ['login.new_code_sent', 'Nouveau code envoyé à {email}', 'Neuer Code gesendet an {email}'],
  ['login.address_unconfirmed', 'Adresse pas encore confirmée : saisissez le code reçu par e-mail ou demandez-en un nouveau.', 'Adresse noch nicht bestätigt: geben Sie den per E-Mail erhaltenen Code ein oder fordern Sie einen neuen an.'],
  ['login.address_confirmed', 'Adresse confirmée', 'Adresse bestätigt'],
  ['login.address_pending', 'Adresse pas encore confirmée', 'Adresse noch nicht bestätigt'],

  // --- nav / presentation (static + app) ---
  ['nav.presentation', 'Présentation de l’outil', 'Vorstellung des Werkzeugs'],
  ['nav.presentation_hint', 'Vocabulaire et fonctionnement du canevas', 'Wortschatz und Funktionsweise des Canvas'],
  ['nav.profile', 'Fiche scénario', 'Szenario-Steckbrief'],
  ['nav.situation', 'Scène et personnages', 'Szene und Figuren'],
  ['nav.blocks', 'Objectifs et actions', 'Lernziele und Aktionen'],
  ['nav.states', 'États cliniques', 'Klinische Zustände'],
  ['nav.delivery', 'Relecture et validation', 'Review und Freigabe'],
  ['nav.requests', 'Mes demandes', 'Meine Anträge'],
  ['nav.sections_aria', 'Sections du canevas', 'Canvas-Abschnitte'],

  // --- access directory / users ---
  ['access.users_heading', 'Utilisateurs', 'Benutzer'],
  ['access.users_hint', 'Indiquez l’e-mail de la personne, choisissez son rôle, puis cochez les scénarios qu’elle voit. Le rôle s’active dès qu’elle a confirmé son adresse (code reçu par e-mail), qu’elle crée son compte avant ou après. Aucun e-mail n’est envoyé automatiquement : prévenez-la de créer son compte avec cette adresse.', 'Geben Sie die E-Mail der Person an, wählen Sie ihre Rolle und markieren Sie die Szenarien, die sie sieht. Die Rolle wird aktiv, sobald sie ihre Adresse bestätigt hat (Code per E-Mail), ob sie das Konto vorher oder nachher erstellt. Es wird keine E-Mail automatisch gesendet: bitten Sie sie, das Konto mit dieser Adresse zu erstellen.'],
  ['access.add_user', '+ Ajouter un utilisateur', '+ Benutzer hinzufügen'],
  ['access.search_ph', 'Nom ou e-mail…', 'Name oder E-Mail…'],
  ['access.all_roles', 'Tous les rôles', 'Alle Rollen'],
  ['access.filter_institution', 'Filtrer par institution', 'Nach Institution filtern'],
  ['access.all_institutions_short', 'Toutes', 'Alle'],
  ['access.sites_legend', 'Sites', 'Standorte'],
  ['access.filter_empty', 'Aucun utilisateur ne correspond à ces filtres.', 'Kein Benutzer entspricht diesen Filtern.'],
  ['access.pending', 'Comptes en attente ({n})', 'Wartende Konten ({n})'],
  ['access.directory', 'Institutions et sites', 'Institutionen und Standorte'],
  ['access.jump_aria', 'Aller à une section', 'Zu einem Abschnitt springen'],
  ['access.roles_summary', 'Que peut faire chaque rôle ?', 'Was darf jede Rolle?'],
  ['access.intro_admin', 'Les accès se gèrent en trois étapes : 1. créez les institutions et leurs sites ; 2. donnez à chaque site un chef de site ; 3. ajoutez les référents (éditeurs ou lecteurs) et choisissez leurs scénarios.', 'Zugriffe werden in drei Schritten verwaltet: 1. Institutionen und ihre Standorte anlegen; 2. jedem Standort eine Standortleitung geben; 3. Referenten (Editoren oder Leser) hinzufügen und ihre Szenarien wählen.'],
  ['access.intro_site', 'Ajoutez les référents de votre site (éditeurs ou lecteurs) et choisissez les scénarios qu’ils voient.', 'Fügen Sie die Referenten Ihres Standorts hinzu (Editoren oder Leser) und wählen Sie die Szenarien, die sie sehen.'],
  ['access.intro_tail', ' Les accès sont enregistrés dans la base de l’équipe (Supabase, Zurich) et appliqués par la base elle-même : sans rôle, un compte n’accède à aucun scénario.', ' Die Zugriffe werden in der Team-Datenbank (Supabase, Zürich) gespeichert und von der Datenbank selbst angewendet: ohne Rolle hat ein Konto Zugriff auf kein Szenario.'],
  ['access.role_admin_desc', 'Tous les sites et scénarios ; gère institutions, sites et accès.', 'Alle Standorte und Szenarien; verwaltet Institutionen, Standorte und Zugriffe.'],
  ['access.role_site_admin_desc', 'Tous les scénarios de son site ; peut donner ou retirer l’accès aux personnes de son site (éditeurs et lecteurs) ; peut supprimer les scénarios de son site.', 'Alle Szenarien des eigenen Standorts; kann Personen des Standorts Zugriff geben oder entziehen (Editoren und Leser); kann Szenarien des Standorts löschen.'],
  ['access.role_editor_desc', 'Modifie les scénarios qui lui sont attribués et ceux qu’il crée sur son site.', 'Bearbeitet zugewiesene Szenarien und solche, die er am Standort erstellt.'],
  ['access.role_reader_desc', 'Consulte les scénarios attribués, sans modifier.', 'Sieht zugewiesene Szenarien ein, ohne zu bearbeiten.'],
  ['access.saving', 'Enregistrement…', 'Speichern…'],
  ['access.site_tbd', 'Site à préciser', 'Standort noch festzulegen'],
  ['access.inactive_cfg', 'Inactif · à configurer', 'Inaktiv · zu konfigurieren'],
  ['access.account_confirmed', 'Compte confirmé', 'Konto bestätigt'],
  ['access.account_pending', 'Compte pas encore créé ou confirmé', 'Konto noch nicht erstellt oder bestätigt'],
  ['access.scenarios_assigned', '{n} scénario(s) attribué(s)', '{n} zugewiesene(s) Szenario(s)'],
  ['access.all_sites_scenarios', 'Tous les sites et scénarios', 'Alle Standorte und Szenarien'],
  ['access.all_site_scenarios', 'Tous les scénarios de son site', 'Alle Szenarien des eigenen Standorts'],
  ['access.admin_site_short', 'Admin de site', 'Standort-Admin'],
  ['access.ref_ped', 'Référent pédagogique', 'Pädagogischer Referent'],
  ['access.ref_clin', 'Référent clinique', 'Klinischer Referent'],
  ['access.ref_both', 'Référent pédagogique et clinique', 'Pädagogischer und klinischer Referent'],
  ['access.ref_label', 'Référence', 'Referenz'],
  ['access.only_site_refs', 'Vous pouvez uniquement gérer les référents éditeurs ou lecteurs de votre site.', 'Sie können nur Editor- oder Leser-Referenten Ihres Standorts verwalten.'],
  ['access.choose_person_site', 'Choisissez le site de cette personne.', 'Wählen Sie den Standort dieser Person.'],
  ['access.valid_email', 'Saisissez une adresse e-mail valide.', 'Geben Sie eine gültige E-Mail-Adresse ein.'],
  ['access.keep_admin', 'Conservez votre accès administrateur actif.', 'Behalten Sie Ihren Administratorzugriff aktiv.'],
  ['access.email_exists', 'Un accès existe déjà pour cet e-mail.', 'Für diese E-Mail existiert bereits ein Zugriff.'],
  ['access.action_forbidden', 'Action non autorisée pour votre rôle.', 'Aktion für Ihre Rolle nicht erlaubt.'],
  ['access.email_locked', 'L’e-mail d’un compte existant ne peut pas être modifié.', 'Die E-Mail eines bestehenden Kontos kann nicht geändert werden.'],
  ['access.delete_confirm', 'Supprimer définitivement l’accès de « {name} » ?', 'Zugriff von « {name} » endgültig löschen?'],
  ['access.cap_read', 'Consulter et exporter les scénarios attribués', 'Zugewiesene Szenarien einsehen und exportieren'],
  ['access.cap_edit', 'Modifier le contenu des scénarios', 'Inhalt der Szenarien bearbeiten'],
  ['access.cap_create', 'Créer et dupliquer des scénarios et variantes', 'Szenarien und Varianten erstellen und duplizieren'],
  ['access.cap_media', 'Ajouter des documents, médias et liens', 'Dokumente, Medien und Links hinzufügen'],
  ['access.cap_users', 'Gérer les utilisateurs et leurs accès', 'Benutzer und ihre Zugriffe verwalten'],
  ['access.cap_all', 'Accéder à tous les sites et scénarios actuels et futurs', 'Auf alle aktuellen und künftigen Standorte und Szenarien zugreifen'],
  ['access.cap_site_refs', 'Gérer les référents de son site : éditeur ou lecteur', 'Referenten des Standorts verwalten: Editor oder Leser'],
  ['access.cap_site_all', 'Accéder à tous les scénarios de son site', 'Auf alle Szenarien des eigenen Standorts zugreifen'],
  ['access.site_admin_only_sites', 'Seul le Super admin gère les sites.', 'Nur der Super-Admin verwaltet Standorte.'],
  ['access.site_admin_only_inst', 'Seul le Super admin gère les institutions.', 'Nur der Super-Admin verwaltet Institutionen.'],
  ['access.choose_site_user', 'Choisissez un utilisateur de site, pas un Super admin.', 'Wählen Sie einen Standort-Benutzer, keinen Super-Admin.'],
  ['access.chief_other_site', 'Ce chef est déjà rattaché à un autre site. Configurez son attribution dans Utilisateurs.', 'Diese Leitung ist bereits einem anderen Standort zugeordnet. Konfigurieren Sie die Zuweisung unter Benutzer.'],
  ['access.invalid_catalog', 'Catalogue des institutions et sites invalide.', 'Ungültiger Katalog der Institutionen und Standorte.'],
  ['access.invalid_config', 'Configuration des accès invalide.', 'Ungültige Zugriffskonfiguration.'],
  ['access.invalid_profile', 'Profil d’accès invalide.', 'Ungültiges Zugriffsprofil.'],
  ['access.invalid_delegation', 'Délégation de validation invalide.', 'Ungültige Freigabe-Delegation.'],
  ['access.invalid_site', 'Site invalide.', 'Ungültiger Standort.'],
  ['access.site_admin_one_site', 'Un administrateur de site doit être rattaché à un seul site.', 'Ein Standort-Admin muss genau einem Standort zugeordnet sein.'],
  ['access.distinct_email', 'Chaque accès doit avoir un e-mail distinct.', 'Jeder Zugriff braucht eine eigene E-Mail.'],
  ['access.distinct_email_active', 'Chaque accès actif doit avoir un e-mail distinct.', 'Jeder aktive Zugriff braucht eine eigene E-Mail.'],
  ['access.keep_one_admin', 'Conservez au moins un accès administrateur actif.', 'Behalten Sie mindestens einen aktiven Administratorzugriff.'],
  ['access.invalid_institution', 'Institution invalide ou déjà existante.', 'Ungültige oder bereits vorhandene Institution.'],
  ['access.site_all_included', 'Tous les scénarios de ce site sont inclus. Gestion des référents éditeurs ou lecteurs de ce site uniquement.', 'Alle Szenarien dieses Standorts sind eingeschlossen. Verwaltung nur der Editor-/Leser-Referenten dieses Standorts.'],
  ['access.admin_all_included', 'Tous les sites et scénarios sont inclus, y compris les futurs.', 'Alle Standorte und Szenarien sind eingeschlossen, auch künftige.'],
  ['access.check_scenarios', 'Cochez les scénarios et variantes de ce site accessibles à cette personne.', 'Markieren Sie die Szenarien und Varianten dieses Standorts, die diese Person sehen darf.'],
  ['access.no_sites_hint', 'Aucun site : créez-en un avec « + Créer un site ».', 'Kein Standort: legen Sie einen mit « + Standort erstellen » an.'],
  ['access.no_sites_inst', 'Aucun site pour cette institution.', 'Kein Standort für diese Institution.'],
  ['access.create_site', '+ Créer un site', '+ Standort erstellen'],
  ['access.create_institution', '+ Créer une institution', '+ Institution erstellen'],
  ['access.role_assigned', 'Rôle attribué', 'Zugewiesene Rolle'],
  ['access.ref_function', 'Fonction de référence', 'Referenzfunktion'],
  ['access.approve_requests', 'Autoriser la validation des demandes de ce site', 'Freigabe der Anträge dieses Standorts erlauben'],
  ['access.preview_prefix', 'Aperçu : ', 'Vorschau: '],
  ['access.preview_suffix', ' · aucune modification n’est enregistrée', ' · es wird keine Änderung gespeichert'],

  // --- cloud user messages ---
  ['cloud.auth_required', 'Connexion à la base de l’équipe requise.', 'Anmeldung an der Team-Datenbank erforderlich.'],
  ['cloud.network', 'Connexion au serveur impossible : vérifiez le réseau.', 'Serververbindung unmöglich: prüfen Sie das Netzwerk.'],
  ['cloud.error_prefix', 'Erreur {status}', 'Fehler {status}'],
  ['cloud.pw_min', 'Le mot de passe doit contenir au moins 10 caractères.', 'Das Passwort muss mindestens 10 Zeichen haben.'],
  ['cloud.pw_max', 'Le mot de passe ne peut pas dépasser 72 caractères.', 'Das Passwort darf höchstens 72 Zeichen haben.'],
  ['cloud.delete_scenario_denied', 'Suppression refusée : seuls le Super admin et l’administrateur du site du scénario peuvent le supprimer.', 'Löschen verweigert: nur Super-Admin und Standort-Admin des Szenarios dürfen es löschen.'],
  ['cloud.delete_access_denied', 'Suppression refusée : votre rôle ne permet pas de supprimer cet accès.', 'Löschen verweigert: Ihre Rolle erlaubt nicht, diesen Zugriff zu löschen.'],

  // --- nda ---
  ['nda.accepted_on', 'Confidentialité acceptée sur cet appareil le {when}', 'Vertraulichkeit auf diesem Gerät akzeptiert am {when}'],
  ['nda.title', 'Engagement de confidentialité', 'Vertraulichkeitsverpflichtung'],
  ['nda.accept', 'J’accepte', 'Ich akzeptiere'],
  ['nda.decline', 'Refuser', 'Ablehnen'],
  ['nda.required_toast', 'L’acceptation de la confidentialité est nécessaire pour ouvrir le canevas.', 'Die Annahme der Vertraulichkeit ist nötig, um den Canvas zu öffnen.'],

  // --- fiches ---
  ['fiches.close', 'Fermer les fiches', 'Steckbriefe schliessen'],
  ['fiches.import', 'Importer des fiches', 'Steckbriefe importieren'],
  ['fiches.blank', 'Créer sans fiche', 'Ohne Steckbrief erstellen'],
  ['fiches.use', 'Utiliser cette fiche', 'Diesen Steckbrief verwenden'],
  ['fiches.choose', 'Choisir une fiche · {kind}', 'Steckbrief wählen · {kind}'],
  ['fiches.convert', 'Convertir en fiche · {kind}', 'In Steckbrief umwandeln · {kind}'],
  ['fiches.kind_all', 'Tous les types', 'Alle Typen'],
  ['fiches.kind_label', 'Type de fiche', 'Steckbrief-Typ'],
  ['fiches.model_common', 'Modèle commun Génie Culturel', 'Gemeinsames Modell Génie Culturel'],
  ['fiches.name_required', 'Donnez un nom à la fiche.', 'Geben Sie dem Steckbrief einen Namen.'],
  ['fiches.saved', 'Fiche enregistrée. Elle sera proposée lors de la création d’un contenu du même type.', 'Steckbrief gespeichert. Er wird beim Erstellen eines Inhalts desselben Typs angeboten.'],
  ['fiches.added_copy', 'Fiche ajoutée en copie indépendante. Adaptez-la et précisez son déclenchement.', 'Steckbrief als unabhängige Kopie hinzugefügt. Passen Sie ihn an und legen Sie den Auslöser fest.'],
  ['fiches.imported', '{n} fiche(s) importée(s) en nouvelles copies.', '{n} Steckbrief(e) als neue Kopien importiert.'],
  ['fiches.export_unknown', 'Export de fiches non reconnu.', 'Steckbrief-Export nicht erkannt.'],
  ['fiches.import_denied', 'Import non autorisé.', 'Import nicht erlaubt.'],
  ['fiches.lib_unavailable', 'La bibliothèque de fiches n’est pas disponible.', 'Die Steckbrief-Bibliothek ist nicht verfügbar.'],
  ['fiches.create_denied', 'La création de fiches est réservée au Super admin et au chef du site concerné.', 'Das Erstellen von Steckbriefen ist Super-Admin und der Leitung des betroffenen Standorts vorbehalten.'],
  ['fiches.not_included', 'Les fiches réutilisables ne sont pas incluses dans cette version du site.', 'Wiederverwendbare Steckbriefe sind in dieser Standortversion nicht enthalten.'],
  ['fiches.other_site', 'Vous ne gérez pas les fiches d’un autre site.', 'Sie verwalten keine Steckbriefe eines anderen Standorts.'],
  ['fiches.invalid', 'Fiche invalide.', 'Ungültiger Steckbrief.'],
  ['fiches.file_bad', 'Fichier absent ou trop volumineux.', 'Datei fehlt oder ist zu gross.'],
  ['fiches.disabled', 'Désactivée', 'Deaktiviert'],
  ['fiches.reactivate', 'Réactiver', 'Reaktivieren'],
  ['fiches.gesture', 'Ce que l’apprenant doit faire', 'Was die lernende Person tun soll'],
  ['fiches.choices', 'Choix proposés', 'Vorgeschlagene Wahlmöglichkeiten'],
  ['fiches.criteria', 'Critères de réussite', 'Erfolgskriterien'],
  ['fiches.expected', 'Résultat attendu', 'Erwartetes Ergebnis'],
  ['fiches.feedback', 'Retour pédagogique', 'Pädagogisches Feedback'],
  ['fiches.info_text', 'Texte d’information', 'Informationstext'],
  ['fiches.speech', 'Paroles exactes', 'Genaue Worte'],
  ['fiches.protocol', 'Protocole ou référence', 'Protokoll oder Referenz'],
  ['fiches.delivery', 'Réalisation', 'Durchführung'],
  ['fiches.physical', 'Manipulations physiques', 'Physische Handgriffe'],
  ['fiches.signs', 'Signes observables', 'Beobachtbare Zeichen'],
  ['fiches.trigger_adapt', 'Déclenchement à adapter', 'Auslöser anzupassen'],
  ['fiches.delay_adapt', 'Délai à adapter', 'Frist anzupassen'],
  ['fiches.reaction_adapt', 'Réaction à adapter', 'Reaktion anzupassen'],
  ['fiches.tbd', 'À préciser', 'Noch festzulegen'],

  // --- workflow ---
  ['workflow.sites', 'Sites', 'Standorte'],
  ['workflow.all_sites', 'Tous les sites', 'Alle Standorte'],
  ['workflow.complete', 'Compléter le scénario', 'Szenario vervollständigen'],
  ['workflow.before_deposit', 'À compléter avant dépôt', 'Vor der Einreichung zu ergänzen'],
  ['workflow.validated_ref', 'Validé par le référent', 'Vom Referenten freigegeben'],
  ['workflow.validate', 'Valider la demande', 'Antrag freigeben'],
  ['workflow.refuse', 'Refuser la demande', 'Antrag ablehnen'],
  ['workflow.cancel', 'Annuler la demande', 'Antrag stornieren'],
  ['workflow.close', 'Fermer la demande', 'Antrag schliessen'],
  ['workflow.ask_complements', 'Demander des compléments', 'Ergänzungen anfordern'],
  ['workflow.complements_done', 'Compléments apportés', 'Ergänzungen geliefert'],
  ['workflow.i_added', 'J’ai apporté les précisions', 'Ich habe die Angaben ergänzt'],
  ['workflow.start_prod', 'Démarrer la réalisation', 'Umsetzung starten'],
  ['workflow.mark_delivered', 'Marquer comme livrée', 'Als geliefert markieren'],
  ['workflow.propose_scope', 'Proposer le périmètre et l’estimation', 'Umfang und Schätzung vorschlagen'],
  ['workflow.confirm_deal', 'Confirmer l’accord dans le mockup', 'Vereinbarung im Mockup bestätigen'],
  ['workflow.ask_xr', 'Demander l’intégration XR', 'XR-Integration beantragen'],
  ['workflow.ask_conversion', 'Demander la conversion {modality}', 'Konvertierung {modality} beantragen'],
  ['workflow.integration_xr', 'Intégration XR', 'XR-Integration'],
  ['workflow.conversion', 'Conversion {modality}', 'Konvertierung {modality}'],
  ['workflow.saved_local', 'Demande enregistrée sur cet appareil. Notifications non envoyées.', 'Antrag auf diesem Gerät gespeichert. Benachrichtigungen nicht gesendet.'],
  ['workflow.saved', 'Demande enregistrée', 'Antrag gespeichert'],
  ['workflow.cancelled', 'Demande annulée', 'Antrag storniert'],
  ['workflow.refused', 'Demande refusée', 'Antrag abgelehnt'],
  ['workflow.validated_ok', 'Demande validée', 'Antrag freigegeben'],
  ['workflow.copy_ok', 'Copie de travail créée', 'Arbeitskopie erstellt'],
  ['workflow.copy_ok_hint', 'Copie de travail créée. Les adaptations de production restent à réaliser.', 'Arbeitskopie erstellt. Produktionsanpassungen stehen noch aus.'],
  ['workflow.prod_start', 'Début de réalisation', 'Beginn der Umsetzung'],
  ['workflow.scope_proposed', 'Périmètre et estimation proposés', 'Umfang und Schätzung vorgeschlagen'],
  ['workflow.deal_ok', 'Accord sur la proposition', 'Vereinbarung zur Offerte'],
  ['workflow.notifs', 'Notifications : {detail}', 'Benachrichtigungen: {detail}'],
  ['workflow.notifs_off', 'Non envoyées — service email à connecter', 'Nicht gesendet — E-Mail-Dienst anzuschliessen'],
  ['workflow.save_first', 'Enregistrez le scénario avant de préparer une demande.', 'Speichern Sie das Szenario, bevor Sie einen Antrag vorbereiten.'],
  ['workflow.readonly', 'Cet accès est en lecture seule.', 'Dieser Zugriff ist schreibgeschützt.'],
  ['workflow.changed', 'Cette demande a changé. Rechargez son suivi.', 'Dieser Antrag hat sich geändert. Laden Sie die Verfolgung neu.'],
  ['workflow.not_found', 'Demande introuvable.', 'Antrag nicht gefunden.'],
  ['workflow.not_accessible', 'Demande non accessible.', 'Antrag nicht zugänglich.'],
  ['workflow.action_denied', 'Action non autorisée.', 'Aktion nicht erlaubt.'],
  ['workflow.action_unknown', 'Action inconnue.', 'Unbekannte Aktion.'],
  ['workflow.validate_denied', 'Validation non autorisée.', 'Freigabe nicht erlaubt.'],
  ['workflow.refuse_denied', 'Refus non autorisé.', 'Ablehnung nicht erlaubt.'],
  ['workflow.cancel_denied', 'Annulation non autorisée.', 'Stornierung nicht erlaubt.'],
  ['workflow.deal_denied', 'Accord non autorisé.', 'Vereinbarung nicht erlaubt.'],
  ['workflow.quote_denied', 'Chiffrage non autorisé.', 'Kalkulation nicht erlaubt.'],
  ['workflow.copy_denied', 'Copie de travail non autorisée.', 'Arbeitskopie nicht erlaubt.'],
  ['workflow.copy_exists', 'Copie déjà créée.', 'Kopie bereits erstellt.'],
  ['workflow.copy_missing', 'Copie non créée.', 'Kopie nicht erstellt.'],
  ['workflow.deliver_denied', 'Livraison non autorisée.', 'Lieferung nicht erlaubt.'],
  ['workflow.deal_required', 'L’accord sur le périmètre et l’estimation est requis.', 'Die Vereinbarung zu Umfang und Schätzung ist erforderlich.'],
  ['workflow.conversion_solo_lock', 'La conversion VR / Mixte n’est pas disponible pour la version solo LTT.', 'Die Konvertierung VR / Hybrid ist für die Solo-Version LTT nicht verfügbar.'],
  ['workflow.choose_other_modality', 'Choisir une modalité cible différente.', 'Andere Zielmodalität wählen.'],
  ['workflow.need_physical', 'Renseigner au moins un matériel physique de la simulation.', 'Mindestens ein physisches Material der Simulation angeben.'],
  ['workflow.need_validations', 'Renseigner les validations clinique et pédagogique dans Relecture et validation.', 'Klinische und pädagogische Freigaben unter Review und Freigabe eintragen.'],
  ['workflow.need_physical_action', 'Sélectionner au moins une action ou un objet à utiliser en physique.', 'Mindestens eine Aktion oder ein Objekt für physische Nutzung wählen.'],
  ['workflow.need_mixed_physical', 'Préciser le matériel physique prévu pour la version Mixte.', 'Das für die Hybrid-Version vorgesehene physische Material angeben.'],
  ['workflow.name_material', 'Nommer précisément le matériel : {name}', 'Material genau benennen: {name}'],
  ['workflow.add_action_material', 'Ajouter le matériel physique de l’action « {title} »', 'Physisches Material der Aktion « {title} » hinzufügen'],
  ['workflow.manip_tbd', 'Manipulation à préciser', 'Handgriff noch festzulegen'],
  ['workflow.no_physical', 'Aucun matériel physique renseigné.', 'Kein physisches Material angegeben.'],
  ['workflow.awaiting_deal_p', 'En attente d’accord.', 'Wartet auf Vereinbarung.'],
  ['workflow.copy_prepared', 'Copie de travail préparée : {title}', 'Arbeitskopie vorbereitet: {title}'],
  ['workflow.gc_capture', 'Captage et intégration des objets physiques par Génie Culturel', 'Erfassung und Integration physischer Objekte durch Génie Culturel'],
  ['workflow.gc_digitize', 'Éléments à numériser par Génie Culturel', 'Elemente zur Digitalisierung durch Génie Culturel'],
  ['workflow.notes_gc', 'Précisions pour Génie Culturel', 'Angaben für Génie Culturel'],
  ['workflow.extra_physical', 'Matériel physique supplémentaire prévu (un élément par ligne)', 'Zusätzliches physisches Material vorgesehen (ein Element pro Zeile)'],
  ['workflow.validated_checkbox', 'La version jointe a été validée en interne', 'Die beigefügte Version wurde intern freigegeben'],
  ['workflow.status_cancelled', 'Annulée', 'Storniert'],
  ['workflow.internal_first', 'Votre validation interne précède l’examen par Génie Culturel. Le périmètre et les éventuels coûts de setup/intégration seront évalués avant réalisation.', 'Ihre interne Freigabe geht der Prüfung durch Génie Culturel voraus. Umfang und allfällige Setup-/Integrationskosten werden vor der Umsetzung bewertet.'],

  // --- features ---
  ['features.tbd', 'À préciser', 'Noch festzulegen'],
  ['features.attitude', 'Attitude à choisir', 'Haltung zu wählen'],
  ['features.verbal', 'Réponse verbale à choisir', 'Mündliche Antwort zu wählen'],
  ['features.simia', 'Configuration SimIA', 'SimIA-Konfiguration'],
  ['features.professor', 'Intervention du professeur', 'Eingriff der Lehrperson'],
  ['features.validated_refs', 'Validé par les référents', 'Von den Referenten freigegeben'],
  ['features.this_version', 'Cette version prévoit {detail}', 'Diese Version sieht {detail} vor'],
  ['features.solo_avatar', 'La version solo LTT prévoit uniquement l’avatar de la patiente.', 'Die Solo-Version LTT sieht nur den Avatar der Patientin vor.'],
  ['features.mixed_physical_lock', 'Le matériel physique manipulé en Mixte n’est pas disponible pour ce site.', 'In Hybrid manipuliertes physisches Material ist für diesen Standort nicht verfügbar.'],
  ['features.must_be_virtual', 'Les actions et le matériel de cette version doivent être virtuels.', 'Aktionen und Material dieser Version müssen virtuell sein.'],
  ['features.ltt_solo', 'LTT · Solo VR · avril 2027', 'LTT · Solo VR · April 2027'],
  ['features.need_choices', ' : complétez chaque choix, son évaluation, ses critères et sa réaction.', ' : vervollständigen Sie jede Wahl, ihre Bewertung, Kriterien und Reaktion.'],
  ['features.need_interaction', ' : précisez le type d’interaction.', ' : geben Sie den Interaktionstyp an.'],
  ['features.need_situation', ' : renseignez la situation ou la bulle présentée.', ' : geben Sie die Situation oder die angezeigte Blase an.'],
  ['features.need_validate_choices', ' : validez les propositions de choix avec les référents.', ' : lassen Sie die Wahlvorschläge von den Referenten freigeben.'],

  // --- history diff labels ---
  ['history.version_no', 'Version n° {n}', 'Version Nr. {n}'],
  ['history.diff_added', 'ajouté', 'hinzugefügt'],
  ['history.diff_removed', 'retiré', 'entfernt'],
  ['history.diff_changed', 'modifié', 'geändert'],
  ['history.diff_none', 'Aucune différence.', 'Keine Unterschiede.'],
  ['history.diff_one', '1 différence', '1 Unterschied'],
  ['history.diff_many', '{n} différences', '{n} Unterschiede'],
  ['history.published_aria', 'Versions publiées', 'Veröffentlichte Versionen'],
  ['history.none_published', 'Aucune version publiée pour ce scénario.', 'Keine veröffentlichte Version für dieses Szenario.'],
  ['history.label.blocks_chrono', 'Blocs dans l’ordre chronologique', 'Blöcke in chronologischer Reihenfolge'],
  ['history.label.all_blocks', 'Tous les blocs actifs requis', 'Alle aktiven Blöcke erforderlich'],
  ['history.label.all_actions', 'Toutes les actions actives requises', 'Alle aktiven Aktionen erforderlich'],
  ['history.label.competencies', 'Compétences', 'Kompetenzen'],
  ['history.label.initial_behavior', 'Comportement initial', 'Anfangverhalten'],
  ['history.label.criteria', 'Critères', 'Kriterien'],
  ['history.label.trigger', 'Déclencheur', 'Auslöser'],
  ['history.label.delay', 'Délai', 'Frist'],
  ['history.label.between', 'Dialogues entre blocs', 'Dialoge zwischen Blöcken'],
  ['history.label.fr', 'Fréquence respiratoire', 'Atemfrequenz'],
  ['history.label.gesture', 'Geste attendu', 'Erwartete Geste'],
  ['history.label.scenario_id', 'ID scénario', 'Szenario-ID'],
  ['history.label.caption', 'Légende', 'Legende'],
  ['history.label.material', 'Matériel', 'Material'],
  ['history.label.media', 'Médias', 'Medien'],
  ['history.label.modality', 'Modalité', 'Modalität'],
  ['history.label.trigger_mode', 'Mode de déclenchement', 'Auslösemodus'],
  ['history.label.level', 'Niveau visé', 'Angestrebtes Niveau'],
  ['history.label.variant_no', 'Numéro de variante', 'Variantennummer'],
  ['history.label.objectives_linked', 'Objectifs associés', 'Verknüpfte Lernziele'],
  ['history.label.objectives', 'Objectifs pédagogiques', 'Pädagogische Lernziele'],
  ['history.label.prev_order', 'ordre précédent', 'vorherige Reihenfolge'],
  ['history.label.parallel', 'Parallèle', 'Parallel'],
  ['history.label.start_pos', 'Position de départ', 'Startposition'],
  ['history.label.first_name', 'Prénom', 'Vorname'],
  ['history.label.prereq', 'Prérequis', 'Voraussetzungen'],
  ['history.label.audience', 'Public visé', 'Zielpublikum'],
  ['history.label.reaction', 'Réaction', 'Reaktion'],
  ['history.label.refs', 'Références', 'Referenzen'],
  ['history.label.clinical_contacts', 'Référents cliniques', 'Klinische Referenten'],
  ['history.label.ped_contacts', 'Référents pédagogiques', 'Pädagogische Referenten'],
  ['history.label.repeat', 'Répétition', 'Wiederholung'],
  ['history.label.summary', 'Résumé', 'Zusammenfassung'],
  ['history.label.feedback', 'Retour à l’apprenant', 'Rückmeldung an die lernende Person'],
  ['history.label.care_service', 'Service de soins', 'Pflegedienst'],
  ['history.label.site_id', 'Site (identifiant)', 'Standort (Kennung)'],
  ['history.label.initial_sit', 'Situation initiale', 'Ausgangssituation'],
  ['history.label.temp', 'Température', 'Temperatur'],
  ['history.label.clinical_val', 'Validation clinique', 'Klinische Freigabe'],
  ['history.label.ped_val', 'Validation pédagogique', 'Pädagogische Freigabe'],
  ['history.unavailable', 'Historique indisponible : {error}', 'Versionsverlauf nicht verfügbar: {error}'],
  ['history.version_unavailable', 'Version indisponible : {error}', 'Version nicht verfügbar: {error}'],

  // --- app common UI chrome ---
  ['app.toast.team_update_fail', 'La base de l’équipe n’a pas pu être mise à jour ({error}). La saisie reste sur cet appareil et sera renvoyée au prochain enregistrement.', 'Die Team-Datenbank konnte nicht aktualisiert werden ({error}). Die Eingabe bleibt auf diesem Gerät und wird beim nächsten Speichern erneut gesendet.'],
  ['app.toast.local_save_fail', 'La sauvegarde locale n’a pas abouti. Exportez votre dossier pour conserver la saisie.', 'Die lokale Speicherung ist fehlgeschlagen. Exportieren Sie Ihr Dossier, um die Eingabe zu behalten.'],
  ['app.toast.unsaved_export', 'Non enregistré · exportez le dossier', 'Nicht gespeichert · Dossier exportieren'],
  ['app.toast.draft_kept', 'Votre brouillon est conservé sur cet appareil.', 'Ihr Entwurf bleibt auf diesem Gerät.'],
  ['app.toast.draft_kept_later', 'Votre brouillon est conservé sur cet appareil. Vous pourrez le publier plus tard.', 'Ihr Entwurf bleibt auf diesem Gerät. Sie können ihn später veröffentlichen.'],
  ['app.toast.unpublished', 'Vous avez des modifications non publiées.', 'Sie haben nicht veröffentlichte Änderungen.'],
  ['app.toast.viewing_published', 'Vous consultez la version publiée.', 'Sie sehen die veröffentlichte Version.'],
  ['app.toast.variant_created', 'Variante créée : {title}', 'Variante erstellt: {title}'],
  ['app.toast.conflict_copies', '{n} scénario(s) modifié(s) à la fois sur cet appareil et par l’équipe : votre version est conservée en copie.', '{n} Szenario(s) gleichzeitig auf diesem Gerät und im Team geändert: Ihre Version bleibt als Kopie.'],
  ['app.confirm.delete_scenario', 'Supprimer « {title} » ?\n\nLe scénario et tous ses fichiers (photos, vidéos, documents) seront effacés de la base de l’équipe et de cet appareil.', '« {title} » löschen?\n\nDas Szenario und alle Dateien (Fotos, Videos, Dokumente) werden aus der Team-Datenbank und von diesem Gerät gelöscht.'],
  ['app.confirm.ok_force_wait', 'OK = Modifier quand même · Annuler = Attendre', 'OK = Trotzdem bearbeiten · Abbrechen = Warten'],
  ['app.label.choose_site', 'Choisir un site', 'Standort wählen'],
  ['app.label.no_scenario_filter', 'Aucun scénario pour ce filtre', 'Kein Szenario für diesen Filter'],
  ['app.label.clinical_contacts', 'Référents cliniques', 'Klinische Referenten'],
  ['app.label.ped_contacts', 'Référents pédagogiques', 'Pädagogische Referenten'],
  ['app.label.patient_card', 'Vignette patient', 'Patienten-Steckbrief'],
  ['app.label.voice_lang', 'Voix et langue', 'Stimme und Sprache'],
  ['app.label.see_download', 'Voir / télécharger', 'Ansehen / herunterladen'],
  ['app.label.youtube', 'Vidéo YouTube', 'YouTube-Video'],
  ['app.label.audio_optional', 'Audio facultatif', 'Optionaler Ton'],
  ['app.button.add_state', '+ Ajouter un état clinique', '+ Klinischen Zustand hinzufügen'],
  ['app.button.add_material', '+ Ajouter un autre matériel', '+ Weiteres Material hinzufügen'],
  ['app.button.ask_conversion', 'Demander une conversion VR / Mixte', 'Konvertierung VR / Hybrid beantragen'],
  ['app.button.summarize', 'Résumer le scénario', 'Szenario zusammenfassen'],
  ['app.button.open_blocks', 'Ouvrir les blocs et actions', 'Blöcke und Aktionen öffnen'],
  ['app.button.open_chars', 'Ouvrir les personnages', 'Figuren öffnen'],
  ['app.button.open_states', 'Ouvrir les états cliniques', 'Klinische Zustände öffnen'],
  ['app.hint.profile', 'Identifiez votre scénario, ses objectifs pédagogiques et les personnes référentes.', 'Identifizieren Sie Ihr Szenario, seine pädagogischen Lernziele und die Referenten.'],
  ['app.hint.presentation', 'Les termes et les fonctions du canevas.', 'Begriffe und Funktionen des Canvas.'],
  ['app.heading.menu', 'Les rubriques du menu', 'Die Menübereiche'],
  ['app.heading.commands', 'Les commandes utiles', 'Nützliche Befehle'],
  ['app.heading.summary_diff', 'Résumé et différences', 'Zusammenfassung und Unterschiede'],
  ['app.heading.summary_diff_p', 'Obtenez une vue courte du contenu actif et des changements par rapport au scénario de référence.', 'Erhalten Sie eine kurze Übersicht des aktiven Inhalts und der Änderungen gegenüber dem Referenzszenario.'],
  ['app.material.linked_from_profile', 'Associé depuis la Fiche scénario. Modifiez sa description dans cette fiche.', 'Aus dem Szenario-Steckbrief verknüpft. Bearbeiten Sie die Beschreibung in diesem Steckbrief.'],
  ['app.material.associate_hint', 'Associez le matériel physique défini dans la Fiche scénario.', 'Verknüpfen Sie das im Szenario-Steckbrief definierte physische Material.'],
  ['app.material.name_tbd', 'Matériel à nommer', 'Material zu benennen'],
  ['app.objectives.add_hint', 'Ajoutez vos objectifs dans la Fiche scénario.', 'Fügen Sie Ihre Lernziele im Szenario-Steckbrief hinzu.'],
  ['app.competencies.pin_hint', 'Ajoutez vos compétences dans la Fiche scénario ou consultez celles déjà épinglées.', 'Fügen Sie Kompetenzen im Szenario-Steckbrief hinzu oder sehen Sie bereits angeheftete ein.'],
  ['app.competencies.heading', 'Compétences travaillées dans ce bloc', 'In diesem Block bearbeitete Kompetenzen'],
  ['app.competencies.pin', 'Épingler une compétence', 'Kompetenz anheften'],
  ['app.objectives.bank', 'Vignettes des objectifs · association facultative', 'Lernziel-Kacheln · optionale Verknüpfung'],
  ['app.objectives.bank_hint', 'Glissez un objectif sur un bloc ou utilisez « Associer un objectif » dans le bloc. Un objectif peut contribuer à plusieurs blocs. Cette aide ne conditionne pas la validation du scénario.', 'Ziehen Sie ein Lernziel auf einen Block oder nutzen Sie « Lernziel verknüpfen » im Block. Ein Lernziel kann zu mehreren Blöcken beitragen. Diese Hilfe ist keine Voraussetzung für die Freigabe des Szenarios.'],
  ['app.delivery.physical_hint', 'Physique : matériel réel manipulé. Hybride : une partie physique et une partie virtuelle.', 'Physisch: reales manipuliertes Material. Hybrid: teils physisch, teils virtuell.'],
  ['app.delivery.how', 'Comment cette action se réalise-t-elle ?', 'Wie wird diese Aktion durchgeführt?'],
  ['app.delivery.physical_work', 'Ce qui se fait avec le matériel physique', 'Was mit dem physischen Material getan wird'],
  ['app.delivery.materials_used', 'Matériel utilisé pour cette action', 'Für diese Aktion verwendetes Material'],
  ['app.delivery.presence', 'Présence du matériel', 'Vorhandensein des Materials'],
  ['app.delivery.realization', 'Réalisation et matériel', 'Durchführung und Material'],
  ['app.delivery.remove_material', 'Retirer ce matériel', 'Dieses Material entfernen'],
  ['app.variant.how_title', 'Comment faire varier ce scénario ?', 'Wie lässt sich dieses Szenario variieren?'],
  ['app.status.todo', 'À compléter', 'Zu ergänzen'],
  ['app.modality.tbd', 'À préciser', 'Noch festzulegen'],
  ['app.modality.virtual', 'Virtuel', 'Virtuell'],
  ['app.modality.physical', 'Physique', 'Physisch'],
  ['app.modality.hybrid', 'Hybride', 'Hybrid'],
  ['app.modality.phys_virt', 'Physique et virtuel', 'Physisch und virtuell'],
  ['app.vr_only_site', 'VR uniquement pour ce site ; Mixte n’est pas inclus.', 'Nur VR für diesen Standort; Hybrid ist nicht enthalten.'],
  ['app.none_other_objective', 'Aucun autre objectif à associer.', 'Kein weiteres Lernziel zu verknüpfen.'],
  ['app.old_choice_notes', 'Anciennes notes de choix conservées', 'Alte Wahlnotizen behalten'],
  ['app.list_material_tbd', 'Liste du matériel à préciser pour cette action.', 'Materialliste für diese Aktion noch festzulegen.'],
  ['app.behavior_linked', 'Ce personnage est associé à des changements de comportement dans les blocs.', 'Diese Figur ist mit Verhaltensänderungen in den Blöcken verknüpft.'],
  ['app.fiche_linkable', 'Cette fiche peut être associée dans vos blocs.', 'Dieser Steckbrief kann in Ihren Blöcken verknüpft werden.'],
  ['app.suggest_ltt_objectives', 'Proposer une répartition LTT à corriger', 'LTT-Aufteilung zum Korrigieren vorschlagen'],
  ['app.suggest_characters', 'Préparer les personnages du scénario fourni', 'Figuren des bereitgestellten Szenarios vorbereiten'],
  ['app.variants_extra', 'Variantes et scénarios supplémentaires', 'Varianten und zusätzliche Szenarien'],
  ['app.check_brief', 'Vérifier les consignes et prérequis', 'Anweisungen und Voraussetzungen prüfen'],
  ['app.media_see', 'Voir {name}', '{name} ansehen'],
  ['app.media_fallback', 'le média', 'das Medium'],
  ['app.mockup_title', 'Voir le mockup — Bloc : {block} — Action : {action}', 'Mockup ansehen — Block: {block} — Aktion: {action}'],
  ['app.my_version_of', ' · ma version du {when}', ' · meine Version vom {when}'],
  ['app.variant_fallback', 'Variante', 'Variante'],
  ['app.scenario_fallback', 'Scénario', 'Szenario'],
  ['app.conflict_remote', '« {title} » a été modifié par une autre personne : la version de l’équipe est affichée. Votre version est conservée sous « {copy} ».', '« {title} » wurde von einer anderen Person geändert: die Teamversion wird angezeigt. Ihre Version bleibt unter « {copy} ».'],
  ['app.cannot_delete_ref', '« {title} » est un scénario de référence fourni avec l’application : il ne peut pas être supprimé. Seuls les scénarios créés, copiés ou importés par votre équipe peuvent l’être.', '« {title} » ist ein mit der Anwendung geliefertes Referenzszenario: es kann nicht gelöscht werden. Nur von Ihrem Team erstellte, kopierte oder importierte Szenarien können gelöscht werden.'],
  ['app.undo_delete', '» ? Vous pourrez revenir en arrière avec Annuler.', '»? Sie können mit Rückgängig zurückkehren.'],
  ['app.ref_consult', 'Vous consultez le scénario de référence. Les différences seront proposées lorsque vous ouvrirez une variante.', 'Sie sehen das Referenzszenario. Unterschiede werden angeboten, wenn Sie eine Variante öffnen.'],
  ['app.time_sync_note', 'Heure à harmoniser : 08 h 15 dans DOC_02/03 ; 10 h 00 dans DOC_04.', 'Uhrzeit abzustimmen: 08:15 in DOC_02/03; 10:00 in DOC_04.'],
  ['app.values_pending', 'Valeurs et signes de travail · validation clinique en attente.', 'Arbeitswerte und Zeichen · klinische Freigabe ausstehend.'],
  ['app.next_ref', '· prochaine référence :', '· nächste Referenz:'],
  ['app.work_setting', '· réglage de travail à confirmer :', '· Arbeitseinstellung zu bestätigen:'],
  ['app.phase_later', '— phase ultérieure', '— spätere Phase'],
  ['app.at_creation', '(attribuée à la création)', '(bei Erstellung zugewiesen)'],
  ['app.with_draft', '(avec vos modifications non publiées)', '(mit Ihren nicht veröffentlichten Änderungen)'],
  ['app.action_dot', '· Action ·', '· Aktion ·'],
  ['app.no_change_saved', '· aucune modification n’est enregistrée', '· es wird keine Änderung gespeichert'],
  ['lang.switcher_aria', 'Langue / Sprache', 'Sprache / Langue'],

  // --- app.js high-visibility UI (display only; enums stay FR as stored values) ---
  ['app.order.chrono_label', 'Actions : chronologie', 'Aktionen: Chronologie'],
  ['app.order.free_label', 'Actions : ordre libre', 'Aktionen: freie Reihenfolge'],
  ['app.lock_ltt', 'Non disponible dans la version solo LTT d’avril 2027.', 'In der Solo-Version LTT April 2027 nicht verfügbar.'],
  ['app.hint.situation', 'Décrivez le lieu, la position de départ et les personnages présents dans cette scène.', 'Beschreiben Sie den Ort, die Startposition und die Figuren in dieser Szene.'],
  ['app.hint.states', 'Créez les fiches du patient, puis réutilisez-les dans les blocs avec « + Changement d’état clinique ».', 'Erstellen Sie die Patientensteckbriefe und verwenden Sie sie in den Blöcken mit « + Klinische Zustandsänderung ».'],
  ['app.hint.delivery', 'Un même dossier structuré pour les formateurs, la production et le développement.', 'Ein gemeinsames strukturiertes Dossier für Ausbildende, Produktion und Entwicklung.'],
  ['app.order.actions_on', 'Toutes les actions actives sont à réaliser dans l’ordre des cartes.', 'Alle aktiven Aktionen sind in der Reihenfolge der Karten durchzuführen.'],
  ['app.order.blocks_on', 'Tous les blocs actifs sont à réaliser dans l’ordre des cartes. Glissez-les pour changer cet ordre.', 'Alle aktiven Blöcke sind in der Reihenfolge der Karten durchzuführen. Ziehen Sie sie, um die Reihenfolge zu ändern.'],
  ['app.media.docs_summary', 'Documents, médias et liens', 'Dokumente, Medien und Links'],
  ['app.media.add_file', '+ Image, son ou document', '+ Bild, Ton oder Dokument'],
  ['app.media.associate', 'Associer', 'Verknüpfen'],
  ['app.media.link_ph', 'Coller un lien YouTube, vidéo ou audio…', 'YouTube-, Video- oder Audio-Link einfügen…'],
  ['app.media.linked_sub', 'Médias liés à ce sous-bloc', 'Mit diesem Unterblock verknüpfte Medien'],
  ['app.media.associated_n', '{n} associé(s)', '{n} verknüpft'],
  ['app.media.for_label', ' pour {label}', ' für {label}'],
  ['app.media.link_aria', 'Lien vidéo ou audio pour {label}', 'Video- oder Audio-Link für {label}'],
  ['app.change_activation', 'Déclenchement du changement', 'Auslösung der Änderung'],
  ['app.ltt_solo_title', 'Version solo LTT · avril 2027', 'Solo-Version LTT · April 2027'],
  ['app.ltt_solo_body', 'Un apprenant, une patiente et une chambre en VR. Bulles et cases à choix renseignées par les référents, audio facultatif, comportements scénarisés, états cliniques, critères de réussite et médias restent disponibles.', 'Eine lernende Person, eine Patientin und ein Zimmer in VR. Von Referenten ausgefüllte Sprechblasen und Auswahlkästchen, optionaler Ton, skriptierte Verhaltensweisen, klinische Zustände, Erfolgskriterien und Medien bleiben verfügbar.'],
  ['app.ltt_solo_hint', 'Sessions parallèles indépendantes, casting d’un apprenant à la fois, traçabilité et évaluation font partie du périmètre solo.', 'Unabhängige parallele Sessions, Casting einer lernenden Person nach der anderen, Nachverfolgbarkeit und Bewertung gehören zum Solo-Umfang.'],
  ['app.history.modify_content', 'Modifier le contenu', 'Inhalt ändern'],
  ['app.history.create_block', 'Créer un bloc', 'Block erstellen'],
  ['app.history.undone', 'Annulé : {label}', 'Rückgängig: {label}'],
  ['app.history.redone', 'Rétabli : {label}', 'Wiederhergestellt: {label}'],
  ['app.history.undo_title', 'Annuler : {label}', 'Rückgängig: {label}'],
  ['app.history.redo_title', 'Rétablir : {label}', 'Wiederherstellen: {label}'],
  ['app.history.undo_empty', 'Aucune modification à annuler dans cette session', 'Keine Änderung zum Rückgängigmachen in dieser Sitzung'],
  ['app.history.redo_empty', 'Aucune modification à rétablir', 'Keine Änderung zum Wiederherstellen'],
  ['app.validity.block_name', 'Donnez un nom à ce bloc.', 'Geben Sie diesem Block einen Namen.'],
  ['app.validity.scenario_name', 'Donnez un nom au scénario.', 'Geben Sie dem Szenario einen Namen.'],
  ['app.toast.copy_kept', 'Copie créée ; scénario d’origine conservé.', 'Kopie erstellt; Originalszenario bleibt erhalten.'],
  ['app.toast.scenario_created', 'Nouveau scénario créé.', 'Neues Szenario erstellt.'],
  ['app.toast.switch_fail', 'Changement impossible : le scénario actuel est conservé. {error}', 'Wechsel unmöglich: das aktuelle Szenario bleibt erhalten. {error}'],
  ['app.toast.open_fail', 'Ouverture impossible. Aucun autre dossier n’est affiché.', 'Öffnen unmöglich. Es wird kein anderes Dossier angezeigt.'],
  ['app.save.draft_unpublished', 'Brouillon enregistré sur cet appareil · non publié · {time}', 'Entwurf auf diesem Gerät gespeichert · nicht veröffentlicht · {time}'],
  ['app.save.team_ok', 'Enregistré dans la base de l’équipe · {time}', 'In der Team-Datenbank gespeichert · {time}'],
  ['app.save.device_ok', 'Enregistré sur cet appareil · {time}', 'Auf diesem Gerät gespeichert · {time}'],
  ['app.save.device_not_team', 'Enregistré sur cet appareil, pas encore dans la base de l’équipe · {time}', 'Auf diesem Gerät gespeichert, noch nicht in der Team-Datenbank · {time}'],
  ['app.save.storage_unavailable', 'Stockage local indisponible · pensez à exporter', 'Lokaler Speicher nicht verfügbar · denken Sie an den Export'],
  ['app.save.access_loaded', 'Dossiers de cet accès chargés', 'Dossiers dieses Zugangs geladen'],
  ['app.untitled_scenario', 'Scénario sans titre', 'Szenario ohne Titel'],
  ['app.new_block_default', 'Nouveau bloc', 'Neuer Block'],
  ['app.scene.location', 'Lieu de la simulation', 'Simulationsort'],
  ['app.scene.start_info', 'Informations au démarrage', 'Informationen beim Start'],
  ['app.variant_name', 'Nom de la variante', 'Name der Variante'],
  ['app.create_variant_btn', 'Créer la variante', 'Variante erstellen'],
  ['app.create_new_scenario_btn', 'Créer le nouveau scénario', 'Neues Szenario erstellen'],
  ['app.dialog.variant_desc', 'La variante garde l’ID du scénario et reçoit un suffixe unique. Adaptez ensuite ses actions, objectifs, compétences et exigences sans modifier les autres variantes.', 'Die Variante behält die Szenario-ID und erhält ein eindeutiges Suffix. Passen Sie anschliessend Aktionen, Lernziele, Kompetenzen und Anforderungen an, ohne andere Varianten zu ändern.'],
  ['app.dialog.duplicate_desc', 'Crée un scénario indépendant avec un nouvel ID, en conservant les contenus comme point de départ. Le scénario d’origine est conservé.', 'Erstellt ein unabhängiges Szenario mit neuer ID und behält die Inhalte als Ausgangspunkt. Das Originalszenario bleibt erhalten.'],
  ['app.dialog.new_desc', 'Commencez avec un bloc vide et renseignez la situation de départ. Vos autres scénarios sont conservés.', 'Beginnen Sie mit einem leeren Block und erfassen Sie die Ausgangssituation. Ihre anderen Szenarien bleiben erhalten.'],
  ['app.dialog.id_preview', 'ID scénario : {parent} · prochaine référence : {ref} (attribuée à la création)', 'Szenario-ID: {parent} · nächste Referenz: {ref} (bei Erstellung zugewiesen)'],
  ['app.institution_label', 'Institution :', 'Institution:'],
  ['app.site_label', 'Site :', 'Standort:'],
  ['app.use_action_fiche', 'Utiliser une fiche d’action', 'Aktionssteckbrief verwenden'],
  ['app.avatar_solo_ltt', 'Un avatar de patiente pour la version solo LTT.', 'Ein Patientenavatar für die Solo-Version LTT.'],
  ['app.loading_scenarios', 'Chargement des scénarios…', 'Szenarien werden geladen…'],
  ['app.no_scenario_assigned', 'Aucun scénario attribué', 'Kein Szenario zugewiesen'],
  ['app.no_scenario_assigned_p', 'Votre accès ne contient pas encore de scénario. Contactez Génie Culturel pour son attribution.', 'Ihr Zugang enthält noch kein Szenario. Kontaktieren Sie Génie Culturel für die Zuweisung.'],
  ['app.review.pending_display', 'En attente', 'Ausstehend'],
  ['app.review.complements_display', 'Compléments demandés', 'Ergänzungen verlangt'],
  ['app.review.validated_display', 'Validé par le référent', 'Vom Referenten freigegeben'],
  ['app.status.todo_display', 'À compléter', 'Zu ergänzen'],
  ['app.status.ready_display', 'Prêt pour relecture', 'Bereit zur Durchsicht'],
  ['app.status.reviewed_display', 'Relu par les formateurs', 'Von den Ausbildenden durchgesehen'],
  ['app.modality.tbd_display', 'À préciser', 'Noch festzulegen'],
  ['app.modality.vr_display', 'VR', 'VR'],
  ['app.modality.mixed_display', 'Mixte', 'Hybrid'],
  ['app.modality.physical_display', 'Physique', 'Physisch'],
  ['app.modality.virtual_display', 'Virtuel', 'Virtuell'],
  ['app.modality.hybrid_display', 'Hybride', 'Hybrid'],
  ['app.modality.phys_virt_display', 'Physique et virtuel', 'Physisch und virtuell'],
];

function frText(v) {
  return typeof v === 'string' ? v : (v && v.text) || '';
}

function unescapeEscapes(s) {
  if (typeof s !== 'string') return s;
  // Dictionaries may contain literal "\\n" from older hand-edits; normalize to real newlines.
  return s.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
}
const fr = {};
for (const [k, v] of Object.entries(frIn)) fr[k] = unescapeEscapes(frText(v));
const de = {};
for (const [k, v] of Object.entries(deIn)) {
  const text = unescapeEscapes(frText(v));
  const source = unescapeEscapes((v && typeof v === 'object' && v.source != null) ? String(v.source) : frText(frIn[k]));
  de[k] = { text, source };
}

const uncertain = [];
for (const [key, frVal, deVal] of EXTRA) {
  if (!key || frVal == null || deVal == null) continue;
  // Prefer EXTRA as source of truth for these keys
  fr[key] = frVal;
  de[key] = { text: deVal.replace(/ß/g, 'ss'), source: frVal };
  if (/TODO|FIXME|\?\?\?/.test(deVal)) uncertain.push(key);
}

// Ensure every FR key has a DE entry
for (const k of Object.keys(fr)) {
  if (!de[k]) {
    const f = frText(fr[k]);
    de[k] = { text: f, source: f }; // fallback: copy FR (flag as uncertain)
    uncertain.push(k + ' (DE fallback=FR)');
  } else {
    // Keep source in sync with current FR
    de[k].source = frText(fr[k]);
  }
}
for (const k of Object.keys(de)) {
  if (!fr[k]) delete de[k];
}

const keys = Object.keys(fr).sort((a, b) => a.localeCompare(b));
function esc(s) {
  return JSON.stringify(s);
}
function writeFr() {
  const lines = keys.map(k => `  ${esc(k)}: ${esc(frText(fr[k]))},`);
  return `// Dictionnaire FR (source de vérité UI). Ne pas y mettre le contenu auteur des scénarios.
// Généré par scripts/build-i18n-dicts.cjs — régénérer plutôt que d’éditer à la main les deux fichiers.
(function(root){
'use strict';
const dict = {
${lines.join('\n').replace(/,$/, '')}
};
root.GCI18N_DICTS = root.GCI18N_DICTS || {};
root.GCI18N_DICTS.fr = dict;
if (typeof module !== 'undefined' && module.exports) module.exports = dict;
})(typeof globalThis !== 'undefined' ? globalThis : this);
`;
}
function writeDe() {
  const lines = keys.map(k => {
    const e = de[k];
    return `  ${esc(k)}: { text: ${esc(e.text)}, source: ${esc(e.source)} },`;
  });
  return `// Dictionnaire DE (allemand standard suisse, Sie, ss). \`source\` = texte FR d’origine (détection de traductions périmées).
// Généré par scripts/build-i18n-dicts.cjs — régénérer plutôt que d’éditer à la main les deux fichiers.
(function(root){
'use strict';
const dict = {
${lines.join('\n').replace(/,$/, '')}
};
root.GCI18N_DICTS = root.GCI18N_DICTS || {};
root.GCI18N_DICTS.de = dict;
if (typeof module !== 'undefined' && module.exports) module.exports = dict;
})(typeof globalThis !== 'undefined' ? globalThis : this);
`;
}

fs.writeFileSync(path.join(root, 'i18n/fr.js'), writeFr());
fs.writeFileSync(path.join(root, 'i18n/de.js'), writeDe());
console.log('Wrote FR+DE with', keys.length, 'keys');
if (uncertain.length) {
  console.log('Uncertain / fallback:', uncertain.length);
  uncertain.slice(0, 30).forEach(u => console.log(' -', u));
}
