import { triggerBlobDownload } from './wavExport';

export function buildKlaSynthGuideHtml(): string {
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
        <p>Manuel simple en français : chaque bouton expliqué, conseils pour de beaux sons et 5 morceaux faciles pour commencer.</p>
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
          Choisir le mode (Jouer ou MIDI), la gamme, charger un rythme, sauvegarder/exporter en WAV, régler le mixeur, enregistrer un bruitage, lancer Lecture / Enregistrer.
        </div>
        <div class="box">
          <div class="box-title">Étage 2 · Vos 6 instruments rapides (1 à 6)</div>
          6 boutons colorés pour changer d'instrument en une fraction de seconde, couper une piste, l'effacer ou choisir parmi les 29 vrais instruments.
        </div>
        <div class="box">
          <div class="box-title">Étage 3 · Boucle 16 temps &amp; Effets</div>
          La grille de 16 cases qui tourne en rythme (4 groupes de 4 temps) + les réglages de Vitesse (BPM), Réverbe, Filtre et les 2 effets en direct.
        </div>
        <div class="box">
          <div class="box-title">Étage 4 · Votre clavier musical</div>
          Ligne du haut : 6 accords complets en 1 touche (+ Arpégiateur). Ligne du bas : 8 notes de mélodie (ou 8 éléments de batterie / 8 bruitages).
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
          <tr><td><strong>Rythmes</strong></td><td><kbd>8</kbd> puis <kbd>↑</kbd><kbd>↓</kbd> + <kbd>Entrée</kbd></td><td>Charge immédiatement un exemple complet tout prêt (Lo-Fi, Ukulélé, Cinéma, Kalimba, Électro) pour jouer par-dessus.</td></tr>
          <tr><td><strong>Morceaux · WAV</strong></td><td><kbd>9</kbd> (<kbd>S</kbd> sauver, <kbd>R</kbd> renommer, <kbd>N</kbd> nouveau, <kbd>W</kbd> WAV)</td><td>Enregistre plusieurs morceaux sur votre téléphone, en ouvre un ancien (<kbd>↑</kbd><kbd>↓</kbd> + <kbd>Entrée</kbd>), crée un morceau vide ou <strong>télécharge votre boucle en audio .WAV</strong>.</td></tr>
          <tr><td><strong>Mixeur</strong></td><td><kbd>0</kbd> (<kbd>↑</kbd><kbd>↓</kbd> piste, <kbd>←</kbd><kbd>→</kbd> volume, <kbd>Espace</kbd> muet, <kbd>R</kbd> 80%)</td><td>Règle le volume indépendant (de 0 % à 100 %) de chaque instrument au clavier pour équilibrer votre musique.</td></tr>
          <tr><td><strong>Bruitages (Micro)</strong></td><td><kbd>-</kbd> (AZERTY <kbd>)</kbd>) · <kbd>1</kbd>–<kbd>8</kbd> + <kbd>Entrée</kbd> micro</td><td>Ouvre le studio pour enregistrer votre voix ou des bruitages au micro (<kbd>Entrée</kbd>), écouter (<kbd>Espace</kbd>), importer un fichier (<kbd>I</kbd>) ou revenir jouer (<kbd>J</kbd>).</td></tr>
          <tr><td><strong>Écran central</strong></td><td><kbd>Échap</kbd> (Tout arrêter)</td><td>Affiche en direct l'accord, la note ou le réglage modifié au clavier, ainsi que l'onde sonore. <kbd>Échap</kbd> ferme tout menu ou arrête tout proprement.</td></tr>
          <tr><td><strong>Lecture / Pause</strong></td><td><kbd>Espace</kbd></td><td>Lance ou arrête la boucle de 16 temps.</td></tr>
          <tr><td><strong>Enregistrer (Rec)</strong></td><td><kbd>Entrée</kbd></td><td>Quand c'est rouge, tout ce que vous jouez s'ajoute automatiquement dans la boucle qui tourne (enregistrement en couches).</td></tr>
          <tr><td><strong>Métronome</strong></td><td><kbd>C</kbd></td><td>Active un petit clic régulier sur les 4 temps pour vous aider à rester bien calé en rythme (jamais enregistré dans l'export WAV).</td></tr>
          <tr><td><strong>QWERTY / AZERTY</strong></td><td><kbd>&#96;</kbd> / <kbd>²</kbd></td><td>Adapte l'affichage des lettres à l'écran selon votre clavier physique.</td></tr>
          <tr><td><strong>Aide &amp; Carte des touches</strong></td><td><kbd>=</kbd> (<kbd>D</kbd> télécharger le guide)</td><td>Ouvre la carte complète des touches et permet de télécharger ce manuel.</td></tr>
        </tbody>
      </table>

      <h3>Étage 2 — Vos 6 instruments rapides (29 vrais sons au total)</h3>
      <table>
        <thead>
          <tr><th>Élément</th><th>Raccourci</th><th>À quoi ça sert</th></tr>
        </thead>
        <tbody>
          <tr><td><strong>Cartes 1 à 6</strong></td><td><kbd>1</kbd> à <kbd>6</kbd></td><td>Sélectionne l'instrument actif. Chaque instrument possède sa propre <strong>couleur unique</strong> qui colore aussi la boucle et le clavier.</td></tr>
          <tr><td><strong>Bibliothèque 29 sons</strong></td><td><kbd>7</kbd> (<kbd>←→↑↓</kbd> choisir, <kbd>Tab</kbd> famille, <kbd>1</kbd>–<kbd>6</kbd> touche, <kbd>Entrée</kbd>)</td><td>Ouvre la bibliothèque des 29 instruments (Piano, Ukulélé, Violon, Violoncelle, Trombone, Kalimba, Synthés, Batterie, Bruitages…) et remplace la touche choisie.</td></tr>
          <tr><td><strong>Couper (Muet) / Effacer</strong></td><td><kbd>N</kbd> (muet) · <kbd>Retour ⌫</kbd> (effacer)</td><td>Coupe temporairement l'instrument actif (Mute) ou efface uniquement sa piste sans perdre les autres.</td></tr>
          <tr><td><strong>Options Stylophone</strong></td><td><kbd>O</kbd> · <kbd>P</kbd></td><td>Visibles quand le Stylophone est choisi : active/désactive les <strong>Notes glissées</strong> (portamento) et le <strong>Vibrato</strong> rétro.</td></tr>
        </tbody>
      </table>

      <h3>Étage 3 — Boucle 16 temps &amp; Effets sonores</h3>
      <table>
        <thead>
          <tr><th>Élément</th><th>Raccourci</th><th>À quoi ça sert</th></tr>
        </thead>
        <tbody>
          <tr><td><strong>16 cases (4 × 4)</strong></td><td><kbd>←</kbd> <kbd>→</kbd> (curseur) + <kbd>L</kbd> (cocher/retirer) · <kbd>M</kbd> piste batterie</td><td>Représentent 1 mesure de 4 temps découpée en 16 pas. Déplacez le curseur avec <kbd>←</kbd><kbd>→</kbd> et appuyez sur <kbd>L</kbd> pour ajouter ou retirer un son (ou cliquez).</td></tr>
          <tr><td><strong>Annuler</strong></td><td><kbd>B</kbd> (ou <kbd>Ctrl+Z</kbd>)</td><td>Revient en arrière si vous avez fait une erreur (jusqu'à 25 retours en arrière).</td></tr>
          <tr><td><strong>Effacer piste / Tout effacer</strong></td><td><kbd>Retour ⌫</kbd> · <kbd>Suppr</kbd> (ou <kbd>Shift+⌫</kbd>)</td><td>Vide uniquement l'instrument en cours (<kbd>⌫</kbd>), ou vide toute la boucle (<kbd>Suppr</kbd>).</td></tr>
          <tr><td><strong>Vitesse (BPM)</strong></td><td><kbd>↓</kbd> / <kbd>↑</kbd></td><td>Règle la vitesse du morceau (de 60 = très lent à 165 = très rapide).</td></tr>
          <tr><td><strong>Réverbe</strong></td><td><kbd>,</kbd> / <kbd>.</kbd> (AZERTY : <kbd>;</kbd> / <kbd>:</kbd>)</td><td>Ajoute un écho naturel de salle de concert (donne de la chaleur aux vrais instruments).</td></tr>
          <tr><td><strong>Filtre</strong></td><td><kbd>;</kbd> / <kbd>'</kbd> (AZERTY : <kbd>M</kbd> / <kbd>ù</kbd>)</td><td>À 100 % le son est brillant et clair ; en baissant vers 40–60 %, le son devient doux, rond et feutré (effet Lo-Fi).</td></tr>
          <tr><td><strong>Effet haché</strong></td><td>Maintenir <kbd>U</kbd></td><td>Découpe le son en rythme façon Pocket Operator tant que vous maintenez appuyé.</td></tr>
          <tr><td><strong>Montée filtre</strong></td><td>Maintenir <kbd>I</kbd></td><td>Crée une montée en tension avant un refrain : relâchez pile sur le temps 1 !</td></tr>
        </tbody>
      </table>

      <h3>Étage 4 — Accords, Arpégiateur, Mélodie, Batterie &amp; Bruitages</h3>
      <table>
        <thead>
          <tr><th>Zone</th><th>QWERTY</th><th>AZERTY</th><th>Rôle</th></tr>
        </thead>
        <tbody>
          <tr><td><strong>6 Accords faciles</strong></td><td><kbd>Q</kbd> <kbd>W</kbd> <kbd>E</kbd> <kbd>R</kbd> <kbd>T</kbd> <kbd>Y</kbd></td><td><kbd>A</kbd> <kbd>Z</kbd> <kbd>E</kbd> <kbd>R</kbd> <kbd>T</kbd> <kbd>Y</kbd></td><td>Joue un accord harmonieux complet en 1 seule touche (ou 6 rythmes doubles sur la Batterie, ou 5 vitesses + Micro sur les Bruitages).</td></tr>
          <tr><td><strong>Arpégiateur</strong></td><td colspan="2">Touche <kbd>V</kbd> (<strong>Normal · Arpège ↑ · Arpège ↕ · Rythme</strong>)</td><td>Maintenez une touche d'accord appuyée : KlaSynth égrène les notes automatiquement au rythme du BPM !</td></tr>
          <tr><td><strong>8 Notes / Batterie / Bruitages</strong></td><td><kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> <kbd>F</kbd> <kbd>G</kbd> <kbd>H</kbd> <kbd>J</kbd> <kbd>K</kbd></td><td><kbd>Q</kbd> <kbd>S</kbd> <kbd>D</kbd> <kbd>F</kbd> <kbd>G</kbd> <kbd>H</kbd> <kbd>J</kbd> <kbd>K</kbd></td><td>Joue la mélodie note par note, les 8 éléments de batterie, ou vos 8 bruitages enregistrés. Sur l'écran tactile, glissez le doigt pour faire un glissando !</td></tr>
          <tr><td><strong>Octave (-1 / 0 / +1)</strong></td><td><kbd>Z</kbd> / <kbd>X</kbd></td><td><kbd>W</kbd> / <kbd>X</kbd></td><td>Rend la mélodie plus grave ou plus aiguë.</td></tr>
        </tbody>
      </table>

      <h3>Mode MIDI (touche <kbd>Tab</kbd> — tout modifier au clavier)</h3>
      <ul>
        <li><strong>Changer de vue :</strong> appuyez sur <kbd>V</kbd> pour basculer entre <strong>Toutes les pistes</strong> (tous les instruments superposés) et <strong>Grille des notes</strong> (piano roll de l'instrument actif).</li>
        <li><strong>Naviguer et ajouter :</strong> utilisez <kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> pour déplacer le curseur sur la grille, puis <kbd>A</kbd> (AZERTY : <kbd>Q</kbd>) pour ajouter ou choisir une note.</li>
        <li><strong>Retoucher la note sélectionnée :</strong> <kbd>J</kbd> / <kbd>L</kbd> (ou <kbd>Shift+←→</kbd>) déplace plus tôt / plus tard · <kbd>K</kbd> / <kbd>I</kbd> (ou <kbd>Shift+↓↑</kbd>) descend / monte la note · <kbd>D</kbd> change la durée · <kbd>F</kbd> écoute · <kbd>G</kbd> copie · <kbd>Suppr</kbd> ou <kbd>⌫</kbd> supprime · <kbd>B</kbd> annule.</li>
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
          <strong>Jouez avec l'expressivité des vrais instruments :</strong>
          <ul>
            <li>Sur le <strong>Violon, Violoncelle, Trombone, Saxo, Flûte, Accordéon, Orgue et Nappe</strong>, <em>maintenez la touche appuyée</em> pour prolonger la note comme avec un vrai archet ou un vrai souffle.</li>
            <li>Activez <strong>Arpège ↑</strong> ou <strong>Arpège ↕</strong> sur la <strong>Harpe</strong>, le <strong>Kalimba</strong> ou le <strong>Piano</strong> pour obtenir instantanément un accompagnement fluide sans effort.</li>
            <li>Pour les transitions en direct, maintenez <strong>Montée filtre (I)</strong> sur les temps 13 à 16, puis relâchez pile sur le temps 1 !</li>
          </ul>
        </li>
      </ol>
      <div class="tip">
        <strong>Astuce audio sur téléphone Android :</strong> votre <strong>clavier Bluetooth</strong> n'a quasiment aucune latence, mais des <em>écouteurs Bluetooth</em> peuvent ajouter un petit décalage sonore. Pour jouer le plus confortablement possible en direct, utilisez de préférence les haut-parleurs du téléphone ou un casque filaire.
      </div>
    </section>

    <!-- 4. 5 EXEMPLES DE MUSIQUES POUR COMMENCER -->
    <section class="card">
      <h2>4. 5 exemples de musiques faciles pour commencer tout de suite</h2>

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
          <span class="example-title">5. Création Originale avec vos Bruitages (Voix / Micro)</span>
          <span class="example-meta">Gamme : Sol Majeur · 96 BPM · Réverbe 25%</span>
        </div>
        <ul>
          <li>Ouvrez <strong>Bruitages (Micro)</strong> : enregistrez un claquement de doigts sur la case 1, un petit mot ou un « hey ! » sur la case 2, et un bruit d'objet (verre, stylo…) sur la case 3.</li>
          <li>Sélectionnez l'instrument <strong>Bruitages</strong>, placez votre claquement sur les cases <strong>5</strong> et <strong>13</strong>, et votre « hey ! » sur la case <strong>15</strong>.</li>
          <li>Ajoutez par-dessus un <strong>Piano électrique</strong> avec les accords <strong>G → Em → C → D</strong> (<kbd>Q</kbd> → <kbd>Y</kbd> → <kbd>R</kbd> → <kbd>T</kbd>).</li>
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
  </main>
</body>
</html>`;
}

export function downloadKlaSynthGuide(): void {
  const html = buildKlaSynthGuideHtml();
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerBlobDownload(blob, 'Guide-Complet-KlaSynth.html');
}
