import {FormEvent, useState} from 'react';
import {sendEmailVerification, User} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Feather,
  FlaskConical,
  Loader2,
  MailCheck,
  RefreshCw,
  Shield,
} from 'lucide-react';
import {
  ARCHETYPE_OPTIONS,
  ArchetypeId,
  DISPLAY_NAME_MAX_LENGTH,
  getArchetypeById,
  sanitizeDisplayName,
  validateDisplayName,
} from '../lib/validation';
import {ensurePlayerProfile, PlayerProfile, updatePlayerProfile} from '../services/playerService';

interface WelcomeHallProps {
  user: User;
  profile: PlayerProfile;
  justRegistered: boolean;
  onProfileUpdated: (next: PlayerProfile) => void;
  onReplaySplash: () => void;
  onSignOut: () => Promise<void>;
}

const HERO_SRC = '/src/assets/images/mundo_magico_backdrop_1797736428343.jpg';

function ArchetypeGlyph({id, className}: {id: ArchetypeId; className?: string}) {
  switch (id) {
    case 'guardiao':
      return <Shield className={className} aria-hidden="true" />;
    case 'alquimista':
      return <FlaskConical className={className} aria-hidden="true" />;
    case 'bardo':
      return <Feather className={className} aria-hidden="true" />;
    case 'aventureiro':
      return <Compass className={className} aria-hidden="true" />;
  }
}

