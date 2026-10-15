import { useState } from 'react';

export const ProfileSecurityTab = ({ profile, onRevokeSession, onChangePassword }) => {
  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [sessions, setSessions] = useState(profile.activeSessions || []);
  const [is2faActive, setIs2faActive] = useState(profile.is2faEnabled ?? true);
  const [statusMessage, setStatusMessage] = useState(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const showStatus = (msg, isError = false) => {
    setStatusMessage({ text: msg, isError });
    setTimeout(() => setStatusMessage(null), 3500);
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (passwords.newPassword !== passwords.confirmPassword) {
      showStatus('New passwords do not match.', true);
      return;
    }
    if (passwords.newPassword.length < 8) {
      showStatus('New password must be at least 8 characters long.', true);
      return;
    }

    setIsUpdatingPassword(true);
    try {
      if (onChangePassword) {
        await onChangePassword(passwords);
      }
      showStatus('Password updated successfully!');
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      showStatus(err.message || 'Failed to update password.', true);
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleRevoke = async (sessionId) => {
    try {
      if (onRevokeSession) {
        await onRevokeSession(sessionId);
      }
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      showStatus('Session revoked successfully.');
    } catch {
      showStatus('Could not revoke session.', true);
    }
  };

  const handleRevokeAllOthers = async () => {
    const others = sessions.filter((s) => !s.isCurrent);
    for (const s of others) {
      if (onRevokeSession) await onRevokeSession(s.id);
    }
    setSessions((prev) => prev.filter((s) => s.isCurrent));
    showStatus('All other active sessions have been terminated.');
  };

  return (
    <div className="space-y-6">
      {/* Status Feedback Toast */}
      {statusMessage && (
        <div
          className={`p-3 rounded-md text-xs font-medium flex items-center gap-2 ${
            statusMessage.isError
              ? 'bg-rose-50 border border-rose-200 text-rose-800'
              : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">
            {statusMessage.isError ? 'error' : 'check_circle'}
          </span>
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* 1. Change Password & Auth Credentials */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 md:p-6 shadow-xs">
        <div className="pb-4 border-b border-slate-200">
          <h3 className="text-base sm:text-lg font-semibold text-slate-900">
            Authentication & Password
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Ensure your account is secured with a strong password.
          </p>
        </div>

        <form onSubmit={handlePasswordSubmit} className="pt-5 max-w-xl space-y-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Current Password
            </label>
            <input
              type="password"
              value={passwords.currentPassword}
              onChange={(e) =>
                setPasswords((prev) => ({ ...prev, currentPassword: e.target.value }))
              }
              placeholder="••••••••••••"
              className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                New Password
              </label>
              <input
                type="password"
                value={passwords.newPassword}
                onChange={(e) =>
                  setPasswords((prev) => ({ ...prev, newPassword: e.target.value }))
                }
                placeholder="At least 8 characters"
                className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Confirm New Password
              </label>
              <input
                type="password"
                value={passwords.confirmPassword}
                onChange={(e) =>
                  setPasswords((prev) => ({ ...prev, confirmPassword: e.target.value }))
                }
                placeholder="Repeat new password"
                className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
                required
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isUpdatingPassword}
              className="px-4 py-2 text-xs font-medium bg-primary hover:bg-primary-hover text-white rounded-md transition-colors duration-150 shadow-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center gap-2 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:outline-none"
            >
              {isUpdatingPassword ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                  <span>Updating...</span>
                </>
              ) : (
                <span>Update Password</span>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* 2. Two-Factor Authentication (2FA) */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 md:p-6 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
        <div className="space-y-1 max-w-xl">
          <div className="flex items-center gap-2">
            <h3 className="text-base sm:text-lg font-semibold text-slate-900">
              Two-Factor Authentication (2FA)
            </h3>
            <span className="px-2 py-0.5 text-[10px] font-medium rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
              Active
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Add an extra layer of security to your account during sign-in and high-value transactions with authenticator apps (TOTP).
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setIs2faActive(!is2faActive);
            showStatus(
              is2faActive
                ? 'Two-factor authentication disabled'
                : 'Two-factor authentication enabled'
            );
          }}
          className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors duration-150 cursor-pointer shrink-0 focus-visible:ring-2 focus-visible:ring-slate-300 focus-visible:outline-none ${
            is2faActive
              ? 'border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100'
              : 'border-slate-200 text-slate-700 bg-white hover:bg-slate-50'
          }`}
        >
          {is2faActive ? 'Reconfigure 2FA' : 'Enable 2FA'}
        </button>
      </div>

      {/* 3. Active Login Sessions */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 md:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200 gap-4">
          <div>
            <h3 className="text-base sm:text-lg font-semibold text-slate-900">Active Login Sessions</h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Devices currently signed into your account. Terminate any unrecognized sessions.
            </p>
          </div>

          {sessions.length > 1 && (
            <button
              type="button"
              onClick={handleRevokeAllOthers}
              className="text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-3 py-1.5 rounded-md transition-colors duration-150 border border-rose-200 cursor-pointer self-start sm:self-auto focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:outline-none"
            >
              Revoke All Other Sessions
            </button>
          )}
        </div>

        <div className="divide-y divide-slate-100 pt-1">
          {sessions.map((sess) => (
            <div
              key={sess.id}
              className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-600 shrink-0">
                  <span className="material-symbols-outlined text-[18px]">
                    {sess.device.includes('iPhone')
                      ? 'smartphone'
                      : sess.device.includes('iPad')
                      ? 'tablet_mac'
                      : 'laptop_mac'}
                  </span>
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-900">{sess.device}</span>
                    {sess.isCurrent && (
                      <span className="px-2 py-0.5 text-[10px] font-medium rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                        This Device
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">{sess.browser}</div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    IP: {sess.ipAddress} • {sess.lastActive}
                  </div>
                </div>
              </div>

              {!sess.isCurrent && (
                <button
                  type="button"
                  onClick={() => handleRevoke(sess.id)}
                  className="text-xs font-medium text-slate-600 hover:text-rose-600 px-3 py-1.5 rounded-md border border-slate-200 hover:border-rose-200 hover:bg-rose-50/50 transition-colors duration-150 cursor-pointer self-start sm:self-center focus-visible:ring-2 focus-visible:ring-slate-300 focus-visible:outline-none"
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
