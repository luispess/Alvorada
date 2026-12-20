import {FormEvent, useState} from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  auth,
  FIREBASE_PROJECT_ID,
  googleProvider,
  translateAuthError,
} from '../lib/firebase';
import {
  DISPLAY_NAME_MAX_LENGTH,
  evaluatePasswordStrength,
  HOUSE_OPTIONS,
  HouseId,
  sanitizeDisplayName,
  validateDisplayName,
  validateEmail,
  validatePassword,
} from '../lib/validation';
import {ensurePlayerProfile} from '../services/playerService';
import {BrandCrest} from './BrandCrest';

type AuthMode = 'login' | 'register';

interface AuthScreenProps {
  onReplaySplash: () => void;
  onAuthenticated: (
    user: User,
    preferred?: {displayName?: string; archetype?: HouseId},
    justRegistered?: boolean,
  ) => Promise<void>;
  onGuestPlay: (name: string, house: HouseId) => void;
}

const AUTH_ART_SRC = '/src/assets/images/mundo_magico_backdrop_1797736428343.jpg';

function GoogleMark() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.2-1.5 3.6-5.4 3.6-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"
      />
      <path
        fill="#34A853"
        d="M3.3 7.3l3.2 2.3C7.4 7.7 9.5 6.2 12 6.2c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.1 14.6 2.2 12 2.2 8.2 2.2 4.9 4.3 3.3 7.3z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.8c2.5 0 4.6-.8 6.1-2.3l-2.9-2.4c-.8.6-1.9 1-3.2 1-2.5 0-4.6-1.7-5.3-4l-3.3 2.5C5 19.6 8.3 21.8 12 21.8z"
      />
      <path
        fill="#4285F4"
        d="M21.4 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.4-1.1 2.5-2.2 3.2l2.9 2.4c1.7-1.6 3.3-4.1 3.3-7.9z"
      />
    </svg>
  );
}

/**
 * Always-horizontal 2-column Login & Registration screen sized for both
 * desktop monitors and landscape mobile screens.
 */
