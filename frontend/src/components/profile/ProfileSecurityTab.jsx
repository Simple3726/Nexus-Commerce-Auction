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

const STRENGTH_LABEL_VI = {
  Weak: 'Yếu',
  Fair: 'Trung bình',
  Good: 'Khá mạnh',
  Strong: 'Rất mạnh',
  'Very Strong': 'Cực kỳ mạnh',
};

function translateSecurityError(msg) {
  if (!msg) return null;
  const s = String(msg);
  if (/current password is required/i.test(s)) return 'Vui lòng nhập mật khẩu hiện tại.';
  if (/new password is required/i.test(s)) return 'Vui lòng nhập mật khẩu mới.';
  if (/at least 8 characters/i.test(s)) return 'Mật khẩu mới phải có tối thiểu 8 ký tự.';
  if (/uppercase, lowercase, and a number or symbol/i.test(s)) {
    return 'Mật khẩu phải bao gồm chữ hoa, chữ thường và ít nhất một chữ số hoặc ký tự đặc biệt.';
  }
  if (/different from your current password/i.test(s)) {
    return 'Mật khẩu mới phải khác với mật khẩu hiện tại.';
  }
  if (/confirm your new password/i.test(s)) return 'Vui lòng xác nhận mật khẩu mới.';
  if (/do not match/i.test(s)) return 'Mật khẩu xác nhận không khớp.';
  return s;
}

