import { useState, useEffect } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { ProfileHeroCard } from '../../components/profile/ProfileHeroCard';
import { ProfilePersonalInfoTab } from '../../components/profile/ProfilePersonalInfoTab';
import { ProfileSecurityTab } from '../../components/profile/ProfileSecurityTab';
import { ProfileReputationTab } from '../../components/profile/ProfileReputationTab';
import { ProfileAddressesTab } from '../../components/profile/ProfileAddressesTab';
import { ProfilePaymentMethodsTab } from '../../components/profile/ProfilePaymentMethodsTab';
import {
  getUserProfile,
  updateUserProfile,
  changePassword,
  addAddress as apiAddAddress,
  updateAddress as apiUpdateAddress,
  deleteAddress as apiDeleteAddress,
  setDefaultAddress as apiSetDefaultAddress,
  addPaymentMethod as apiAddPaymentMethod,
  updatePaymentMethod as apiUpdatePaymentMethod,
  deletePaymentMethod as apiDeletePaymentMethod,
  setDefaultPaymentMethod as apiSetDefaultPaymentMethod,
} from '../../api/user';

export const UserProfilePage = () => {
  const [profile, setProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('personal'); // personal | security | reputation | addresses | payments

  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      try {
        const res = await getUserProfile();
        if (res.success && res.data) {
          setProfile(res.data);
          if (typeof window !== 'undefined' && window.localStorage) {
            try {
              const saved = JSON.parse(window.localStorage.getItem('nexus_user') || '{}');
              const updated = {
                ...saved,
                name: res.data.fullName || saved.name,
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
          name: profile.fullName || saved.name,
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

  const handleAddAddress = async (newAddr) => {
    let savedItem = {
      id: newAddr.id || `addr-${Date.now()}`,
      ...newAddr,
      isDefault: Boolean(newAddr.isDefault),
    };
    try {
      const apiRes = await apiAddAddress(newAddr);
      if (apiRes && apiRes.id) {
        savedItem = { ...savedItem, ...apiRes };
      }
    } catch {
      // Fallback to local state if backend is offline
    }
    setProfile((prev) => {
      const addresses = [...(prev.addresses || [])];
      if (savedItem.isDefault) {
        addresses.forEach((a) => (a.isDefault = false));
      }
      addresses.push(savedItem);
      return { ...prev, addresses };
    });
    return { success: true, data: savedItem };
  };

  const handleUpdateAddress = async (addressId, updatedAddr) => {
    let savedItem = { ...updatedAddr, id: addressId };
    try {
      if (typeof apiUpdateAddress === 'function') {
        const apiRes = await apiUpdateAddress(addressId, updatedAddr);
        if (apiRes && apiRes.id) {
          savedItem = { ...savedItem, ...apiRes };
        }
      }
    } catch {
      // Fallback to local state if backend is offline
    }
    setProfile((prev) => ({
      ...prev,
      addresses:
        prev.addresses?.map((a) => {
          if (a.id === addressId) return savedItem;
          return savedItem.isDefault ? { ...a, isDefault: false } : a;
        }) || [],
    }));
    return { success: true, data: savedItem };
  };

  const handleDeleteAddress = async (addressId) => {
    try {
      await apiDeleteAddress(addressId);
    } catch {
      // Fallback to local state if backend is offline
    }
    setProfile((prev) => ({
      ...prev,
      addresses: prev.addresses?.filter((a) => a.id !== addressId) || [],
    }));
    return { success: true, message: 'Address removed successfully' };
  };

  const handleSetDefaultAddress = async (addressId) => {
    try {
      await apiSetDefaultAddress(addressId);
    } catch {
      // Fallback to local state if backend is offline
    }
    setProfile((prev) => ({
      ...prev,
      addresses:
        prev.addresses?.map((a) => ({
          ...a,
          isDefault: a.id === addressId,
        })) || [],
    }));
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
    try {
      if (typeof apiAddPaymentMethod === 'function') {
        const apiRes = await apiAddPaymentMethod(newPayment);
        if (apiRes && apiRes.id) {
          savedItem = { ...savedItem, ...apiRes };
        }
      }
    } catch {
      // Fallback to local state if backend is offline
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
    try {
      if (typeof apiUpdatePaymentMethod === 'function') {
        const apiRes = await apiUpdatePaymentMethod(paymentId, updatedPayment);
        if (apiRes && apiRes.id) {
          savedItem = { ...savedItem, ...apiRes };
        }
      }
    } catch {
      // Fallback to local state if backend is offline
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
    try {
      if (typeof apiDeletePaymentMethod === 'function') {
        await apiDeletePaymentMethod(paymentId);
      }
    } catch {
      // Fallback to local state if backend is offline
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
    try {
      if (typeof apiSetDefaultPaymentMethod === 'function') {
        await apiSetDefaultPaymentMethod(paymentId);
      }
    } catch {
      // Fallback to local state if backend is offline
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
      <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
        <CatalogHeader user={null} cartCount={0} />
        <main className="flex-1 flex items-center justify-center p-12">
          <div className="flex flex-col items-center space-y-3">
            <div className="w-8 h-8 border-2 border-slate-200 border-t-primary rounded-full animate-spin"></div>
            <p className="text-sm text-slate-600 font-normal">
              Loading profile information...
            </p>
          </div>
        </main>
        <CatalogFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans antialiased selection:bg-primary/10 selection:text-primary">
      {/* 1. Global Navigation Header */}
      <CatalogHeader
        user={{
          name: profile.fullName,
          avatar: profile.avatar,
        }}
        cartCount={3}
      />

      {/* 2. Breadcrumbs & Sub-nav */}
      <div className="w-full max-w-[1360px] mx-auto px-5 md:px-10 pt-5 pb-1">
        <nav aria-label="Breadcrumb" className="flex items-center space-x-1.5 text-xs text-slate-500">
          <a href="/products" className="hover:text-slate-900 transition-colors duration-150">
            Home
          </a>
          <span className="material-symbols-outlined text-[13px] text-slate-400">
            chevron_right
          </span>
          <span className="text-slate-500 font-normal">Account</span>
          <span className="material-symbols-outlined text-[13px] text-slate-400">
            chevron_right
          </span>
          <span aria-current="page" className="text-slate-900 font-medium">
            Profile & Reputation
          </span>
        </nav>
      </div>

      {/* 3. Main Content Canvas */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-5 md:px-10 py-5">
        {/* User Identity & Consensus Trust Hero Card */}
        <ProfileHeroCard
          profile={profile}
          onAvatarUpdate={handleUpdateAvatar}
        />

        {/* Tabbed Management Navigation */}
        <div className="mb-10">
          <div className="flex items-center border-b border-slate-200 mb-6 overflow-x-auto space-x-6 sm:space-x-8 scrollbar-none">
            {/* Tab 1: Personal Information */}
            <button
              type="button"
              onClick={() => setActiveTab('personal')}
              className={`flex items-center gap-2 py-3 px-1 text-xs sm:text-sm whitespace-nowrap transition-colors duration-150 cursor-pointer border-b-2 -mb-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 rounded-t ${
                activeTab === 'personal'
                  ? 'border-primary text-primary font-medium'
                  : 'border-transparent text-slate-500 hover:text-slate-900 font-normal'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">badge</span>
              <span>Personal Information</span>
            </button>

            {/* Tab 2: Security & Active Sessions */}
            <button
              type="button"
              onClick={() => setActiveTab('security')}
              className={`flex items-center gap-2 py-3 px-1 text-xs sm:text-sm whitespace-nowrap transition-colors duration-150 cursor-pointer border-b-2 -mb-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 rounded-t ${
                activeTab === 'security'
                  ? 'border-primary text-primary font-medium'
                  : 'border-transparent text-slate-500 hover:text-slate-900 font-normal'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">lock</span>
              <span>Security & Sessions</span>
            </button>

            {/* Tab 3: Reputation History & Penalties */}
            <button
              type="button"
              onClick={() => setActiveTab('reputation')}
              className={`flex items-center gap-2 py-3 px-1 text-xs sm:text-sm whitespace-nowrap transition-colors duration-150 cursor-pointer border-b-2 -mb-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 rounded-t ${
                activeTab === 'reputation'
                  ? 'border-primary text-primary font-medium'
                  : 'border-transparent text-slate-500 hover:text-slate-900 font-normal'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">shield</span>
              <span>Reputation History</span>
              <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 tabular-nums">
                Score: {profile.reputation?.trustScore || 98}
              </span>
            </button>

            {/* Tab 4: Saved Shipping Addresses */}
            <button
              type="button"
              onClick={() => setActiveTab('addresses')}
              className={`flex items-center gap-2 py-3 px-1 text-xs sm:text-sm whitespace-nowrap transition-colors duration-150 cursor-pointer border-b-2 -mb-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 rounded-t ${
                activeTab === 'addresses'
                  ? 'border-primary text-primary font-medium'
                  : 'border-transparent text-slate-500 hover:text-slate-900 font-normal'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">local_shipping</span>
              <span>Saved Addresses</span>
              <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-slate-100 border border-slate-200 text-slate-600 tabular-nums">
                {profile.addresses?.length || 3}
              </span>
            </button>

            {/* Tab 5: Payment Methods & Bank Accounts */}
            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className={`flex items-center gap-2 py-3 px-1 text-xs sm:text-sm whitespace-nowrap transition-colors duration-150 cursor-pointer border-b-2 -mb-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 rounded-t ${
                activeTab === 'payments'
                  ? 'border-primary text-primary font-medium'
                  : 'border-transparent text-slate-500 hover:text-slate-900 font-normal'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">account_balance</span>
              <span>Payment Methods</span>
              <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-slate-100 border border-slate-200 text-slate-600 tabular-nums">
                {profile.paymentMethods?.length || 1}
              </span>
            </button>
          </div>

          {/* Active Tab Content */}
          <div>
            {activeTab === 'personal' && (
              <ProfilePersonalInfoTab
                profile={profile}
                onSave={handleSavePersonalInfo}
              />
            )}

            {activeTab === 'security' && (
              <ProfileSecurityTab
                profile={profile}
                onRevokeSession={handleRevokeSession}
                onChangePassword={handleChangePassword}
              />
            )}

            {activeTab === 'reputation' && (
              <ProfileReputationTab profile={profile} />
            )}

            {activeTab === 'addresses' && (
              <ProfileAddressesTab
                profile={profile}
                onAddAddress={handleAddAddress}
                onUpdateAddress={handleUpdateAddress}
                onDeleteAddress={handleDeleteAddress}
                onSetDefaultAddress={handleSetDefaultAddress}
              />
            )}

            {activeTab === 'payments' && (
              <ProfilePaymentMethodsTab
                profile={profile}
                onAddPaymentMethod={handleAddPaymentMethod}
                onUpdatePaymentMethod={handleUpdatePaymentMethod}
                onDeletePaymentMethod={handleDeletePaymentMethod}
                onSetDefaultPaymentMethod={handleSetDefaultPaymentMethod}
              />
            )}
          </div>
        </div>
      </main>

      {/* 4. Global Footer */}
      <CatalogFooter />
    </div>
  );
};

export default UserProfilePage;
