import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Laptop,
  Link2,
  Loader2,
  LogOut,
  Mail,
  QrCode,
  RefreshCw,
  Share2,
  ShieldCheck,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import {
  auth,
  FIREBASE_AUTH_DOMAINS_URL,
  FIREBASE_AUTH_PROVIDERS_URL,
  FIREBASE_VERIFICATION_SENDER,
} from '../firebase';
import {
  exportProjectToFile,
  parseProjectFileText,
  RemoteWorkspaceSnapshot,
  saveDeviceLabel,
  WorkspaceSyncPayload,
} from '../utils/cloudSync';
import {
  buildShareUrl,
  decodeShareInputToWorkspace,
  encodeWorkspaceToShareToken,
  generateShareQrDataUrl,
} from '../utils/shareLinkSync';

interface CloudSyncModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  authReady: boolean;
  isEmailVerified: boolean;
  onRefreshVerification: () => Promise<boolean>;
  deviceLabel: string;
  onChangeDeviceLabel: (label: string) => void;
  autoCloudSync: boolean;
  onToggleAutoCloudSync: () => void;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  syncMessage: string;
  lastRemoteWorkspace: RemoteWorkspaceSnapshot | null;
  currentWorkspace: WorkspaceSyncPayload;
  localSongCount: number;
  cloudSongCount: number;
  onPushNow: () => Promise<void>;
  onFetchRemoteNow: () => Promise<void>;
  onPullRemoteWorkspace: () => void;
  onUploadAllLocalSongs: () => Promise<void>;
  onImportProjectPayload: (payload: WorkspaceSyncPayload) => void;
}

function getFirebaseErrorCode(err: unknown): string {
  return typeof err === 'object' && err !== null && 'code' in err
    ? String((err as { code?: unknown }).code ?? '')
    : '';
}

function translateAuthError(code: string): string {
  switch (code) {
    case 'auth/invalid-email':
      return 'Adresse e-mail invalide. Vérifiez le format (ex : prenom@mail.fr).';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'E-mail ou mot de passe incorrect. Vérifiez votre saisie ou cliquez sur « Oublié ? ».';
    case 'auth/email-already-in-use':
      return 'Un compte existe déjà avec cet e-mail. Cliquez sur « Se connecter » ou utilisez Google.';
    case 'auth/weak-password':
      return 'Choisissez un mot de passe d’au moins 6 caractères.';
    case 'auth/too-many-requests':
      return 'Trop d’essais rapprochés. Patientez une minute ou utilisez l’onglet QR Code sans compte.';
    case 'auth/network-request-failed':
      return 'Pas de connexion Internet détectée. Vérifiez votre Wi-Fi ou 4G/5G.';
    case 'auth/popup-blocked':
      return 'La fenêtre Google a été bloquée par le navigateur. Autorisez les pop-ups ou utilisez l’onglet QR Code sans compte.';
    case 'auth/popup-closed-by-user':
      return 'Fenêtre Google fermée avant la fin. Cliquez à nouveau pour vous connecter.';
    case 'auth/cancelled-popup-request':
      return 'Une fenêtre de connexion Google est déjà ouverte.';
    case 'auth/account-exists-with-different-credential':
      return 'Un compte existe déjà avec cet e-mail via une autre méthode de connexion.';
    case 'auth/unauthorized-domain':
    case 'auth/unauthorized-continue-uri':
      return 'UNAUTHORIZED_DOMAIN';
    case 'auth/operation-not-allowed':
      return 'OPERATION_NOT_ALLOWED';
    default:
      return `Connexion impossible (${code || 'erreur réseau'}). Utilisez l’onglet QR Code & Lien pour transférer tout de suite sans compte.`;
  }
}

const GoogleMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  open,
  onClose,
  user,
  authReady,
  isEmailVerified,
  onRefreshVerification,
  deviceLabel,
  onChangeDeviceLabel,
  autoCloudSync,
  onToggleAutoCloudSync,
  syncStatus,
  syncMessage,
  lastRemoteWorkspace,
  currentWorkspace,
  localSongCount,
  cloudSongCount,
  onPushNow,
  onFetchRemoteNow,
  onPullRemoteWorkspace,
  onUploadAllLocalSongs,
  onImportProjectPayload,
}) => {
  const [mainTab, setMainTab] = useState<'instant' | 'cloud'>('instant');
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'signup' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [infoText, setInfoText] = useState('');
  const [needsConsoleEnable, setNeedsConsoleEnable] = useState(false);
  const [needsAuthorizedDomain, setNeedsAuthorizedDomain] = useState(false);
  const [deviceDraft, setDeviceDraft] = useState(deviceLabel);

  // Instant QR Code + Share Link state
  const [shareUrl, setShareUrl] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrTooLarge, setQrTooLarge] = useState(false);
  const [qrLoading, setQrLoading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [pasteInput, setPasteInput] = useState('');
  const [pasteError, setPasteError] = useState('');
  const [fileFeedback, setFileFeedback] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const canNativeShare = useMemo(
    () => typeof navigator !== 'undefined' && typeof navigator.share === 'function',
    []
  );

  const currentHostname =
    typeof window !== 'undefined' && window.location.hostname
      ? window.location.hostname
      : 'klasynth';

  useEffect(() => {
    setDeviceDraft(deviceLabel);
  }, [deviceLabel]);

  // Open Cloud tab automatically if already signed in, otherwise Instant QR/Link tab
  useEffect(() => {
    if (!open) return;
    setMainTab(user && isEmailVerified ? 'cloud' : 'instant');
    setPasteError('');
    setFileFeedback('');
  }, [open, user, isEmailVerified]);

  // Generate QR Code & compact Share URL whenever modal opens on current workspace
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setQrLoading(true);
    setQrTooLarge(false);

    void (async () => {
      try {
        const token = await encodeWorkspaceToShareToken(currentWorkspace);
        if (cancelled) return;
        const url = buildShareUrl(token);
        setShareUrl(url);
        const qr = await generateShareQrDataUrl(url);
        if (cancelled) return;
        setQrDataUrl(qr);
        setQrTooLarge(!qr);
      } catch {
        if (!cancelled) {
          setShareUrl('');
          setQrDataUrl(null);
          setQrTooLarge(true);
        }
      } finally {
        if (!cancelled) setQrLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, currentWorkspace]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const applyTranslatedError = (code: string, prefix?: string) => {
    const msg = translateAuthError(code);
    if (msg === 'OPERATION_NOT_ALLOWED') {
      setNeedsConsoleEnable(true);
    } else if (msg === 'UNAUTHORIZED_DOMAIN') {
      setNeedsAuthorizedDomain(true);
    } else {
      setErrorText(prefix ? `${prefix} ${msg}` : msg);
    }
  };

  const handleCopyShareLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setFileFeedback('Lien copié ! Envoyez-le à votre autre appareil (WhatsApp, SMS, mail) et ouvrez-le.');
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setFileFeedback('Copie automatique bloquée : sélectionnez le lien manuellement ou exportez le fichier.');
    }
  };

  const handleNativeShare = async () => {
    if (!shareUrl || !canNativeShare) return;
    try {
      await navigator.share({
        title: `KlaSynth — ${currentWorkspace.songName}`,
        text: `Ouvre mon morceau « ${currentWorkspace.songName} » dans KlaSynth :`,
        url: shareUrl,
      });
    } catch {
      // User cancelled share sheet
    }
  };

  const handleLoadPastedLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasteError('');
    if (!pasteInput.trim()) {
      setPasteError('Collez le lien ou le code reçu depuis votre autre appareil.');
      return;
    }
    const parsed = await decodeShareInputToWorkspace(pasteInput);
    if (!parsed) {
      setPasteError(
        'Lien non reconnu. Copiez le lien complet depuis le bouton « Copier le lien » de KlaSynth.'
      );
      return;
    }
    setPasteInput('');
    onImportProjectPayload(parsed);
  };

  const handleGoogleSignIn = async () => {
    setErrorText('');
    setInfoText('');
    setNeedsConsoleEnable(false);
    setNeedsAuthorizedDomain(false);
    setBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
      setInfoText('Connecté instantanément avec Google ! La synchro Cloud est active.');
    } catch (err) {
      const code = getFirebaseErrorCode(err);
      const isTopLevelWindow = typeof window !== 'undefined' && window.self === window.top;
      if (
        isTopLevelWindow &&
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment')
      ) {
        try {
          const provider = new GoogleAuthProvider();
          provider.setCustomParameters({ prompt: 'select_account' });
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr) {
          applyTranslatedError(getFirebaseErrorCode(redirectErr));
        }
      } else {
        applyTranslatedError(code);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText('');
    setInfoText('');
    setNeedsConsoleEnable(false);
    setNeedsAuthorizedDomain(false);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorText('Entrez votre adresse e-mail.');
      return;
    }

    setBusy(true);
    try {
      if (authTab === 'reset') {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setInfoText(
          `Lien envoyé à ${trimmedEmail} depuis ${FIREBASE_VERIFICATION_SENDER} (pensez aux Spams).`
        );
        setAuthTab('login');
      } else if (authTab === 'signup') {
        if (password.length < 6) {
          setErrorText('Choisissez un mot de passe de 6 caractères minimum.');
          setBusy(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        try {
          await sendEmailVerification(cred.user);
          setInfoText(
            `Compte créé ! E-mail envoyé à ${trimmedEmail} depuis ${FIREBASE_VERIFICATION_SENDER} (vérifiez vos Spams).`
          );
        } catch (verifyErr) {
          applyTranslatedError(
            getFirebaseErrorCode(verifyErr),
            'Compte créé, mais l’envoi de l’e-mail de confirmation a échoué :'
          );
        }
      } else {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
        setPassword('');
      }
    } catch (err) {
      applyTranslatedError(getFirebaseErrorCode(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setBusy(true);
    setErrorText('');
    setInfoText('');
    setNeedsAuthorizedDomain(false);
    try {
      await sendEmailVerification(user);
      setInfoText(
        `E-mail renvoyé à ${user.email} depuis ${FIREBASE_VERIFICATION_SENDER}. Vérifiez vos Spams.`
      );
    } catch (err) {
      applyTranslatedError(getFirebaseErrorCode(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    setBusy(true);
    setErrorText('');
    setInfoText('');
    try {
      const ok = await onRefreshVerification();
      if (ok) {
        setInfoText('Compte vérifié ! La synchronisation PC ↔ Téléphone est maintenant active.');
      } else {
        setErrorText(
          'Pas encore confirmé. Ouvrez le lien reçu par e-mail (vérifiez vos Spams) ou utilisez Google / le QR Code.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    setErrorText('');
    setNeedsAuthorizedDomain(false);
    setNeedsConsoleEnable(false);
    try {
      await signOut(auth);
      setInfoText('Déconnecté. Vos morceaux locaux restent enregistrés sur cet appareil.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseProjectFileText(text);
      if (!parsed) {
        setFileFeedback('Fichier non reconnu. Choisissez un fichier .klasynth.json exporté par KlaSynth.');
        return;
      }
      onImportProjectPayload(parsed);
      setFileFeedback(`Morceau « ${parsed.songName} » chargé avec succès !`);
    } catch {
      setFileFeedback('Impossible de lire ce fichier.');
    }
  };

  const authorizedDomainNotice = needsAuthorizedDomain ? (
    <div className="rounded-lg bg-[#FEF3C7] border border-[#D97706]/50 p-3 text-xs text-[#17212E] space-y-2">
      <div className="font-bold text-[#92400E]">
        Domaine à autoriser 1 seule fois dans Firebase (ou utilisez le QR Code sans compte) :
      </div>
      <p className="text-[11px] text-[#451A03] leading-relaxed">
        Ajoutez <strong className="font-mono">{currentHostname}</strong> dans Firebase →{' '}
        <em>Authentication → Settings → Authorized domains</em>.
      </p>
      <a
        href={FIREBASE_AUTH_DOMAINS_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#17212E] hover:bg-[#334155] text-white text-[11px] font-bold"
      >
        <span>Ouvrir Domaines autorisés</span>
        <ExternalLink className="w-3.5 h-3.5" />
      </a>
    </div>
  ) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17212E]/55 backdrop-blur-sm p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[92dvh] flex flex-col rounded-2xl bg-[#E6ECF2] border border-[#BDCAD7] shadow-2xl text-[#17212E] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-2.5 sm:py-3 border-b border-[#C2CFD9]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0284C7] text-white flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                Synchroniser PC ↔ Téléphone
              </h2>
              <p className="text-[11px] text-[#475569] truncate">
                Instantané par QR Code / Lien (sans compte) ou Cloud Google automatique
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] cursor-pointer shrink-0"
          >
            <kbd className="mobile-hide-kbd font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
              Échap
            </kbd>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sélecteur 2 modes ultra simple */}
        <div className="shrink-0 px-3.5 pt-2.5 pb-1.5 bg-[#D8E0E8]/60 border-b border-[#C2CFD9]">
          <div className="grid grid-cols-2 gap-1.5 bg-[#CFD9E3] p-1 rounded-xl border border-[#BDCAD7]">
            <button
              type="button"
              onClick={() => setMainTab('instant')}
              className={`flex items-center justify-center gap-1.5 h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mainTab === 'instant'
                  ? 'bg-[#17212E] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#17212E]'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>QR Code &amp; Lien (sans compte)</span>
            </button>
            <button
              type="button"
              onClick={() => setMainTab('cloud')}
              className={`flex items-center justify-center gap-1.5 h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mainTab === 'cloud'
                  ? 'bg-[#0284C7] text-white shadow-xs'
                  : 'text-[#334155] hover:text-[#17212E]'
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Cloud Auto (Google)</span>
              {user && isEmailVerified && (
                <span className="w-2 h-2 rounded-full bg-[#34D399] shrink-0" />
              )}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3.5 bg-[#D8E0E8]/60">
          {mainTab === 'instant' ? (
            <>
              {/* Bloc QR Code + Lien Direct */}
              <div className="rounded-xl bg-[#EFF3F7] border border-[#BDCAD7] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#17212E]">
                    <Laptop className="w-4 h-4 text-[#0284C7]" />
                    <span>Envoyer « {currentWorkspace.songName} » vers l&apos;autre appareil</span>
                  </div>
                  <span className="text-[10px] font-mono-tabular font-semibold px-2 py-0.5 rounded bg-[#E0F2FE] text-[#0369A1] shrink-0">
                    {currentWorkspace.events.length} note{currentWorkspace.events.length > 1 ? 's' : ''}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3.5">
                  {/* QR Code scannable */}
                  <div className="shrink-0 flex flex-col items-center">
                    {qrLoading ? (
                      <div className="w-[148px] h-[148px] rounded-xl bg-white border border-[#CBD5E1] flex items-center justify-center">
                        <Loader2 className="w-5 h-5 animate-spin text-[#0284C7]" />
                      </div>
                    ) : qrDataUrl ? (
                      <div className="p-2 rounded-xl bg-white border border-[#BDCAD7] shadow-xs">
                        <img
                          src={qrDataUrl}
                          alt="QR Code de synchronisation KlaSynth"
                          className="w-[136px] h-[136px] block"
                        />
                      </div>
                    ) : (
                      <div className="w-[148px] h-[148px] rounded-xl bg-[#E6ECF2] border border-dashed border-[#94A3B8] p-3 flex flex-col items-center justify-center text-center gap-1.5">
                        <QrCode className="w-6 h-6 text-[#64748B]" />
                        <span className="text-[10px] font-semibold text-[#475569] leading-tight">
                          {qrTooLarge
                            ? 'Morceau long : utilisez Copier le lien ou le fichier'
                            : 'QR indisponible'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Instructions + boutons Copier / Partager */}
                  <div className="flex-1 min-w-0 w-full space-y-2.5">
                    <div className="text-xs text-[#334155] leading-relaxed">
                      <strong className="text-[#17212E]">PC → Téléphone en 2 secondes :</strong>{' '}
                      pointez l&apos;appareil photo du téléphone sur ce QR Code (aucun compte ni mot de passe requis).
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyShareLink()}
                        disabled={!shareUrl}
                        className="h-9 px-3 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedLink ? 'Lien copié !' : 'Copier le lien'}</span>
                      </button>

                      {canNativeShare ? (
                        <button
                          type="button"
                          onClick={() => void handleNativeShare()}
                          disabled={!shareUrl}
                          className="h-9 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>Partager…</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            exportProjectToFile(currentWorkspace, deviceLabel);
                            setFileFeedback('Fichier .klasynth.json téléchargé !');
                          }}
                          className="h-9 px-3 rounded-lg bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] text-[#17212E] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[#0284C7]" />
                          <span>Exporter fichier</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {fileFeedback && (
                  <div className="rounded-lg bg-[#D1FAE5] border border-[#10B981]/40 px-3 py-1.5 text-[11px] font-semibold text-[#065F46]">
                    {fileFeedback}
                  </div>
                )}
              </div>

              {/* Bloc Recevoir depuis l'autre appareil (coller un lien ou importer fichier) */}
              <div className="rounded-xl bg-[#EFF3F7] border border-[#BDCAD7] p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#17212E]">
                  <Link2 className="w-4 h-4 text-[#059669]" />
                  <span>Recevoir un morceau depuis l&apos;autre appareil</span>
                </div>

                <form onSubmit={(e) => void handleLoadPastedLink(e)} className="flex gap-2">
                  <input
                    type="text"
                    value={pasteInput}
                    onChange={(e) => {
                      setPasteInput(e.target.value);
                      setPasteError('');
                    }}
                    placeholder="Collez ici un lien KlaSynth reçu (WhatsApp, mail…)"
                    className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-[#E6ECF2] border border-[#BDCAD7] focus:border-[#0284C7] focus:outline-none text-xs font-medium text-[#17212E]"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Charger
                  </button>
                </form>

                {pasteError && (
                  <div className="text-[11px] font-semibold text-[#B91C1C]">{pasteError}</div>
                )}

                <div className="pt-1.5 border-t border-[#D2DCE6] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[#475569]">
                    Ou transférez hors ligne avec un fichier <span className="font-mono">.klasynth.json</span> :
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        exportProjectToFile(currentWorkspace, deviceLabel);
                        setFileFeedback('Fichier .klasynth.json téléchargé !');
                      }}
                      className="h-7 px-2.5 rounded-md bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] text-[11px] font-bold text-[#17212E] flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3 text-[#0284C7]" />
                      <span>Exporter</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-7 px-2.5 rounded-md bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] text-[11px] font-bold text-[#17212E] flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3 h-3 text-[#059669]" />
                      <span>Importer</span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,.klasynth,application/json"
                      onChange={handleFileImport}
                      className="hidden"
                    />
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* Onglet 2 : Cloud Automatique (Compte Google en 1 clic + fallback E-mail) */
            <div className="rounded-xl bg-[#EFF3F7] border border-[#BDCAD7] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 text-[#0284C7]">
                    <Laptop className="w-4 h-4" />
                    <Smartphone className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs sm:text-sm font-bold text-[#17212E]">
                    Cloud Automatique (tous vos morceaux)
                  </span>
                </div>
                {user && isEmailVerified && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#D1FAE5] text-[#065F46] text-[10px] font-bold">
                    <Check className="w-3 h-3" />
                    Connecté
                  </span>
                )}
              </div>

              {!authReady ? (
                <div className="flex items-center gap-2 text-xs text-[#475569] py-3">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                  <span>Vérification de votre session cloud…</span>
                </div>
              ) : !user ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#334155] leading-relaxed">
                    Connectez le <strong>même compte Google</strong> sur votre ordinateur et sur
                    votre téléphone pour synchroniser automatiquement votre session et toute votre
                    bibliothèque de morceaux.
                  </p>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogleSignIn}
                    className="w-full h-10 px-3 rounded-lg bg-white hover:bg-[#F8FAFC] disabled:opacity-60 border border-[#94A3B8] text-[#17212E] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                    ) : (
                      <GoogleMark />
                    )}
                    <span>Continuer avec Google (en 1 clic)</span>
                  </button>

                  {authorizedDomainNotice}

                  {errorText && (
                    <div className="rounded-lg bg-[#FEE2E2] border border-[#EF4444]/50 px-3 py-2 text-xs font-medium text-[#991B1B]">
                      {errorText}
                    </div>
                  )}

                  {infoText && (
                    <div className="rounded-lg bg-[#D1FAE5] border border-[#10B981]/50 px-3 py-2 text-xs font-medium text-[#065F46]">
                      {infoText}
                    </div>
                  )}

                  {/* Option avancée dépliable : E-mail + Mot de passe */}
                  <div className="pt-1 border-t border-[#CBD5E1]">
                    <button
                      type="button"
                      onClick={() => setShowEmailForm((v) => !v)}
                      className="w-full flex items-center justify-between py-1 text-[11px] font-semibold text-[#475569] hover:text-[#17212E] cursor-pointer"
                    >
                      <span>Autre méthode : E-mail + Mot de passe</span>
                      {showEmailForm ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {showEmailForm && (
                      <form onSubmit={handleSubmitAuth} className="space-y-2.5 mt-2">
                        <div className="grid grid-cols-3 gap-1 bg-[#DCE4ED] p-0.5 rounded-lg border border-[#BDCAD7]">
                          <button
                            type="button"
                            onClick={() => {
                              setAuthTab('login');
                              setErrorText('');
                            }}
                            className={`py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                              authTab === 'login'
                                ? 'bg-[#17212E] text-white'
                                : 'text-[#475569] hover:text-[#17212E]'
                            }`}
                          >
                            Se connecter
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAuthTab('signup');
                              setErrorText('');
                            }}
                            className={`py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                              authTab === 'signup'
                                ? 'bg-[#17212E] text-white'
                                : 'text-[#475569] hover:text-[#17212E]'
                            }`}
                          >
                            Créer
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAuthTab('reset');
                              setErrorText('');
                            }}
                            className={`py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                              authTab === 'reset'
                                ? 'bg-[#17212E] text-white'
                                : 'text-[#475569] hover:text-[#17212E]'
                            }`}
                          >
                            Oublié ?
                          </button>
                        </div>

                        <div className="space-y-2">
                          <div className="relative">
                            <Mail className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="email"
                              required
                              autoComplete="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="Votre adresse e-mail"
                              className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#E6ECF2] border border-[#BDCAD7] focus:border-[#0284C7] focus:outline-none text-xs font-medium text-[#17212E]"
                            />
                          </div>

                          {authTab !== 'reset' && (
                            <div className="relative">
                              <KeyRound className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="password"
                                required
                                minLength={6}
                                autoComplete={
                                  authTab === 'signup' ? 'new-password' : 'current-password'
                                }
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder={
                                  authTab === 'signup'
                                    ? 'Mot de passe (6 car. min.)'
                                    : 'Votre mot de passe'
                                }
                                className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#E6ECF2] border border-[#BDCAD7] focus:border-[#0284C7] focus:outline-none text-xs font-medium text-[#17212E]"
                              />
                            </div>
                          )}
                        </div>

                        {needsConsoleEnable && (
                          <div className="rounded-lg bg-[#FEF3C7] border border-[#D97706]/50 p-2.5 text-[11px] text-[#451A03] space-y-1.5">
                            <div className="font-bold text-[#92400E]">
                              L&apos;option E-mail/Mot de passe n&apos;est pas activée dans Firebase :
                            </div>
                            <p>
                              Utilisez le bouton <strong>Google</strong> ci-dessus ou l&apos;onglet{' '}
                              <strong>QR Code</strong>, ou activez E-mail/Mot de passe dans la
                              console Firebase.
                            </p>
                            <a
                              href={FIREBASE_AUTH_PROVIDERS_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#17212E] text-white font-bold"
                            >
                              <span>Console Firebase</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={busy}
                          className="w-full h-9 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                        >
                          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>
                            {authTab === 'signup'
                              ? 'Créer mon compte'
                              : authTab === 'reset'
                                ? 'Envoyer le lien'
                                : 'Se connecter'}
                          </span>
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              ) : !isEmailVerified ? (
                <div className="space-y-3">
                  <div className="rounded-lg bg-[#FEF3C7] border border-[#D97706]/50 p-3 space-y-1.5 text-xs">
                    <div className="font-bold text-[#92400E] flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>Confirmez votre e-mail (ou passez par Google en 1 clic)</span>
                    </div>
                    <p className="text-[11px] text-[#451A03] leading-relaxed">
                      E-mail envoyé à <strong>{user.email}</strong> (vérifiez vos Spams). Pour ne
                      pas attendre, cliquez sur Google ci-dessous ou utilisez l&apos;onglet{' '}
                      <strong>QR Code</strong> !
                    </p>
                  </div>

                  {errorText && (
                    <div className="rounded-lg bg-[#FEE2E2] border border-[#EF4444]/50 px-3 py-2 text-xs text-[#991B1B]">
                      {errorText}
                    </div>
                  )}
                  {infoText && (
                    <div className="rounded-lg bg-[#D1FAE5] border border-[#10B981]/50 px-3 py-2 text-xs text-[#065F46]">
                      {infoText}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleCheckVerified}
                      className="flex-1 h-9 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {busy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>J&apos;ai confirmé</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResendVerification}
                      className="h-9 px-3 rounded-lg bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] text-xs font-semibold text-[#17212E] cursor-pointer"
                    >
                      Renvoyer
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSignOut}
                      className="h-9 px-2.5 rounded-lg bg-[#E6ECF2] hover:bg-[#FEE2E2] border border-[#BDCAD7] text-xs font-semibold text-[#475569] hover:text-[#B91C1C] cursor-pointer"
                    >
                      Déconnexion
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogleSignIn}
                    className="w-full h-9 px-3 rounded-lg bg-white hover:bg-[#F8FAFC] border border-[#BDCAD7] text-[#17212E] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <GoogleMark />
                    <span>Activer tout de suite avec Google (sans e-mail)</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#E6ECF2] border border-[#BDCAD7] p-2.5">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#17212E] truncate">{user.email}</div>
                      <div className="text-[11px] text-[#475569]">
                        {cloudSongCount} morceau{cloudSongCount > 1 ? 'x' : ''} dans le cloud ·{' '}
                        {syncStatus === 'syncing'
                          ? 'Synchronisation…'
                          : syncStatus === 'error'
                            ? 'Erreur de synchro'
                            : syncMessage || 'À jour'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex items-center gap-1 h-8 px-2.5 rounded-md bg-[#EFF3F7] hover:bg-[#FEE2E2] border border-[#BDCAD7] text-[11px] font-semibold text-[#475569] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Déconnexion</span>
                    </button>
                  </div>

                  {syncStatus === 'error' && (
                    <div className="rounded-lg bg-[#FEE2E2] border border-[#EF4444]/40 px-3 py-2 text-[11px] font-medium text-[#991B1B]">
                      {syncMessage || 'Connexion au cloud interrompue.'}
                    </div>
                  )}

                  {/* Nom de cet appareil */}
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-semibold text-[#475569] whitespace-nowrap">
                      Cet appareil :
                    </label>
                    <input
                      type="text"
                      maxLength={64}
                      value={deviceDraft}
                      onChange={(e) => setDeviceDraft(e.target.value)}
                      onBlur={() => {
                        const saved = saveDeviceLabel(deviceDraft);
                        onChangeDeviceLabel(saved);
                      }}
                      className="flex-1 h-8 px-2.5 rounded-lg bg-[#E6ECF2] border border-[#BDCAD7] focus:border-[#0284C7] focus:outline-none text-xs font-semibold text-[#17212E]"
                    />
                  </div>

                  {/* Auto-sync toggle */}
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-[#E6ECF2] border border-[#BDCAD7] px-3 py-2">
                    <div>
                      <div className="text-xs font-bold text-[#17212E]">
                        Envoi automatique en arrière-plan
                      </div>
                      <div className="text-[10px] text-[#475569]">
                        Sauvegarde la session en cours dès que vous faites une pause
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleAutoCloudSync}
                      className={`h-7 px-3 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                        autoCloudSync
                          ? 'bg-[#059669] text-white'
                          : 'bg-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      {autoCloudSync ? 'Activé' : 'Manuel'}
                    </button>
                  </div>

                  {/* 2 gros boutons directs : Envoyer / Recevoir du Cloud */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void onPushNow()}
                      disabled={syncStatus === 'syncing'}
                      className="h-9 px-3 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {syncStatus === 'syncing' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>Envoyer vers le Cloud</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (lastRemoteWorkspace) {
                          onPullRemoteWorkspace();
                        }
                        void onFetchRemoteNow();
                      }}
                      disabled={syncStatus === 'syncing'}
                      className="h-9 px-3 rounded-lg bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {lastRemoteWorkspace
                          ? `Recevoir « ${lastRemoteWorkspace.songName} »`
                          : 'Actualiser depuis le Cloud'}
                      </span>
                    </button>
                  </div>

                  {localSongCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void onUploadAllLocalSongs()}
                      className="w-full h-8 px-3 rounded-lg bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#0284C7]/40 text-[#0369A1] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Cloud className="w-3.5 h-3.5" />
                      <span>
                        Synchroniser mes {localSongCount} morceau{localSongCount > 1 ? 'x' : ''}{' '}
                        enregistrés
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
