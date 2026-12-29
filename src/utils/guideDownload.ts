import { GAME_CHAPTERS, GUIDED_GAME_LESSONS } from '../data/guidedGameLessons';
import { triggerBlobDownload } from './wavExport';

export function buildKlaSynthGuideHtml(): string {
  const gameLessonsHtml = GAME_CHAPTERS.map((chap) => {
    const items = GUIDED_GAME_LESSONS.filter((l) => l.chapter === chap.number)
      .map(
        (lesson) => `
      <div class="example-card">
        <div class="example-header">
          <span class="example-title">Niveau ${lesson.number} — ${lesson.title}</span>
          <span class="example-meta">${lesson.difficulty} · ${lesson.featureDiscovered}</span>
        </div>
        <p>${lesson.manualSummary}</p>
        <p style="color:#475569;font-size:12.5px;margin-bottom:0;"><strong>Astuce :</strong> ${lesson.proTip('azerty')}</p>
      </div>`
      )
      .join('\n');
    return `<h3 style="margin:14px 0 6px;color:#0369a1;">${chap.title}</h3>
      <p style="margin:0 0 8px;font-size:13px;color:#475569;">${chap.subtitle}</p>
      ${items}`;
  }).join('\n');

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Guide Complet KlaSynth — Mode d'emploi, Astuces &amp; Exemples</title>
  <style>
    :root {
      --bg: #d8e0e8;
      --surface: #eff3f7;
      --deck: #e6ecf2;
      --border: #bdcad7;
      --ink: #17212e;
      --muted: #475569;
      --accent: #0284c7;
      --green: #059669;
      --pink: #ec4899;
      --orange: #ea580c;
      --purple: #7c3aed;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px 48px;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.55;
    }
    .page {
      max-width: 880px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .hero {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 24px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .hero h1 {
      margin: 0 0 6px;
      font-size: 26px;
      letter-spacing: -0.02em;
    }
    .hero p {
      margin: 0;
      color: var(--muted);
      font-size: 14px;
    }
    .print-btn {
      background: var(--ink);
      color: #fff;
      border: none;
      border-radius: 10px;
      padding: 10px 16px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .print-btn:hover { opacity: 0.9; }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 20px 22px;
    }
    h2 {
      margin: 0 0 12px;
      font-size: 18px;
      color: var(--ink);
      padding-bottom: 8px;
      border-bottom: 2px solid var(--deck);
    }
    h3 {
      margin: 14px 0 6px;
      font-size: 15px;
      color: var(--accent);
    }
    p { margin: 6px 0 10px; font-size: 14px; }
    ul, ol { margin: 6px 0 10px; padding-left: 20px; font-size: 14px; }
    li { margin-bottom: 5px; }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 12px;
    }
    .box {
      background: var(--deck);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 12px 14px;
    }
    .box-title {
      font-weight: 700;
      font-size: 13px;
      margin-bottom: 4px;
      color: var(--ink);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13.5px;
      margin-top: 8px;
    }
    th, td {
      text-align: left;
      padding: 8px 10px;
      border-bottom: 1px solid var(--border);
      vertical-align: top;
    }
    th {
      background: var(--deck);
      font-weight: 700;
      color: var(--ink);
    }
    kbd {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 6px;
      background: var(--deck);
      border: 1px solid #9fb1c3;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      font-weight: 700;
      color: var(--ink);
    }
    .tag {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 700;
      color: #fff;
      margin-right: 6px;
    }
    .example-card {
      background: var(--deck);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px 16px;
      margin-bottom: 12px;
    }
    .example-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 8px;
    }
    .example-title { font-size: 15px; font-weight: 800; }
    .example-meta { font-size: 12px; font-weight: 700; color: var(--muted); }
    .tip {
      background: #e0f2fe;
      border: 1px solid #7dd3fc;
      border-radius: 10px;
      padding: 10px 14px;
      font-size: 13.5px;
      margin-top: 8px;
    }
    @media print {
      body { background: #fff; padding: 0; }
      .print-btn { display: none; }
      .card, .hero { break-inside: avoid; border-color: #cbd5e1; }
    }
  </style>
</head>
<body>
  <main class="page">
    <header class="hero">
      <div>
        <h1>Guide Complet KlaSynth</h1>
        <p>Manuel simple en français : Tutoriel interactif au démarrage, touches naturelles de vrai clavier (Shift = Annuler, Entrée = Enregistrer, Échap = Fermer lecture), Version Ordinateur &amp; Synchro Téléphone↔PC (sans Google), Écran rétro Pocket Operator Story, Mode Pas à pas, Sections A–D, extraire un bruit YouTube et 6 morceaux faciles.</p>
      </div>
      <button class="print-btn" onclick="window.print()">Imprimer / Enregistrer en PDF</button>
    </header>

    <!-- 1. PRINCIPE GENERAL -->
    <section class="card">
      <h2>1. Comment fonctionne KlaSynth (l'organisation en 4 étages)</h2>
      <p>
        KlaSynth est conçu pour jouer de la musique facilement avec un clavier Bluetooth (ou directement sur l'écran tactile), <strong>sans pouvoir faire de fausse note</strong>. Dès que vous choisissez une <strong>Gamme</strong> en haut, les 6 touches d'accords et les 8 touches de mélodie s'accordent automatiquement ensemble.
      </p>
      <div class="grid-2">
        <div class="box">
          <div class="box-title">Étage 1 · Barre du haut (Commandes)</div>
          Choisir le mode (Jouer ou MIDI), la gamme, charger un rythme tout prêt, sauvegarder/exporter en WAV, ouvrir le Mixeur, enregistrer et sublimer vos sons au Micro, lancer Lecture / Enregistrer.
        </div>
        <div class="box">
          <div class="box-title">Étage 2 · Vos 6 instruments rapides + Volume &amp; Effets</div>
          6 boutons colorés pour changer d'instrument (parmi <strong>30 vrais sons</strong> dont <strong>Techno Boum-Boum</strong>), plus une barre directe pour baisser/monter le <strong>Volume</strong> de l'instrument choisi et activer ses <strong>Effets</strong> (Écho, Chœur, Rock, Doux, FX).
        </div>
        <div class="box">
          <div class="box-title">Étage 3 · Mode Pas à pas, Sections A–D, Boucle 16 temps &amp; Effets</div>
          Enregistrez doucement <strong>sans défilement</strong> en <strong>Mode Pas à pas</strong> (¼t, ½t, 1t, 2t, 4t + Silence + Annuler), enchaînez jusqu'à <strong>4 sections (64 temps)</strong>, posez <strong>4× Boum</strong> en Techno et réglez BPM, Réverbe, Filtre et effets en direct.
        </div>
        <div class="box">
          <div class="box-title">Étage 4 · Votre clavier musical</div>
          Ligne du haut : 6 accords complets en 1 touche (+ Arpégiateur). Ligne du bas : 8 notes de mélodie à <strong>durée exacte</strong> (appui bref = note très brève, même sur le Stylophone ; appui long = note tenue), ou 8 sons Batterie / Techno Boum-Boum / Bruitages.
        </div>
      </div>
    </section>

    <!-- 2. CHAQUE BOUTON EXPLIQUE -->
    <section class="card">
      <h2>2. Chaque bouton expliqué simplement</h2>

      <h3>Étage 1 — Barre du haut (100 % pilotable au clavier)</h3>
      <table>
        <thead>
          <tr><th>Bouton / Zone</th><th>Raccourci</th><th>À quoi ça sert</th></tr>
        </thead>
        <tbody>
          <tr><td><strong>Jouer / MIDI</strong></td><td><kbd>Tab</kbd></td><td>Bascule entre le <strong>clavier en direct</strong> et le <strong>Mode MIDI</strong> pour voir toutes vos notes et les corriger facilement.</td></tr>
          <tr><td><strong>Gamme</strong></td><td><kbd>[</kbd> / <kbd>]</kbd> (AZERTY : <kbd>^</kbd> / <kbd>$</kbd>)</td><td>Change l'ambiance émotionnelle (La Mineur = mélancolique, Do Majeur = joyeux, Ré Mineur = cinéma…). Toutes les touches se réaccordent automatiquement.</td></tr>
          <tr><td><strong>Rythmes</strong></td><td><kbd>8</kbd> puis <kbd>↑</kbd><kbd>↓</kbd> + <kbd>Entrée</kbd></td><td>Charge immédiatement un exemple complet tout prêt (Lo-Fi, Ukulélé, Cinéma, Kalimba, Électro, <strong>Techno Boum-Boum Club A+B</strong> sur 2 sections enchaînées) pour jouer par-dessus.</td></tr>
          <tr><td><strong>Morceaux · WAV</strong></td><td><kbd>9</kbd> (<kbd>S</kbd> sauver, <kbd>R</kbd> renommer, <kbd>N</kbd> nouveau, <kbd>1/2/4/8</kbd> durée, <kbd>W</kbd> WAV)</td><td>Enregistre plusieurs morceaux sur votre téléphone (avec leurs sections A–D, volumes et effets), en ouvre un ancien (<kbd>↑</kbd><kbd>↓</kbd> + <kbd>Entrée</kbd>) ou <strong>télécharge tout votre morceau en .WAV</strong> sur <strong>1×, 2×, 4× ou 8× tours complets</strong> (durée exacte affichée).</td></tr>
          <tr><td><strong>Mixeur</strong></td><td><kbd>0</kbd> (<kbd>↑</kbd><kbd>↓</kbd> piste, <kbd>←</kbd><kbd>→</kbd> volume, <kbd>Espace</kbd> muet, <kbd>R</kbd> 80%)</td><td>Règle le volume indépendant (de 0 % à 100 %) de tous vos instruments sur un seul écran.</td></tr>
          <tr><td><strong>Studio Micro, Vidéo &amp; Découpeur</strong></td><td><kbd>-</kbd> (AZERTY <kbd>)</kbd>) · <kbd>1</kbd>–<kbd>8</kbd> + <kbd>Entrée</kbd> micro · <kbd>I</kbd> Vidéo/Audio</td><td>Enregistre au micro en <strong>qualité studio</strong> ou <strong>extrait directement le son d'une vidéo / capture d'écran (MP4, WebM, MP3, WAV)</strong> grâce au <strong>Découpeur visuel (Début / Fin)</strong> ! Chaque extrait possède son <strong>Volume (10–150 %)</strong>, sa <strong>Hauteur</strong>, un bouton <strong>✂️ Découper</strong> et <strong>7 effets</strong> : <em>Normal, Écho, Robot, Radio, Grave, Aigu, Inversé</em>.</td></tr>
          <tr><td><strong>Écran central</strong></td><td><kbd>Échap</kbd> (Tout arrêter)</td><td>Affiche en direct l'accord, la note ou le réglage modifié au clavier, ainsi que l'onde sonore. <kbd>Échap</kbd> ferme tout menu ou arrête tout proprement.</td></tr>
          <tr><td><strong>Écran rétro Pocket Story (LCD)</strong></td><td>Bouton <strong>LCD</strong> ou <kbd>Shift</kbd> + <kbd>L</kbd></td><td>S'ouvre automatiquement à la lecture (option <strong>Auto lecture</strong> désactivable) : votre musique raconte <strong>sa propre histoire animée rétro</strong> (toujours la même pour la même musique !) qui <strong>grandit et change selon vos notes, instruments et sections A→D</strong> (décors, amis, véhicules, OVNI, Boss Boombox, bulles BD sur vos bruitages, feu d'artifice final). Contrôles : <kbd>←</kbd><kbd>→</kbd> changer de héros, <kbd>R</kbd> héros auto, <kbd>Espace</kbd> <strong>Arrêter</strong> à tout moment, <kbd>Échap</kbd> revenir au synthé sans couper le son.</td></tr>
          <tr><td><strong>Lecture / Pause</strong></td><td><kbd>Espace</kbd></td><td>Lance ou arrête la boucle (et déroule automatiquement l'histoire rétro LCD de votre musique).</td></tr>
          <tr><td><strong>Enregistrer (Rec)</strong></td><td><kbd>Entrée</kbd></td><td>Quand c'est rouge, tout ce que vous jouez s'ajoute automatiquement dans la boucle qui tourne, en respectant la <strong>durée réelle</strong> de chaque appui.</td></tr>
          <tr><td><strong>Métronome</strong></td><td><kbd>C</kbd></td><td>Active un petit clic régulier sur les 4 temps pour vous aider à rester bien calé en rythme (jamais enregistré dans l'export WAV).</td></tr>
          <tr><td><strong>QWERTY / AZERTY</strong></td><td><kbd>&#96;</kbd> / <kbd>²</kbd></td><td>Adapte l'affichage des lettres à l'écran selon votre clavier physique.</td></tr>
          <tr><td><strong>Sync PC ↔ Téléphone</strong></td><td>Bouton <strong>Sync</strong> ou <kbd>Shift</kbd> + <kbd>S</kbd></td><td>Relie votre ordinateur et votre téléphone avec un simple compte <strong>E-mail + Mot de passe</strong> (sans connexion Google) pour retrouver vos morceaux et votre session en cours partout, ou transfère un projet par fichier <strong>.klasynth</strong> même hors ligne.</td></tr>
          <tr><td><strong>Studio PC &amp; Appli PC</strong></td><td>Boutons <strong>Studio</strong> / <strong>Appli PC</strong></td><td>Sur grand écran d'ordinateur, affiche le panneau latéral direct (Mixeur 6 pistes + Morceaux + Sync) et permet d'installer KlaSynth sur votre bureau Windows / Mac / Linux.</td></tr>
          <tr><td><strong>Aide, Tutoriel &amp; Carte des touches</strong></td><td><kbd>=</kbd> (<kbd>T</kbd> relancer le tutoriel, <kbd>D</kbd> télécharger le guide)</td><td>Ouvre la carte complète des touches, permet de <strong>relancer le tutoriel interactif de démarrage</strong> à tout moment et de télécharger ce manuel mis à jour.</td></tr>
        </tbody>
      </table>

      <h3>Étage 2 — Vos 6 instruments rapides, Volume direct &amp; Effets par instrument (30 vrais sons)</h3>
      <table>
        <thead>
          <tr><th>Élément</th><th>Raccourci</th><th>À quoi ça sert</th></tr>
        </thead>
        <tbody>
          <tr><td><strong>Cartes 1 à 6</strong></td><td><kbd>1</kbd> à <kbd>6</kbd></td><td>Sélectionne l'instrument actif. Chaque instrument possède sa propre <strong>couleur unique</strong> qui colore aussi la boucle et le clavier.</td></tr>
          <tr><td><strong>Bibliothèque 30 sons</strong></td><td><kbd>7</kbd> (<kbd>←→↑↓</kbd> choisir, <kbd>Tab</kbd> famille, <kbd>1</kbd>–<kbd>6</kbd> touche, <kbd>Entrée</kbd>)</td><td>Ouvre la bibliothèque des 30 instruments (Piano, Ukulélé, Violon, Violoncelle, Trombone, Kalimba, Stylophone, Synthés, Batterie, <strong>Techno Boum-Boum</strong>, Bruitages…) et remplace la touche choisie.</td></tr>
          <tr><td><strong>Volume direct de l'instrument cliqué</strong></td><td><kbd>Shift</kbd> + <kbd>↓</kbd> / <kbd>↑</kbd> (ou curseur − / +)</td><td>Dès que vous cliquez sur un instrument, sa barre de volume directe s'affiche juste au-dessus pour le baisser ou le monter en 1 seconde sans quitter l'écran principal.</td></tr>
          <tr><td><strong>4 effets rapides par instrument</strong></td><td>Boutons <strong>Écho · Chœur · Rock · Doux</strong></td><td>Ajoute en 1 clic de l'<strong>Écho rythmé</strong>, un <strong>Chœur stéréo</strong>, un grain <strong>Rock / Saturé</strong> ou un rendu <strong>Doux / Feutré</strong> uniquement sur l'instrument sélectionné.</td></tr>
          <tr><td><strong>Studio FX par instrument</strong></td><td><kbd>/</kbd> (AZERTY : <kbd>!</kbd>) · <kbd>↑</kbd><kbd>↓</kbd> + <kbd>←</kbd><kbd>→</kbd> · <kbd>R</kbd> normal</td><td>Ouvre la fenêtre de réglage fin (Volume, Écho, Chœur, Rock/Saturé, Clarté/Douceur) + <strong>5 ambiances en 1 clic</strong> (<em>Normal, Spatial, Doux Lo-Fi, Rock / Punch, Écho Dub</em>), indépendamment pour chaque instrument !</td></tr>
          <tr><td><strong>Couper (Muet) / Effacer</strong></td><td><kbd>N</kbd> (muet) · <kbd>Retour ⌫</kbd> (effacer)</td><td>Coupe temporairement l'instrument actif (Mute) ou efface uniquement sa piste sans perdre les autres.</td></tr>
          <tr><td><strong>Options Stylophone</strong></td><td><kbd>O</kbd> · <kbd>P</kbd></td><td>Visibles quand le Stylophone est choisi : active/désactive les <strong>Notes glissées</strong> (portamento) et le <strong>Vibrato</strong> rétro.</td></tr>
        </tbody>
      </table>

      <h3>Étage 3 — Mode Pas à pas (sans défilement), Sections A–D &amp; Effets globaux</h3>
      <table>
        <thead>
          <tr><th>Élément</th><th>Raccourci</th><th>À quoi ça sert</th></tr>
        </thead>
        <tbody>
          <tr><td><strong>Mode Pas à pas (sans défilement)</strong></td><td><kbd>Shift</kbd> + <kbd>Entrée</kbd> (bouton <strong>Pas à pas</strong>)</td><td>Arrête le défilement pour composer tranquillement à votre rythme ! Chaque note ou accord joué au piano (ou sur n'importe quel instrument) remplit la case surlignée en orange et avance automatiquement le curseur selon la durée choisie.</td></tr>
          <tr><td><strong>Durées Pas à pas : ¼t · ½t · 1t · 2t · 4t</strong></td><td><kbd>Shift</kbd> + <kbd>M</kbd></td><td>Choisissez la longueur de chaque note avant de la jouer : <strong>¼t</strong> (1 case), <strong>½t</strong> (demi-temps = 2 cases), <strong>1t</strong> (1 temps = 4 cases), <strong>2t</strong> (2 temps = 8 cases) ou <strong>4t</strong> (4 temps = 16 cases). Les cases couvertes s'affichent en aperçu pointillé !</td></tr>
          <tr><td><strong>Silence (Pause) &amp; Retour arrière</strong></td><td><kbd>Shift</kbd> + <kbd>Espace</kbd> (Silence) · <kbd>Shift</kbd> rapide ou <kbd>B</kbd> (Annuler)</td><td><strong>Silence</strong> laisse des cases vides pour faire respirer la mélodie. Si vous ratez une note, faites un <strong>appui rapide sur <kbd>Shift</kbd></strong> (ou <kbd>B</kbd>) : la note fausse est effacée <em>et le curseur recule automatiquement sur cette case</em> pour la rejouer ! Vous pouvez aussi cliquer sur n'importe quelle case 1–16 (ou <kbd>←</kbd><kbd>→</kbd>) pour corriger un endroit précis.</td></tr>
          <tr><td><strong>Sections A · B · C · D</strong></td><td><kbd>Shift</kbd> + <kbd>←</kbd> / <kbd>→</kbd></td><td>Créez jusqu'à <strong>4 parties de 16 temps (64 temps au total)</strong> pour construire un vrai morceau évolutif (en mode Pas à pas, quand la section A est pleine, le curseur passe automatiquement en B, C puis D !).</td></tr>
          <tr><td><strong>Enchaîner A→D / Seule</strong></td><td><kbd>\\</kbd> (AZERTY : <kbd>*</kbd>)</td><td>En mode <strong>A→D</strong>, KlaSynth enchaîne automatiquement toutes les sections remplies à la suite. En mode <strong>Seule</strong>, il boucle uniquement sur la section choisie pour la travailler tranquillement.</td></tr>
          <tr><td><strong>Copier → section suivante</strong></td><td><kbd>Shift</kbd> + <kbd>C</kbd> (bouton <strong>→B / →C / →D</strong>)</td><td>Duplique toute la section actuelle dans la suivante, bascule dessus et active automatiquement l'enchaînement <strong>A→D</strong> : idéal pour garder votre batterie/basse et juste varier la mélodie !</td></tr>
          <tr><td><strong>16 cases (4 × 4)</strong></td><td><kbd>←</kbd> <kbd>→</kbd> (curseur) + <kbd>L</kbd> (cocher/retirer) · <kbd>M</kbd> piste</td><td>Représentent les 16 pas de la section affichée. Déplacez le curseur avec <kbd>←</kbd><kbd>→</kbd> et appuyez sur <kbd>L</kbd> pour ajouter ou retirer un son (ou cliquez).</td></tr>
          <tr><td><strong>Bouton 4× Boum (Techno)</strong></td><td>Visible sur <strong>Techno Boum-Boum</strong></td><td>Pose automatiquement les 4 gros coups de basse techno sur les temps <strong>1, 5, 9, 13</strong> de la section active en un seul clic.</td></tr>
          <tr><td><strong>Annuler la dernière action</strong></td><td>Appui rapide sur <kbd>Shift</kbd> (ou <kbd>B</kbd> / <kbd>Ctrl+Z</kbd>)</td><td>Un petit clic rapide sur <kbd>Shift</kbd> (sans appuyer sur une autre touche) annule immédiatement la dernière action (jusqu'à 25 retours en arrière), comme sur un vrai clavier !</td></tr>
          <tr><td><strong>Effacer piste / Section</strong></td><td><kbd>Retour ⌫</kbd> · <kbd>Suppr</kbd> (ou <kbd>Shift+⌫</kbd>)</td><td>Vide uniquement l'instrument en cours dans la section active (<kbd>⌫</kbd>), ou vide la section active (<kbd>Suppr</kbd>) sans effacer vos autres sections.</td></tr>
          <tr><td><strong>Vitesse (BPM)</strong></td><td><kbd>↓</kbd> / <kbd>↑</kbd></td><td>Règle la vitesse du morceau (de 60 = très lent à 165 = très rapide).</td></tr>
          <tr><td><strong>Réverbe</strong></td><td><kbd>,</kbd> / <kbd>.</kbd> (AZERTY : <kbd>;</kbd> / <kbd>:</kbd>)</td><td>Ajoute un écho naturel de salle de concert (donne de la chaleur aux vrais instruments).</td></tr>
          <tr><td><strong>Filtre</strong></td><td><kbd>;</kbd> / <kbd>'</kbd> (AZERTY : <kbd>M</kbd> / <kbd>ù</kbd>)</td><td>À 100 % le son est brillant et clair ; en baissant vers 40–60 %, le son devient doux, rond et feutré (effet Lo-Fi).</td></tr>
          <tr><td><strong>Effet haché</strong></td><td>Maintenir <kbd>U</kbd></td><td>Découpe le son en rythme façon Pocket Operator tant que vous maintenez appuyé.</td></tr>
          <tr><td><strong>Montée filtre</strong></td><td>Maintenir <kbd>I</kbd></td><td>Crée une montée en tension avant un refrain : relâchez pile sur le temps 1 !</td></tr>
        </tbody>
      </table>

      <h3>Étage 4 — Accords, Arpégiateur, Mélodie, Batterie, Techno &amp; Bruitages</h3>
      <table>
        <thead>
          <tr><th>Zone</th><th>QWERTY</th><th>AZERTY</th><th>Rôle</th></tr>
        </thead>
        <tbody>
          <tr><td><strong>6 Accords / Combos</strong></td><td><kbd>Q</kbd> <kbd>W</kbd> <kbd>E</kbd> <kbd>R</kbd> <kbd>T</kbd> <kbd>Y</kbd></td><td><kbd>A</kbd> <kbd>Z</kbd> <kbd>E</kbd> <kbd>R</kbd> <kbd>T</kbd> <kbd>Y</kbd></td><td>Joue un accord harmonieux en 1 touche (ou 6 rythmes doubles sur la Batterie, 6 combos Club sur <strong>Techno Boum-Boum</strong>, ou 5 vitesses + Micro sur les Bruitages).</td></tr>
          <tr><td><strong>Arpégiateur</strong></td><td colspan="2">Touche <kbd>V</kbd> (<strong>Normal · Arpège ↑ · Arpège ↕ · Rythme</strong>)</td><td>Maintenez une touche d'accord appuyée : KlaSynth égrène les notes automatiquement au rythme du BPM !</td></tr>
          <tr><td><strong>8 Notes / Batterie / Techno / Bruitages</strong></td><td><kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> <kbd>F</kbd> <kbd>G</kbd> <kbd>H</kbd> <kbd>J</kbd> <kbd>K</kbd></td><td><kbd>Q</kbd> <kbd>S</kbd> <kbd>D</kbd> <kbd>F</kbd> <kbd>G</kbd> <kbd>H</kbd> <kbd>J</kbd> <kbd>K</kbd></td><td>Joue la mélodie note par note avec <strong>durée exacte</strong> (un appui bref coupe la note immédiatement, un appui long la tient), les 8 éléments Batterie, les 8 pads <strong>Techno Boum-Boum</strong> (Boum 909, Hard Kick, Sub Bass, Rumble Berlin, Clap, Hat, Ride, Laser Acid), ou vos 8 bruitages. Sur l'écran tactile, glissez le doigt pour faire un glissando !</td></tr>
          <tr><td><strong>Octave (-1 / 0 / +1)</strong></td><td><kbd>Z</kbd> / <kbd>X</kbd></td><td><kbd>W</kbd> / <kbd>X</kbd></td><td>Rend la mélodie plus grave ou plus aiguë.</td></tr>
        </tbody>
      </table>

      <h3>Mode MIDI (touche <kbd>Tab</kbd> — tout modifier au clavier, section par section)</h3>
      <ul>
        <li><strong>Choisir ou copier une section :</strong> sélectionnez <strong>A / B / C / D</strong> en haut de la grille MIDI, cliquez <strong>→B/C/D</strong> (ou <kbd>Shift+C</kbd>) pour dupliquer une section, et activez <strong>A→D</strong> (touche <kbd>\\</kbd> / <kbd>*</kbd>) pour écouter l'enchaînement complet.</li>
        <li><strong>Changer de vue :</strong> appuyez sur <kbd>V</kbd> pour basculer entre <strong>Toutes les pistes</strong> (tous les instruments superposés) et <strong>Grille des notes</strong> (piano roll de l'instrument actif).</li>
        <li><strong>Naviguer et ajouter :</strong> utilisez <kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> pour déplacer le curseur sur la grille, puis <kbd>A</kbd> (AZERTY : <kbd>Q</kbd>) pour ajouter ou choisir une note.</li>
        <li><strong>Retoucher la note sélectionnée :</strong> <kbd>J</kbd> / <kbd>L</kbd> (ou <kbd>Shift+←→</kbd>) déplace plus tôt / plus tard · <kbd>K</kbd> / <kbd>I</kbd> (ou <kbd>Shift+↓↑</kbd>) descend / monte la note · <kbd>D</kbd> change la durée (de <strong>Très brève</strong> à <strong>Très longue</strong>) · <kbd>F</kbd> écoute · <kbd>G</kbd> copie · <kbd>Suppr</kbd> ou <kbd>⌫</kbd> supprime · appui rapide sur <kbd>Shift</kbd> (ou <kbd>B</kbd>) annule.</li>
      </ul>
    </section>

    <!-- 3. COMMENT FAIRE DE BONS SONS -->
    <section class="card">
      <h2>3. Comment optimiser et faire des sons vraiment professionnels</h2>
      <ol>
        <li>
          <strong>Construisez votre boucle dans le bon ordre (la méthode en 4 couches) :</strong>
          <ul>
            <li><strong>Couche 1 — Le rythme (Batterie) :</strong> commencez simple ! Posez la <em>Grosse caisse</em> sur les cases <strong>1</strong> et <strong>9</strong>, et la <em>Caisse claire</em> sur les cases <strong>5</strong> et <strong>13</strong>. Ajoutez un peu de <em>Charley</em> sur les cases impaires (1, 3, 5, 7, 9, 11, 13, 15).</li>
            <li><strong>Couche 2 — Les accords (Piano, Guitare, Ukulélé ou Nappe) :</strong> posez seulement <strong>2 à 4 accords</strong> (par exemple sur les cases <strong>1, 5, 9, 13</strong>) pour laisser respirer la musique.</li>
            <li><strong>Couche 3 — La profondeur (Violoncelle, Basse Synthé ou Trombone) :</strong> ajoutez 2 à 4 notes graves lentes qui suivent les accords.</li>
            <li><strong>Couche 4 — La mélodie (Violon, Kalimba, Flûte, Stylophone) :</strong> jouez 4 à 6 notes maximum avec des silences entre elles. En musique, les silences rendent la mélodie mémorable !</li>
          </ul>
        </li>
        <li>
          <strong>Équilibrez vos volumes dans le Mixeur :</strong>
          <ul>
            <li>Batterie : <strong>75 – 85 %</strong> (solide mais pas écrasante)</li>
            <li>Accords / Nappe / Cordes : <strong>60 – 72 %</strong> (en arrière-plan chaleureux)</li>
            <li>Mélodie principale (Violon, Kalimba, Stylophone, Saxo) : <strong>85 – 95 %</strong> (bien devant)</li>
            <li>Bruitages / Voix : <strong>75 – 90 %</strong></li>
          </ul>
        </li>
        <li>
          <strong>Dosez la Réverbe et le Filtre selon le style :</strong>
          <ul>
            <li><em>Style acoustique naturel (Piano, Guitare, Ukulélé) :</em> Réverbe <strong>25–35 %</strong>, Filtre <strong>90–100 %</strong>.</li>
            <li><em>Style doux / Lo-Fi / détente :</em> Réverbe <strong>40–50 %</strong>, Filtre <strong>60–72 %</strong>.</li>
            <li><em>Style cinéma (Violon, Violoncelle, Chœurs, Harpe) :</em> Réverbe <strong>55–70 %</strong>, Filtre <strong>85–95 %</strong>.</li>
          </ul>
        </li>
        <li>
          <strong>Personnalisez chaque instrument avec ses propres effets (barre Étage 2 ou touche <kbd>/</kbd>) :</strong>
          <ul>
            <li>Sur le <strong>Stylophone</strong> ou la <strong>Guitare électrique</strong> : activez <strong>Rock</strong> + un peu d'<strong>Écho</strong> pour un son moderne et percutant.</li>
            <li>Sur le <strong>Piano</strong>, la <strong>Harpe</strong> ou les <strong>Cordes</strong> : essayez l'ambiance <strong>Spatial</strong> (Écho + Chœur) ou <strong>Doux Lo-Fi</strong> pour des accords chaleureux.</li>
            <li>Sur <strong>Techno Boum-Boum</strong> : gardez le <strong>Volume à 85–95 %</strong> et testez un peu de <strong>Rock</strong> (25–40 %) pour un gros kick de club bien puissant !</li>
          </ul>
        </li>
        <li>
          <strong>Récupérez un bruit d'une vidéo YouTube sur le même téléphone Android (en 3 étapes) :</strong>
          <ul>
            <li><strong>Étape 1 :</strong> Balayez le haut de votre téléphone et lancez l'<strong>Enregistreur d'écran</strong> intégré d'Android en sélectionnant <strong>« Son multimédia »</strong> (son interne du téléphone, sans bruit ambiant).</li>
            <li><strong>Étape 2 :</strong> Lancez le passage de la vidéo YouTube qui contient le bruit que vous aimez (quelques secondes suffisent), puis stoppez l'enregistrement d'écran.</li>
            <li><strong>Étape 3 :</strong> Ouvrez <strong>Studio Micro (<kbd>-</kbd>)</strong> dans KlaSynth → cliquez <strong>« Vidéo/Audio »</strong> → choisissez cette vidéo dans votre Galerie : le <strong>Découpeur visuel</strong> s'ouvre automatiquement ! Réglez les curseurs <strong>Début</strong> et <strong>Fin</strong>, cliquez <strong>Écouter l'extrait</strong> pour vérifier, puis <strong>Valider &amp; Enregistrer</strong>. Vous pouvez ensuite régler son Volume, sa Hauteur et lui ajouter des effets (Écho, Robot, Radio, Inversé…).</li>
          </ul>
        </li>
        <li>
          <strong>Réussissez aussi vos enregistrements micro nets et créatifs :</strong>
          <ul>
            <li>Parlez ou tapez à <strong>15–20 cm du micro</strong> : KlaSynth supprime automatiquement le silence au début et à la fin, normalise le volume et vous pouvez même retoucher la coupe avec le bouton <strong>✂️</strong> !</li>
          </ul>
        </li>
        <li>
          <strong>Créez des morceaux plus longs grâce au Mode Sections (A / B / C / D) :</strong>
          <ul>
            <li>Une section fait <strong>16 temps</strong> (~7 à 12 secondes selon le BPM). En remplissant les <strong>4 sections A, B, C, D</strong> et en activant <strong>A→D</strong>, vous obtenez un morceau évolutif de <strong>64 temps</strong> (~30 à 45 secondes par cycle).</li>
            <li>Astuce rapide : créez votre base en <strong>Section A</strong>, cliquez <strong>→B</strong> (<kbd>Shift+C</kbd>) pour la copier dans <strong>B</strong>, ajoutez un instrument ou changez la mélodie, puis recommencez vers <strong>C</strong> et <strong>D</strong> !</li>
            <li>Dans <strong>Morceaux &amp; Export WAV (<kbd>9</kbd>)</strong>, choisissez jusqu'à <strong>8× cycles</strong> pour exporter un fichier audio complet de plusieurs minutes.</li>
          </ul>
        </li>
        <li>
          <strong>Jouez des notes très brèves ou tenues (y compris sur le Stylophone) :</strong>
          <ul>
            <li>Sur <strong>tous les instruments</strong> (et spécialement le <strong>Stylophone</strong> avec sa coupure instantanée au relâchement), un appui rapide produit une <strong>note très brève et sèche</strong> (staccato), aussi bien en direct qu'enregistrée dans la boucle, tandis qu'un appui prolongé tient la note aussi longtemps que votre doigt reste dessus.</li>
            <li>Activez <strong>Arpège ↑</strong> ou <strong>Arpège ↕</strong> sur la <strong>Harpe</strong>, le <strong>Kalimba</strong> ou le <strong>Piano</strong> pour obtenir instantanément un accompagnement fluide sans effort.</li>
            <li>Pour les transitions en direct, maintenez <strong>Montée filtre (I)</strong> sur les temps 13 à 16, puis relâchez pile sur le temps 1 !</li>
          </ul>
        </li>
        <li>
          <strong>Faites grandir une vraie histoire rétro avec votre musique (Écran Pocket Operator LCD) :</strong>
          <ul>
            <li><strong>Toujours la même histoire pour la même musique :</strong> KlaSynth crée un héros unique (parmi 12 personnages drôles : <em>Robot Bip-Bop, DJ Minou, Poule Disco, Squelette Funk, Kroa la Grenouille, T-Rex Groove, Octo-Poulpe, Mamie Techno, Banane Cosmique, Coin-Coin Jazz, Ninja du Beat, Chef Pizza</em>) et un scénario basé directement sur vos notes, votre gamme et vos instruments.</li>
            <li><strong>L'histoire grandit avec votre morceau :</strong> sur 5 secondes simples, votre héros s'éveille et découvre ses premières notes ; ajoutez des accords et le décor pousse (collines, ville, nuit étoilée) ; ajoutez la Batterie ou Techno et les enceintes / lasers / boule disco s'allument ; ajoutez vos bruitages micro et des <strong>bulles BD</strong> apparaissent au-dessus du héros ; ajoutez des <strong>Sections B, C et D</strong> et l'histoire avance en chapitres (un ami débarque, skate ou fusée, pause sur un nuage, OVNI &amp; vache, Boss Boombox, pluie de pizzas, feu d'artifice final) !</li>
            <li>À tout moment, appuyez sur <strong>Arrêter (<kbd>Espace</kbd>)</strong>, essayez un autre personnage avec <kbd>←</kbd>/<kbd>→</kbd> (ou <strong>Auto</strong> avec <kbd>R</kbd>), ou revenez au synthé (<kbd>Échap</kbd>) pour ajouter de nouvelles notes et voir l'histoire se transformer.</li>
          </ul>
        </li>
      </ol>
      <div class="tip">
        <strong>Astuce audio sur téléphone Android :</strong> votre <strong>clavier Bluetooth</strong> n'a quasiment aucune latence, mais des <em>écouteurs Bluetooth</em> peuvent ajouter un petit décalage sonore. Pour jouer le plus confortablement possible en direct, utilisez de préférence les haut-parleurs du téléphone ou un casque filaire.
      </div>
    </section>

    <!-- 4. 6 EXEMPLES DE MUSIQUES POUR COMMENCER -->
    <section class="card">
      <h2>4. 6 exemples de musiques faciles pour commencer tout de suite</h2>

      <div class="example-card">
        <div class="example-header">
          <span class="example-title">1. Balade Mélancolique (Lo-Fi Piano &amp; Violon)</span>
          <span class="example-meta">Gamme : La Mineur · 84 BPM · Réverbe 40% · Filtre 75%</span>
        </div>
        <ul>
          <li><strong>Batterie :</strong> Grosse caisse sur <strong>1, 8, 11</strong> · Caisse claire sur <strong>5, 13</strong> · Charley sur <strong>1, 3, 5, 7, 9, 11, 13, 15</strong>.</li>
          <li><strong>Piano (Accords) :</strong> lancez Lecture + Enregistrer et appuyez sur les 4 accords magiques :
            <strong>Am → F → C → G</strong> (touches QWERTY : <kbd>Q</kbd> temps 1 → <kbd>T</kbd> temps 5 → <kbd>W</kbd> temps 9 → <kbd>Y</kbd> temps 13 | AZERTY : <kbd>A</kbd> → <kbd>T</kbd> → <kbd>Z</kbd> → <kbd>Y</kbd>).</li>
          <li><strong>Violon (Mélodie lente) :</strong> maintenez les touches <kbd>G</kbd> (Mi) puis <kbd>F</kbd> (Ré) puis <kbd>D</kbd> (Do) doucement par-dessus.</li>
        </ul>
      </div>

      <div class="example-card">
        <div class="example-header">
          <span class="example-title">2. Soleil des Îles (Ukulélé &amp; Kalimba)</span>
          <span class="example-meta">Gamme : Do Majeur · 108 BPM · Réverbe 28% · Filtre 100%</span>
        </div>
        <ul>
          <li><strong>Batterie :</strong> Grosse caisse sur <strong>1, 9</strong> · Percussion (Bongo) sur <strong>4, 7, 12</strong> · Claquement sur <strong>5, 13</strong>.</li>
          <li><strong>Ukulélé (Accords) :</strong> jouez <strong>C → G → Am → F</strong> (QWERTY : <kbd>Q</kbd> temps 1 → <kbd>T</kbd> temps 5 → <kbd>Y</kbd> temps 9 → <kbd>R</kbd> temps 13 | AZERTY : <kbd>A</kbd> → <kbd>T</kbd> → <kbd>Y</kbd> → <kbd>R</kbd>).</li>
          <li><strong>Kalimba :</strong> activez <strong>Arpège ↑</strong> et maintenez les mêmes touches d'accords pour un accompagnement cristallin !</li>
        </ul>
      </div>

      <div class="example-card">
        <div class="example-header">
          <span class="example-title">3. Musique de Film Épique (Violoncelle, Cordes &amp; Trombone)</span>
          <span class="example-meta">Gamme : Ré Mineur · 80 BPM · Réverbe 62% · Filtre 90%</span>
        </div>
        <ul>
          <li><strong>Batterie :</strong> Grosse caisse sur <strong>1</strong> · Tom grave sur <strong>9</strong> · Caisse claire sur <strong>13</strong> (rythme lent et puissant).</li>
          <li><strong>Violoncelle :</strong> maintenez l'accord <strong>Dm</strong> (<kbd>Q</kbd>/<kbd>A</kbd>) du temps 1 au temps 8, puis <strong>Bb</strong> (<kbd>T</kbd>) du temps 9 au temps 16.</li>
          <li><strong>Trombone :</strong> répondez avec deux notes graves puissantes <kbd>A</kbd>/<kbd>Q</kbd> (Ré) au temps 1 et <kbd>G</kbd> (La) au temps 9.</li>
          <li><strong>Violon ou Chœurs :</strong> ajoutez une mélodie haute en montant l'octave (<kbd>X</kbd>).</li>
        </ul>
      </div>

      <div class="example-card">
        <div class="example-header">
          <span class="example-title">4. Tube Électro Années 80 (Basse Synthé, Synthé 80 &amp; Stylophone)</span>
          <span class="example-meta">Gamme : Mi Mineur · 118 BPM · Réverbe 30% · Filtre 95%</span>
        </div>
        <ul>
          <li><strong>Batterie :</strong> Grosse caisse sur <strong>1, 5, 9, 13</strong> (boum-boum-boum-boum) · Claquement sur <strong>5, 13</strong> · Charley ouvert sur <strong>3, 7, 11, 15</strong>.</li>
          <li><strong>Basse Synthé :</strong> activez <strong>Rythme</strong> sur les accords et maintenez <kbd>Q</kbd>/<kbd>A</kbd> (Em) puis <kbd>T</kbd> (C) puis <kbd>Y</kbd> (D).</li>
          <li><strong>Stylophone :</strong> glissez entre <kbd>A</kbd>/<kbd>Q</kbd>, <kbd>D</kbd>, <kbd>G</kbd> et <kbd>K</kbd>, puis testez <strong>Effet haché (<kbd>U</kbd>)</strong> sur les temps 13 à 16 !</li>
        </ul>
      </div>

      <div class="example-card">
        <div class="example-header">
          <span class="example-title">5. Création Originale avec vos Bruitages (Voix / Micro + Effets)</span>
          <span class="example-meta">Gamme : Sol Majeur · 96 BPM · Réverbe 25%</span>
        </div>
        <ul>
          <li>Ouvrez <strong>Bruitages (Micro)</strong> : enregistrez un claquement de doigts sur la case 1, un petit mot ou un « hey ! » sur la case 2 (avec l'effet <strong>Écho</strong> ou <strong>Radio</strong>), et un bruit d'objet sur la case 3 (en mode <strong>Inversé</strong>).</li>
          <li>Sélectionnez l'instrument <strong>Bruitages</strong>, placez votre claquement sur les cases <strong>5</strong> et <strong>13</strong>, et votre « hey ! » sur la case <strong>15</strong>.</li>
          <li>Ajoutez par-dessus un <strong>Piano électrique</strong> (effet <strong>Chœur</strong> activé) avec les accords <strong>G → Em → C → D</strong> (<kbd>Q</kbd> → <kbd>Y</kbd> → <kbd>R</kbd> → <kbd>T</kbd>).</li>
        </ul>
      </div>

      <div class="example-card">
        <div class="example-header">
          <span class="example-title">6. Soirée Techno Boum-Boum (Club A+B sur 2 Sections)</span>
          <span class="example-meta">Gamme : Mi Mineur · 132 BPM · Mode Sections A→B · Réverbe 20%</span>
        </div>
        <ul>
          <li>Chargez le rythme tout prêt <strong>Techno Boum-Boum (Club A+B)</strong> dans <strong>Rythmes (<kbd>8</kbd>)</strong> : il active automatiquement les <strong>Sections A + B</strong> enchaînées (32 temps évolutifs !).</li>
          <li>Ou créez-le vous-même : choisissez <strong>Techno Boum-Boum</strong>, cliquez <strong>4× Boum</strong> en Section A, ajoutez <strong>Hat Techno</strong> sur <strong>3, 7, 11, 15</strong>, puis cliquez <strong>→B</strong> (<kbd>Shift+C</kbd>) et ajoutez des <strong>Laser Acid</strong> et un <strong>Rumble Berlin</strong> pour faire monter l'énergie en Section B !</li>
          <li>Par-dessus, sélectionnez le <strong>Stylophone</strong> (avec <strong>Rock</strong> activé) et tapez des <strong>notes très brèves</strong> sur <kbd>A</kbd>/<kbd>Q</kbd>, <kbd>D</kbd> et <kbd>G</kbd>. Maintenez <kbd>I</kbd> (Montée filtre) sur la fin de la Section B puis relâchez sur le temps 1 !</li>
        </ul>
      </div>
    </section>

    <!-- 5. COMPATIBILITE CLAVIERS -->
    <section class="card">
      <h2>5. Changer de clavier (vrai clavier d'ordinateur USB ou Bluetooth)</h2>
      <p>
        <strong>Oui, n'importe quel clavier d'ordinateur fonctionne immédiatement sans aucune modification !</strong>
        KlaSynth lit la <em>position physique</em> des touches (et non seulement la lettre), donc que vous utilisiez un mini clavier Bluetooth, un grand clavier PC Bluetooth ou un clavier USB branché avec un adaptateur OTG sur Android, toutes les touches restent exactement au même endroit.
      </p>
      <p>
        Si votre nouveau clavier est en <strong>AZERTY</strong> au lieu de <strong>QWERTY</strong> (ou l'inverse), cliquez simplement une fois sur le bouton <strong>QWERTY / AZERTY</strong> en haut à droite pour que les lettres affichées à l'écran correspondent à celles gravées sur votre clavier.
      </p>
    </section>

    <!-- 6. VERSION ORDINATEUR & SYNCHRO TELEPHONE <-> PC -->
    <section class="card">
      <h2>6. Version Ordinateur &amp; Passer du Téléphone au PC (sans connexion Google)</h2>
      <p>
        KlaSynth fonctionne désormais aussi en <strong>Version Studio Ordinateur</strong> (Windows, Mac, Linux) avec un panneau latéral dédié (Mixeur 6 pistes direct, accès rapide à vos morceaux et statut de synchronisation).
      </p>
      <ol>
        <li><strong>Installer KlaSynth sur votre ordinateur :</strong> ouvrez le lien web de KlaSynth dans <strong>Chrome</strong> ou <strong>Edge</strong>, puis cliquez sur <strong>Appli PC</strong> (ou l'icône d'installation à droite de la barre d'adresse) pour l'installer comme un vrai logiciel sur votre bureau (sur Safari Mac : <em>Fichier → Ajouter au Dock</em>).</li>
        <li><strong>Relier votre Téléphone et votre Ordinateur (sans compte Google) :</strong>
          <ul>
            <li>Cliquez sur le bouton <strong>Sync</strong> (ou <kbd>Shift</kbd> + <kbd>S</kbd>).</li>
            <li>Créez un compte simple avec votre <strong>adresse e-mail et un mot de passe</strong> (pas de popup Google qui bloque sur Android !), puis cliquez sur le lien reçu par e-mail pour confirmer votre adresse.</li>
            <li>Connectez-vous avec le <strong>même e-mail et mot de passe</strong> sur votre autre appareil : vos morceaux sauvegardés et votre session en cours se synchronisent automatiquement ! Un bandeau vert « <strong>Charger</strong> » apparaît dès qu'une modification vient de l'autre appareil.</li>
          </ul>
        </li>
        <li><strong>Transfert express hors ligne (sans compte) :</strong> dans la fenêtre <strong>Sync</strong>, vous pouvez aussi cliquer sur <strong>Exporter fichier</strong> pour sauvegarder un fichier léger <code>.klasynth.json</code> et l'ouvrir sur l'autre appareil via <strong>Importer fichier</strong>.</li>
      </ol>
    </section>

    <!-- 7. MODE JEU PROGRESSIF EN 15 NIVEAUX (5 MELODIES) + TABLATURES PDF / GP5 -->
    <section class="card">
      <h2>7. Mode Jeu progressif (touche Shift + J) — 5 mélodies · 15 niveaux</h2>
      <p>
        Si KlaSynth vous paraît riche au premier abord, activez le <strong>Mode Jeu</strong> en appuyant sur <kbd>Shift</kbd> + <kbd>J</kbd> (ou en cliquant sur <strong>Jeu</strong> en haut à droite). Un écran simplifié dédié n'affiche au début que 4 grandes touches, puis débloque progressivement tous les boutons de KlaSynth au fil de <strong>15 niveaux</strong> répartis en <strong>5 vraies mélodies</strong> (une nouvelle mélodie tous les 3 niveaux pour reprendre aussi les bases).
      </p>
      ${gameLessonsHtml}
      <div class="box" style="margin-top:12px;">
        <div class="box-title">Sortir vos tablatures en PDF ou Guitar Pro 5 (.gp5)</div>
        <p style="margin:4px 0 0;">
          Depuis le bouton <strong>Tablature</strong> (dans le Studio MIDI ou la fenêtre <strong>Morceaux</strong>), choisissez n'importe quel instrument du morceau pour afficher sa tablature et la télécharger en <strong>PDF prêt à imprimer</strong> ou en <strong>.gp5</strong> (compatible Guitar Pro, TuxGuitar et MuseScore).
        </p>
      </div>
    </section>
  </main>
</body>
</html>`;
}

export function downloadKlaSynthGuide(): void {
  const html = buildKlaSynthGuideHtml();
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerBlobDownload(blob, 'Guide-Complet-KlaSynth.html');
}
