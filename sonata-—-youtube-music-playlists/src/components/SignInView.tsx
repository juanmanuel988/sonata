import React from 'react';
import { User } from 'firebase/auth';
import {
  ArrowUpDown,
  CarFront,
  Gamepad2,
  HardDrive,
  Music2,
  Palette,
  QrCode,
  Radio,
  Sliders,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineIndicator } from './OfflineIndicator';

interface SignInViewProps {
  isLoggingIn: boolean;
  error: string | null;
  rememberedUser?: User | null;
  onLogin: () => void;
  onSwitchAccount?: () => void;
  onOpenLocalMode?: () => void;
}

const PALETTE_PREVIEWS = [
  {
    name: 'Lore Engine',
    detail: 'Índigo cósmico, cian y oro con botones animados',
    swatches: ['#0F0C1B', '#7F48C8', '#5CD8EE', '#F3E2B8'],
  },
  {
    name: 'Negro OLED',
    detail: 'Contraste puro para pantallas AMOLED y noche',
    swatches: ['#000000', '#14141B', '#FF3B4E', '#F4F4F6'],
  },
  {
    name: 'Papel Claro',
    detail: 'Superficie cálida diurna de alta legibilidad',
    swatches: ['#F4F1EB', '#E4DFD5', '#1B1815', '#D94854'],
  },
  {
    name: 'Color dinámico',
    detail: 'Se adapta automáticamente a cada portada',
    swatches: ['#0E1420', '#2D6CDF', '#57B8FF', '#E6EEF9'],
  },
];

