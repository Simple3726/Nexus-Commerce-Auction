import { useState, useEffect } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import SellerHeader from '../../components/layout/SellerHeader';
import SellerFooter from '../../components/layout/SellerFooter';
import { isSellerWorkspace } from '../../utils/auth';
import { ProfileHeroCard } from '../../components/profile/ProfileHeroCard';
import { ProfilePersonalInfoTab } from '../../components/profile/ProfilePersonalInfoTab';
import { ProfileSecurityTab } from '../../components/profile/ProfileSecurityTab';
import { ProfileReputationTab } from '../../components/profile/ProfileReputationTab';
import { ProfileAddressesTab } from '../../components/profile/ProfileAddressesTab';
import { ProfilePaymentMethodsTab } from '../../components/profile/ProfilePaymentMethodsTab';
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Badge,
} from '../../components/ui';
import {
  getUserProfile,
  updateUserProfile,
  changePassword,
  addAddress as apiAddAddress,
  updateAddress as apiUpdateAddress,
  deleteAddress as apiDeleteAddress,
  setDefaultAddress as apiSetDefaultAddress,
  persistAddressesToLocalProfile,
  getPaymentMethods as apiGetPaymentMethods,
  addPaymentMethod as apiAddPaymentMethod,
  updatePaymentMethod as apiUpdatePaymentMethod,
  deletePaymentMethod as apiDeletePaymentMethod,
  setDefaultPaymentMethod as apiSetDefaultPaymentMethod,
} from '../../api/user';

