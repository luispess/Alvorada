import {FormEvent, useState} from 'react';
import {signInWithPopup} from 'firebase/auth';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {auth, googleProvider, translateAuthError} from '../lib/firebase';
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
import {
  AuthResponse,
  loginWithNeon,
  registerWithNeon,
  syncGoogleWithNeon,
} from '../services/apiClient';
import {BrandCrest} from './BrandCrest';

type AuthMode = 'login' | 'register';

interface AuthScreenProps {
  dbConfigured: boolean;
  onReplaySplash: () => void;
  onNeonAuthenticated: (res: AuthResponse) => void;
  onGuestPlay: (name: string, house: HouseId) => void;
}

const AUTH_ART_SRC = '/src/assets/images/hogwarts_splash_wide_1797737803453.jpg';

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
 * Always-horizontal 2-column Login & Registration screen connected to
 * Neon PostgreSQL (via /api/auth/*) with Google Sign-In and instant play.
 */
export function AuthScreen({
  dbConfigured,
  onReplaySplash,
  onNeonAuthenticated,
  onGuestPlay,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [house, setHouse] = useState<HouseId>('grifinoria');

  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [artFailed, setArtFailed] = useState(false);

  const passwordStrength = evaluatePasswordStrength(password);

  const handleModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage(null);
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setIsGoogleLoading(true);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      if (dbConfigured) {
        const idToken = await credential.user.getIdToken();
        const res = await syncGoogleWithNeon(idToken, house);
        onNeonAuthenticated(res);
      } else {
        const name = sanitizeDisplayName(credential.user.displayName ?? '') || 'Potter';
        onGuestPlay(name, house);
      }
    } catch (error) {
      if (error instanceof Error && !('code' in error && String(error.code).startsWith('auth/'))) {
        setErrorMessage(error.message);
      } else {
        const translated = translateAuthError(error);
        setErrorMessage(translated.message);
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleLoginSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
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
      const res = await loginWithNeon({email: email.trim(), password});
      onNeonAuthenticated(res);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Erro ao entrar.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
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
    setIsSubmitting(true);
    try {
      const res = await registerWithNeon({
        displayName: sanitizeDisplayName(displayName),
        email: email.trim(),
        password,
        house,
      });
      onNeonAuthenticated(res);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Erro ao cadastrar.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isBusy = isSubmitting || isGoogleLoading;

  return (
    <div className="animate-screen-enter h-screen w-full overflow-hidden bg-[#0B1220] grid grid-cols-[0.8fr_1.2fr] sm:grid-cols-[0.98fr_1.02fr] lg:grid-cols-[1.1fr_1fr] items-stretch">
      {/* Left Horizontal Artwork Showcase */}
      <aside className="relative flex flex-col justify-between overflow-hidden bg-[#0F182A]">
        {!artFailed ? (
          <img
            src={AUTH_ART_SRC}
            alt="Castelo de Mundo Mágico sob o luar"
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
          className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-[#0B1220]/35 to-[#0B1220]/25"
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
          <p className="mt-1.5 sm:mt-3 text-[11px] sm:text-sm leading-relaxed text-[#E2E8F2] hidden sm:block max-w-md">
            Texturas pintadas à mão, oito salas interativas, quatro casas e sua Sala Comunal
            personalizável com progresso salvo no Neon PostgreSQL.
          </p>
          <div className="mt-2 sm:mt-4 flex flex-wrap items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs text-[#C7D2E4]">
            <span>8 salas em 3D</span>
            <span aria-hidden="true">·</span>
            <span>4 casas</span>
            <span aria-hidden="true">·</span>
            <span>Modo horizontal</span>
          </div>
        </div>
      </aside>

      {/* Right Horizontal Auth Column */}
      <main className="relative flex flex-col justify-between bg-[#0B1220] min-h-0 overflow-y-auto">
        <div className="flex-1 flex items-center justify-center px-4 py-3 sm:px-8 sm:py-5">
          <div className="w-full max-w-[430px]">
            <header className="mb-3 sm:mb-4 flex items-center justify-between gap-3">
              <h1 className="font-display text-lg sm:text-2xl font-semibold tracking-wide text-[#F3F0E8] whitespace-nowrap">
                {mode === 'login' ? 'Entrar no castelo' : 'Criar bruxo(a)'}
              </h1>
              <button
                type="button"
                onClick={onReplaySplash}
                className="text-[11px] font-medium text-[#9EACC2] hover:text-[#D4A853] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Rever abertura
              </button>
            </header>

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

            {!dbConfigured && (
              <div className="mb-2.5 rounded-lg bg-[#192338] border border-[#D4A853]/35 px-3 py-2 text-[11px] text-[#E9D7AA] leading-snug">
                Defina <strong>DATABASE_URL</strong> em <strong>Settings → Secrets</strong> para
                ativar o salvamento na nuvem no Neon PostgreSQL. Enquanto isso, você pode entrar com{' '}
                <strong>Jogar agora</strong>.
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="animate-notice-enter mb-2.5 rounded-lg bg-[#2A171C] border border-[#E07A7A]/35 px-3 py-2 text-xs text-[#F8D3D3] flex items-start gap-2"
              >
                <AlertCircle className="w-3.5 h-3.5 text-[#E07A7A] shrink-0 mt-0.5" aria-hidden="true" />
                <p className="leading-snug">{errorMessage}</p>
              </div>
            )}

            {mode === 'login' ? (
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
                    <label htmlFor="login-password" className="block text-[11px] font-medium text-[#D8DFEB] mb-1">
                      Senha
                    </label>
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

            <div className="my-2.5 flex items-center gap-2.5">
              <div className="h-px flex-1 bg-[#94A3B8]/18" aria-hidden="true" />
              <span className="text-[11px] text-[#8FA0BA]">ou</span>
              <div className="h-px flex-1 bg-[#94A3B8]/18" aria-hidden="true" />
            </div>

            <div className="grid grid-cols-2 gap-2">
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
                onClick={() => onGuestPlay(sanitizeDisplayName(displayName) || 'Potter', house)}
                className="h-9 sm:h-10 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#193366] border border-[#4B79CC]/45 text-[#EAF1FF] text-xs font-medium hover:bg-[#234382] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#E8C163]" aria-hidden="true" />
                Jogar agora
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
