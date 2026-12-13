import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, onSnapshot } from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase/config';
import { UserProfile, UserRole, Address } from '../types';
import { linkGuestOrdersToAccount } from '../services/orderService';
import { getSavedGuestContact } from '../utils/guestContact';

interface AuthContextType {
  currentUser: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  isAdmin: boolean;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (
    email: string,
    password: string,
    displayName?: string,
    phoneNumber?: string,
    isRegister?: boolean
  ) => Promise<void>;
  sendPhoneOtp: (
    phoneNumber: string,
    recaptchaContainerId: string
  ) => Promise<ConfirmationResult>;
  confirmPhoneOtp: (
    confirmationResult: ConfirmationResult,
    otpCode: string,
    displayName?: string
  ) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfileDetails: (details: Partial<UserProfile>) => Promise<void>;
  addAddress: (address: Omit<Address, 'id'>) => Promise<void>;
  deleteAddress: (addressId: string) => Promise<void>;
  toggleFavoriteStore: (storeId: string) => Promise<void>;
  isStoreFavorited: (storeId: string) => boolean;
  sendVerificationEmail: () => Promise<void>;
  refreshAuthStatus: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const FAVORITES_STORAGE_KEY = 'orderak_favorite_stores_v1';

const ADMIN_EMAILS = new Set(
  [
    'ibrahim.m.dev2@gmail.com',
    'lumerecompany@gmail.com',
    'admin@orderak.com',
    'info.orderlek@gmail.com',
    ...(import.meta.env.VITE_ADMIN_EMAIL ? [String(import.meta.env.VITE_ADMIN_EMAIL)] : []),
  ].map((e) => e.toLowerCase().trim())
);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [hasAdminClaim, setHasAdminClaim] = useState<boolean>(false);
  const [guestFavorites, setGuestFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(FAVORITES_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [loading, setLoading] = useState(true);

  const requestServerWelcomeBonus = async (firebaseUser: User) => {
    try {
      const idToken = await firebaseUser.getIdToken();
      await fetch('/api/wallet', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ action: 'grant_welcome' }),
      });
    } catch {
      // Server function optional in static preview
    }
  };

  const buildImmediateProfile = (
    firebaseUser: User,
    extraDetails?: { displayName?: string; phoneNumber?: string },
    claimAdmin = false
  ): UserProfile => {
    const userEmail = (firebaseUser.email || '').toLowerCase().trim();
    const isEmailAdmin = Boolean(userEmail && ADMIN_EMAILS.has(userEmail));
    const isEffectiveAdmin = claimAdmin || isEmailAdmin;
    const resolvedRole: UserRole = isEffectiveAdmin ? 'admin' : 'customer';

    const savedGuest = getSavedGuestContact();
    return {
      uid: firebaseUser.uid,
      email: firebaseUser.email || '',
      displayName:
        extraDetails?.displayName ||
        firebaseUser.displayName ||
        savedGuest.name ||
        (isEffectiveAdmin ? 'إدارة اوردارك' : 'عميل اوردارك'),
      photoURL: firebaseUser.photoURL || undefined,
      phoneNumber:
        extraDetails?.phoneNumber ||
        firebaseUser.phoneNumber ||
        savedGuest.phone ||
        '',
      role: resolvedRole,
      walletBalance: 0,
      favoriteStoreIds: guestFavorites,
      addresses: [],
    };
  };

  const syncProfile = async (
    firebaseUser: User,
    extraDetails?: { displayName?: string; phoneNumber?: string }
  ) => {
    setCurrentUser(firebaseUser);
    setUserProfile((prev) => {
      const immediate = buildImmediateProfile(firebaseUser, extraDetails);
      if (prev && prev.uid === firebaseUser.uid) {
        const shouldUpgradeRole =
          prev.role === 'customer' && immediate.role === 'admin';
        return {
          ...prev,
          role: shouldUpgradeRole ? 'admin' : prev.role,
          displayName: extraDetails?.displayName || prev.displayName,
          phoneNumber: extraDetails?.phoneNumber || prev.phoneNumber,
        };
      }
      return immediate;
    });
    setLoading(false);

    try {
      const tokenResult = await firebaseUser.getIdTokenResult().catch(() => null);
      const claims = tokenResult?.claims || {};
      const userEmail = (firebaseUser.email || '').toLowerCase().trim();
      const claimAdmin =
        claims.admin === true || Boolean(userEmail && ADMIN_EMAILS.has(userEmail));

      setHasAdminClaim(claimAdmin);

      const userRef = doc(db, 'users', firebaseUser.uid);
      const userSnap = await Promise.race([
        getDoc(userRef),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
      ]);

      if (userSnap && userSnap.exists()) {
        const data = userSnap.data() as UserProfile;
        const resolvedRole: UserRole =
          claimAdmin || data.role === 'admin' ? 'admin' : 'customer';

        const profile: UserProfile = {
          ...data,
          uid: firebaseUser.uid,
          role: resolvedRole,
          displayName:
            extraDetails?.displayName ||
            data.displayName ||
            firebaseUser.displayName ||
            'عميل اوردارك',
          phoneNumber:
            extraDetails?.phoneNumber ||
            data.phoneNumber ||
            firebaseUser.phoneNumber ||
            '',
          email: firebaseUser.email || data.email,
          photoURL: firebaseUser.photoURL || data.photoURL,
          walletBalance:
            typeof data.walletBalance === 'number' ? data.walletBalance : 0,
          updatedAt: new Date().toISOString(),
        };

        setUserProfile(profile);
        linkGuestOrdersToAccount(firebaseUser.uid, profile.phoneNumber);

        updateDoc(userRef, {
          displayName: profile.displayName,
          phoneNumber: profile.phoneNumber,
          email: profile.email || '',
          photoURL: profile.photoURL || '',
          ...(claimAdmin ? { role: 'admin' as UserRole } : {}),
          updatedAt: profile.updatedAt,
        }).catch(() => {});
      } else {
        const baseImmediate = buildImmediateProfile(
          firebaseUser,
          extraDetails,
          claimAdmin
        );
        const resolvedRole: UserRole = claimAdmin ? 'admin' : 'customer';

        const newProfile: UserProfile = {
          ...baseImmediate,
          role: resolvedRole,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        setUserProfile(newProfile);
        linkGuestOrdersToAccount(firebaseUser.uid, newProfile.phoneNumber);

        const cleanNewProfile = Object.fromEntries(
          Object.entries(newProfile).filter(([, v]) => v !== undefined)
        );
        setDoc(userRef, cleanNewProfile, { merge: true }).catch(() => {});
        if (userSnap) {
          requestServerWelcomeBonus(firebaseUser).catch(() => {});
        }
      }
    } catch {
      // Keep immediate profile already set
    }
  };

  useEffect(() => {
    let profileUnsub: (() => void) | null = null;

    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          setCurrentUser(result.user);
          setUserProfile((prev) => prev || buildImmediateProfile(result.user));
          syncProfile(result.user).catch(() => {});
        }
      })
      .catch(() => {});

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      if (user) {
        syncProfile(user).catch(() => {});
        const normalizedEmail = (user.email || '').toLowerCase().trim();
        const isEmailAdmin = Boolean(normalizedEmail && ADMIN_EMAILS.has(normalizedEmail));
        const userRef = doc(db, 'users', user.uid);
        profileUnsub = onSnapshot(
          userRef,
          (docSnap) => {
            if (docSnap.exists()) {
              const data = docSnap.data() as UserProfile;
              const merged: UserProfile = {
                ...data,
                role: isEmailAdmin || data.role === 'admin' ? 'admin' : 'customer',
              };
              setUserProfile((prev) => (prev ? { ...prev, ...merged } : merged));
            }
          },
          () => {}
        );
      } else {
        if (profileUnsub) {
          profileUnsub();
          profileUnsub = null;
        }
        setHasAdminClaim(false);
        setUserProfile(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribe();
      if (profileUnsub) profileUnsub();
    };
  }, []);

  const loginWithGoogle = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        setCurrentUser(result.user);
        setUserProfile((prev) => prev || buildImmediateProfile(result.user));
        syncProfile(result.user).catch(() => {});
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('auth/popup-blocked')) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw err;
    }
  };

  const loginWithEmail = async (
    email: string,
    password: string,
    displayName?: string,
    phoneNumber?: string,
    isRegister = false
  ) => {
    const cleanEmail = email.trim().toLowerCase();
    if (isRegister) {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      setCurrentUser(cred.user);
      setUserProfile(
        buildImmediateProfile(cred.user, {
          displayName: displayName?.trim(),
          phoneNumber: phoneNumber?.trim(),
        })
      );
      if (displayName) {
        updateProfile(cred.user, { displayName: displayName.trim() }).catch(() => {});
      }
      syncProfile(cred.user, {
        displayName: displayName?.trim(),
        phoneNumber: phoneNumber?.trim(),
      }).catch(() => {});
    } else {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      setCurrentUser(cred.user);
      setUserProfile((prev) =>
        prev ||
        buildImmediateProfile(cred.user, {
          displayName: displayName?.trim(),
          phoneNumber: phoneNumber?.trim(),
        })
      );
      syncProfile(cred.user, {
        displayName: displayName?.trim(),
        phoneNumber: phoneNumber?.trim(),
      }).catch(() => {});
    }
  };

  const sendPhoneOtp = async (
    phoneNumber: string,
    recaptchaContainerId: string
  ): Promise<ConfirmationResult> => {
    const digits = phoneNumber.replace(/\D/g, '');
    const e164 = digits.startsWith('20')
      ? `+${digits}`
      : digits.startsWith('0')
      ? `+2${digits}`
      : `+20${digits}`;

    const verifier = new RecaptchaVerifier(auth, recaptchaContainerId, {
      size: 'invisible',
    });
    return signInWithPhoneNumber(auth, e164, verifier);
  };

  const confirmPhoneOtp = async (
    confirmationResult: ConfirmationResult,
    otpCode: string,
    displayName?: string
  ) => {
    const cred = await confirmationResult.confirm(otpCode.trim());
    if (cred.user) {
      setCurrentUser(cred.user);
      setUserProfile(
        buildImmediateProfile(cred.user, { displayName: displayName?.trim() })
      );
      if (displayName) {
        updateProfile(cred.user, { displayName: displayName.trim() }).catch(() => {});
      }
      syncProfile(cred.user, { displayName: displayName?.trim() }).catch(() => {});
    }
  };

  const resetPassword = async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    await sendPasswordResetEmail(auth, cleanEmail);
  };

  const logout = async () => {
    await signOut(auth);
    setCurrentUser(null);
    setUserProfile(null);
    setHasAdminClaim(false);
  };

  const updateProfileDetails = async (details: Partial<UserProfile>) => {
    if (!currentUser) return;

    // Never allow client updates to role or walletBalance
    const safeDetails: Partial<UserProfile> = { ...details };
    delete safeDetails.role;
    delete safeDetails.walletBalance;

    const normalizedCurrentEmail = (currentUser.email || '').toLowerCase().trim();
    const isCurrentAdmin = Boolean(
      normalizedCurrentEmail && ADMIN_EMAILS.has(normalizedCurrentEmail)
    );
    const fallbackRole: UserRole =
      userProfile?.role === 'admin' || isCurrentAdmin ? 'admin' : 'customer';

    const updated: UserProfile = {
      ...(userProfile || {
        uid: currentUser.uid,
        email: currentUser.email || '',
        displayName: currentUser.displayName || 'عميل اوردارك',
        phoneNumber: currentUser.phoneNumber || '',
        role: fallbackRole,
      }),
      ...safeDetails,
      email: safeDetails.email ?? userProfile?.email ?? currentUser.email ?? '',
      updatedAt: new Date().toISOString(),
    };

    setUserProfile(updated);

    const userRef = doc(db, 'users', currentUser.uid);
    const cleanUpdates = Object.fromEntries(
      Object.entries({
        ...safeDetails,
        updatedAt: updated.updatedAt,
      }).filter(([, v]) => v !== undefined)
    );
    await Promise.race([
      updateDoc(userRef, cleanUpdates).catch(async () => {
        await setDoc(
          userRef,
          {
            uid: currentUser.uid,
            role: fallbackRole,
            walletBalance: 0,
            ...cleanUpdates,
          },
          { merge: true }
        ).catch(() => {});
      }),
      new Promise<void>((resolve) => setTimeout(resolve, 1500)),
    ]);
  };

  const addAddress = async (newAddr: Omit<Address, 'id'>) => {
    if (!userProfile) return;
    const address: Address = {
      ...newAddr,
      id: `addr-${Date.now()}`,
    };
    const currentAddresses = userProfile.addresses || [];
    const updated = newAddr.isDefault
      ? [...currentAddresses.map((a) => ({ ...a, isDefault: false })), address]
      : [...currentAddresses, address];

    await updateProfileDetails({ addresses: updated });
  };

  const deleteAddress = async (addressId: string) => {
    if (!userProfile) return;
    const currentAddresses = userProfile.addresses || [];
    await updateProfileDetails({
      addresses: currentAddresses.filter((a) => a.id !== addressId),
    });
  };

  const toggleFavoriteStore = async (storeId: string) => {
    if (!currentUser || !userProfile) {
      const exists = guestFavorites.includes(storeId);
      const next = exists
        ? guestFavorites.filter((id) => id !== storeId)
        : [...guestFavorites, storeId];
      setGuestFavorites(next);
      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // UI preference only
      }
      return;
    }

    const currentFavorites = userProfile.favoriteStoreIds || [];
    const exists = currentFavorites.includes(storeId);
    const updated = exists
      ? currentFavorites.filter((id) => id !== storeId)
      : [...currentFavorites, storeId];

    await updateProfileDetails({ favoriteStoreIds: updated });
  };

  const isStoreFavorited = (storeId: string): boolean => {
    if (userProfile?.favoriteStoreIds) {
      return userProfile.favoriteStoreIds.includes(storeId);
    }
    return guestFavorites.includes(storeId);
  };

  const sendVerificationEmail = async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  };

  const refreshAuthStatus = async (): Promise<boolean> => {
    const user = auth.currentUser;
    if (!user) return false;
    await user.reload();
    await user.getIdToken(true);
    const refreshed = auth.currentUser;
    if (refreshed) {
      setCurrentUser(refreshed);
      await syncProfile(refreshed).catch(() => {});
      return Boolean(refreshed.emailVerified);
    }
    return false;
  };

  const userEmail = (currentUser?.email || '').toLowerCase().trim();
  const isAdmin = Boolean(
    currentUser &&
      (hasAdminClaim ||
        Boolean(userEmail && ADMIN_EMAILS.has(userEmail)) ||
        userProfile?.role === 'admin')
  );

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        userProfile,
        loading,
        isAdmin,
        loginWithGoogle,
        loginWithEmail,
        sendPhoneOtp,
        confirmPhoneOtp,
        resetPassword,
        logout,
        updateProfileDetails,
        addAddress,
        deleteAddress,
        toggleFavoriteStore,
        isStoreFavorited,
        sendVerificationEmail,
        refreshAuthStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
