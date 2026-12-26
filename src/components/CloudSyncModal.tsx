import React, { useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  User,
} from 'firebase/auth';
import {
  Check,
  Cloud,
  CloudOff,
  Download,
  ExternalLink,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import { auth, FIREBASE_AUTH_PROVIDERS_URL } from '../firebase';
import {
  exportProjectToFile,
  parseProjectFileText,
  RemoteWorkspaceSnapshot,
  saveDeviceLabel,
  WorkspaceSyncPayload,
} from '../utils/cloudSync';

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
  onPullRemoteWorkspace: () => void;
  onUploadAllLocalSongs: () => Promise<void>;
  onImportProjectPayload: (payload: WorkspaceSyncPayload) => void;
}

function translateAuthError(code: string): string {
  switch (code) {
    case 'auth/invalid-email':
      return 'Adresse e-mail invalide. Vérifiez le format (ex : prenom@mail.fr).';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'E-mail ou mot de passe incorrect. Vérifiez votre saisie ou cliquez sur « Mot de passe oublié ».';
    case 'auth/email-already-in-use':
      return 'Un compte existe déjà avec cet e-mail. Cliquez sur « Se connecter ».';
    case 'auth/weak-password':
      return 'Choisissez un mot de passe d’au moins 6 caractères.';
    case 'auth/too-many-requests':
      return 'Trop d’essais rapprochés. Patientez une minute avant de réessayer.';
    case 'auth/network-request-failed':
      return 'Pas de connexion Internet détectée. Vérifiez votre Wi-Fi ou 4G/5G.';
    case 'auth/operation-not-allowed':
      return 'OPERATION_NOT_ALLOWED';
    default:
      return `Connexion impossible (${code || 'erreur réseau'}). Réessayez dans un instant.`;
  }
}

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
  onPullRemoteWorkspace,
  onUploadAllLocalSongs,
  onImportProjectPayload,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'signup' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [infoText, setInfoText] = useState('');
  const [needsConsoleEnable, setNeedsConsoleEnable] = useState(false);
  const [deviceDraft, setDeviceDraft] = useState(deviceLabel);
  const [fileFeedback, setFileFeedback] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDeviceDraft(deviceLabel);
  }, [deviceLabel]);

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

  const handleSubmitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText('');
    setInfoText('');
    setNeedsConsoleEnable(false);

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
          `Un lien pour changer votre mot de passe vient d'être envoyé à ${trimmedEmail} (pensez aux spams).`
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
        } catch {
          // User can resend from the verification screen
        }
        setInfoText(
          `Compte créé ! Cliquez sur le lien reçu par e-mail à ${trimmedEmail} pour activer la synchro.`
        );
      } else {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
        setPassword('');
      }
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      const msg = translateAuthError(code);
      if (msg === 'OPERATION_NOT_ALLOWED') {
        setNeedsConsoleEnable(true);
      } else {
        setErrorText(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setBusy(true);
    setErrorText('');
    setInfoText('');
    try {
      await sendEmailVerification(user);
      setInfoText(`Lien renvoyé à ${user.email}. Vérifiez aussi vos courriers indésirables.`);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      setErrorText(translateAuthError(code));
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
          'Pas encore confirmé. Ouvrez le lien reçu par e-mail puis réappuyez sur ce bouton.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#17212E]/55 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[92dvh] flex flex-col rounded-2xl bg-[#E6ECF2] border border-[#BDCAD7] shadow-2xl text-[#17212E] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-b border-[#C2CFD9]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0284C7] text-white flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                Synchroniser Ordinateur ↔ Téléphone
              </h2>
              <p className="text-[11px] text-[#475569] truncate">
                Compte Email + Mot de passe (sans connexion Google) · fonctionne sur PC, Mac et APK Android
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[#475569] hover:text-[#17212E] hover:bg-[#D5DFE9] cursor-pointer shrink-0"
          >
            <kbd className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-[#D8E0E8] text-[#334155]">
              Échap
            </kbd>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-4 bg-[#D8E0E8]/60">
          {/* Bloc 1 : Compte Cloud Email + Mot de passe */}
          <div className="rounded-xl bg-[#EFF3F7] border border-[#BDCAD7] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 text-[#0284C7]">
                  <Laptop className="w-4 h-4" />
                  <Smartphone className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs sm:text-sm font-bold text-[#17212E]">
                  Cloud KlaSynth (E-mail + Mot de passe)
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
              <form onSubmit={handleSubmitAuth} className="space-y-3">
                {/* Switch Connexion / Créer un compte / Oublié */}
                <div className="grid grid-cols-3 gap-1 bg-[#DCE4ED] p-0.5 rounded-lg border border-[#BDCAD7]">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('login');
                      setErrorText('');
                    }}
                    className={`py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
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
                    className={`py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                      authTab === 'signup'
                        ? 'bg-[#17212E] text-white'
                        : 'text-[#475569] hover:text-[#17212E]'
                    }`}
                  >
                    Créer un compte
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('reset');
                      setErrorText('');
                    }}
                    className={`py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                      authTab === 'reset'
                        ? 'bg-[#17212E] text-white'
                        : 'text-[#475569] hover:text-[#17212E]'
                    }`}
                  >
                    Oublié ?
                  </button>
                </div>

                <p className="text-[11px] text-[#475569] leading-relaxed">
                  {authTab === 'signup'
                    ? 'Créez un simple compte KlaSynth avec votre e-mail et un mot de passe. Utilisez ensuite les mêmes identifiants sur votre ordinateur et sur votre téléphone.'
                    : authTab === 'reset'
                      ? 'Indiquez votre adresse e-mail pour recevoir un lien de réinitialisation.'
                      : 'Connectez-vous avec le même e-mail et mot de passe sur votre téléphone et votre ordinateur pour retrouver automatiquement tous vos morceaux.'}
                </p>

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
                      className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#E6ECF2] border border-[#BDCAD7] focus:border-[#0284C7] focus:outline-none text-xs sm:text-sm font-medium text-[#17212E]"
                    />
                  </div>

                  {authTab !== 'reset' && (
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        autoComplete={authTab === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          authTab === 'signup'
                            ? 'Choisir un mot de passe (6 car. min.)'
                            : 'Votre mot de passe'
                        }
                        className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#E6ECF2] border border-[#BDCAD7] focus:border-[#0284C7] focus:outline-none text-xs sm:text-sm font-medium text-[#17212E]"
                      />
                    </div>
                  )}
                </div>

                {needsConsoleEnable && (
                  <div className="rounded-lg bg-[#FEF3C7] border border-[#D97706]/50 p-3 text-xs text-[#17212E] space-y-2">
                    <div className="font-bold text-[#92400E]">
                      1 réglage unique à activer dans Firebase (10 secondes) :
                    </div>
                    <ol className="list-decimal list-inside space-y-1 text-[11px] text-[#451A03]">
                      <li>Ouvrez la page Fournisseurs Firebase ci-dessous.</li>
                      <li>
                        Cliquez sur <strong>Adresse e-mail/Mot de passe</strong> (ou{' '}
                        <em>Email/Password</em>).
                      </li>
                      <li>
                        Activez le premier bouton puis cliquez sur <strong>Enregistrer</strong>.
                      </li>
                    </ol>
                    <a
                      href={FIREBASE_AUTH_PROVIDERS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#17212E] hover:bg-[#334155] text-white text-[11px] font-bold"
                    >
                      <span>Ouvrir la console Firebase</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}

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

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-10 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {authTab === 'signup'
                      ? 'Créer mon compte KlaSynth'
                      : authTab === 'reset'
                        ? 'Envoyer le lien par e-mail'
                        : 'Se connecter et synchroniser'}
                  </span>
                </button>
              </form>
            ) : !isEmailVerified ? (
              <div className="space-y-3">
                <div className="rounded-lg bg-[#FEF3C7] border border-[#D97706]/50 p-3 space-y-1.5 text-xs">
                  <div className="font-bold text-[#92400E] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Confirmez votre adresse e-mail pour activer le cloud</span>
                  </div>
                  <p className="text-[11px] text-[#451A03] leading-relaxed">
                    Un lien de confirmation a été envoyé à <strong>{user.email}</strong> (pensez à
                    vérifier vos spams). Cliquez sur le lien reçu puis appuyez sur le bouton vert
                    ci-dessous.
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
                    {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>J&apos;ai confirmé mon e-mail</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleResendVerification}
                    className="h-9 px-3 rounded-lg bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] text-xs font-semibold text-[#17212E] cursor-pointer"
                  >
                    Renvoyer l&apos;e-mail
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
                          ? syncMessage || 'Erreur réseau'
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

                {/* Nom de cet appareil */}
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-semibold text-[#475569] whitespace-nowrap">
                    Nom de cet appareil :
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
                      Passage automatique PC ↔ Téléphone
                    </div>
                    <div className="text-[10px] text-[#475569]">
                      Envoie votre boucle en cours dès que vous faites une pause (2,5s)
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

                {/* Actions synchro directe */}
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
                    <span>Envoyer ma session maintenant</span>
                  </button>

                  {lastRemoteWorkspace ? (
                    <button
                      type="button"
                      onClick={() => {
                        onPullRemoteWorkspace();
                        onClose();
                      }}
                      className="h-9 px-3 rounded-lg bg-[#17212E] hover:bg-[#334155] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span className="truncate">
                        Reprendre ({lastRemoteWorkspace.deviceLabel})
                      </span>
                    </button>
                  ) : (
                    <div className="h-9 px-3 rounded-lg bg-[#E6ECF2] border border-[#BDCAD7] text-[11px] text-[#475569] flex items-center justify-center gap-1.5">
                      <CloudOff className="w-3.5 h-3.5" />
                      <span>Aucune session distante encore</span>
                    </div>
                  )}
                </div>

                {localSongCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void onUploadAllLocalSongs()}
                    className="w-full h-8 px-3 rounded-lg bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#0284C7]/40 text-[#0369A1] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>
                      Envoyer mes {localSongCount} morceau{localSongCount > 1 ? 'x' : ''} locaux vers le Cloud
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Bloc 2 : Transfert Express par fichier (sans compte / hors ligne) */}
          <div className="rounded-xl bg-[#EFF3F7] border border-[#BDCAD7] p-3.5 space-y-2.5">
            <div>
              <div className="text-xs sm:text-sm font-bold text-[#17212E]">
                Transfert express sans compte (fichier .klasynth)
              </div>
              <p className="text-[11px] text-[#475569] mt-0.5">
                Pratique hors ligne ou en dépannage : exportez votre morceau en fichier léger et
                ouvrez-le sur l&apos;autre appareil (par WhatsApp, Bluetooth, câble ou e-mail).
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  exportProjectToFile(currentWorkspace, deviceLabel);
                  setFileFeedback('Fichier .klasynth.json téléchargé !');
                }}
                className="h-9 px-3 rounded-lg bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] text-xs font-bold text-[#17212E] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>Exporter fichier</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-9 px-3 rounded-lg bg-[#E6ECF2] hover:bg-[#D5DFE9] border border-[#BDCAD7] text-xs font-bold text-[#17212E] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#059669]" />
                <span>Importer fichier</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.klasynth,application/json"
                onChange={handleFileImport}
                className="hidden"
              />
            </div>

            {fileFeedback && (
              <div className="text-[11px] font-semibold text-[#0369A1]">{fileFeedback}</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