export function WelcomeHall({
  user,
  profile,
  justRegistered,
  onProfileUpdated,
  onReplaySplash,
  onSignOut,
}: WelcomeHallProps) {
  const [nameDraft, setNameDraft] = useState(profile.displayName);
  const [archetypeDraft, setArchetypeDraft] = useState<ArchetypeId>(profile.archetype);
  const [isSaving, setIsSaving] = useState(false);
  const [isRefreshingVerify, setIsRefreshingVerify] = useState(false);
  const [isResendingVerify, setIsResendingVerify] = useState(false);
  const [isVerified, setIsVerified] = useState(user.emailVerified);
  const [statusMessage, setStatusMessage] = useState<string | null>(
    justRegistered && !user.emailVerified
      ? 'Conta criada. Enviamos um link de confirmação para o seu e-mail.'
      : null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [heroFailed, setHeroFailed] = useState(false);

  const currentArchetype = getArchetypeById(profile.archetype);

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const err = validateDisplayName(nameDraft);
    if (err) {
      setErrorMessage(err);
      return;
    }

    const cleanedName = sanitizeDisplayName(nameDraft);
    if (!isVerified) {
      const nextMeta = getArchetypeById(archetypeDraft);
      onProfileUpdated({
        ...profile,
        displayName: cleanedName,
        archetype: archetypeDraft,
        realmName: nextMeta.realmName,
      });
      setStatusMessage(
        'Alterações guardadas nesta sessão. Confirme seu e-mail para sincronizar na nuvem.',
      );
      return;
    }

    setIsSaving(true);
    try {
      const updated = await updatePlayerProfile(user, {
        displayName: cleanedName,
        archetype: archetypeDraft,
      });
      onProfileUpdated(updated);
      setStatusMessage('Perfil atualizado com sucesso.');
    } catch (error) {
      console.error('Erro ao salvar perfil:', error);
      setErrorMessage('Não foi possível salvar as alterações agora. Tente novamente.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResendVerification = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsResendingVerify(true);
    try {
      await sendEmailVerification(user);
      setStatusMessage('Novo e-mail de confirmação enviado. Verifique sua caixa de entrada.');
    } catch (error) {
      console.error('Erro ao reenviar verificação:', error);
      setErrorMessage('Aguarde alguns instantes antes de solicitar outro e-mail.');
    } finally {
      setIsResendingVerify(false);
    }
  };

  const handleCheckVerification = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsRefreshingVerify(true);
    try {
      await user.reload();
      if (user.emailVerified) {
        setIsVerified(true);
        const synced = await ensurePlayerProfile(user, {
          displayName: sanitizeDisplayName(nameDraft),
          archetype: archetypeDraft,
        });
        onProfileUpdated(synced);
        setStatusMessage('E-mail confirmado. Seu perfil foi salvo na nuvem.');
      } else {
        setErrorMessage('Seu e-mail ainda consta como não verificado. Abra o link recebido.');
      }
    } catch (error) {
      console.error('Erro ao verificar status:', error);
      setErrorMessage('Não foi possível atualizar o status agora. Tente novamente.');
    } finally {
      setIsRefreshingVerify(false);
    }
  };

  return (
    <div className="animate-screen-enter min-h-screen bg-[#0B1220] text-[#F3F0E8] flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-20 bg-[#0B1220]/95 backdrop-blur-sm border-b border-[#94A3B8]/12">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#inicio"
            className="font-display text-lg font-semibold tracking-[0.1em] text-[#F3F0E8] whitespace-nowrap shrink-0"
          >
            Mundo Mágico
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#B2BDD0]">
            <a
              href="#inicio"
              className="hover:text-[#F3F0E8] transition-colors whitespace-nowrap shrink-0"
            >
              Início
            </a>
            <a
              href="#perfil"
              className="hover:text-[#F3F0E8] transition-colors whitespace-nowrap shrink-0"
            >
              Perfil
            </a>
            <a
              href="#reinos"
              className="hover:text-[#F3F0E8] transition-colors whitespace-nowrap shrink-0"
            >
              Reinos
            </a>
            <button
              type="button"
              onClick={onReplaySplash}
              className="hover:text-[#F3F0E8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Abertura
            </button>
          </nav>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="px-4 py-2 rounded-lg bg-[#141F35] border border-[#94A3B8]/25 text-xs font-medium text-[#F3F0E8] hover:border-[#D4A853]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sair
          </button>
        </div>
      </header>

      {/* Hero Welcome Banner */}
      <section id="inicio" className="relative w-full overflow-hidden">
        <div className="relative h-72 sm:h-80 w-full">
          {!heroFailed ? (
            <img
              src={HERO_SRC}
              alt="Cidadela encantada de Mundo Mágico ao entardecer"
              referrerPolicy="no-referrer"
              onError={() => setHeroFailed(true)}
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div
              aria-hidden="true"
              className="w-full h-full bg-gradient-to-br from-[#162742] to-[#0B1220]"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-[#0B1220]/50 to-[#0B1220]/25"
          />

          <div className="absolute inset-0 max-w-6xl mx-auto px-6 flex flex-col justify-end pb-10">
            <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-wide text-[#F3F0E8] text-balance">
              Olá, {profile.displayName}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[#D8DFEB]">
              <span>{currentArchetype.label}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.realmName}</span>
              <span aria-hidden="true">·</span>
              <span>{isVerified ? 'Conta verificada' : 'Aguardando confirmação de e-mail'}</span>
            </div>
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 space-y-12">
        {/* Email Verification Notice (shown only when unverified) */}
        {!isVerified && (
          <section
            aria-label="Confirmação de e-mail"
            className="rounded-xl bg-[#192338] border border-[#D4A853]/35 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <MailCheck className="w-5 h-5 text-[#D4A853] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-semibold text-[#F3F0E8]">
                  Confirme seu e-mail
                </h2>
                <p className="mt-1 text-sm text-[#C2CCDD] leading-relaxed">
                  Abra o link enviado para <strong>{user.email}</strong> para salvar seu perfil com
                  segurança na nuvem.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={isResendingVerify}
                onClick={handleResendVerification}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#111A2C] border border-[#94A3B8]/25 text-xs font-medium text-[#F3F0E8] hover:border-[#94A3B8]/45 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {isResendingVerify ? 'Enviando...' : 'Reenviar e-mail'}
              </button>
              <button
                type="button"
                disabled={isRefreshingVerify}
                onClick={handleCheckVerification}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D4A853] text-[#0B1220] text-xs font-semibold hover:bg-[#E2BC6D] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isRefreshingVerify ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Já confirmei
              </button>
            </div>
          </section>
        )}

        {/* Inline feedback messages */}
        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg bg-[#2A171C] border border-[#E07A7A]/35 px-4 py-3 text-sm text-[#F8D3D3] flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-[#E07A7A] shrink-0 mt-0.5" aria-hidden="true" />
            <p>{errorMessage}</p>
          </div>
        )}

        {statusMessage && (
          <div
            role="status"
            className="rounded-lg bg-[#132920] border border-[#5AB88B]/35 px-4 py-3 text-sm text-[#CDEEE0] flex items-start gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 text-[#5AB88B] shrink-0 mt-0.5" aria-hidden="true" />
            <p>{statusMessage}</p>
          </div>
        )}

        {/* Profile Editor Section */}
        <section id="perfil" className="grid grid-cols-1 lg:grid-cols-[1fr_1.4fr] gap-10">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#F3F0E8]">
              Seu personagem
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#B2BDD0]">
              Atualize seu apelido ou troque sua classe inicial. Seus dados ficam isolados na sua
              conta.
            </p>
            <dl className="mt-6 space-y-3 text-sm border-t border-[#94A3B8]/12 pt-5">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-[#8FA0BA]">E-mail da conta</dt>
                <dd className="text-[#F3F0E8] truncate">{user.email ?? '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-[#8FA0BA]">Reino atual</dt>
                <dd className="text-[#F3F0E8]">{profile.realmName}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-[#8FA0BA]">Acesso</dt>
                <dd className="text-[#F3F0E8]">
                  {profile.authProvider === 'google' ? 'Google' : 'E-mail e senha'}
                </dd>
              </div>
            </dl>
          </div>

          <form
            onSubmit={handleSaveProfile}
            className="rounded-xl bg-[#111A2C] border border-[#94A3B8]/14 p-6 sm:p-8 space-y-5"
          >
            <div>
              <label
                htmlFor="hall-name"
                className="block text-sm font-medium text-[#D8DFEB] mb-1.5"
              >
                Nome do personagem
              </label>
              <input
                id="hall-name"
                type="text"
                maxLength={DISPLAY_NAME_MAX_LENGTH}
                value={nameDraft}
                onChange={(event) => setNameDraft(event.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#0B1220] border border-[#94A3B8]/20 text-[#F3F0E8] text-sm transition-colors focus:border-[#D4A853] focus:outline-none"
              />
            </div>

            <fieldset>
              <legend className="text-sm font-medium text-[#D8DFEB] mb-2">Classe</legend>
              <div className="grid grid-cols-2 gap-2.5">
                {ARCHETYPE_OPTIONS.map((item) => {
                  const selected = archetypeDraft === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setArchetypeDraft(item.id)}
                      aria-pressed={selected}
                      className={`min-h-[44px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#192742] border-[#D4A853]/70 text-[#F3F0E8]'
                          : 'bg-[#0B1220] border-[#94A3B8]/15 text-[#A9B4C7] hover:border-[#94A3B8]/35 hover:text-[#F3F0E8]'
                      }`}
                    >
                      <ArchetypeGlyph
                        id={item.id}
                        className={`w-4 h-4 shrink-0 ${
                          selected ? 'text-[#D4A853]' : 'text-[#8FA0BA]'
                        }`}
                      />
                      <span className="text-sm font-medium whitespace-nowrap truncate">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={isSaving}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#D4A853] text-[#0B1220] text-sm font-semibold hover:bg-[#E2BC6D] transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                Salvar alterações
              </button>
              <button
                type="button"
                onClick={onReplaySplash}
                className="min-h-[44px] px-4 py-2.5 text-sm font-medium text-[#B2BDD0] hover:text-[#F3F0E8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Rever abertura
              </button>
            </div>
          </form>
        </section>

        {/* Realms Overview */}
        <section id="reinos" className="border-t border-[#94A3B8]/12 pt-10">
          <h2 className="font-display text-2xl font-semibold text-[#F3F0E8]">
            Reinos iniciais
          </h2>
          <p className="mt-2 text-sm text-[#B2BDD0]">
            Cada classe desperta em uma região diferente de Mundo Mágico.
          </p>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {ARCHETYPE_OPTIONS.map((item) => {
              const isCurrent = item.id === profile.archetype;
              return (
                <div
                  key={item.id}
                  className={`rounded-xl p-5 border transition-colors ${
                    isCurrent
                      ? 'bg-[#162238] border-[#D4A853]/60'
                      : 'bg-[#111A2C] border-[#94A3B8]/12'
                  }`}
                >
                  <ArchetypeGlyph
                    id={item.id}
                    className={`w-5 h-5 ${isCurrent ? 'text-[#D4A853]' : 'text-[#8FA0BA]'}`}
                  />
                  <h3 className="mt-3 font-display text-base font-semibold text-[#F3F0E8]">
                    {item.realmName}
                  </h3>
                  <p className="mt-1 text-xs text-[#9EACC2]">
                    {item.label}
                    {isCurrent ? ' · Reino atual' : ''}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-[#B2BDD0]">{item.summary}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#94A3B8]/12 py-6 px-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-[#8FA0BA]">
          <span>© 2026 Alvorada Studios · Mundo Mágico</span>
          <button
            type="button"
            onClick={onReplaySplash}
            className="text-[#B2BDD0] hover:text-[#D4A853] transition-colors cursor-pointer"
          >
            Rever abertura
          </button>
        </div>
      </footer>
    </div>
  );
}
