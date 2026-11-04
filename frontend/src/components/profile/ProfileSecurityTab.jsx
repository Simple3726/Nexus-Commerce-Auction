import { useState } from 'react';
import {
  validatePasswordChangeForm,
  checkPasswordStrength,
} from '../../utils/profileValidation';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Badge,
  Input,
  Label,
} from '../ui';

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
          className={`p-3.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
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
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Authentication & Password</CardTitle>
            <CardDescription>
              Ensure your account is secured with a strong password (minimum 8 characters with letters and numbers).
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={handlePasswordSubmit} noValidate className="max-w-xl space-y-4">
            {/* Current Password */}
            <div className="space-y-1.5">
              <Label>
                Current Password <span className="text-rose-500">*</span>
              </Label>
              <div className="relative">
                <Input
                  type={showPassword.current ? 'text' : 'password'}
                  value={passwords.currentPassword}
                  onChange={(e) => handlePasswordChange('currentPassword', e.target.value)}
                  onBlur={() => handleBlur('currentPassword')}
                  aria-invalid={Boolean(touched.currentPassword && errors.currentPassword)}
                  placeholder="••••••••••••"
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((prev) => ({ ...prev, current: !prev.current }))
                  }
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-secondary hover:text-on-surface cursor-pointer"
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
              <div className="space-y-1.5">
                <Label>
                  New Password <span className="text-rose-500">*</span>
                </Label>
                <div className="relative">
                  <Input
                    type={showPassword.new ? 'text' : 'password'}
                    value={passwords.newPassword}
                    onChange={(e) => handlePasswordChange('newPassword', e.target.value)}
                    onBlur={() => handleBlur('newPassword')}
                    aria-invalid={Boolean(touched.newPassword && errors.newPassword)}
                    placeholder="At least 8 characters"
                    className="pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword((prev) => ({ ...prev, new: !prev.new }))
                    }
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-secondary hover:text-on-surface cursor-pointer"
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
              <div className="space-y-1.5">
                <Label>
                  Confirm New Password <span className="text-rose-500">*</span>
                </Label>
                <div className="relative">
                  <Input
                    type={showPassword.confirm ? 'text' : 'password'}
                    value={passwords.confirmPassword}
                    onChange={(e) => handlePasswordChange('confirmPassword', e.target.value)}
                    onBlur={() => handleBlur('confirmPassword')}
                    aria-invalid={Boolean(touched.confirmPassword && errors.confirmPassword)}
                    placeholder="Repeat new password"
                    className="pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword((prev) => ({ ...prev, confirm: !prev.confirm }))
                    }
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-secondary hover:text-on-surface cursor-pointer"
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
              <div className="p-3.5 bg-surface-container-low/85 border border-line rounded-xl space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-secondary font-medium">Password Strength:</span>
                  <span
                    className={`font-semibold ${
                      strength.score <= 1
                        ? 'text-rose-600'
                        : strength.score === 2
                          ? 'text-amber-600'
                          : strength.score === 3
                            ? 'text-primary'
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
                                ? 'bg-brand'
                                : 'bg-emerald-600'
                          : 'bg-surface-container-highest'
                      }`}
                    />
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] pt-1">
                  <span className={`flex items-center gap-1 ${strength.criteria.length ? 'text-emerald-700 font-medium' : 'text-secondary/70'}`}>
                    <span className="material-symbols-outlined text-[14px]">
                      {strength.criteria.length ? 'check' : 'close'}
                    </span>
                    <span>8+ characters</span>
                  </span>
                  <span className={`flex items-center gap-1 ${strength.criteria.upper ? 'text-emerald-700 font-medium' : 'text-secondary/70'}`}>
                    <span className="material-symbols-outlined text-[14px]">
                      {strength.criteria.upper ? 'check' : 'close'}
                    </span>
                    <span>Uppercase letter</span>
                  </span>
                  <span className={`flex items-center gap-1 ${strength.criteria.lower ? 'text-emerald-700 font-medium' : 'text-secondary/70'}`}>
                    <span className="material-symbols-outlined text-[14px]">
                      {strength.criteria.lower ? 'check' : 'close'}
                    </span>
                    <span>Lowercase letter</span>
                  </span>
                  <span className={`flex items-center gap-1 ${strength.criteria.numberOrSpecial ? 'text-emerald-700 font-medium' : 'text-secondary/70'}`}>
                    <span className="material-symbols-outlined text-[14px]">
                      {strength.criteria.numberOrSpecial ? 'check' : 'close'}
                    </span>
                    <span>Number / symbol</span>
                  </span>
                </div>
              </div>
            )}

            <div className="pt-2">
              <Button type="submit" variant="default" size="sm" disabled={isUpdatingPassword}>
                {isUpdatingPassword ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                    <span>Updating...</span>
                  </>
                ) : (
                  <span>Update Password</span>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* 2. Two-Factor Authentication (2FA) */}
      <Card className="p-5 md:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
        <div className="space-y-1 max-w-xl">
          <div className="flex items-center gap-2.5">
            <h3 className="text-base sm:text-lg font-semibold text-on-surface">
              Two-Factor Authentication (2FA)
            </h3>
            <Badge variant={is2faActive ? 'success' : 'secondary'}>
              {is2faActive ? 'Active' : 'Disabled'}
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-secondary leading-relaxed">
            Add an extra layer of security to your account during sign-in and high-value transactions with authenticator apps (TOTP).
          </p>
        </div>

        <Button
          variant={is2faActive ? 'success' : 'outline'}
          size="sm"
          onClick={() => {
            setIs2faActive(!is2faActive);
            showStatus(
              is2faActive
                ? 'Two-factor authentication disabled'
                : 'Two-factor authentication enabled'
            );
          }}
          className="shrink-0"
        >
          {is2faActive ? 'Reconfigure 2FA' : 'Enable 2FA'}
        </Button>
      </Card>

      {/* 3. Active Login Sessions */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Active Login Sessions</CardTitle>
            <CardDescription>
              Devices currently signed into your account. Terminate any unrecognized sessions.
            </CardDescription>
          </div>

          {sessions.length > 1 && (
            <Button
              variant="destructive"
              size="sm"
              onClick={handleRevokeAllOthers}
              className="self-start sm:self-auto"
            >
              Revoke All Other Sessions
            </Button>
          )}
        </CardHeader>

        <CardContent className="pt-2 pb-4">
          <div className="divide-y divide-line">
            {sessions.map((sess) => (
              <div
                key={sess.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-surface-container-low border border-line flex items-center justify-center text-on-surface-variant shrink-0">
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
                      <span className="text-sm font-semibold text-on-surface">{sess.device}</span>
                      {sess.isCurrent && (
                        <Badge variant="success" className="text-[10px] px-2 py-0">
                          This Device
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-secondary">{sess.browser}</div>
                    <div className="text-[11px] text-secondary/80 font-mono">
                      IP: {sess.ipAddress} • {sess.lastActive}
                    </div>
                  </div>
                </div>

                {!sess.isCurrent && (
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => handleRevoke(sess.id)}
                    className="hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 self-start sm:self-center"
                  >
                    Revoke
                  </Button>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
