import React, { useRef, useState } from 'react';
import { Check, LogOut, Upload, UserCheck, X } from 'lucide-react';
import { AVATAR_PRESETS, AvatarArtwork, PlayerAvatar } from '../data/avatars';
import { RankTier } from '../types/game';
import { resizeImageToBase64 } from '../utils/storage';
import { RenMascot } from './RenMascot';

interface ProfileSetupViewProps {
  initialUsername?: string;
  initialAvatarId?: string;
  initialCustomAvatar?: string | null;
  googlePhotoUrl?: string | null;
  currentTier?: RankTier;
  isEditing?: boolean;
  onSave: (
    username: string,
    avatarId: string,
    customAvatarBase64: string | null
  ) => Promise<void> | void;
  onCancel?: () => void;
  onSignOut?: () => Promise<void> | void;
}

export const ProfileSetupView: React.FC<ProfileSetupViewProps> = ({
  initialUsername = 'Kanji_Challenger',
  initialAvatarId = 'kendo-student',
  initialCustomAvatar = null,
  googlePhotoUrl = null,
  currentTier = 'Bronze',
  isEditing = false,
  onSave,
  onCancel,
  onSignOut,
}) => {
  const [username, setUsername] = useState(initialUsername);
  const [avatarId, setAvatarId] = useState(initialAvatarId);
  const [customAvatar, setCustomAvatar] = useState<string | null>(initialCustomAvatar);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setIsUploading(true);
    try {
      const base64 = await resizeImageToBase64(file);
      setCustomAvatar(base64);
      setAvatarId('custom');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleSelectPreset = (id: string) => {
    setAvatarId(id);
    setCustomAvatar(null);
    setErrorMsg(null);
  };

  const handleUseGooglePhoto = () => {
    setAvatarId('google');
    setCustomAvatar(null);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = username.trim();
    if (!cleaned) {
      setErrorMsg('Username tidak boleh kosong.');
      return;
    }
    if (cleaned.length > 16) {
      setErrorMsg('Username maksimal 16 karakter.');
      return;
    }
    setErrorMsg(null);
    setIsSaving(true);
    try {
      await onSave(cleaned, avatarId, customAvatar);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan profil ke server. Coba lagi.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-8 space-y-5">
      <RenMascot
        size="sm"
        mood="encourage"
        message={
          isEditing
            ? 'Perbarui username atau pilih avatar baru untuk tampil di Papan Peringkat!'
            : 'Akun Google terhubung! Lengkapi Kartu Penantangmu sebelum masuk ke arena.'
        }
      />

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-[#11182A] border border-white/8 p-5 sm:p-7 space-y-6"
      >
        <div className="flex items-center justify-between gap-4 border-b border-white/8 pb-4">
          <div>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-white">
              {isEditing ? 'Edit Profil Penantang' : 'Buat Kartu Penantang'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
              Tampil di Room PvP Online & Papan Peringkat
            </p>
          </div>
          {isEditing && onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Batal</span>
            </button>
          ) : (
            onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/6 hover:bg-red-500/15 border border-white/10 hover:border-red-400/40 text-slate-200 hover:text-red-300 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out</span>
              </button>
            )
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Left: Preview & Username */}
          <div className="lg:col-span-5 space-y-5">
            <div className="flex items-center gap-4 pb-4 border-b border-white/8">
              <PlayerAvatar
                avatarId={avatarId}
                customAvatarBase64={customAvatar}
                googlePhotoUrl={googlePhotoUrl}
                tier={currentTier}
                sizeClass="w-16 h-16 sm:w-20 sm:h-20"
                username={username || 'Kanji_Challenger'}
              />
              <div className="min-w-0">
                <div className="text-xs text-orange-300 font-medium">Divisi {currentTier}</div>
                <div className="font-display font-bold text-lg text-white truncate mt-0.5">
                  {username.trim() || 'Kanji_Challenger'}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">Pratinjau Kartu</div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-slate-300 mb-1.5">
                <label htmlFor="player-username" className="font-medium">
                  Username
                </label>
                <span className="font-mono-num text-slate-400">{username.length}/16</span>
              </div>
              <input
                id="player-username"
                type="text"
                maxLength={16}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Kanji_Challenger"
                className="w-full min-h-[48px] rounded-xl bg-[#080C16] border border-white/10 focus:border-orange-400 focus:outline-none px-4 py-3 text-white text-base font-medium"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
              {googlePhotoUrl && (
                <button
                  type="button"
                  onClick={handleUseGooglePhoto}
                  className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    avatarId === 'google' && !customAvatar
                      ? 'bg-cyan-500/15 border-cyan-400 text-cyan-200'
                      : 'bg-slate-800/80 hover:bg-slate-700 border-white/10 text-slate-100'
                  }`}
                >
                  <span>Pakai Foto Google</span>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-white/10 text-slate-100 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-4 h-4 text-orange-400" />
                <span>{isUploading ? 'Memproses...' : 'Unggah Foto Sendiri'}</span>
              </button>
            </div>
          </div>

          {/* Right: 8 Anime Avatar Grid */}
          <div className="lg:col-span-7">
            <div className="text-xs sm:text-sm font-medium text-slate-300 mb-3">
              Pilih Avatar Anime Resmi
            </div>
            <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
              {AVATAR_PRESETS.map((preset) => {
                const selected = !customAvatar && avatarId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`group relative rounded-xl p-1.5 sm:p-2 border text-left transition-all duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
                      selected
                        ? 'bg-orange-500/15 border-orange-400'
                        : 'bg-[#080C16]/70 border-white/8 hover:border-white/25'
                    }`}
                  >
                    <div className="relative aspect-square rounded-lg overflow-hidden mb-1.5">
                      <AvatarArtwork avatarId={preset.id} />
                      {selected && (
                        <div className="absolute top-1 right-1 w-5 h-5 rounded-full bg-orange-500 text-slate-950 flex items-center justify-center">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </div>
                    <div className="text-[11px] sm:text-xs font-medium text-slate-200 truncate text-center">
                      {preset.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/40 px-4 py-3 text-sm text-red-300">
            {errorMsg}
          </div>
        )}

        <div className="flex justify-end pt-3 border-t border-white/8">
          <button
            type="submit"
            disabled={isSaving || isUploading}
            className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-60 text-slate-950 font-display font-bold text-base transition-all active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
          >
            <UserCheck className="w-5 h-5" />
            <span>
              {isSaving
                ? 'Menyimpan...'
                : isEditing
                  ? 'Simpan Perubahan'
                  : 'Simpan & Masuk Lobi'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
