import { triggerBlobDownload } from './wavExport';

function renderStepGrid(
  label: string,
  activeSteps: number[],
  accentColor: string
): string {
  const cells = Array.from({ length: 16 }, (_, idx) => {
    const stepNum = idx + 1;
    const isOn = activeSteps.includes(stepNum);
    const beatBorder = idx > 0 && idx % 4 === 0 ? ' beat-start' : '';
    return `<span class="step-cell${isOn ? ' on' : ''}${beatBorder}"${
      isOn ? ` style="background:${accentColor};border-color:${accentColor};color:#fff;"` : ''
    }>${stepNum}</span>`;
  }).join('');

  return `<div class="step-row">
    <span class="step-label">${label}</span>
    <div class="step-grid">${cells}</div>
  </div>`;
}

export function buildKlaSynthTutorialsHtml(): string {
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Cahier de 5 Tutos &amp; Grand Medley Remix — KlaSynth</title>
  <style>
    :root {
      --bg: #d8e0e8;
      --surface: #f4f7fa;
      --deck: #e7eef5;
      --border: #bdcad7;
      --ink: #17212e;
      --muted: #475569;
      --blue: #0284c7;
      --green: #059669;
      --amber: #d97706;
      --purple: #7c3aed;
      --rose: #e11d48;
      --slate: #1e293b;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      padding: 22px 14px 56px;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.55;
    }
    .page {
      max-width: 920px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .hero {
      background: linear-gradient(135deg, #17212e 0%, #1e3a5f 100%);
      color: #fff;
      border-radius: 20px;
      padding: 24px 26px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      box-shadow: 0 10px 28px rgba(23, 33, 46, 0.16);
    }
    .hero-top {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 14px;
    }
    .hero h1 {
      margin: 0 0 6px;
      font-size: 26px;
      letter-spacing: -0.02em;
    }
    .hero p {
      margin: 0;
      color: #cbd5e1;
      font-size: 14px;
      max-width: 620px;
    }
    .hero-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .btn {
      border: none;
      border-radius: 10px;
      padding: 9px 14px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      transition: transform 0.1s ease, opacity 0.15s ease;
    }
    .btn:hover { opacity: 0.92; transform: translateY(-1px); }
    .btn-primary { background: #38bdf8; color: #0f172a; }
    .btn-light { background: rgba(255,255,255,0.16); color: #fff; border: 1px solid rgba(255,255,255,0.28); }
    .toc {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(155px, 1fr));
      gap: 8px;
    }
    .toc a {
      text-decoration: none;
      background: rgba(255,255,255,0.1);
      border: 1px solid rgba(255,255,255,0.2);
      color: #fff;
      border-radius: 12px;
      padding: 9px 11px;
      font-size: 12.5px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .toc a:hover { background: rgba(255,255,255,0.18); }
    .toc-lvl { font-size: 10.5px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; color: #7dd3fc; }
    .toc-name { font-weight: 700; }

    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 22px 24px;
      box-shadow: 0 2px 10px rgba(23, 33, 46, 0.05);
    }
    .tuto-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-bottom: 12px;
      margin-bottom: 14px;
      border-bottom: 2px solid var(--deck);
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 8px;
      font-size: 11.5px;
      font-weight: 800;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      color: #fff;
    }
    .tuto-title {
      margin: 6px 0 4px;
      font-size: 21px;
      letter-spacing: -0.015em;
    }
    .tuto-sub {
      margin: 0;
      color: var(--muted);
      font-size: 13.5px;
    }
    .specs {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 14px;
    }
    .spec-box {
      background: var(--deck);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 6px 11px;
      font-size: 12.5px;
      font-weight: 700;
    }
    .spec-box span {
      color: var(--muted);
      font-weight: 600;
      margin-right: 4px;
    }
    h3 {
      margin: 16px 0 8px;
      font-size: 15px;
      color: var(--ink);
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .step-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .step-item {
      background: #fff;
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 10px 13px;
      display: flex;
      align-items: flex-start;
      gap: 10px;
      font-size: 13.8px;
    }
    .step-item.done {
      background: #ecfdf5;
      border-color: #6ee7b7;
    }
    .step-item input[type="checkbox"] {
      width: 18px;
      height: 18px;
      margin-top: 2px;
      accent-color: var(--green);
      cursor: pointer;
      flex-shrink: 0;
    }
    .step-body { flex: 1; min-width: 0; }
    kbd {
      display: inline-block;
      padding: 1px 7px;
      border-radius: 6px;
      background: var(--deck);
      border: 1px solid #94a3b8;
      border-bottom-width: 2px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12.5px;
      font-weight: 800;
      color: var(--ink);
      margin: 0 1px;
    }
    kbd.chord { background: #e0f2fe; border-color: #0284c7; color: #0c4a6e; }
    kbd.note { background: #d1fae5; border-color: #059669; color: #065f46; }
    kbd.inst { background: #ede9fe; border-color: #7c3aed; color: #4c1d95; }
    kbd.fx { background: #fef3c7; border-color: #d97706; color: #78350f; }

    .note-strip {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 9px;
      padding: 5px 9px;
      margin: 5px 0 3px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
    }
    .note-caption {
      display: block;
      font-size: 12px;
      color: var(--muted);
      margin-top: 2px;
    }
    .beat-box {
      background: var(--deck);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 10px 12px;
      margin-top: 8px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .step-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .step-label {
      width: 92px;
      font-size: 12px;
      font-weight: 800;
      color: var(--ink);
      flex-shrink: 0;
    }
    .step-grid {
      display: grid;
      grid-template-columns: repeat(16, minmax(18px, 1fr));
      gap: 3px;
      flex: 1;
      min-width: 280px;
    }
    .step-cell {
      height: 24px;
      border-radius: 5px;
      border: 1px solid #cbd5e1;
      background: #fff;
      font-size: 10.5px;
      font-weight: 700;
      color: #64748b;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .step-cell.beat-start { margin-left: 3px; }

    .tip {
      background: #e0f2fe;
      border: 1px solid #7dd3fc;
      border-radius: 12px;
      padding: 10px 14px;
      font-size: 13.2px;
      margin-top: 10px;
    }
    .tip.gold {
      background: #fef3c7;
      border-color: #f59e0b;
    }
    .tip.creative {
      background: #f3e8ff;
      border-color: #c084fc;
    }
    .act-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 10px;
      margin: 10px 0 14px;
    }
    .act-card {
      background: var(--deck);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 10px 12px;
      font-size: 12.8px;
    }
    .act-card strong { display: block; font-size: 13.5px; margin-bottom: 3px; }
    .mixer-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 8px;
      margin-top: 8px;
    }
    .mixer-slot {
      background: #fff;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 8px 10px;
      font-size: 12.5px;
    }
    .mixer-slot strong { display: block; font-size: 13px; }
    .progress-bar {
      background: rgba(255,255,255,0.14);
      border-radius: 10px;
      padding: 8px 12px;
      font-size: 12.5px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .progress-track {
      flex: 1;
      height: 8px;
      border-radius: 99px;
      background: rgba(255,255,255,0.2);
      overflow: hidden;
    }
    .progress-fill {
      height: 100%;
      width: 0%;
      background: #34d399;
      transition: width 0.2s ease;
    }
    @media print {
      body { background: #fff; padding: 0; }
      .hero-actions, .toc, .progress-bar { display: none !important; }
      .card { break-inside: avoid; box-shadow: none; border-color: #cbd5e1; }
    }
  </style>
</head>
<body>
  <main class="page">
    <!-- EN-TETE -->
    <header class="hero">
      <div class="hero-top">
        <div>
          <h1>Cahier de 5 Tutos &amp; Grand Medley Remix</h1>
          <p>5 créations musicales progressives sur <strong>KlaSynth</strong> — du tout premier air célèbre super facile jusqu'au <strong>Grand Medley Remix Moderne</strong> (<em>Mistral Gagnant × Sweet Dreams × La Bonne du Curé</em>). Coche chaque étape au fur et à mesure !</p>
        </div>
        <div class="hero-actions">
          <button class="btn btn-primary" id="layoutBtn" onclick="toggleLayout()">Clavier : AZERTY</button>
          <button class="btn btn-light" onclick="window.print()">Imprimer / PDF</button>
          <button class="btn btn-light" onclick="resetProgress()">Réinitialiser coches</button>
        </div>
      </div>

      <div class="progress-bar">
        <span id="progressText">Progression : 0 %</span>
        <div class="progress-track"><div class="progress-fill" id="progressFill"></div></div>
      </div>

      <nav class="toc">
        <a href="#tuto1"><span class="toc-lvl">★ Niveau 1 · Facile</span><span class="toc-name">L'Hymne à la Joie Pop</span></a>
        <a href="#tuto2"><span class="toc-lvl">★★ Niveau 2 · Intermédiaire</span><span class="toc-name">Bella Ciao Électro</span></a>
        <a href="#tuto3"><span class="toc-lvl">★★★ Niveau 3 · Avancé</span><span class="toc-name">Amélie × Daft Punk</span></a>
        <a href="#tuto4"><span class="toc-lvl">★★★★ Niveau 4 · Expert</span><span class="toc-name">Interstellar × Techno</span></a>
        <a href="#tuto5"><span class="toc-lvl">★★★★★ Niveau 5 · Maître</span><span class="toc-name">Medley Renaud × Sweet Dreams × Curé</span></a>
      </nav>
    </header>

    <!-- RAPPEL EXPRESS -->
    <section class="card">
      <h2 style="margin:0 0 8px;font-size:17px;">Rappel express avant de démarrer (valable pour les 5 tutos)</h2>
      <div class="specs" style="margin-bottom:8px;">
        <div class="spec-box"><span>Nouveau morceau :</span><kbd>9</kbd> → <strong>Nouveau</strong></div>
        <div class="spec-box"><span>Lecture / Stop :</span><kbd>Espace</kbd></div>
        <div class="spec-box"><span>Annuler 1 erreur :</span>Appui rapide <kbd>Shift</kbd></div>
        <div class="spec-box"><span>Effacer 1 piste :</span><kbd>⌫ Retour arrière</kbd></div>
        <div class="spec-box"><span>Enchaîner A→D :</span><kbd>*</kbd> (ou bouton <strong>A→D</strong>)</div>
        <div class="spec-box"><span>Octave -1 / +1 :</span><kbd data-az="W" data-qw="Z">W</kbd> / <kbd>X</kbd></div>
      </div>
      <div class="tip">
        <strong>Règle d'or KlaSynth :</strong> Pour enregistrer tranquillement sans que la barre défile, active le mode <strong>Pas à pas</strong> (<kbd>Shift</kbd>+<kbd>Entrée</kbd>). Pour cocher la <strong>Batterie</strong> ou la <strong>Techno</strong> à la souris sur les 16 cases, pense toujours à <strong>désactiver Pas à pas</strong> avant de cliquer !
      </div>
    </section>

    <!-- ========================================================= -->
    <!-- NIVEAU 1 -->
    <!-- ========================================================= -->
    <section class="card" id="tuto1">
      <div class="tuto-header">
        <div>
          <span class="badge" style="background:var(--green);">★ Niveau 1 · Facile</span>
          <h2 class="tuto-title">1. L'Hymne à la Joie — Version Pop Lumineuse</h2>
          <p class="tuto-sub">L'air le plus célèbre de Beethoven, 100 % exact sur 2 sections avec une batterie pop toute simple. Parfait pour maîtriser le Mode Pas à pas !</p>
        </div>
      </div>

      <div class="specs">
        <div class="spec-box"><span>Gamme :</span>Do Majeur (Lumineux)</div>
        <div class="spec-box"><span>BPM :</span>104</div>
        <div class="spec-box"><span>Réverbe :</span>35 %</div>
        <div class="spec-box"><span>Sections :</span>A → B (enchaînement A→D ON)</div>
        <div class="spec-box"><span>Instruments :</span>Piano · Guitare folk · Batterie</div>
      </div>

      <h3>Étape 1 — Prépare ta scène &amp; pose les accords (Piano)</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t1-1" />
          <div class="step-body">
            Ouvre <strong>Morceaux (<kbd>9</kbd>)</strong> → clique <strong>Nouveau</strong>. Choisis la gamme <strong>Do Majeur</strong>, règle le <strong>BPM sur 104</strong>, la <strong>Réverbe sur 35 %</strong> et allume <strong>A→D</strong>.
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t1-2" />
          <div class="step-body">
            Appuie sur <kbd class="inst">1</kbd> (<strong>Piano</strong>), active <strong>Pas à pas</strong> et choisis la durée <strong>2t</strong> (8 cases).
            <br />• En <strong>Section A</strong>, clique <strong>case 1</strong> → tape <kbd class="chord" data-az="A" data-qw="Q">A</kbd> (Do) puis <kbd class="chord">T</kbd> (Sol).
            <br />• En <strong>Section B</strong>, clique <strong>case 1</strong> → tape <kbd class="chord" data-az="A" data-qw="Q">A</kbd> (Do), passe la durée sur <strong>1t</strong> → tape <kbd class="chord">T</kbd> (Sol) puis <kbd class="chord" data-az="A" data-qw="Q">A</kbd> (Do).
          </div>
        </li>
      </ul>

      <h3>Étape 2 — Enregistre la mélodie culte (Guitare folk)</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t1-3" />
          <div class="step-body">
            Appuie sur <kbd class="inst">2</kbd> → appuie sur <kbd>7</kbd> (<em>30 sons</em>) → choisis <strong>Guitare folk</strong> (dans <em>Cordes &amp; Guitares</em>). Active <strong>Chœur</strong> dessus et mets la durée Pas à pas sur <strong>½t</strong>.
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t1-4" />
          <div class="step-body">
            En <strong>Section A</strong>, clique <strong>case 1</strong> et tape ces 8 notes :
            <div class="note-strip">
              <kbd class="note">D</kbd> <kbd class="note">D</kbd> <kbd class="note">F</kbd> <kbd class="note">G</kbd> ·
              <kbd class="note">G</kbd> <kbd class="note">F</kbd> <kbd class="note">D</kbd> <kbd class="note">S</kbd>
            </div>
            <span class="note-caption">Mi · Mi · Fa · Sol — Sol · Fa · Mi · Ré</span>
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t1-5" />
          <div class="step-body">
            En <strong>Section B</strong>, clique <strong>case 1</strong> et tape ces 7 notes + 1 silence (<kbd>Shift</kbd>+<kbd>Espace</kbd>) :
            <div class="note-strip">
              <kbd class="note" data-az="Q" data-qw="A">Q</kbd> <kbd class="note" data-az="Q" data-qw="A">Q</kbd> <kbd class="note">S</kbd> <kbd class="note">D</kbd> ·
              <kbd class="note">S</kbd> <kbd class="note" data-az="Q" data-qw="A">Q</kbd> <kbd class="note" data-az="Q" data-qw="A">Q</kbd> <kbd class="fx">Silence</kbd>
            </div>
            <span class="note-caption">Do · Do · Ré · Mi — Ré · Do · Do — (pause)</span>
          </div>
        </li>
      </ul>

      <h3>Étape 3 — Ajoute la Batterie pop (en A et en B)</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t1-6" />
          <div class="step-body">
            <strong>Désactive Pas à pas</strong>, appuie sur <kbd class="inst">6</kbd> (<strong>Batterie</strong>) et coche ce rythme dans la <strong>Section A</strong> puis dans la <strong>Section B</strong> :
            <div class="beat-box">
              ${renderStepGrid('Grosse c.', [1, 9], '#16a34a')}
              ${renderStepGrid('Caisse cl.', [5, 13], '#0284c7')}
              ${renderStepGrid('Charley', [1, 3, 5, 7, 9, 11, 13, 15], '#d97706')}
            </div>
          </div>
        </li>
      </ul>
      <div class="tip">
        <strong>Bravo !</strong> Clique sur <strong>A</strong> puis appuie sur <kbd>Espace</kbd>. Tu peux aussi essayer de remplacer la Guitare par la <strong>Flûte</strong> ou la <strong>Harpe</strong> pour changer l'ambiance !
      </div>
    </section>

    <!-- ========================================================= -->
    <!-- NIVEAU 2 -->
    <!-- ========================================================= -->
    <section class="card" id="tuto2">
      <div class="tuto-header">
        <div>
          <span class="badge" style="background:var(--blue);">★★ Niveau 2 · Intermédiaire</span>
          <h2 class="tuto-title">2. Bella Ciao — Remix Cinéma, Basse &amp; Impro Perso</h2>
          <p class="tuto-sub">Le refrain mythique revisité avec une grosse basse grave, un accordéon moderne et ta toute première partie de création libre en Section C !</p>
        </div>
      </div>

      <div class="specs">
        <div class="spec-box"><span>Gamme :</span>La Mineur (Mélancolique)</div>
        <div class="spec-box"><span>BPM :</span>112</div>
        <div class="spec-box"><span>Réverbe :</span>42 %</div>
        <div class="spec-box"><span>Sections :</span>A → B → C</div>
        <div class="spec-box"><span>Instruments :</span>Piano · Accordéon · Basse Synthé · Batterie</div>
      </div>

      <h3>Étape 1 — Les accords dramatiques (Piano, Pas à pas durée 2t)</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t2-1" />
          <div class="step-body">
            Nouveau morceau (<kbd>9</kbd>), gamme <strong>La Mineur</strong>, <strong>BPM 112</strong>, <strong>Réverbe 42 %</strong>, <strong>A→D</strong> allumé. Sur <kbd class="inst">1</kbd> (<strong>Piano</strong>, <strong>Chœur</strong> ON), durée <strong>2t</strong> :
            <br />• <strong>Section A</strong> (case 1) : <kbd class="chord" data-az="A" data-qw="Q">A</kbd> (Am) puis <kbd class="chord" data-az="A" data-qw="Q">A</kbd> (Am).
            <br />• <strong>Section B</strong> (case 1) : <kbd class="chord">E</kbd> (Dm) puis <kbd class="chord" data-az="A" data-qw="Q">A</kbd> (Am).
            <br />• <strong>Section C</strong> (case 1) : <kbd class="chord">R</kbd> (Em) puis <kbd class="chord" data-az="A" data-qw="Q">A</kbd> (Am).
          </div>
        </li>
      </ul>

      <h3>Étape 2 — Le thème « Bella Ciao » (Accordéon + Écho, durée ½t)</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t2-2" />
          <div class="step-body">
            Appuie sur <kbd class="inst">2</kbd> → <kbd>7</kbd> → choisis <strong>Accordéon</strong> (dans <em>Vents &amp; Cuivres</em>) et allume <strong>Écho</strong>. Durée Pas à pas : <strong>½t</strong>.
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t2-3" />
          <div class="step-body">
            <strong>Section A</strong> (case 1 — l'appel mystérieux) :
            <div class="note-strip">
              <kbd class="note" data-az="Q" data-qw="A">Q</kbd> <kbd class="note">S</kbd> <kbd class="note">D</kbd> <kbd class="note" data-az="Q" data-qw="A">Q</kbd> ·
              <kbd class="fx">Silence</kbd> <kbd class="note" data-az="Q" data-qw="A">Q</kbd> <kbd class="note">S</kbd> <kbd class="note">D</kbd>
            </div>
            <span class="note-caption">La · Si · Do · La — (pause) · La · Si · Do…</span>
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t2-4" />
          <div class="step-body">
            <strong>Section B</strong> (case 1 — « O bella ciao ! ») :
            <div class="note-strip">
              <kbd class="note">F</kbd> <kbd class="note">G</kbd> <kbd class="note">H</kbd> <kbd class="note">H</kbd> ·
              <kbd class="note">H</kbd> <kbd class="note">G</kbd> <kbd class="note">F</kbd> <kbd class="note">H</kbd>
            </div>
            <span class="note-caption">Ré · Mi · Fa · Fa — Fa · Mi · Ré · Fa</span>
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t2-5" />
          <div class="step-body">
            <strong>Section C</strong> (case 1 — « Bella ciao, ciao, ciao ! ») :
            <div class="note-strip">
              <kbd class="note">G</kbd> <kbd class="note">F</kbd> <kbd class="note">D</kbd> <kbd class="note">S</kbd> ·
              <kbd class="note">G</kbd> <kbd class="note">D</kbd> <kbd class="note">S</kbd> <kbd class="note" data-az="Q" data-qw="A">Q</kbd>
            </div>
            <span class="note-caption">Mi · Ré · Do · Si — Mi · Do · Si · La</span>
          </div>
        </li>
      </ul>

      <h3>Étape 3 — Grosse Basse moderne + Batterie nerveuse</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t2-6" />
          <div class="step-body">
            Sur <kbd class="inst">4</kbd> → <kbd>7</kbd> → choisis <strong>Basse Synthé</strong>. Appuie 1 fois sur <kbd data-az="W" data-qw="Z">W</kbd> (<strong>Octave -1</strong>), durée <strong>1t</strong> :
            <br />• <strong>Section B</strong> (case 1) : <kbd class="note">F</kbd> · <kbd class="note">F</kbd> · <kbd class="note" data-az="Q" data-qw="A">Q</kbd> · <kbd class="note" data-az="Q" data-qw="A">Q</kbd>
            <br />• <strong>Section C</strong> (case 1) : <kbd class="note">G</kbd> · <kbd class="note">G</kbd> · <kbd class="note" data-az="Q" data-qw="A">Q</kbd> · <kbd class="note" data-az="Q" data-qw="A">Q</kbd>
            <br />Puis appuie sur <kbd>X</kbd> pour remettre l'Octave à <strong>0</strong>.
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t2-7" />
          <div class="step-body">
            <strong>Désactive Pas à pas</strong>, appuie sur <kbd class="inst">6</kbd> (<strong>Batterie</strong>). Laisse la Section A calme (juste Charley sur 1, 5, 9, 13), puis coche ce groove en <strong>B et C</strong> :
            <div class="beat-box">
              ${renderStepGrid('Grosse c.', [1, 5, 9, 13], '#16a34a')}
              ${renderStepGrid('Caisse cl.', [5, 13], '#0284c7')}
              ${renderStepGrid('Charley', [3, 7, 11, 15], '#d97706')}
            </div>
          </div>
        </li>
      </ul>

      <div class="tip creative">
        <strong>Ta touche créative !</strong> Choisis le <strong>Violon (<kbd class="inst">3</kbd>)</strong>, monte en <strong>Octave +1 (<kbd>X</kbd>)</strong>, lance Lecture (<kbd>Espace</kbd>) + Enregistrer (<kbd>Entrée</kbd>) et ajoute 3 ou 4 longues notes tenues libres sur <kbd class="note">G</kbd>, <kbd class="note">H</kbd> et <kbd class="note">K</kbd> pendant la Section C !
      </div>
    </section>

    <!-- ========================================================= -->
    <!-- NIVEAU 3 -->
    <!-- ========================================================= -->
    <section class="card" id="tuto3">
      <div class="tuto-header">
        <div>
          <span class="badge" style="background:var(--amber);">★★★ Niveau 3 · Avancé</span>
          <h2 class="tuto-title">3. Amélie Poulain × French Touch (Daft Punk Style)</h2>
          <p class="tuto-sub">Le mélange poésie + électro : une intro féerique à la Harpe arpégée qui bascule en gros remix French Touch avec Stylophone rock et effets DJ en direct !</p>
        </div>
      </div>

      <div class="specs">
        <div class="spec-box"><span>Gamme :</span>Mi Mineur (Nocturne)</div>
        <div class="spec-box"><span>BPM :</span>96</div>
        <div class="spec-box"><span>Réverbe :</span>40 %</div>
        <div class="spec-box"><span>Sections :</span>A → B → C → D (4 actes)</div>
        <div class="spec-box"><span>Instruments :</span>Piano · Harpe (Arpège) · Synthé Solo · Basse · Stylophone · Batterie</div>
      </div>

      <h3>Étape 1 — Intro féerique A &amp; B (Piano + Synthé Solo + Harpe arpégée)</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t3-1" />
          <div class="step-body">
            Nouveau morceau (<kbd>9</kbd>), gamme <strong>Mi Mineur</strong>, <strong>BPM 96</strong>, <strong>Réverbe 40 %</strong>, <strong>A→D</strong> allumé.
            <br />En mode <strong>Pas à pas (2t)</strong> sur <kbd class="inst">1</kbd> (<strong>Piano</strong>, <strong>Chœur</strong> ON) :
            <br />• <strong>Sections A &amp; C</strong> : <kbd class="chord" data-az="A" data-qw="Q">A</kbd> (Em) puis <kbd class="chord" data-az="Z" data-qw="W">Z</kbd> (G).
            <br />• <strong>Sections B &amp; D</strong> : <kbd class="chord">R</kbd> (Bm) puis <kbd class="chord">Y</kbd> (D).
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t3-2" />
          <div class="step-body">
            Sur <kbd class="inst">3</kbd> → <kbd>7</kbd> → choisis <strong>Synthé Solo</strong> (<strong>Écho</strong> + <strong>Chœur</strong> ON), durée <strong>½t</strong> :
            <br />• <strong>Section A</strong> (case 1) : <span class="note-strip"><kbd class="note">D</kbd> <kbd class="note">S</kbd> <kbd class="note">D</kbd> <kbd class="note">G</kbd> · <kbd class="note">D</kbd> <kbd class="note">S</kbd> <kbd class="note">D</kbd> <kbd class="note">J</kbd></span>
            <br />• <strong>Section B</strong> (case 1) : <span class="note-strip"><kbd class="note">S</kbd> <kbd class="note" data-az="Q" data-qw="A">Q</kbd> <kbd class="note">S</kbd> <kbd class="note">G</kbd> · <kbd class="note">S</kbd> <kbd class="note" data-az="Q" data-qw="A">Q</kbd> <kbd class="note">S</kbd> <kbd class="note">F</kbd></span>
            <br />• Appuie sur <kbd>X</kbd> (<strong>Octave +1</strong>) et rejoue exactement la même chose en <strong>C</strong> et en <strong>D</strong> ! Puis <kbd data-az="W" data-qw="Z">W</kbd> pour revenir à <strong>0</strong>.
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t3-3" />
          <div class="step-body">
            <strong>La magie de l'Arpégiateur :</strong> Sur <kbd class="inst">2</kbd> → <kbd>7</kbd> → choisis <strong>Harpe</strong>. Désactive Pas à pas, appuie sur <kbd class="fx">V</kbd> jusqu'à afficher <strong>Arpège ↑</strong> !
            <br />Clique sur la section <strong>B</strong>, appuie sur <kbd>Espace</kbd> + <kbd>Entrée</kbd> (Rec) et <strong>maintiens</strong> <kbd class="chord">R</kbd> (temps 1 à 8) puis <kbd class="chord">Y</kbd> (temps 9 à 16) : la Harpe tisse toute seule une pluie de notes magique ! Appuie sur <kbd>V</kbd> pour revenir en <strong>Normal</strong> après.
          </div>
        </li>
      </ul>

      <h3>Étape 2 — Le virage French Touch en C et D (Basse + Stylophone + Beat Club)</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t3-4" />
          <div class="step-body">
            Sur <kbd class="inst">4</kbd> → <kbd>7</kbd> → <strong>Basse Synthé</strong> (<strong>Pas à pas</strong> ON, durée <strong>1t</strong>, <strong>Octave -1</strong> avec <kbd data-az="W" data-qw="Z">W</kbd>) :
            <br />• <strong>Section C</strong> : <kbd class="note" data-az="Q" data-qw="A">Q</kbd> · <kbd class="note" data-az="Q" data-qw="A">Q</kbd> · <kbd class="note">D</kbd> · <kbd class="note">D</kbd>
            <br />• <strong>Section D</strong> : <kbd class="note">G</kbd> · <kbd class="note">G</kbd> · <kbd class="note">J</kbd> · <kbd class="note">J</kbd> (puis <kbd>X</kbd> pour revenir à <strong>0</strong>).
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t3-5" />
          <div class="step-body">
            <strong>La contre-mélodie électro-rock :</strong> Choisis le <strong>Stylophone (<kbd class="inst">5</kbd>)</strong>, active <strong>Rock</strong> + <strong>Écho</strong>. En <strong>Section D</strong> (Pas à pas <strong>¼t</strong>, case 1), crée une réponse rythmée façon robot :
            <div class="note-strip">
              <kbd class="note" data-az="Q" data-qw="A">Q</kbd> <kbd class="fx">Sil.</kbd> <kbd class="note">D</kbd> <kbd class="fx">Sil.</kbd> ·
              <kbd class="note">G</kbd> <kbd class="fx">Sil.</kbd> <kbd class="note">K</kbd> <kbd class="fx">Sil.</kbd> ·
              <kbd class="note">J</kbd> <kbd class="fx">Sil.</kbd> <kbd class="note">G</kbd> <kbd class="fx">Sil.</kbd> ·
              <kbd class="note">F</kbd> <kbd class="note">D</kbd> <kbd class="note">S</kbd> <kbd class="note" data-az="Q" data-qw="A">Q</kbd>
            </div>
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t3-6" />
          <div class="step-body">
            <strong>Désactive Pas à pas</strong>, appuie sur <kbd class="inst">6</kbd> (<strong>Batterie</strong>) et coche ce groove disco-électro en <strong>C et D</strong> :
            <div class="beat-box">
              ${renderStepGrid('Grosse c.', [1, 5, 9, 13], '#16a34a')}
              ${renderStepGrid('Claquement', [5, 13], '#ec4899')}
              ${renderStepGrid('Charley', [3, 7, 11, 15], '#d97706')}
            </div>
          </div>
        </li>
      </ul>
      <div class="tip gold">
        <strong>Effet DJ en direct !</strong> Lance Lecture (<kbd>Espace</kbd>). À la fin de la <strong>Section B</strong> (cases 13 à 16), maintiens <kbd class="fx">I</kbd> (<strong>Montée filtre</strong>) et relâche pile sur la case 1 de la Section C ! À la fin de D, maintiens <kbd class="fx">U</kbd> (<strong>Effet haché</strong>) !
      </div>
    </section>

    <!-- ========================================================= -->
    <!-- NIVEAU 4 -->
    <!-- ========================================================= -->
    <section class="card" id="tuto4">
      <div class="tuto-header">
        <div>
          <span class="badge" style="background:var(--purple);">★★★★ Niveau 4 · Expert</span>
          <h2 class="tuto-title">4. Odyssée Interstellar × Techno Berlin (+ ta Voix au Micro !)</h2>
          <p class="tuto-sub">Un voyage spatial inspiré d'Hans Zimmer qui décolle grâce à ta propre voix enregistrée au micro et explose en Techno Boum-Boum cinématique !</p>
        </div>
      </div>

      <div class="specs">
        <div class="spec-box"><span>Gamme :</span>Ré Mineur (Cinématique)</div>
        <div class="spec-box"><span>BPM :</span>124</div>
        <div class="spec-box"><span>Réverbe :</span>55 %</div>
        <div class="spec-box"><span>Sections :</span>A → B → C → D</div>
        <div class="spec-box"><span>Instruments :</span>Piano · Violoncelle · Violon · Bruitages Micro · Trombone · Techno Boum-Boum</div>
      </div>

      <h3>Étape 1 — L'horloge cosmique en A &amp; B (style Interstellar)</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t4-1" />
          <div class="step-body">
            Nouveau morceau (<kbd>9</kbd>), gamme <strong>Ré Mineur</strong>, <strong>BPM 124</strong>, <strong>Réverbe 55 %</strong>, <strong>A→D</strong> allumé.
            <br />Configure tes 6 instruments avec <kbd>7</kbd> : <kbd class="inst">1</kbd> Piano · <kbd class="inst">2</kbd> <strong>Violoncelle</strong> · <kbd class="inst">3</kbd> Violon · <kbd class="inst">4</kbd> <strong>Trombone</strong> · <kbd class="inst">5</kbd> <strong>Bruitages</strong> · <kbd class="inst">6</kbd> <strong>Techno Boum-Boum</strong>.
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t4-2" />
          <div class="step-body">
            En <strong>Pas à pas (½t)</strong> sur <kbd class="inst">1</kbd> (<strong>Piano</strong>, <strong>Écho</strong> + <strong>Chœur</strong> ON) — le motif cosmique hypnotique :
            <br />• <strong>Section A</strong> (case 1) : <span class="note-strip"><kbd class="note">D</kbd> <kbd class="note">G</kbd> <kbd class="note">D</kbd> <kbd class="note">G</kbd> · <kbd class="note">F</kbd> <kbd class="note">G</kbd> <kbd class="note">F</kbd> <kbd class="note">G</kbd></span>
            <br />• <strong>Section B</strong> (case 1) : <span class="note-strip"><kbd class="note">H</kbd> <kbd class="note">G</kbd> <kbd class="note">H</kbd> <kbd class="note">G</kbd> · <kbd class="note">K</kbd> <kbd class="note">G</kbd> <kbd class="note">K</kbd> <kbd class="note">G</kbd></span>
            <span class="note-caption">Fa–La · Sol–La · Sib–La · Ré–La : la tension monte toute seule !</span>
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t4-3" />
          <div class="step-body">
            Ajoute la nappe grave au <strong>Violoncelle (<kbd class="inst">2</kbd>)</strong> en <strong>Pas à pas (2t)</strong> :
            <br />• <strong>A &amp; C</strong> : <kbd class="chord">T</kbd> (Bb) puis <kbd class="chord">Y</kbd> (C) · <strong>B &amp; D</strong> : <kbd class="chord" data-az="A" data-qw="Q">A</kbd> (Dm) puis <kbd class="chord">R</kbd> (Am).
          </div>
        </li>
      </ul>

      <h3>Étape 2 — Enregistre ton propre signal de décollage au Micro !</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t4-4" />
          <div class="step-body">
            Ouvre le <strong>Studio Micro</strong> (bouton <strong>Micro</strong> ou touche <kbd data-az=")" data-qw="-">)</kbd>).
            <br />Sur la <strong>Case 1</strong>, enregistre ta voix en disant <strong>« Décollage ! »</strong> ou <strong>« Let's go ! »</strong> (ou un claquement de doigts sec), puis choisis l'effet <strong>Robot</strong> ou <strong>Radio</strong> + <strong>Écho</strong> !
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t4-5" />
          <div class="step-body">
            Ferme le studio micro, sélectionne <kbd class="inst">5</kbd> (<strong>Bruitages</strong>), <strong>désactive Pas à pas</strong>, clique sur <strong>Section B</strong> et coche la <strong>case 13</strong> (juste avant le drop en C !).
          </div>
        </li>
      </ul>

      <h3>Étape 3 — Le Drop Techno Cinématique en C et D</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t4-6" />
          <div class="step-body">
            Appuie sur <kbd class="inst">6</kbd> (<strong>Techno Boum-Boum</strong>, Pas à pas désactivé). En <strong>C</strong> et en <strong>D</strong>, clique sur le bouton magique <strong>4× Boum</strong> puis complète :
            <div class="beat-box">
              ${renderStepGrid('Boum 909', [1, 5, 9, 13], '#1e293b')}
              ${renderStepGrid('Rumble', [3, 7, 11, 15], '#7c3aed')}
              ${renderStepGrid('Hat Off', [3, 7, 11, 15], '#0284c7')}
              ${renderStepGrid('Acid Zap', [14, 16], '#e11d48')}
            </div>
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t4-7" />
          <div class="step-body">
            <strong>La touche cinéma géante :</strong>
            <br />• Sur <kbd class="inst">4</kbd> (<strong>Trombone</strong>, Pas à pas <strong>4t</strong>) : en <strong>C</strong> pose <kbd class="note">H</kbd> (Sib grave) · en <strong>D</strong> pose <kbd class="note" data-az="Q" data-qw="A">Q</kbd> (Ré grave).
            <br />• Sur <kbd class="inst">3</kbd> (<strong>Violon</strong>, <strong>Chœur</strong> + <strong>Écho</strong> ON, <strong>Octave +1</strong> avec <kbd>X</kbd>) : improvise 4 grandes notes héroïques en C et D, puis appuie sur <kbd>Tab</kbd> (<strong>Mode MIDI</strong>) pour allonger tes notes préférées avec <kbd>D</kbd> !
          </div>
        </li>
      </ul>
    </section>

    <!-- ========================================================= -->
    <!-- NIVEAU 5 : LE GRAND MEDLEY -->
    <!-- ========================================================= -->
    <section class="card" id="tuto5" style="border:2px solid #e11d48;">
      <div class="tuto-header">
        <div>
          <span class="badge" style="background:linear-gradient(90deg,#e11d48,#7c3aed);">★★★★★ Niveau 5 · Maître — Le Grand Medley Surprise</span>
          <h2 class="tuto-title">5. Medley Remix : Mistral Gagnant × Sweet Dreams × La Bonne du Curé</h2>
          <p class="tuto-sub">Le chef-d'œuvre inattendu ! 3 tubes cultes qui partagent exactement la même gamme (La Mineur / Do Majeur) — zéro fausse note, effets de surprise garantis et final explosif où les 3 morceaux jouent ENSEMBLE !</p>
        </div>
      </div>

      <div class="specs">
        <div class="spec-box"><span>Gamme :</span>La Mineur (contient aussi Do Majeur !)</div>
        <div class="spec-box"><span>BPM :</span>116</div>
        <div class="spec-box"><span>Réverbe :</span>38 %</div>
        <div class="spec-box"><span>Sections :</span>A → B → C → D (4 Actes)</div>
        <div class="spec-box"><span>Export WAV :</span>2× = 33 s · 4× = 1 min 06</div>
      </div>

      <div class="act-grid">
        <div class="act-card" style="border-left:4px solid #0284c7;">
          <strong>Acte 1 (Section A) · Mistral Gagnant</strong>
          Intro tendre Piano + mélodie nostalgique de Renaud, sans batterie. Tout le monde croit à une balade douce…
        </div>
        <div class="act-card" style="border-left:4px solid #7c3aed;">
          <strong>Acte 2 (Section B) · Sweet Dreams</strong>
          SURPRISE ! Le riff mythique des années 80 + Techno 909 débarquent d'un coup en mode club électro !
        </div>
        <div class="act-card" style="border-left:4px solid #d97706;">
          <strong>Acte 3 (Section C) · La Bonne du Curé</strong>
          L'Accordéon guinguette déboule EN PLEIN BEAT TECHNO en Do Majeur joyeux ! Décalé et irrésistible !
        </div>
        <div class="act-card" style="border-left:4px solid #e11d48;">
          <strong>Acte 4 (Section D) · Le Grand Mashup !</strong>
          Les 3 tubes fusionnent en même temps : accords Renaud + basse Sweet Dreams + Accordéon + Violon + Drop Hard !
        </div>
      </div>

      <h3>Préparation — Configure tes 6 instruments de studio (touche <kbd>7</kbd>)</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t5-0" />
          <div class="step-body">
            Nouveau morceau (<kbd>9</kbd>) → Gamme <strong>La Mineur</strong> → <strong>BPM 116</strong> → <strong>Réverbe 38 %</strong> → allume <strong>A→D</strong>.
            <br />Assigne ces 6 sons exacts sur les touches <kbd class="inst">1</kbd> à <kbd class="inst">6</kbd> :
            <div class="mixer-grid">
              <div class="mixer-slot"><strong>1 · Piano à queue</strong>Effet : Chœur ON</div>
              <div class="mixer-slot"><strong>2 · Accordéon</strong>Effet : Écho ON</div>
              <div class="mixer-slot"><strong>3 · Violon</strong>Effet : Chœur + Écho</div>
              <div class="mixer-slot"><strong>4 · Basse Synthé</strong>Effet : Rock ON</div>
              <div class="mixer-slot"><strong>5 · Synthé Rétro 80</strong>Effet : Écho ON</div>
              <div class="mixer-slot"><strong>6 · Techno Boum-Boum</strong>Prêt pour le club !</div>
            </div>
          </div>
        </li>
      </ul>

      <h3>Acte 1 — Section A : « Mistral Gagnant » (Renaud · Nostalgie)</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t5-1" />
          <div class="step-body">
            Active <strong>Pas à pas</strong>. Sur <kbd class="inst">1</kbd> (<strong>Piano</strong>, durée <strong>2t</strong>), clique <strong>Section A</strong>, case 1 :
            <br />Tape <kbd class="chord" data-az="Z" data-qw="W">Z</kbd> (Do) puis <kbd class="chord">Y</kbd> (Sol).
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t5-2" />
          <div class="step-body">
            Sur <kbd class="inst">5</kbd> (<strong>Synthé Rétro 80</strong> — active <strong>Doux</strong> pour qu'il soit feutré), durée <strong>½t</strong>, <strong>Section A</strong> case 1 :
            <div class="note-strip">
              <kbd class="note">D</kbd> <kbd class="note">F</kbd> <kbd class="note">G</kbd> <kbd class="note">G</kbd> ·
              <kbd class="note">G</kbd> <kbd class="note">H</kbd> <kbd class="note">G</kbd> <kbd class="note">D</kbd>
            </div>
            <span class="note-caption">Do · Ré · Mi · Mi — Mi · Fa · Mi · Do (l'air tendre « À m'asseoir sur un banc… ») · Laisse zéro batterie en A !</span>
          </div>
        </li>
      </ul>

      <h3>Acte 2 — Section B : « Sweet Dreams » (Eurythmics · Rupture Électro !)</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t5-3" />
          <div class="step-body">
            Sur <kbd class="inst">1</kbd> (<strong>Piano</strong>, Pas à pas <strong>2t</strong>), clique <strong>Section B</strong>, case 1 :
            <br />Tape <kbd class="chord" data-az="A" data-qw="Q">A</kbd> (Am) puis <kbd class="chord">T</kbd> (F).
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t5-4" />
          <div class="step-body">
            <strong>LE RIFF CULTE SWEET DREAMS :</strong> Sur <kbd class="inst">4</kbd> (<strong>Basse Synthé</strong>, Pas à pas <strong>½t</strong>, Octave <strong>0</strong>), <strong>Section B</strong> case 1 :
            <div class="note-strip">
              <kbd class="note" data-az="Q" data-qw="A">Q</kbd> <kbd class="note" data-az="Q" data-qw="A">Q</kbd> <kbd class="note">D</kbd> <kbd class="note" data-az="Q" data-qw="A">Q</kbd> ·
              <kbd class="note">H</kbd> <kbd class="note">H</kbd> <kbd class="note">J</kbd> <kbd class="note">G</kbd>
            </div>
            <span class="note-caption">La · La · Do · La — Fa · Fa · Sol · Mi (un pur aimant à dancefloor !)</span>
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t5-5" />
          <div class="step-body">
            <strong>La brillance années 80 :</strong> Sur <kbd class="inst">5</kbd> (<strong>Synthé Rétro 80</strong> — enlève <em>Doux</em>), appuie sur <kbd>X</kbd> (<strong>Octave +1</strong>), durée <strong>½t</strong>, <strong>Section B</strong> case 1 :
            <div class="note-strip">
              <kbd class="note" data-az="Q" data-qw="A">Q</kbd> <kbd class="fx">Sil.</kbd> <kbd class="note">D</kbd> <kbd class="note" data-az="Q" data-qw="A">Q</kbd> ·
              <kbd class="note">H</kbd> <kbd class="fx">Sil.</kbd> <kbd class="note">J</kbd> <kbd class="note">G</kbd>
            </div>
            <span class="note-caption">Puis appuie sur <kbd data-az="W" data-qw="Z">W</kbd> pour remettre l'Octave à <strong>0</strong>.</span>
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t5-6" />
          <div class="step-body">
            <strong>Désactive Pas à pas</strong> → appuie sur <kbd class="inst">6</kbd> (<strong>Techno Boum-Boum</strong>) en <strong>Section B</strong> → clique <strong>4× Boum</strong> puis coche <strong>Hat Off</strong> sur <strong>3, 7, 11, 15</strong> :
            <div class="beat-box">
              ${renderStepGrid('Boum 909', [1, 5, 9, 13], '#1e293b')}
              ${renderStepGrid('Hat Off', [3, 7, 11, 15], '#0284c7')}
            </div>
          </div>
        </li>
      </ul>

      <h3>Acte 3 — Section C : « La Bonne du Curé » (Guinguette Rave-Party !)</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t5-7" />
          <div class="step-body">
            Réactive <strong>Pas à pas</strong>. Sur <kbd class="inst">1</kbd> (<strong>Piano</strong>, durée <strong>2t</strong>), clique <strong>Section C</strong>, case 1 :
            <br />Tape <kbd class="chord" data-az="Z" data-qw="W">Z</kbd> (Do) puis <kbd class="chord">Y</kbd> (Sol).
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t5-8" />
          <div class="step-body">
            <strong>L'ACCORDÉON SURPRISE :</strong> Appuie sur <kbd class="inst">2</kbd> (<strong>Accordéon</strong>, <strong>Écho</strong> ON), durée <strong>½t</strong>, <strong>Section C</strong> case 1 :
            <div class="note-strip">
              <kbd class="note">J</kbd> <kbd class="note">G</kbd> <kbd class="note">J</kbd> <kbd class="note">G</kbd> ·
              <kbd class="note">H</kbd> <kbd class="note">F</kbd> <kbd class="note">D</kbd> <kbd class="note">G</kbd>
            </div>
            <span class="note-caption">Sol · Mi · Sol · Mi — Fa · Ré · Do · Mi (le thème sautillant guinguette sur un beat club !)</span>
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t5-9" />
          <div class="step-body">
            <strong>Basse rebondissante :</strong> Sur <kbd class="inst">4</kbd> (<strong>Basse Synthé</strong>, durée <strong>1t</strong>, <strong>Octave -1</strong> avec <kbd data-az="W" data-qw="Z">W</kbd>), <strong>Section C</strong> case 1 :
            <br />Tape <kbd class="note">D</kbd> · <kbd class="note">D</kbd> · <kbd class="note">J</kbd> · <kbd class="note">J</kbd> *(Do · Do · Sol · Sol)* → puis <kbd>X</kbd> pour remettre l'Octave à <strong>0</strong>.
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t5-10" />
          <div class="step-body">
            <strong>Désactive Pas à pas</strong> → <kbd class="inst">6</kbd> (<strong>Techno Boum-Boum</strong>) en <strong>Section C</strong> : clique <strong>4× Boum</strong> puis ajoute <strong>Clap 909</strong> + <strong>Hat Off</strong> + <strong>Acid Zap</strong> :
            <div class="beat-box">
              ${renderStepGrid('Boum 909', [1, 5, 9, 13], '#1e293b')}
              ${renderStepGrid('Clap 909', [5, 13], '#ec4899')}
              ${renderStepGrid('Hat Off', [3, 7, 11, 15], '#0284c7')}
              ${renderStepGrid('Acid Zap', [15], '#e11d48')}
            </div>
          </div>
        </li>
      </ul>

      <h3>Acte 4 — Section D : LE GRAND MASHUP FINAL (Les 3 tubes ENSEMBLE !)</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t5-11" />
          <div class="step-body">
            Réactive <strong>Pas à pas</strong>. Sur <kbd class="inst">1</kbd> (<strong>Piano</strong>, durée <strong>1t</strong>), <strong>Section D</strong> case 1 — la grande boucle magique de <em>Mistral Gagnant</em> :
            <div class="note-strip">
              <kbd class="chord" data-az="Z" data-qw="W">Z</kbd> (Do) ·
              <kbd class="chord">Y</kbd> (Sol) ·
              <kbd class="chord" data-az="A" data-qw="Q">A</kbd> (Lam) ·
              <kbd class="chord">T</kbd> (Fa)
            </div>
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t5-12" />
          <div class="step-body">
            Sur <kbd class="inst">4</kbd> (<strong>Basse Synthé</strong>, durée <strong>½t</strong>, Octave <strong>0</strong>) — le riff <em>Sweet Dreams</em> revient en force :
            <div class="note-strip">
              <kbd class="note" data-az="Q" data-qw="A">Q</kbd> <kbd class="note" data-az="Q" data-qw="A">Q</kbd> <kbd class="note">D</kbd> <kbd class="note" data-az="Q" data-qw="A">Q</kbd> ·
              <kbd class="note">H</kbd> <kbd class="note">H</kbd> <kbd class="note">J</kbd> <kbd class="note">G</kbd>
            </div>
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t5-13" />
          <div class="step-body">
            Sur <kbd class="inst">2</kbd> (<strong>Accordéon</strong>, durée <strong>½t</strong>) — la mélodie festive de <em>La Bonne du Curé</em> par-dessus tout ça :
            <div class="note-strip">
              <kbd class="note">J</kbd> <kbd class="note">G</kbd> <kbd class="note">J</kbd> <kbd class="note">G</kbd> ·
              <kbd class="note">H</kbd> <kbd class="note">F</kbd> <kbd class="note">D</kbd> <kbd class="note">K</kbd>
            </div>
            <span class="note-caption">Finis sur <kbd class="note">K</kbd> (La aigu) pour une vraie note triomphale !</span>
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t5-14" />
          <div class="step-body">
            Sur <kbd class="inst">3</kbd> (<strong>Violon</strong>, durée <strong>2t</strong>, <strong>Octave +1</strong> avec <kbd>X</kbd>) — les 2 notes cinéma qui lient les 3 chansons :
            <br />Tape <kbd class="note">K</kbd> (La aigu) puis <kbd class="note">G</kbd> (Mi aigu) → puis <kbd data-az="W" data-qw="Z">W</kbd> pour revenir à <strong>0</strong>.
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t5-15" />
          <div class="step-body">
            <strong>Désactive Pas à pas</strong> → <kbd class="inst">6</kbd> (<strong>Techno Boum-Boum</strong>) en <strong>Section D</strong> — le gros Drop Final :
            <div class="beat-box">
              ${renderStepGrid('Boum Hard', [1, 5, 9, 13], '#e11d48')}
              ${renderStepGrid('Clap 909', [5, 13], '#ec4899')}
              ${renderStepGrid('Rumble', [3, 7, 11, 15], '#7c3aed')}
              ${renderStepGrid('Acid Zap', [14, 16], '#0284c7')}
            </div>
          </div>
        </li>
      </ul>

      <h3>Mixage final &amp; Export WAV (touche <kbd>0</kbd> puis <kbd>9</kbd>)</h3>
      <ul class="step-list">
        <li class="step-item">
          <input type="checkbox" data-check="t5-16" />
          <div class="step-body">
            Ouvre le <strong>Mixeur (<kbd>0</kbd>)</strong> et règle ces volumes pour un équilibre de studio :
            <div class="mixer-grid">
              <div class="mixer-slot"><strong>1 · Piano</strong>72 %</div>
              <div class="mixer-slot"><strong>2 · Accordéon</strong>88 %</div>
              <div class="mixer-slot"><strong>3 · Violon</strong>78 %</div>
              <div class="mixer-slot"><strong>4 · Basse Synthé</strong>88 %</div>
              <div class="mixer-slot"><strong>5 · Synthé 80</strong>82 %</div>
              <div class="mixer-slot"><strong>6 · Techno</strong>85 %</div>
            </div>
          </div>
        </li>
        <li class="step-item">
          <input type="checkbox" data-check="t5-17" />
          <div class="step-body">
            Clique sur <strong>A</strong>, vérifie <strong>A→D</strong> allumé, appuie sur <kbd>Espace</kbd> et admire ton spectacle sur l'<strong>Écran rétro Pocket Operator (<kbd>Shift</kbd>+<kbd>L</kbd>)</strong> !
            <br />Puis ouvre <strong>Morceaux (<kbd>9</kbd>)</strong> → nomme-le <strong>« Medley Mistral × Sweet Dreams × Curé »</strong> → clique <strong>Sauvegarder</strong> → choisis <strong>2× (33 s)</strong> ou <strong>4× (1 min 06)</strong> → clique <strong>Télécharger WAV</strong> !
          </div>
        </li>
      </ul>

      <div class="tip gold">
        <strong>Astuce spectacle en direct :</strong> Quand ton Medley tourne, maintiens <kbd class="fx">I</kbd> (<strong>Montée filtre</strong>) sur les 4 dernières cases de la Section A (<em>Mistral Gagnant</em>) et relâche pile quand <em>Sweet Dreams</em> démarre en B — frissons garantis !
      </div>
    </section>
  </main>

  <script>
    const STORAGE_KEY = 'klasynth_5tutos_checks_v1';
    let currentLayout = 'azerty';

    function updateProgress() {
      const boxes = Array.from(document.querySelectorAll('input[type="checkbox"][data-check]'));
      const checked = boxes.filter((b) => b.checked).length;
      const pct = boxes.length ? Math.round((checked / boxes.length) * 100) : 0;
      document.getElementById('progressText').textContent =
        'Progression : ' + checked + ' / ' + boxes.length + ' étapes (' + pct + ' %)';
      document.getElementById('progressFill').style.width = pct + '%';
    }

    function saveChecks() {
      const state = {};
      document.querySelectorAll('input[type="checkbox"][data-check]').forEach((b) => {
        state[b.dataset.check] = b.checked;
        b.closest('.step-item').classList.toggle('done', b.checked);
      });
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
      updateProgress();
    }

    function loadChecks() {
      let state = {};
      try { state = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch (e) {}
      document.querySelectorAll('input[type="checkbox"][data-check]').forEach((b) => {
        b.checked = Boolean(state[b.dataset.check]);
        b.closest('.step-item').classList.toggle('done', b.checked);
        b.addEventListener('change', saveChecks);
      });
      updateProgress();
    }

    function resetProgress() {
      document.querySelectorAll('input[type="checkbox"][data-check]').forEach((b) => {
        b.checked = false;
      });
      saveChecks();
    }

    function toggleLayout() {
      currentLayout = currentLayout === 'azerty' ? 'qwerty' : 'azerty';
      document.getElementById('layoutBtn').textContent =
        'Clavier : ' + currentLayout.toUpperCase();
      document.querySelectorAll('kbd[data-az][data-qw]').forEach((el) => {
        el.textContent = currentLayout === 'azerty' ? el.dataset.az : el.dataset.qw;
      });
    }

    loadChecks();
  </script>
</body>
</html>`;
}

export function downloadKlaSynthTutorials(): void {
  const html = buildKlaSynthTutorialsHtml();
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerBlobDownload(blob, 'Cahier-5-Tutos-Medley-KlaSynth.html');
}