export const UserProfilePage = () => {
  const isSellerMode = isSellerWorkspace();
  const [profile, setProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('personal'); // personal | security | reputation | addresses | payments

  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      try {
        const res = await getUserProfile();
        if (res.success && res.data) {
          let realPaymentMethods = res.data.paymentMethods;
          try {
            const pmList = await apiGetPaymentMethods();
            if (Array.isArray(pmList)) {
              realPaymentMethods = pmList;
            }
          } catch {
            // Keep existing fallback
          }
          setProfile({
            ...res.data,
            paymentMethods: realPaymentMethods,
          });
          if (typeof window !== 'undefined' && window.localStorage) {
            try {
              const saved = JSON.parse(window.localStorage.getItem('nexus_user') || '{}');
              const updated = {
                ...saved,
                name: res.data.alias || res.data.fullName || saved.name,
                alias: res.data.alias || saved.alias,
                avatar: res.data.avatar || saved.avatar,
                email: res.data.email || saved.email,
              };
              window.localStorage.setItem('nexus_user', JSON.stringify(updated));
              window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: updated }));
            } catch {
              // ignore
            }
          }
        }
      } catch (err) {
        console.error('Failed to load user profile:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, []);

  const handleUpdateAvatar = (newAvatarUrl) => {
    if (!profile) return;
    setProfile((prev) => ({ ...prev, avatar: newAvatarUrl }));
    updateUserProfile({ avatar: newAvatarUrl });
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const saved = JSON.parse(window.localStorage.getItem('nexus_user') || '{}');
        const updated = {
          ...saved,
          name: profile.alias || profile.fullName || saved.name,
          alias: profile.alias || saved.alias,
          avatar: newAvatarUrl,
          email: profile.email || saved.email,
        };
        window.localStorage.setItem('nexus_user', JSON.stringify(updated));
        window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: updated }));
      } catch {
        // ignore
      }
    }
  };

  const handleSavePersonalInfo = async (formData) => {
    const res = await updateUserProfile(formData);
    if (res.success && res.data) {
      setProfile((prev) => ({ ...prev, ...res.data }));
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const saved = JSON.parse(window.localStorage.getItem('nexus_user') || '{}');
          const updated = {
            ...saved,
            name: res.data.alias || res.data.fullName || saved.name,
            alias: res.data.alias || saved.alias,
            displayName: res.data.alias || saved.alias,
            fullName: res.data.fullName || saved.fullName,
            email: res.data.email || saved.email,
            avatar: res.data.avatar || saved.avatar,
          };
          window.localStorage.setItem('nexus_user', JSON.stringify(updated));
          if (window.sessionStorage) {
            window.sessionStorage.setItem('nexus_user', JSON.stringify(updated));
          }
          window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: updated }));
        } catch {
          // ignore
        }
      }
    }
  };

  const handleChangePassword = async (passwords) => {
    return changePassword(passwords);
  };

  const handleRevokeSession = async (sessionId) => {
    setProfile((prev) => ({
      ...prev,
      activeSessions: prev.activeSessions?.filter((s) => s.id !== sessionId) || [],
    }));
    return { success: true, message: 'Session revoked successfully' };
  };

  const isUuid = (id) =>
    typeof id === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

  const handleAddAddress = async (newAddr) => {
    const apiRes = await apiAddAddress(newAddr);
    const savedItem = {
      ...newAddr,
      ...apiRes,
      id: apiRes?.id || newAddr.id,
      fullAddress: newAddr.fullAddress || apiRes?.fullAddress,
      isDefault: Boolean(apiRes?.isDefault ?? newAddr.isDefault),
    };

    setProfile((prev) => {
      const existing = prev?.addresses || [];
      const makeDefault = savedItem.isDefault || existing.length === 0;
      savedItem.isDefault = makeDefault;
      const addresses = makeDefault
        ? [...existing.map((a) => ({ ...a, isDefault: false })), savedItem]
        : [...existing, savedItem];
      const primaryFull = makeDefault ? savedItem.fullAddress : null;
      persistAddressesToLocalProfile(addresses, primaryFull);
      return {
        ...prev,
        addresses,
        ...(primaryFull ? { residences: primaryFull, address: primaryFull } : {}),
      };
    });
    return { success: true, data: savedItem };
  };

  const handleUpdateAddress = async (addressId, updatedAddr) => {
    let apiRes;
    if (isUuid(addressId)) {
      apiRes = await apiUpdateAddress(addressId, updatedAddr);
    } else {
      apiRes = await apiAddAddress(updatedAddr);
    }

    const savedItem = {
      ...updatedAddr,
      ...apiRes,
      id: apiRes?.id || addressId,
      fullAddress: updatedAddr.fullAddress || apiRes?.fullAddress,
      isDefault: Boolean(apiRes?.isDefault ?? updatedAddr.isDefault),
    };

    setProfile((prev) => {
      const addresses =
        prev?.addresses?.map((a) => {
          if (a.id === addressId) return savedItem;
          return savedItem.isDefault ? { ...a, isDefault: false } : a;
        }) || [];
      const primaryFull = savedItem.isDefault ? savedItem.fullAddress : null;
      persistAddressesToLocalProfile(addresses, primaryFull);
      return {
        ...prev,
        addresses,
        ...(primaryFull ? { residences: primaryFull, address: primaryFull } : {}),
      };
    });
    return { success: true, data: savedItem };
  };

  const handleDeleteAddress = async (addressId) => {
    if (isUuid(addressId)) {
      await apiDeleteAddress(addressId);
    }
    setProfile((prev) => {
      const addresses = prev?.addresses?.filter((a) => a.id !== addressId) || [];
      const defaultItem = addresses.find((a) => a.isDefault) || addresses[0] || null;
      persistAddressesToLocalProfile(addresses, defaultItem?.fullAddress || null);
      return {
        ...prev,
        addresses,
      };
    });
    return { success: true, message: 'Address removed successfully' };
  };

  const handleSetDefaultAddress = async (addressId) => {
    if (isUuid(addressId)) {
      await apiSetDefaultAddress(addressId);
    }
    setProfile((prev) => {
      const addresses =
        prev?.addresses?.map((a) => ({
          ...a,
          isDefault: a.id === addressId,
        })) || [];
      const target = addresses.find((a) => a.id === addressId);
      persistAddressesToLocalProfile(addresses, target?.fullAddress || null);
      return {
        ...prev,
        addresses,
        ...(target?.fullAddress
          ? { residences: target.fullAddress, address: target.fullAddress }
          : {}),
      };
    });
    return { success: true, message: 'Default address updated' };
  };

  const handleAddPaymentMethod = async (newPayment) => {
    const cleanAcct = String(newPayment.accountNumber || '').trim().replace(/[\s-]/g, '');
    let savedItem = {
      id: newPayment.id || `pm-${Date.now()}`,
      ...newPayment,
      accountNumber: cleanAcct,
      maskedAccountNumber: cleanAcct.length > 4 ? `•••• •••• ${cleanAcct.slice(-4)}` : cleanAcct,
      vietQrUrl:
        newPayment.vietQrUrl ||
        `https://img.vietqr.io/image/${encodeURIComponent(newPayment.bankCode || 'VCB')}-${encodeURIComponent(cleanAcct)}-compact2.png?accountName=${encodeURIComponent(newPayment.accountHolderName || '')}`,
      isDefault: Boolean(newPayment.isDefault),
      isVerified: true,
    };
    if (typeof apiAddPaymentMethod === 'function') {
      const apiRes = await apiAddPaymentMethod(newPayment);
      if (apiRes && apiRes.id) {
        savedItem = { ...savedItem, ...apiRes };
      }
    }
    setProfile((prev) => {
      const paymentMethods = [...(prev.paymentMethods || [])];
      if (savedItem.isDefault || paymentMethods.length === 0) {
        savedItem.isDefault = true;
        paymentMethods.forEach((p) => (p.isDefault = false));
      }
      paymentMethods.push(savedItem);
      return { ...prev, paymentMethods };
    });
    return { success: true, data: savedItem };
  };

  const handleUpdatePaymentMethod = async (paymentId, updatedPayment) => {
    const cleanAcct = String(updatedPayment.accountNumber || '').trim().replace(/[\s-]/g, '');
    let savedItem = {
      ...updatedPayment,
      id: paymentId,
      accountNumber: cleanAcct,
      maskedAccountNumber: cleanAcct.length > 4 ? `•••• •••• ${cleanAcct.slice(-4)}` : cleanAcct,
      vietQrUrl:
        updatedPayment.vietQrUrl ||
        `https://img.vietqr.io/image/${encodeURIComponent(updatedPayment.bankCode || 'VCB')}-${encodeURIComponent(cleanAcct)}-compact2.png?accountName=${encodeURIComponent(updatedPayment.accountHolderName || '')}`,
    };
    const isMockId = !paymentId || String(paymentId).startsWith('pm-') || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(paymentId);
    if (isMockId && typeof apiAddPaymentMethod === 'function') {
      const apiRes = await apiAddPaymentMethod(updatedPayment);
      if (apiRes && apiRes.id) {
        savedItem = { ...savedItem, ...apiRes };
      }
    } else if (typeof apiUpdatePaymentMethod === 'function') {
      const apiRes = await apiUpdatePaymentMethod(paymentId, updatedPayment);
      if (apiRes && apiRes.id) {
        savedItem = { ...savedItem, ...apiRes };
      }
    }
    setProfile((prev) => ({
      ...prev,
      paymentMethods:
        prev.paymentMethods?.map((p) => {
          if (p.id === paymentId) return { ...p, ...savedItem };
          return savedItem.isDefault ? { ...p, isDefault: false } : p;
        }) || [],
    }));
    return { success: true, data: savedItem };
  };

  const handleDeletePaymentMethod = async (paymentId) => {
    const isMockId = !paymentId || String(paymentId).startsWith('pm-') || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(paymentId);
    if (!isMockId && typeof apiDeletePaymentMethod === 'function') {
      await apiDeletePaymentMethod(paymentId);
    }
    setProfile((prev) => {
      const remaining = prev.paymentMethods?.filter((p) => p.id !== paymentId) || [];
      if (remaining.length > 0 && !remaining.some((p) => p.isDefault)) {
        remaining[0] = { ...remaining[0], isDefault: true };
      }
      return { ...prev, paymentMethods: remaining };
    });
    return { success: true, message: 'Payment method removed successfully' };
  };

  const handleSetDefaultPaymentMethod = async (paymentId) => {
    const isMockId = !paymentId || String(paymentId).startsWith('pm-') || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(paymentId);
    if (!isMockId && typeof apiSetDefaultPaymentMethod === 'function') {
      await apiSetDefaultPaymentMethod(paymentId);
    }
    setProfile((prev) => ({
      ...prev,
      paymentMethods:
        prev.paymentMethods?.map((p) => ({
          ...p,
          isDefault: p.id === paymentId,
        })) || [],
    }));
    return { success: true, message: 'Default payment method updated' };
  };

  if (isLoading || !profile) {
    return (
      <div className="min-h-screen bg-background text-on-surface flex flex-col font-sans">
        {isSellerMode ? <SellerHeader activeTab="" /> : <CatalogHeader user={null} cartCount={0} />}
        <main className="flex-1 flex items-center justify-center p-12">
          <div className="flex flex-col items-center space-y-3">
            <div className="w-8 h-8 border-2 border-line border-t-primary rounded-full animate-spin"></div>
            <p className="text-sm text-secondary font-normal">
              Loading profile information...
            </p>
          </div>
        </main>
        <CatalogFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-on-surface flex flex-col font-sans antialiased selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* 1. Global Navigation Header */}
      {isSellerMode ? (
        <SellerHeader activeTab="" />
      ) : (
        <CatalogHeader
          user={{
            ...profile,
            name: profile.alias || profile.fullName,
            alias: profile.alias,
            displayName: profile.alias,
            fullName: profile.fullName,
            email: profile.email,
            avatar: profile.avatar,
            role: profile.role,
          }}
          cartCount={3}
        />
      )}

      {/* Subtle Warm Editorial Header Glow */}
      <div className="relative flex-1">
        <div className="absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-surface-container-low/80 via-background/60 to-transparent pointer-events-none" />

        {/* 2. Breadcrumbs & Sub-nav */}
        <div className="relative z-10 w-full max-w-[1360px] mx-auto px-5 md:px-10 pt-5 pb-1">
          <nav aria-label="Breadcrumb" className="flex items-center space-x-1.5 text-xs text-secondary">
            <a href="/products" className="hover:text-primary transition-colors duration-150">
              Home
            </a>
            <span className="material-symbols-outlined text-[13px] text-outline/70">
              chevron_right
            </span>
            <span className="text-secondary font-normal">Account</span>
            <span className="material-symbols-outlined text-[13px] text-outline/70">
              chevron_right
            </span>
            <span aria-current="page" className="text-on-surface font-semibold">
              Profile & Reputation
            </span>
          </nav>
        </div>

        {/* 3. Main Content Canvas */}
        <main className="relative z-10 max-w-[1360px] w-full mx-auto px-5 md:px-10 py-5">
          {/* User Identity & Consensus Trust Hero Card */}
          <ProfileHeroCard
            profile={profile}
            onAvatarUpdate={handleUpdateAvatar}
          />

          {/* Shadcn Tabbed Management Navigation */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-12">
            <TabsList className="w-full sm:w-auto justify-start shadow-2xs">
              <TabsTrigger value="personal">
                <span className="material-symbols-outlined text-[18px]">badge</span>
                <span>Personal Information</span>
              </TabsTrigger>

              <TabsTrigger value="security">
                <span className="material-symbols-outlined text-[18px]">lock</span>
                <span>Security & Sessions</span>
              </TabsTrigger>

              <TabsTrigger value="reputation">
                <span className="material-symbols-outlined text-[18px]">shield</span>
                <span>Reputation History</span>
                <Badge variant="success" className="text-[10px] px-2 py-0 tabular-nums">
                  Score: {profile.reputation?.trustScore || 98}
                </Badge>
              </TabsTrigger>

              <TabsTrigger value="addresses">
                <span className="material-symbols-outlined text-[18px]">local_shipping</span>
                <span>Saved Addresses</span>
                <Badge
                  variant={activeTab === 'addresses' ? 'warm' : 'outline'}
                  className="text-[10px] px-2 py-0 tabular-nums"
                >
                  {profile.addresses?.length ?? 0}
                </Badge>
              </TabsTrigger>

              <TabsTrigger value="payments">
                <span className="material-symbols-outlined text-[18px]">account_balance</span>
                <span>Payment Methods</span>
                <Badge
                  variant={activeTab === 'payments' ? 'warm' : 'outline'}
                  className="text-[10px] px-2 py-0 tabular-nums"
                >
                  {profile.paymentMethods?.length ?? 0}
                </Badge>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="personal">
              <ProfilePersonalInfoTab
                profile={profile}
                onSave={handleSavePersonalInfo}
              />
            </TabsContent>

            <TabsContent value="security">
              <ProfileSecurityTab
                profile={profile}
                onRevokeSession={handleRevokeSession}
                onChangePassword={handleChangePassword}
              />
            </TabsContent>

            <TabsContent value="reputation">
              <ProfileReputationTab profile={profile} />
            </TabsContent>

            <TabsContent value="addresses">
              <ProfileAddressesTab
                profile={profile}
                onAddAddress={handleAddAddress}
                onUpdateAddress={handleUpdateAddress}
                onDeleteAddress={handleDeleteAddress}
                onSetDefaultAddress={handleSetDefaultAddress}
              />
            </TabsContent>

            <TabsContent value="payments">
              <ProfilePaymentMethodsTab
                profile={profile}
                onAddPaymentMethod={handleAddPaymentMethod}
                onUpdatePaymentMethod={handleUpdatePaymentMethod}
                onDeletePaymentMethod={handleDeletePaymentMethod}
                onSetDefaultPaymentMethod={handleSetDefaultPaymentMethod}
              />
            </TabsContent>
          </Tabs>
        </main>
      </div>

      {/* 4. Global Footer */}
      {isSellerMode ? <SellerFooter /> : <CatalogFooter />}
    </div>
  );
};

export default UserProfilePage;