export const SignInView: React.FC<SignInViewProps> = ({
  isLoggingIn,
  error,
  rememberedUser,
  onLogin,
  onSwitchAccount,
  onOpenLocalMode,
}) => {
  return (
    <div className="min-h-screen bg-[#09090B] text-[#F4F4F6] flex flex-col scroll-smooth">
      <OfflineIndicator />

      {/* Top Bar Contract: 3 balanced zones */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-6 px-5 sm:px-8 lg:px-12 py-4 bg-[#09090B]/90 backdrop-blur-md border-b border-white/[0.07]">
        <a
          href="#inicio"
          className="text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 font-[var(--font-display)]"
        >
          Sonata
        </a>

        <nav
          aria-label="Secciones de Sonata"
          className="hidden md:flex items-center gap-8 text-sm text-[#9898A6]"
        >
          <a
            href="#escucha"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Escucha
          </a>
          <a
            href="#estudio"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Estudio
          </a>
          <a
            href="#diseno"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Diseño
          </a>
          <a
            href="#movil"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Móvil y modos
          </a>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onLogin}
            disabled={isLoggingIn}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#FF3B4E] hover:bg-[#ff5263] text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {isLoggingIn ? 'Conectando…' : 'Conectar cuenta'}
          </button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section
          id="inicio"
          className="grid grid-cols-1 lg:grid-cols-12 min-h-[calc(100vh-65px)] max-h-[900px] border-b border-white/[0.07]"
        >
          <div className="lg:col-span-6 flex flex-col justify-center px-5 sm:px-10 lg:px-16 py-12 lg:py-16">
            <div className="max-w-xl space-y-7">
              <div className="space-y-4">
                <p className="text-sm font-medium text-[#FF5263]">
                  Reproductor, biblioteca local y estudio musical
                </p>
                <h1 className="text-[clamp(2.25rem,4.2vw,3.65rem)] font-bold tracking-tight text-white leading-[1.06] text-balance font-[var(--font-display)]">
                  Escucha, ordena y crea música en un solo lugar.
                </h1>
                <p className="text-[15.5px] sm:text-base text-[#A0A0AE] leading-relaxed max-w-lg">
                  Conecta YouTube Music para sincronizar y ordenar miles de
                  canciones, reproduce tu carpeta local sin conexión, toca 16
                  instrumentos en el estudio, personaliza cada paleta y controla
                  todo desde tu teléfono o con Gemini en línea.
                </p>
              </div>

              <div className="space-y-4">
                {rememberedUser && (
                  <div className="inline-flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#131318] px-3.5 py-2.5 max-w-full">
                    {rememberedUser.photoURL && (
                      <img
                        src={rememberedUser.photoURL}
                        alt={rememberedUser.displayName || 'Cuenta guardada'}
                        referrerPolicy="no-referrer"
                        className="h-8 w-8 rounded-full object-cover border border-white/10 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">
                        {rememberedUser.displayName || 'Cuenta recordada'}
                      </p>
                      {rememberedUser.email && (
                        <p className="text-[11px] text-[#8E8E9B] truncate">
                          {rememberedUser.email}
                        </p>
                      )}
                    </div>
                    {onSwitchAccount && (
                      <button
                        type="button"
                        onClick={onSwitchAccount}
                        disabled={isLoggingIn}
                        className="text-[11px] font-medium text-[#FF5263] hover:text-white transition-colors whitespace-nowrap ml-1"
                      >
                        Usar otra cuenta
                      </button>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onLogin}
                    disabled={isLoggingIn}
                    className="gsi-material-button"
                  >
                    <div className="gsi-material-button-state" />
                    <div className="gsi-material-button-content-wrapper">
                      <div className="gsi-material-button-icon">
                        <svg
                          version="1.1"
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 48 48"
                          style={{ display: 'block' }}
                        >
                          <path
                            fill="#EA4335"
                            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                          />
                          <path
                            fill="#4285F4"
                            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                          />
                          <path
                            fill="#34A853"
                            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                          />
                          <path fill="none" d="M0 0h48v48H0z" />
                        </svg>
                      </div>
                      <span className="gsi-material-button-contents">
                        {isLoggingIn
                          ? 'Conectando con Google…'
                          : rememberedUser
                          ? 'Continuar con Google'
                          : 'Sign in with Google'}
                      </span>
                    </div>
                  </button>

                  {onOpenLocalMode && (
                    <button
                      type="button"
                      onClick={onOpenLocalMode}
                      className="inline-flex items-center gap-2 h-[44px] px-4 rounded-[10px] border border-white/12 bg-[#141418] hover:bg-[#1B1B21] text-xs font-medium text-[#E4E4EC] transition-colors whitespace-nowrap"
                    >
                      <HardDrive className="h-4 w-4 text-[#FF5263]" />
                      <span>Abrir música local</span>
                    </button>
                  )}

                  <PWAInstallButton variant="signin" />
                </div>

                <p className="text-xs text-[#80808F] leading-relaxed">
                  {rememberedUser
                    ? 'Tu cuenta sigue recordada para renovar el acceso a tus listas de YouTube Music.'
                    : 'Usa tu carpeta local y el estudio sin iniciar sesión, o conecta Google para sincronizar playlists.'}
                </p>

                {error && (
                  <div className="rounded-xl bg-red-500/10 border border-red-500/25 px-4 py-3 text-xs text-red-200 max-w-md leading-relaxed">
                    {error}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-white/[0.08] text-xs">
                <div>
                  <p className="text-lg font-bold text-white tabular-nums font-[var(--font-display)]">
                    5,000
                  </p>
                  <p className="text-[#8E8E9B] mt-0.5">Pistas por lista</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-white tabular-nums font-[var(--font-display)]">
                    16
                  </p>
                  <p className="text-[#8E8E9B] mt-0.5">Instrumentos vivos</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-white tabular-nums font-[var(--font-display)]">
                    Offline
                  </p>
                  <p className="text-[#8E8E9B] mt-0.5">Audio y letras</p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[300px] lg:min-h-full overflow-hidden border-t lg:border-t-0 lg:border-l border-white/[0.07] bg-[#111114]">
            <img
              src="/src/assets/images/hero_acoustic_studio_1795127665141.jpg"
              alt="Estudio de escucha acústica con tocadiscos y colección de vinilos"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/25 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#09090B]/45 via-transparent to-transparent hidden lg:block" />
            <div className="absolute bottom-6 left-6 right-6 flex items-center justify-between gap-4 text-xs text-[#D4D4DC]">
              <p className="font-medium tracking-tight">
                YouTube Music · Biblioteca local · Estudio integrado
              </p>
            </div>
          </div>
        </section>

        {/* Section 01: Listening & Library Bento */}
        <section
          id="escucha"
          className="px-5 sm:px-10 lg:px-16 py-20 lg:py-24 max-w-7xl mx-auto space-y-10"
        >
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-medium text-[#FF5263] tabular-nums">
              01 · Reproducción y biblioteca
            </p>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-white text-balance font-[var(--font-display)]">
              Tus listas de YouTube y tu música guardada, sin fricción.
            </h2>
            <p className="text-sm sm:text-[15px] text-[#9898A6] leading-relaxed">
              Combina el catálogo completo de tus playlists en la nube con una
              biblioteca offline rápida pensada para no depender de la señal.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <article className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#111115] p-6 sm:p-8 flex flex-col justify-between gap-8">
              <div className="space-y-4">
                <div className="h-10 w-10 rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-[#FF5263]">
                  <ArrowUpDown className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-semibold text-white">
                  Control total sobre listas grandes
                </h3>
                <p className="text-sm text-[#9C9CAA] leading-relaxed max-w-xl">
                  Crea playlists nuevas, mezcla al instante, guarda tu Colección
                  maestra y ordena manualmente o por título, artista y duración
                  antes de sincronizar los cambios con YouTube.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-6 border-t border-white/[0.07] text-xs text-[#C8C8D2]">
                <span>Colección maestra</span>
                <span>Aleatorio real</span>
                <span>Enlaces directos</span>
              </div>
            </article>

            <article className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#111115] p-6 sm:p-8 flex flex-col justify-between gap-8">
              <div className="space-y-4">
                <div className="h-10 w-10 rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-[#FF5263]">
                  <WifiOff className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-semibold text-white">
                  Offline real y letras guardadas
                </h3>
                <p className="text-sm text-[#9C9CAA] leading-relaxed">
                  Importa carpetas de audio, guarda playlists locales de enlaces
                  de YouTube y conserva letras sincronizadas automáticamente en
                  tu dispositivo junto con modo Karaoke y pantalla TV.
                </p>
              </div>
              <div className="pt-6 border-t border-white/[0.07] text-xs text-[#C8C8D2]">
                Ecualizador de 5 bandas · Karaoke · Letras offline
              </div>
            </article>

            <article className="lg:col-span-12 rounded-2xl border border-white/[0.08] bg-[#111115] p-6 sm:p-7 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Radio className="h-4 w-4 text-[#FF5263]" />
                  <span>Widgets modulares</span>
                </div>
                <p className="text-xs text-[#9898A6] leading-relaxed">
                  Activa solo lo que usas: reloj y temporizador de sueño, listas
                  fijadas, Pomodoro, grabadora de voz, metrónomo y resumen local.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Sliders className="h-4 w-4 text-[#FF5263]" />
                  <span>Resumen privado de escucha</span>
                </div>
                <p className="text-xs text-[#9898A6] leading-relaxed">
                  Consulta tus canciones más escuchadas, minutos totales y
                  actividad semanal guardada localmente en tu equipo.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Sparkles className="h-4 w-4 text-[#FF5263]" />
                  <span>Asistente Gemini opcional</span>
                </div>
                <p className="text-xs text-[#9898A6] leading-relaxed">
                  Cuando tienes internet puedes encender su widget para dar
                  órdenes en español sobre música, listas, modos y apariencia.
                </p>
              </div>
            </article>
          </div>
        </section>

        {/* Section 02: Music Studio Showcase */}
        <section
          id="estudio"
          className="border-y border-white/[0.07] bg-[#0D0D11]"
        >
          <div className="px-5 sm:px-10 lg:px-16 py-20 lg:py-24 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-7 overflow-hidden rounded-2xl border border-white/[0.09] bg-[#14141A]">
              <img
                src="/src/assets/images/studio_synth_desk_1798623900703.jpg"
                alt="Mesa de producción musical con teclado MIDI, pads iluminados y monitores de estudio"
                loading="lazy"
                className="w-full aspect-[16/9] object-cover"
              />
            </div>

            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-medium text-[#FF5263] tabular-nums">
                  02 · Estudio creativo integrado
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance font-[var(--font-display)]">
                  Toca instrumentos, arma bases y exporta tu propio audio.
                </h2>
                <p className="text-sm text-[#9C9CAA] leading-relaxed">
                  Sin salir de Sonata tienes un espacio de creación musical
                  directo en el navegador que guarda tus sonidos en la carpeta
                  local para volver a usarlos cuando quieras.
                </p>
              </div>

              <ul className="space-y-3.5 text-sm text-[#D4D4DC] border-t border-white/[0.08] pt-6">
                <li className="flex items-start gap-3">
                  <Music2 className="h-4 w-4 text-[#FF5263] shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-semibold text-white">
                      16 instrumentos en vivo:
                    </strong>{' '}
                    alterna entre teclado interactivo y pads de acordes con
                    respuesta táctil.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <Sliders className="h-4 w-4 text-[#FF5263] shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-semibold text-white">
                      Beat Maker y Piano Roll:
                    </strong>{' '}
                    crea secuencias, deshaz o rehace cambios y mezcla capas con
                    precisión.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <HardDrive className="h-4 w-4 text-[#FF5263] shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-semibold text-white">
                      Exportación WAV y MIDI:
                    </strong>{' '}
                    guarda tus grabaciones, notas de voz y pistas editadas sin
                    conexión.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Section 03: Personalization & Lore Engine */}
        <section
          id="diseno"
          className="px-5 sm:px-10 lg:px-16 py-20 lg:py-24 max-w-7xl mx-auto space-y-10"
        >
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-medium text-[#FF5263] tabular-nums">
              03 · Personalización visual
            </p>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-white text-balance font-[var(--font-display)]">
              Un reproductor que cambia contigo en cada sesión.
            </h2>
            <p className="text-sm sm:text-[15px] text-[#9898A6] leading-relaxed">
              Ajusta tipografía, densidad, fondo, color por portada o cambia
              automáticamente entre modo día y noche. También puedes guardar y
              compartir cualquier paleta mediante enlace o código QR.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Lore Engine Signature Showcase */}
            <div className="lg:col-span-5 rounded-2xl border border-[#5CD8EE]/25 bg-[#0F0C1B] overflow-hidden flex flex-col justify-between">
              <div className="relative aspect-[16/10] overflow-hidden bg-[#0F0C1B]">
                <img
                  src="/assets/aistudio/Gemini_Generated_Image_v34aarv34aarv34a_c4879634.jpg"
                  alt="Emblema de la paleta Lore Engine"
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0F0C1B] via-transparent to-transparent" />
              </div>
              <div className="p-6 space-y-2.5">
                <div className="flex items-center gap-2 text-[#5CD8EE] text-xs font-medium">
                  <Palette className="h-4 w-4" />
                  <span>Paleta destacada</span>
                </div>
                <h3 className="text-xl font-semibold text-[#F5EAD0]">
                  Lore Engine
                </h3>
                <p className="text-sm text-[#A89BB8] leading-relaxed">
                  Índigo cósmico, violeta amatista, cian eléctrico y oro champán
                  con botones de control animados exclusivamente al activar esta
                  paleta.
                </p>
              </div>
            </div>

            {/* Other Palette & Customization Tiles */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {PALETTE_PREVIEWS.map((pal) => (
                <div
                  key={pal.name}
                  className="rounded-2xl border border-white/[0.08] bg-[#111115] p-5 flex flex-col justify-between gap-5"
                >
                  <div className="flex items-center gap-2">
                    {pal.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="h-7 w-7 rounded-lg border border-white/12 shrink-0"
                        style={{ backgroundColor: hex }}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold text-white">
                      {pal.name}
                    </h3>
                    <p className="text-xs text-[#9898A6] leading-relaxed">
                      {pal.detail}
                    </p>
                  </div>
                </div>
              ))}

              <div className="sm:col-span-2 rounded-2xl border border-white/[0.08] bg-[#111115] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-white">
                    Temas por playlist, aura reactiva y compartir por QR
                  </h3>
                  <p className="text-xs text-[#9898A6] leading-relaxed">
                    Asigna una atmósfera distinta a cada lista y activa efectos
                    opcionales como fondo animado o Modo Zen desde Ajustes.
                  </p>
                </div>
                <QrCode className="h-6 w-6 text-[#FF5263] shrink-0" />
              </div>
            </div>
          </div>
        </section>

        {/* Section 04: Mobile, Gaming, Auto & Online Gemini */}
        <section
          id="movil"
          className="border-t border-white/[0.07] bg-[#0D0D11]"
        >
          <div className="px-5 sm:px-10 lg:px-16 py-20 lg:py-24 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-6 order-2 lg:order-1 space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-medium text-[#FF5263] tabular-nums">
                  04 · Teléfono, modos rápidos y Gemini
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance font-[var(--font-display)]">
                  Diseñado para moverse contigo y responder al instante.
                </h2>
                <p className="text-sm text-[#9C9CAA] leading-relaxed">
                  Instala Sonata como app en tu teléfono con barra inferior
                  táctil, gestos para cambiar canción, mini reproductor flotante
                  y lanzadores por QR o NFC.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="rounded-xl border border-white/[0.08] bg-[#14141A] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Gamepad2 className="h-4 w-4 text-[#FF5263]" />
                    <span>Modo Videojuegos</span>
                  </div>
                  <p className="text-xs text-[#9898A6] leading-relaxed">
                    Bajo consumo, botones grandes y perfiles de audio como Pasos
                    / Detalles, Ambiente Épico o Voz / Discord.
                  </p>
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-[#14141A] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <CarFront className="h-4 w-4 text-[#FF5263]" />
                    <span>Modo Auto y Escritorio</span>
                  </div>
                  <p className="text-xs text-[#9898A6] leading-relaxed">
                    Portada de alto contraste, tres controles gigantes y pantalla
                    encendida mientras escuchas.
                  </p>
                </div>

                <div className="sm:col-span-2 rounded-xl border border-white/[0.08] bg-[#14141A] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Sparkles className="h-4 w-4 text-[#FF5263]" />
                    <span>Asistente Gemini (opcional, solo con internet)</span>
                  </div>
                  <p className="text-xs text-[#9898A6] leading-relaxed">
                    Actívalo en Widgets para escribir órdenes en español como
                    «Modo juegos y EQ pasos», «Pon tema Lore Engine» o «Apaga en
                    20 min». Solo ejecuta acciones seguras de la app.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 order-1 lg:order-2 overflow-hidden rounded-2xl border border-white/[0.09] bg-[#14141A]">
              <img
                src="/src/assets/images/mobile_night_listening_1798623911420.jpg"
                alt="Audífonos inalámbricos y teléfono con ondas de audio en un escritorio nocturno"
                loading="lazy"
                className="w-full aspect-[4/3] object-cover"
              />
            </div>
          </div>
        </section>

        {/* Closing Action Band */}
        <section className="px-5 sm:px-10 lg:px-16 py-20 max-w-5xl mx-auto text-center space-y-6">
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-white text-balance font-[var(--font-display)]">
            Empieza escuchando o creando música ahora mismo.
          </h2>
          <p className="text-sm sm:text-[15px] text-[#9898A6] max-w-xl mx-auto leading-relaxed">
            Conecta tu cuenta de Google para traer tus listas de YouTube Music,
            o entra directo a la carpeta local y al estudio sin crear una cuenta.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onLogin}
              disabled={isLoggingIn}
              className="px-6 py-3 rounded-xl bg-[#FF3B4E] hover:bg-[#ff5263] text-sm font-semibold text-white transition-colors disabled:opacity-60"
            >
              {isLoggingIn
                ? 'Conectando…'
                : rememberedUser
                ? 'Continuar con Google'
                : 'Conectar con Google'}
            </button>
            {onOpenLocalMode && (
              <button
                type="button"
                onClick={onOpenLocalMode}
                className="px-6 py-3 rounded-xl border border-white/12 bg-[#141418] hover:bg-[#1B1B21] text-sm font-medium text-[#E4E4EC] transition-colors"
              >
                Abrir sin conexión
              </button>
            )}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/[0.07] px-5 sm:px-8 lg:px-12 py-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#80808F]">
          <span className="font-semibold text-white font-[var(--font-display)]">
            Sonata
          </span>
          <div className="flex flex-wrap items-center justify-center gap-6">
            <a href="#escucha" className="hover:text-white transition-colors">
              Escucha
            </a>
            <a href="#estudio" className="hover:text-white transition-colors">
              Estudio
            </a>
            <a href="#diseno" className="hover:text-white transition-colors">
              Diseño
            </a>
            <a href="#movil" className="hover:text-white transition-colors">
              Móvil y modos
            </a>
          </div>
          <span>Audio local privado en tu dispositivo</span>
        </div>
      </footer>
    </div>
  );
};