function translateErrorsMap(errs = {}) {
  const mapped = {};
  for (const [k, v] of Object.entries(errs)) {
    if (v) mapped[k] = translateSecurityError(v);
  }
  return mapped;
}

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
  const strengthLabelVi = STRENGTH_LABEL_VI[strength.label] || strength.label;

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const result = validatePasswordChangeForm(passwords);
    setErrors((prev) => {
      const next = { ...prev };
      if (result.errors[field]) {
        next[field] = translateSecurityError(result.errors[field]);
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
          next[field] = translateSecurityError(result.errors[field]);
        } else {
          delete next[field];
        }
        if (field === 'newPassword' && touched.confirmPassword) {
          if (result.errors.confirmPassword) {
            next.confirmPassword = translateSecurityError(result.errors.confirmPassword);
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
      setErrors(translateErrorsMap(validation.errors));
      showStatus('Vui lòng kiểm tra và sửa các lỗi bên dưới trước khi gửi.', true);
      return;
    }

    setIsUpdatingPassword(true);
    try {
      if (onChangePassword) {
        await onChangePassword(passwords);
      }
      showStatus('Cập nhật mật khẩu thành công!');
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setTouched({});
      setErrors({});
    } catch (err) {
      showStatus(err.message || 'Không thể cập nhật mật khẩu.', true);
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
      showStatus('Đã thu hồi phiên đăng nhập thành công.');
    } catch {
      showStatus('Không thể thu hồi phiên đăng nhập.', true);
    }
  };

  const handleRevokeAllOthers = async () => {
    const others = sessions.filter((s) => !s.isCurrent);
    for (const s of others) {
      if (onRevokeSession) await onRevokeSession(s.id);
    }
    setSessions((prev) => prev.filter((s) => s.isCurrent));
    showStatus('Đã đăng xuất khỏi tất cả các thiết bị khác.');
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
            <CardTitle>Xác thực &amp; Mật khẩu</CardTitle>
            <CardDescription>
              Đảm bảo tài khoản của bạn được bảo vệ bằng mật khẩu mạnh (tối thiểu 8 ký tự bao gồm chữ cái và chữ số).
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={handlePasswordSubmit} noValidate className="max-w-xl space-y-4">
            {/* Current Password */}
            <div className="space-y-1.5">
              <Label>
                Mật khẩu hiện tại <span className="text-rose-500">*</span>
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
                  aria-label={showPassword.current ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'}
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
                  Mật khẩu mới <span className="text-rose-500">*</span>
                </Label>
                <div className="relative">
                  <Input
                    type={showPassword.new ? 'text' : 'password'}
                    value={passwords.newPassword}
                    onChange={(e) => handlePasswordChange('newPassword', e.target.value)}
                    onBlur={() => handleBlur('newPassword')}
                    aria-invalid={Boolean(touched.newPassword && errors.newPassword)}
                    placeholder="Tối thiểu 8 ký tự"
                    className="pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword((prev) => ({ ...prev, new: !prev.new }))
                    }
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-secondary hover:text-on-surface cursor-pointer"
                    aria-label={showPassword.new ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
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
                  Xác nhận mật khẩu mới <span className="text-rose-500">*</span>
                </Label>
                <div className="relative">
                  <Input
                    type={showPassword.confirm ? 'text' : 'password'}
                    value={passwords.confirmPassword}
                    onChange={(e) => handlePasswordChange('confirmPassword', e.target.value)}
                    onBlur={() => handleBlur('confirmPassword')}
                    aria-invalid={Boolean(touched.confirmPassword && errors.confirmPassword)}
                    placeholder="Nhập lại mật khẩu mới"
                    className="pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword((prev) => ({ ...prev, confirm: !prev.confirm }))
                    }
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-secondary hover:text-on-surface cursor-pointer"
                    aria-label={showPassword.confirm ? 'Ẩn xác nhận mật khẩu' : 'Hiện xác nhận mật khẩu'}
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
                  <span className="text-secondary font-medium">Độ mạnh mật khẩu:</span>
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
                    {strengthLabelVi}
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
                    <span>Từ 8 ký tự</span>
                  </span>
                  <span className={`flex items-center gap-1 ${strength.criteria.upper ? 'text-emerald-700 font-medium' : 'text-secondary/70'}`}>
                    <span className="material-symbols-outlined text-[14px]">
                      {strength.criteria.upper ? 'check' : 'close'}
                    </span>
                    <span>Chữ cái in hoa</span>
                  </span>
                  <span className={`flex items-center gap-1 ${strength.criteria.lower ? 'text-emerald-700 font-medium' : 'text-secondary/70'}`}>
                    <span className="material-symbols-outlined text-[14px]">
                      {strength.criteria.lower ? 'check' : 'close'}
                    </span>
                    <span>Chữ cái in thường</span>
                  </span>
                  <span className={`flex items-center gap-1 ${strength.criteria.numberOrSpecial ? 'text-emerald-700 font-medium' : 'text-secondary/70'}`}>
                    <span className="material-symbols-outlined text-[14px]">
                      {strength.criteria.numberOrSpecial ? 'check' : 'close'}
                    </span>
                    <span>Chữ số / ký tự đặc biệt</span>
                  </span>
                </div>
              </div>
            )}

            <div className="pt-2">
              <Button type="submit" variant="default" size="sm" disabled={isUpdatingPassword}>
                {isUpdatingPassword ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                    <span>Đang cập nhật...</span>
                  </>
                ) : (
                  <span>Cập nhật mật khẩu</span>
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
              Xác thực hai lớp (2FA)
            </h3>
            <Badge variant={is2faActive ? 'success' : 'secondary'}>
              {is2faActive ? 'Đang bật' : 'Đang tắt'}
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-secondary leading-relaxed">
            Tăng cường lớp bảo vệ bổ sung cho tài khoản khi đăng nhập và thực hiện giao dịch giá trị cao bằng ứng dụng tạo mã xác thực (TOTP).
          </p>
        </div>

        <Button
          variant={is2faActive ? 'success' : 'outline'}
          size="sm"
          onClick={() => {
            setIs2faActive(!is2faActive);
            showStatus(
              is2faActive
                ? 'Đã tắt xác thực hai lớp (2FA)'
                : 'Đã bật xác thực hai lớp (2FA)'
            );
          }}
          className="shrink-0"
        >
          {is2faActive ? 'Cấu hình lại 2FA' : 'Bật xác thực 2FA'}
        </Button>
      </Card>

      {/* 3. Active Login Sessions */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Phiên đăng nhập đang hoạt động</CardTitle>
            <CardDescription>
              Danh sách các thiết bị hiện đang đăng nhập vào tài khoản của bạn. Hãy thu hồi ngay nếu phát hiện thiết bị lạ.
            </CardDescription>
          </div>

          {sessions.length > 1 && (
            <Button
              variant="destructive"
              size="sm"
              onClick={handleRevokeAllOthers}
              className="self-start sm:self-auto"
            >
              Đăng xuất mọi thiết bị khác
            </Button>
          )}
        </CardHeader>

        <CardContent className="pt-2 pb-4">
          {sessions.length === 0 ? (
            <p className="text-xs text-secondary text-center py-4">
              Không có phiên đăng nhập nào đang hoạt động.
            </p>
          ) : (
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
                            Thiết bị này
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
                      Thu hồi
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
