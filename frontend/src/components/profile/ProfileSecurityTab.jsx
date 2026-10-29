import { useState } from 'react';
import {
  validatePasswordChangeForm,
  checkPasswordStrength,
} from '../../utils/profileValidation';

export const ProfileSecurityTab = ({ profile, onRevokeSession, onChangePassword }) => {
  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [showPassword, setShowPassword] = useState({
    current: false,
    new: false,
    confirm: false,
  });

  const [sessions, setSessions] = useState(profile?.activeSessions || []);
  const [is2faActive, setIs2faActive] = useState(profile?.is2faEnabled ?? true);
  const [statusMessage, setStatusMessage] = useState(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const showStatus = (msg, isError = false) => {
    setStatusMessage({ text: msg, isError });
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const strength = checkPasswordStrength(passwords.newPassword);

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const result = validatePasswordChangeForm(passwords);
    setErrors((prev) => {
      const next = { ...prev };
      if (result.errors[field]) {
        next[field] = result.errors[field];
      } else {
        delete next[field];
      }
      return next;
    });
  };

  const handlePasswordChange = (field, value) => {
    const updated = { ...passwords, [field]: value };
    setPasswords(updated);

    if (touched[field]) {
      const result = validatePasswordChangeForm(updated);
      setErrors((prev) => {
        const next = { ...prev };
        if (result.errors[field]) {
          next[field] = result.errors[field];
        } else {
          delete next[field];
        }
        // Also re-check confirmPassword if newPassword changes
        if (field === 'newPassword' && touched.confirmPassword) {
          if (result.errors.confirmPassword) {
            next.confirmPassword = result.errors.confirmPassword;
          } else {
            delete next.confirmPassword;
          }
        }
        return next;
      });
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setTouched({
      currentPassword: true,
      newPassword: true,
      confirmPassword: true,
    });

    const validation = validatePasswordChangeForm(passwords);
    if (!validation.isValid) {
      setErrors(validation.errors);
      showStatus('Please fix the validation errors below before submitting.', true);
      return;
    }

    setIsUpdatingPassword(true);
    try {
      if (onChangePassword) {
        await onChangePassword(passwords);
      }
      showStatus('Password updated successfully!');
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setTouched({});
      setErrors({});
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
            Ensure your account is secured with a strong password (minimum 8 characters with letters and numbers).
          </p>
        </div>

        <form onSubmit={handlePasswordSubmit} noValidate className="pt-5 max-w-xl space-y-4">
          {/* Current Password */}
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Current Password <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                type={showPassword.current ? 'text' : 'password'}
                value={passwords.currentPassword}
                onChange={(e) => handlePasswordChange('currentPassword', e.target.value)}
                onBlur={() => handleBlur('currentPassword')}
                aria-invalid={Boolean(touched.currentPassword && errors.currentPassword)}
                placeholder="••••••••••••"
                className={`w-full bg-white border rounded-md pl-3 pr-10 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors duration-150 ${
                  touched.currentPassword && errors.currentPassword
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                    : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
                }`}
                required
              />
              <button
                type="button"
                onClick={() =>
                  setShowPassword((prev) => ({ ...prev, current: !prev.current }))
                }
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label={showPassword.current ? 'Hide current password' : 'Show current password'}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {showPassword.current ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
            {touched.currentPassword && errors.currentPassword && (
              <p className="text-xs text-rose-600 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">error</span>
                <span>{errors.currentPassword}</span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* New Password */}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                New Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword.new ? 'text' : 'password'}
                  value={passwords.newPassword}
                  onChange={(e) => handlePasswordChange('newPassword', e.target.value)}
                  onBlur={() => handleBlur('newPassword')}
                  aria-invalid={Boolean(touched.newPassword && errors.newPassword)}
                  placeholder="At least 8 characters"
                  className={`w-full bg-white border rounded-md pl-3 pr-10 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors duration-150 ${
                    touched.newPassword && errors.newPassword
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                      : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
                  }`}
                  required
                />
                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((prev) => ({ ...prev, new: !prev.new }))
                  }
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label={showPassword.new ? 'Hide new password' : 'Show new password'}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {showPassword.new ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
              {touched.newPassword && errors.newPassword && (
                <p className="text-xs text-rose-600 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">error</span>
                  <span>{errors.newPassword}</span>
                </p>
              )}
            </div>

            {/* Confirm New Password */}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                Confirm New Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword.confirm ? 'text' : 'password'}
                  value={passwords.confirmPassword}
                  onChange={(e) => handlePasswordChange('confirmPassword', e.target.value)}
                  onBlur={() => handleBlur('confirmPassword')}
                  aria-invalid={Boolean(touched.confirmPassword && errors.confirmPassword)}
                  placeholder="Repeat new password"
                  className={`w-full bg-white border rounded-md pl-3 pr-10 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors duration-150 ${
                    touched.confirmPassword && errors.confirmPassword
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                      : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
                  }`}
                  required
                />
                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((prev) => ({ ...prev, confirm: !prev.confirm }))
                  }
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label={showPassword.confirm ? 'Hide confirm password' : 'Show confirm password'}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {showPassword.confirm ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
              {touched.confirmPassword && errors.confirmPassword && (
                <p className="text-xs text-rose-600 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">error</span>
                  <span>{errors.confirmPassword}</span>
                </p>
              )}
            </div>
          </div>

          {/* Password Strength Meter */}
          {passwords.newPassword && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">Password Strength:</span>
                <span
                  className={`font-semibold ${
                    strength.score <= 1
                      ? 'text-rose-600'
                      : strength.score === 2
                      ? 'text-amber-600'
                      : strength.score === 3
                      ? 'text-blue-600'
                      : 'text-emerald-600'
                  }`}
                >
                  {strength.label}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 h-1.5">
                {[1, 2, 3, 4].map((step) => (
                  <div
                    key={step}
                    className={`rounded-full h-full transition-colors duration-200 ${
                      strength.score >= step
                        ? strength.score <= 1
                          ? 'bg-rose-500'
                          : strength.score === 2
                          ? 'bg-amber-500'
                          : strength.score === 3
                          ? 'bg-blue-500'
                          : 'bg-emerald-500'
                        : 'bg-slate-200'
                    }`}
                  />
                ))}
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] pt-1 text-slate-600">
                <span className={`flex items-center gap-1 ${strength.criteria.length ? 'text-emerald-700' : 'text-slate-400'}`}>
                  <span className="material-symbols-outlined text-[14px]">
                    {strength.criteria.length ? 'check' : 'close'}
                  </span>
                  <span>8+ characters</span>
                </span>
                <span className={`flex items-center gap-1 ${strength.criteria.upper ? 'text-emerald-700' : 'text-slate-400'}`}>
                  <span className="material-symbols-outlined text-[14px]">
                    {strength.criteria.upper ? 'check' : 'close'}
                  </span>
                  <span>Uppercase letter</span>
                </span>
                <span className={`flex items-center gap-1 ${strength.criteria.lower ? 'text-emerald-700' : 'text-slate-400'}`}>
                  <span className="material-symbols-outlined text-[14px]">
                    {strength.criteria.lower ? 'check' : 'close'}
                  </span>
                  <span>Lowercase letter</span>
                </span>
                <span className={`flex items-center gap-1 ${strength.criteria.numberOrSpecial ? 'text-emerald-700' : 'text-slate-400'}`}>
                  <span className="material-symbols-outlined text-[14px]">
                    {strength.criteria.numberOrSpecial ? 'check' : 'close'}
                  </span>
                  <span>Number / symbol</span>
                </span>
              </div>
            </div>
          )}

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
                    {sess.device?.includes('iPhone')
                      ? 'smartphone'
                      : sess.device?.includes('iPad')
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
