import { useEffect, useRef, useState } from 'react';
import { Check, Plus, RotateCcw, Sparkles, Star, Trash2, Users, X } from 'lucide-react';
import { attachDialogDismissListeners, closeTopLayer } from '../utils/dialog';

const AVATAR_CHOICES = ['🐼', '🐯', '🐰', '🦊', '🐻', '🐸', '🦁', '🐨', '🐙', '🦄'];

export default function ProfileModal({
  isOpen,
  onClose,
  profiles,
  activeProfileId,
  isOnline,
  onSelectProfile,
  onCreateProfile,
  onDeleteProfile,
  onResetProgress,
}) {
  const dialogRef = useRef(null);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(AVATAR_CHOICES[0]);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmResetId, setConfirmResetId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      setError('');
      setConfirmResetId(null);
      setConfirmDeleteId(null);
      dialog.removeAttribute('data-closing');
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      closeTopLayer(dialog);
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    return attachDialogDismissListeners(dialog, onClose);
  }, [onClose]);

  const handleCreate = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a learner name.');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      await onCreateProfile({ name: trimmed, avatar });
      setName('');
      setAvatar(AVATAR_CHOICES[0]);
    } catch (err) {
      setError(err?.message || 'Could not create profile.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (profileId) => {
    setError('');
    setIsSubmitting(true);
    try {
      await onDeleteProfile(profileId);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err?.message || 'Could not delete profile.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = async (profileId) => {
    setError('');
    setIsSubmitting(true);
    try {
      await onResetProgress(profileId);
      setConfirmResetId(null);
    } catch (err) {
      setError(err?.message || 'Could not reset progress.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      onClose={() => {
        if (isOpen) onClose();
      }}
      aria-labelledby="profile-modal-title"
      className="sticker-dialog m-auto w-[min(94vw,560px)] max-h-[88vh] rounded-3xl border-4 border-emerald-300 bg-amber-50 p-0 shadow-2xl"
    >
      <div className="flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-emerald-200 bg-white px-5 py-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 border-2 border-emerald-300"
              aria-hidden="true"
            >
              <Users className="h-6 w-6 text-emerald-700" />
            </div>
            <div>
              <h2 id="profile-modal-title" className="text-xl font-bold text-stone-800">
                Learner Profiles
              </h2>
              <p className="text-xs sm:text-sm font-medium text-stone-500">
                {isOnline
                  ? 'Progress is saved automatically to the database'
                  : 'Offline mode — changes are stored locally'}
              </p>
            </div>
          </div>

          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label="Close learner profiles"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100 active:scale-95 transition cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-2xl border-2 border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700"
            >
              {error}
            </div>
          )}

          {/* Profile List */}
          <div className="space-y-2.5">
            {profiles.map((profile) => {
              const isActive = profile.id === activeProfileId;
              const isConfirmingReset = confirmResetId === profile.id;
              const isConfirmingDelete = confirmDeleteId === profile.id;

              return (
                <div
                  key={profile.id}
                  className={`rounded-2xl border-2 p-3 transition ${
                    isActive
                      ? 'bg-emerald-50 border-emerald-400 shadow-xs'
                      : 'bg-white border-stone-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProfile(profile.id);
                        onClose();
                      }}
                      className="flex items-center gap-3 text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <span
                        className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-amber-100 border-2 border-amber-200 text-2xl"
                        aria-hidden="true"
                      >
                        {profile.avatar}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-stone-800 truncate">{profile.name}</span>
                          {isActive && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-bold text-white">
                              <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                              Active
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-xs font-semibold text-stone-500 mt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                            {profile.totalStars ?? 0} stars
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Sparkles className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                            {profile.unlockedCount ?? 0} stickers
                          </span>
                          {(profile.totalPractices ?? 0) > 0 && (
                            <span>{profile.totalPractices} tries</span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => {
                          setConfirmDeleteId(null);
                          setConfirmResetId(isConfirmingReset ? null : profile.id);
                        }}
                        title={`Reset progress for ${profile.name}`}
                        aria-label={`Reset progress for ${profile.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-600 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-700 cursor-pointer disabled:opacity-40"
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      </button>

                      {profiles.length > 1 && isOnline && (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => {
                            setConfirmResetId(null);
                            setConfirmDeleteId(isConfirmingDelete ? null : profile.id);
                          }}
                          title={`Delete profile ${profile.name}`}
                          aria-label={`Delete profile ${profile.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-600 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-600 cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isConfirmingReset && (
                    <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-amber-100/80 border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-900">
                      <span>Clear all stars & stickers for {profile.name}?</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmResetId(null)}
                          className="rounded-lg bg-white px-2.5 py-1 text-stone-700 border border-stone-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => handleReset(profile.id)}
                          className="rounded-lg bg-amber-600 px-2.5 py-1 text-white font-bold cursor-pointer disabled:opacity-50"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                  )}

                  {isConfirmingDelete && (
                    <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-rose-100/80 border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-900">
                      <span>Delete {profile.name} and all their history?</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg bg-white px-2.5 py-1 text-stone-700 border border-stone-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => handleDelete(profile.id)}
                          className="rounded-lg bg-rose-600 px-2.5 py-1 text-white font-bold cursor-pointer disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add New Profile Form */}
          {isOnline && (
            <form
              onSubmit={handleCreate}
              className="rounded-2xl border-2 border-dashed border-emerald-300 bg-white/90 p-4 space-y-3"
            >
              <h3 className="text-sm font-bold text-stone-700">Add a New Learner</h3>

              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Choose avatar">
                {AVATAR_CHOICES.map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    aria-pressed={avatar === choice}
                    aria-label={`Avatar ${choice}`}
                    onClick={() => setAvatar(choice)}
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border-2 text-xl transition cursor-pointer ${
                      avatar === choice
                        ? 'bg-emerald-100 border-emerald-500 scale-105'
                        : 'bg-stone-50 border-stone-200 hover:border-emerald-300'
                    }`}
                  >
                    {choice}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={40}
                  placeholder="Learner name (e.g. Maya)"
                  aria-label="Learner name"
                  className="flex-1 rounded-xl border-2 border-stone-200 bg-stone-50 px-3.5 py-2 text-sm font-semibold text-stone-800 placeholder:text-stone-400 focus:border-emerald-400 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex items-center gap-1.5 rounded-xl border-2 border-emerald-500 bg-emerald-500 px-4 py-2 text-sm font-bold text-white shadow-xs hover:bg-emerald-600 active:scale-95 transition cursor-pointer disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </dialog>
  );
}
