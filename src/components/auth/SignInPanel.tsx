import { useEffect, useState } from 'react';
import { User } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { findGroupByInvite, readInviteFromUrl } from '../../lib/groups';
import { verifyHuman } from '../../lib/recaptcha';
import RecaptchaNotice from './RecaptchaNotice';

export default function SignInPanel() {
  const { signInWithGoogle, signInAsGuest, signOut } = useAuth();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [inviteGroupName, setInviteGroupName] = useState<string | null>(null);

  useEffect(() => {
    const { code } = readInviteFromUrl();
    if (code) {
      setInviteCode(code);
      // Try to fetch the group name (best effort).
      findGroupByInvite(code)
        .then((invite) => {
          if (invite) setInviteGroupName(invite.groupName);
        })
        .catch(() => undefined);
    }
  }, []);

  async function onGoogle() {
    setBusy(true);
    setError(null);
    // The popup must open straight from the click (browsers block popups after
    // an await), so the reCAPTCHA check runs alongside it and a failed check
    // signs the session out again.
    const human = verifyHuman('LOGIN').then(
      () => null,
      (e: Error) => e
    );
    const result = await signInWithGoogle();
    const humanError = await human;
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'Sign-in failed');
    } else if (humanError) {
      await signOut();
      setError(humanError.message);
    }
  }

  async function onGuest() {
    if (!name.trim()) {
      setError('Please enter your name.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await verifyHuman('LOGIN');
    } catch (e) {
      setError((e as Error).message);
      return;
    } finally {
      setBusy(false);
    }
    // Just sign in. If there's a pending invite, GroupsView handles the join
    // (and the display-name prompt) once the app loads — keeping a single,
    // consistent join path for both guest and Google sign-in.
    signInAsGuest(name);
  }

  return (
    <div className="min-h-screen bg-[#0A1212] flex items-center justify-center p-4">
      <div className="bg-[#0F1A1A] border border-[rgba(148,196,189,0.14)] rounded-xl max-w-md w-full p-6 sm:p-8">
        <div className="text-center mb-6">
          <svg viewBox="0 0 240 28" className="w-44 h-7 mx-auto mb-3" aria-hidden="true">
            <path
              d="M0,16 L40,16 L45,4 L50,26 L55,16 L100,16 L105,4 L110,26 L115,16 L160,16 L165,4 L170,26 L175,16 L240,16"
              fill="none"
              stroke="#2FE08A"
              strokeWidth="1.5"
              className="or-trace-slow"
            />
          </svg>
          <h1 className="font-display text-2xl font-bold text-[#E8F2F0]">MedSick</h1>
          <p className="font-mono text-[10px] tracking-[0.25em] text-[#5E7A77] mt-1">ANESTHESIA OR SIMULATOR</p>
        </div>

        {inviteCode && (
          <div className="mb-5 rounded-lg border border-[rgba(51,197,232,0.35)] bg-[rgba(51,197,232,0.07)] p-3 text-sm">
            <div className="font-semibold text-[#7FDCF2]">You have been invited to a group</div>
            <div className="text-[#C4E8F2]">
              {inviteGroupName ? `Group: "${inviteGroupName}"` : `Invite code: ${inviteCode}`}
              <br />
              <span className="text-xs text-[#7FB8C8]">
                Sign in with Google to join — you'll choose your display name next.
              </span>
            </div>
          </div>
        )}

        <button
          onClick={onGoogle}
          disabled={busy}
          className="or-focus w-full flex items-center justify-center gap-3 bg-[#E8F2F0] hover:bg-white text-[#0A1212] border border-transparent rounded-lg py-2.5 px-4 text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <GoogleLogo />
          Continue with Google
        </button>

        <div className="my-5 flex items-center gap-3 font-mono text-[10px] tracking-widest text-[#5E7A77]">
          <div className="flex-1 h-px bg-[rgba(148,196,189,0.14)]" />
          OR
          <div className="flex-1 h-px bg-[rgba(148,196,189,0.14)]" />
        </div>

        <div>
          <label className="font-mono text-[10px] text-[#7E9A96] uppercase tracking-[0.2em]">
            Continue as Guest
          </label>
          <div className="mt-1.5 flex gap-2">
            <div className="flex-1 relative">
              <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5E7A77]" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !busy && onGuest()}
                placeholder="Your name"
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#0A1212] text-[#E8F2F0] placeholder-[#5E7A77] border border-[rgba(148,196,189,0.2)] rounded-lg focus:outline-none focus:border-[#2FE08A] transition-colors"
              />
            </div>
            <button
              onClick={onGuest}
              disabled={busy}
              className="or-focus px-4 py-2 disabled:opacity-50 bg-[rgba(47,224,138,0.12)] hover:bg-[#2FE08A] border border-[rgba(47,224,138,0.5)] text-[#2FE08A] hover:text-[#06140D] text-sm font-semibold rounded-lg transition-colors"
            >
              Enter
            </button>
          </div>
          {inviteCode ? (
            <p className="mt-2 text-xs text-[#6B8783]">
              Guests can't join groups — sign in with Google above to join "{inviteGroupName ?? 'this group'}".
            </p>
          ) : (
            <p className="mt-2 text-xs text-[#6B8783]">
              Guest mode keeps everything in your browser. To create or join groups, sign in with Google.
            </p>
          )}
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-[rgba(255,90,102,0.4)] bg-[rgba(255,90,102,0.08)] p-2.5 text-sm text-[#FF8A92]">
            {error}
          </div>
        )}

        <RecaptchaNotice className="mt-5 text-center" />
      </div>
    </div>
  );
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.6-6 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.4-.4-3.5z"/>
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 16 18.9 13 24 13c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 44c5.2 0 10-2 13.6-5.3l-6.3-5.2C29.2 35 26.7 36 24 36c-5.2 0-9.7-3.4-11.3-8l-6.5 5C9.6 39.6 16.3 44 24 44z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.2 4.2-4 5.5l6.3 5.2C41.9 35.6 44 30.2 44 24c0-1.2-.1-2.4-.4-3.5z"/>
    </svg>
  );
}
