import React, { useEffect, useState } from 'react';
import { ExternalLink, LogIn, Music, RefreshCw, Swords, Trophy, Users } from 'lucide-react';
import { RenMascot } from './RenMascot';
import { audioEngine } from '../utils/audioEngine';

interface WelcomeViewProps {
  onGoogleLogin: () => Promise<void>;
  onGoogleRedirectLogin?: () => Promise<void>;
  isInIframe: boolean;
  isSigningIn: boolean;
  authError: string | null;
  authErrorCode: string | null;
}

const WELCOME_QUOTES = [
  'Selamat datang di KANJI ARENA! Masuk dengan Google untuk berduel cepat bersama temanmu!',
  'Pilih Step 2–15, buat Room 6 karakter, dan adu refleks Tug-of-War selama 60 detik!',
  'Kumpulkan RP Ranked dan rebut gelar tertinggi Grandmaster (漢字王)!',
];

export const WelcomeView: React.FC<WelcomeViewProps> = ({
  onGoogleLogin,
  onGoogleRedirectLogin,
  isInIframe,
  isSigningIn,
  authError,
  authErrorCode,
}) => {
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [bgmMuted, setBgmMuted] = useState<boolean>(() => audioEngine.isBgmMuted());

  useEffect(() => {
    return audioEngine.subscribe(() => {
      setBgmMuted(audioEngine.isBgmMuted());
    });
  }, []);

  const handleNextQuote = () => {
    setQuoteIdx((prev) => (prev + 1) % WELCOME_QUOTES.length);
  };

  const handleLoginClick = async () => {
    await onGoogleLogin();
  };

  const isPopupBlocked =
    authErrorCode === 'auth/popup-blocked' ||
    authErrorCode === 'auth/operation-not-supported-in-this-environment' ||
    Boolean(authError && authError.toLowerCase().includes('popup-blocked'));

  const currentHref = typeof window !== 'undefined' ? window.location.href : '#';

  return (
    <div className="min-h-screen arena-grid-bg flex flex-col justify-center px-4 sm:px-6 py-8 lg:py-14">
      <div className="max-w-6xl mx-auto w-full space-y-10 lg:space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Hero Copy & Google Sign-In */}
          <div className="lg:col-span-7 space-y-5 text-center lg:text-left">
            <div className="flex items-center justify-center lg:justify-start gap-2 text-xs font-medium text-orange-300">
              <span>Speed Rank Battle Online</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-300">Step 2 – Step 15</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-300">PvP & Ranked</span>
            </div>

            <h1 className="font-display font-extrabold text-3xl sm:text-5xl lg:text-6xl tracking-tight text-white leading-[1.08] [text-wrap:balance]">
              KANJI ARENA: Speed Rank Battle
            </h1>

            <p className="text-sm sm:text-base lg:text-lg text-slate-300 leading-relaxed max-w-xl mx-auto lg:mx-0">
              Adu cepat bacaan Kanji dalam duel Tug-of-War 60 detik. Masuk dengan Google untuk membuat room PvP, mencari lawan otomatis, dan bersaing di peringkat online.
            </p>

            {authError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/40 px-4 py-3.5 text-sm text-red-200 max-w-xl mx-auto lg:mx-0 text-left space-y-3">
                <p className="leading-relaxed">{authError}</p>

                {isPopupBlocked && (
                  <div className="space-y-2.5 pt-1 border-t border-red-500/20">
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {isInIframe
                        ? 'Tips: Browser HP atau tampilan pratinjau sering memblokir pop-up. Izinkan pop-up di pengaturan browser atau buka aplikasi di tab browser penuh.'
                        : 'Tips: Izinkan pop-up di Chrome/Safari atau lanjutkan login langsung lewat halaman redirect Google.'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={currentHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Buka di Tab Browser Baru
                      </a>

                      {onGoogleRedirectLogin && (
                        <button
                          type="button"
                          disabled={isSigningIn}
                          onClick={onGoogleRedirectLogin}
                          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs font-semibold text-cyan-200 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Login via Redirect
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="pt-1 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3">
              <button
                type="button"
                disabled={isSigningIn}
                onClick={handleLoginClick}
                className="w-full sm:w-auto min-h-[50px] inline-flex items-center justify-center gap-3 px-7 py-3.5 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-60 text-slate-950 font-display font-bold text-base transition-all active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
              >
                <LogIn className="w-5 h-5" />
                <span>{isSigningIn ? 'Menghubungkan...' : 'Masuk dengan Google'}</span>
              </button>

              <button
                type="button"
                onClick={() => audioEngine.setBgmMuted(!audioEngine.isBgmMuted())}
                className={`w-full sm:w-auto min-h-[50px] inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  bgmMuted
                    ? 'bg-white/5 border-white/12 text-slate-300 hover:text-white'
                    : 'bg-cyan-500/15 border-cyan-400/35 text-cyan-200 hover:bg-cyan-500/25'
                }`}
              >
                <Music className="w-4 h-4" />
                <span>{bgmMuted ? 'OST: Mati' : 'OST: Dojo Horizon'}</span>
              </button>
            </div>
          </div>

          {/* Right Mascot Ren Showcase */}
          <div className="lg:col-span-5 flex justify-center">
            <RenMascot
              size="lg"
              mood="hype"
              message={WELCOME_QUOTES[quoteIdx]}
              onPoke={handleNextQuote}
            />
          </div>
        </div>

        {/* Clean Hairline 3-Feature Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-white/10 pt-8">
          <div className="flex items-start gap-3.5">
            <Users className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display font-bold text-base text-white">Room PvP & Cari Lawan</h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1 leading-relaxed">
                Cari lawan otomatis, pilih room terbuka, atau buat kode 6 karakter Step 2–15.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <Swords className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display font-bold text-base text-white">Tug-of-War 60 Detik</h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1 leading-relaxed">
                Jawab di bawah 1,5 detik untuk Speed Bonus ekstra; salah menjawab memicu stun 1,5s.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <Trophy className="w-5 h-5 text-yellow-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display font-bold text-base text-white">Live Leaderboard & Riwayat</h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1 leading-relaxed">
                RP, peringkat siswa, dan riwayat duel tersinkronisasi otomatis ke cloud.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