export function AuthScreen({onReplaySplash, onAuthenticated, onGuestPlay}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [showReset, setShowReset] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [house, setHouse] = useState<HouseId>('grifinoria');

  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showEmailProviderHint, setShowEmailProviderHint] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [artFailed, setArtFailed] = useState(false);

  const passwordStrength = evaluatePasswordStrength(password);

  const resetFeedback = () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setShowEmailProviderHint(false);
  };

  const handleModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    setShowReset(false);
    resetFeedback();
  };

  const handleGoogleSignIn = async () => {
    resetFeedback();
    setIsGoogleLoading(true);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      await ensurePlayerProfile(credential.user, {archetype: house});
      await onAuthenticated(credential.user, {archetype: house});
    } catch (error) {
      const translated = translateAuthError(error);
      setErrorMessage(translated.message);
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handlePasswordReset = async (event: FormEvent) => {
    event.preventDefault();
    resetFeedback();
    const emailErr = validateEmail(email);
    if (emailErr) {
      setErrorMessage(emailErr);
      return;
    }
    setIsSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setSuccessMessage('Enviamos o link de recuperação para o seu e-mail.');
    } catch (error) {
      const translated = translateAuthError(error);
      setErrorMessage(translated.message);
      setShowEmailProviderHint(Boolean(translated.isOperationNotAllowed));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginSubmit = async (event: FormEvent) => {
    event.preventDefault();
    resetFeedback();
    const emailErr = validateEmail(email);
    if (emailErr) {
      setErrorMessage(emailErr);
      return;
    }
    const passErr = validatePassword(password);
    if (passErr) {
      setErrorMessage(passErr);
      return;
    }
    setIsSubmitting(true);
    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      await onAuthenticated(credential.user);
    } catch (error) {
      const translated = translateAuthError(error);
      setErrorMessage(translated.message);
      setShowEmailProviderHint(Boolean(translated.isOperationNotAllowed));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (event: FormEvent) => {
    event.preventDefault();
    resetFeedback();
    const nameErr = validateDisplayName(displayName);
    if (nameErr) {
      setErrorMessage(nameErr);
      return;
    }
    const emailErr = validateEmail(email);
    if (emailErr) {
      setErrorMessage(emailErr);
      return;
    }
    const passErr = validatePassword(password);
    if (passErr) {
      setErrorMessage(passErr);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('As senhas digitadas não coincidem.');
      return;
    }
    const cleanedName = sanitizeDisplayName(displayName);
    setIsSubmitting(true);
    try {
      const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(credential.user, {displayName: cleanedName});
      try {
        await sendEmailVerification(credential.user);
      } catch (verifyError) {
        console.error('Erro ao enviar verificação:', verifyError);
      }
      await onAuthenticated(
        credential.user,
        {displayName: cleanedName, archetype: house},
        true,
      );
    } catch (error) {
      const translated = translateAuthError(error);
      setErrorMessage(translated.message);
      setShowEmailProviderHint(Boolean(translated.isOperationNotAllowed));
    } finally {
      setIsSubmitting(false);
    }
  };

  const isBusy = isSubmitting || isGoogleLoading;

  return (
    <div className="animate-screen-enter h-screen w-full overflow-hidden bg-[#0B1220] grid grid-cols-[0.78fr_1.22fr] sm:grid-cols-[0.95fr_1.05fr] lg:grid-cols-[1.08fr_1fr] items-stretch">
      {/* Left Horizontal Artwork Showcase */}
      <aside className="relative flex flex-col justify-between overflow-hidden bg-[#0F182A]">
        {!artFailed ? (
          <img
            src={AUTH_ART_SRC}
            alt="Castelo de Mundo Mágico iluminado ao entardecer"
            referrerPolicy="no-referrer"
            onError={() => setArtFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(212,168,83,0.18),transparent_55%),linear-gradient(160deg,#0F1E34_0%,#0B1220_100%)]"
          />
        )}

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-[#0B1220]/45 to-[#0B1220]/25"
        />

        <div className="relative z-10 p-4 sm:p-7 flex items-center gap-2.5 sm:gap-3">
          <BrandCrest size="sm" className="w-8 h-8 sm:w-11 sm:h-11" alt="Mundo Mágico" />
          <span className="font-display text-sm sm:text-lg font-semibold tracking-[0.1em] text-[#F3F0E8] whitespace-nowrap truncate">
            Mundo Mágico
          </span>
        </div>

        <div className="relative z-10 p-4 sm:p-7 lg:p-10">
          <h2 className="font-display text-lg sm:text-2xl lg:text-4xl font-semibold leading-tight tracking-wide text-[#F3F0E8] text-balance">
            Seu castelo 3D espera por você
          </h2>
          <p className="mt-1.5 sm:mt-3 text-[11px] sm:text-sm leading-relaxed text-[#D8DFEB] hidden sm:block max-w-md">
            Explore o Pátio, o Salão Principal, as Masmorras, o Beco Diagonal e o Campo de
            Quadribol no estilo clássico de hotel social.
          </p>
          <div className="mt-2 sm:mt-4 flex flex-wrap items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs text-[#C2CCDD]">
            <span>8 salas em 3D</span>
            <span aria-hidden="true">·</span>
            <span>4 casas</span>
            <span aria-hidden="true">·</span>
            <span>Decoração livre</span>
          </div>
        </div>
      </aside>

      {/* Right Horizontal Authentication Panel */}
      <main className="relative flex flex-col justify-between bg-[#0B1220] min-h-0 overflow-y-auto">
        <div className="flex-1 flex items-center justify-center px-4 py-3 sm:px-8 sm:py-5">
          <div className="w-full max-w-[430px]">
            <header className="mb-3 sm:mb-4">
              <div className="flex items-center justify-between gap-3">
                <h1 className="font-display text-lg sm:text-2xl font-semibold tracking-wide text-[#F3F0E8] whitespace-nowrap">
                  {showReset
                    ? 'Recuperar acesso'
                    : mode === 'login'
                      ? 'Entrar no castelo'
                      : 'Criar bruxo(a)'}
                </h1>
                <button
                  type="button"
                  onClick={onReplaySplash}
                  className="text-[11px] font-medium text-[#9EACC2] hover:text-[#D4A853] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Rever abertura
                </button>
              </div>
            </header>

            {/* Segmented Mode Tabs */}
            {!showReset && (
              <div
                role="tablist"
                aria-label="Modo de acesso"
                className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#111A2C] mb-3"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => handleModeChange('login')}
                  className={`py-1.5 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'login'
                      ? 'bg-[#1D3566] text-[#F3F0E8]'
                      : 'text-[#9EACC2] hover:text-[#F3F0E8]'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  onClick={() => handleModeChange('register')}
                  className={`py-1.5 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'register'
                      ? 'bg-[#1D3566] text-[#F3F0E8]'
                      : 'text-[#9EACC2] hover:text-[#F3F0E8]'
                  }`}
                >
                  Criar conta
                </button>
              </div>
            )}

            {/* Feedback Messages */}
            {errorMessage && (
              <div
                role="alert"
                className="animate-notice-enter mb-2.5 rounded-lg bg-[#2A171C] border border-[#E07A7A]/35 px-3 py-2 text-xs text-[#F8D3D3]"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-[#E07A7A] shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-snug">{errorMessage}</p>
                </div>
                {showEmailProviderHint && (
                  <p className="mt-1.5 pl-5 text-[11px] text-[#E9BFC0]">
                    Ative E-mail/senha em <strong>Authentication → Sign-in method</strong> no
                    projeto <strong>{FIREBASE_PROJECT_ID}</strong>.
                  </p>
                )}
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                className="animate-notice-enter mb-2.5 rounded-lg bg-[#132920] border border-[#5AB88B]/35 px-3 py-2 text-xs text-[#CDEEE0] flex items-start gap-2"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#5AB88B] shrink-0 mt-0.5" aria-hidden="true" />
                <p>{successMessage}</p>
              </div>
            )}

            {/* Forms */}
            {showReset ? (
              <form onSubmit={handlePasswordReset} className="space-y-2.5" noValidate>
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Seu e-mail"
                  className="w-full h-10 px-3 rounded-lg bg-[#111A2C] border border-[#94A3B8]/20 text-[#F3F0E8] placeholder:text-[#6E7F99] text-xs sm:text-sm focus:border-[#D4A853] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4A853] text-[#0B1220] text-xs sm:text-sm font-semibold hover:bg-[#E2BC6D] transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  Enviar link
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowReset(false);
                    resetFeedback();
                  }}
                  className="w-full py-1 text-xs text-[#B2BDD0] hover:text-[#F3F0E8] cursor-pointer"
                >
                  Voltar
                </button>
              </form>
            ) : mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-2.5" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="login-email" className="block text-[11px] font-medium text-[#D8DFEB] mb-1">
                      E-mail
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="voce@exemplo.com"
                      className="w-full h-9 sm:h-10 px-3 rounded-lg bg-[#111A2C] border border-[#94A3B8]/20 text-[#F3F0E8] placeholder:text-[#6E7F99] text-xs sm:text-sm focus:border-[#D4A853] focus:outline-none"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="login-password" className="text-[11px] font-medium text-[#D8DFEB]">
                        Senha
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setShowReset(true);
                          resetFeedback();
                        }}
                        className="text-[10px] text-[#D4A853] hover:text-[#E2BC6D] cursor-pointer"
                      >
                        Esqueci
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Sua senha"
                        className="w-full h-9 sm:h-10 pl-3 pr-9 rounded-lg bg-[#111A2C] border border-[#94A3B8]/20 text-[#F3F0E8] placeholder:text-[#6E7F99] text-xs sm:text-sm focus:border-[#D4A853] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center text-[#8FA0BA] hover:text-[#F3F0E8] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full h-9 sm:h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4A853] text-[#0B1220] text-xs sm:text-sm font-semibold hover:bg-[#E2BC6D] transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  Entrar no jogo
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-2" noValidate>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    maxLength={DISPLAY_NAME_MAX_LENGTH}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Nome do bruxo"
                    aria-label="Nome do bruxo"
                    className="w-full h-9 px-3 rounded-lg bg-[#111A2C] border border-[#94A3B8]/20 text-[#F3F0E8] placeholder:text-[#6E7F99] text-xs focus:border-[#D4A853] focus:outline-none"
                  />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="E-mail"
                    aria-label="E-mail"
                    className="w-full h-9 px-3 rounded-lg bg-[#111A2C] border border-[#94A3B8]/20 text-[#F3F0E8] placeholder:text-[#6E7F99] text-xs focus:border-[#D4A853] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Senha"
                    aria-label="Senha"
                    className="w-full h-9 px-3 rounded-lg bg-[#111A2C] border border-[#94A3B8]/20 text-[#F3F0E8] placeholder:text-[#6E7F99] text-xs focus:border-[#D4A853] focus:outline-none"
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirmar senha"
                    aria-label="Confirmar senha"
                    className="w-full h-9 px-3 rounded-lg bg-[#111A2C] border border-[#94A3B8]/20 text-[#F3F0E8] placeholder:text-[#6E7F99] text-xs focus:border-[#D4A853] focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex-1 grid grid-cols-3 gap-1" aria-hidden="true">
                    {[1, 2, 3].map((step) => (
                      <div
                        key={step}
                        className={`h-1 rounded-full ${
                          passwordStrength.score >= step
                            ? passwordStrength.score === 1
                              ? 'bg-[#D9756C]'
                              : passwordStrength.score === 2
                                ? 'bg-[#D4A853]'
                                : 'bg-[#5AB88B]'
                            : 'bg-[#22314B]'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[10px] text-[#9EACC2] whitespace-nowrap">
                    {passwordStrength.label}
                  </span>
                </div>

                {/* Horizontal 4-House Selector */}
                <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Escolha sua casa">
                  {HOUSE_OPTIONS.map((item) => {
                    const selected = house === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setHouse(item.id)}
                        aria-pressed={selected}
                        className={`h-9 px-1.5 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                          selected
                            ? 'text-[#F3F0E8] border-[#D4A853]'
                            : 'bg-[#111A2C] border-[#94A3B8]/15 text-[#A9B4C7] hover:text-[#F3F0E8]'
                        }`}
                        style={selected ? {backgroundColor: item.primaryHex} : undefined}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4A853] text-[#0B1220] text-xs sm:text-sm font-semibold hover:bg-[#E2BC6D] transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  Criar conta e jogar
                </button>
              </form>
            )}

            {/* Quick Social + Instant Guest Entry */}
            {!showReset && (
              <>
                <div className="my-2.5 flex items-center gap-2.5">
                  <div className="h-px flex-1 bg-[#94A3B8]/18" aria-hidden="true" />
                  <span className="text-[11px] text-[#8FA0BA]">ou</span>
                  <div className="h-px flex-1 bg-[#94A3B8]/18" aria-hidden="true" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleGoogleSignIn}
                    className="h-9 sm:h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-[#141F35] border border-[#94A3B8]/25 text-[#F3F0E8] text-xs font-medium hover:bg-[#1B2945] transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    {isGoogleLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4A853]" aria-hidden="true" />
                    ) : (
                      <GoogleMark />
                    )}
                    Google
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      onGuestPlay(
                        sanitizeDisplayName(displayName) || 'Potter',
                        house,
                      )
                    }
                    className="h-9 sm:h-10 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#193366] border border-[#4B79CC]/45 text-[#EAF1FF] text-xs font-medium hover:bg-[#234382] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#E8C163]" aria-hidden="true" />
                    Jogar agora
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
