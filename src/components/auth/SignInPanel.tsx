import { useEffect, useState } from 'react';
import { LogIn, User } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { findGroupByInvite, joinGroup, readInviteFromUrl, clearInviteFromUrl } from '../../lib/groups';

export default function SignInPanel() {
  const { signInWithGoogle, signInAsGuest } = useAuth();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inviteName, setInviteName] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [inviteGroupName, setInviteGroupName] = useState<string | null>(null);

  useEffect(() => {
    const { code, name: prefill } = readInviteFromUrl();
    if (code) {
      setInviteCode(code);
      if (prefill) {
        setInviteName(prefill);
        setName(prefill);
      }
      // Try to fetch the group name (best effort).
      findGroupByInvite(code).then((g) => {
        if (g) setInviteGroupName(g.name);
      });
    }
  }, []);

  async function onGoogle() {
    setBusy(true);
    setError(null);
    const result = await signInWithGoogle();
    setBusy(false);
    if (!result.ok) setError(result.error ?? 'Sign-in failed');
  }

  async function onGuest() {
    if (!name.trim()) {
      setError('Please enter your name.');
      return;
    }
    setError(null);
    signInAsGuest(name);
    if (inviteCode) {
      const g = await findGroupByInvite(inviteCode);
      if (g) {
        await joinGroup(g.id, name.trim(), null);
      }
      clearInviteFromUrl();
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 to-blue-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 sm:p-8">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-blue-600 text-white mb-3">
            <LogIn size={20} />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">MedSick</h1>
          <p className="text-sm text-gray-500">Anesthesia OR Simulator</p>
        </div>

        {inviteCode && (
          <div className="mb-5 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm">
            <div className="font-bold text-blue-900">You have been invited to a group</div>
            <div className="text-blue-800">
              {inviteGroupName ? `Group: "${inviteGroupName}"` : `Invite code: ${inviteCode}`}
              {inviteName && (
                <>
                  <br />
                  Pre-filled name: <span className="font-semibold">{inviteName}</span>
                </>
              )}
            </div>
          </div>
        )}

        <button
          onClick={onGoogle}
          disabled={busy}
          className="w-full flex items-center justify-center gap-3 border border-gray-300 rounded-lg py-2.5 px-4 text-sm font-semibold hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <GoogleLogo />
          Continue with Google
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-gray-400">
          <div className="flex-1 h-px bg-gray-200" />
          OR
          <div className="flex-1 h-px bg-gray-200" />
        </div>

        <div>
          <label className="text-xs font-semibold text-gray-600 uppercase tracking-wider">
            Continue as Guest
          </label>
          <div className="mt-1.5 flex gap-2">
            <div className="flex-1 relative">
              <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && onGuest()}
                placeholder="Your name"
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-400"
              />
            </div>
            <button
              onClick={onGuest}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              {inviteCode ? 'Join group' : 'Enter'}
            </button>
          </div>
          {!inviteCode && (
            <p className="mt-2 text-xs text-gray-500">
              Guest mode keeps everything in your browser. To create groups across devices,
              sign in with Google.
            </p>
          )}
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-2.5 text-sm text-red-700">
            {error}
          </div>
        )}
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
