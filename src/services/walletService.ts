import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { WalletTransaction, Order, UserProfile } from '../types';
import { apiRequest, generateClientIdempotencyKey } from '../lib/apiClient';

const WALLET_TX_COLLECTION = 'wallet_transactions';

export const CASHBACK_PERCENTAGE = 0.05;
export const MAX_CASHBACK_PER_ORDER = 25;
export const MIN_CASHBACK_PER_ORDER = 2;

export function calculateOrderCashback(subtotalOrTotal: number): number {
  if (!subtotalOrTotal || subtotalOrTotal <= 0) return 0;
  const raw = Math.round(subtotalOrTotal * CASHBACK_PERCENTAGE);
  return Math.max(MIN_CASHBACK_PER_ORDER, Math.min(MAX_CASHBACK_PER_ORDER, raw));
}

export const calculateCashback = calculateOrderCashback;

export function playWalletChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.15, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.32);
    });
  } catch {
    // ignore
  }
}

export async function getUserWalletBalance(userId: string): Promise<number> {
  if (!userId || userId === 'guest') return 0;
  try {
    const userSnap = await getDoc(doc(db, 'users', userId));
    if (userSnap.exists()) {
      const data = userSnap.data() as Partial<UserProfile>;
      if (typeof data.walletBalance === 'number') {
        return data.walletBalance;
      }
    }
  } catch {
    // ignore
  }
  return 0;
}

export async function awardOrderCashback(
  order: Order
): Promise<{ rewarded: boolean; cashbackAmount: number; newBalance: number }> {
  if (
    !order ||
    !order.id ||
    !order.customerId ||
    order.customerId === 'guest' ||
    order.status !== 'delivered'
  ) {
    return { rewarded: false, cashbackAmount: 0, newBalance: 0 };
  }
  if (order.cashbackRewarded) {
    const bal = await getUserWalletBalance(order.customerId);
    return {
      rewarded: false,
      cashbackAmount: order.cashbackAmount || 0,
      newBalance: bal,
    };
  }

  if (!auth.currentUser) {
    return { rewarded: false, cashbackAmount: 0, newBalance: 0 };
  }

  try {
    const data = await apiRequest<{
      alreadyProcessed?: boolean;
      cashbackAmount?: number;
      balance?: number;
    }>('/api/wallet', {
      method: 'POST',
      body: {
        action: 'cashback',
        orderId: order.id,
        targetUserId: order.customerId,
      },
    });
    playWalletChime();
    return {
      rewarded: !data.alreadyProcessed,
      cashbackAmount: Number(data.cashbackAmount) || 0,
      newBalance: Number(data.balance) || 0,
    };
  } catch {
    // Server endpoint is the sole writer for wallet balances
  }

  return { rewarded: false, cashbackAmount: 0, newBalance: 0 };
}

export async function topUpUserWallet(
  userId: string,
  amount: number,
  reason: string,
  idempotencyKey?: string
): Promise<{ success: boolean; newBalance: number }> {
  if (!userId || amount <= 0 || !auth.currentUser) {
    return { success: false, newBalance: 0 };
  }

  const resolvedIdempotencyKey =
    idempotencyKey && idempotencyKey.trim()
      ? idempotencyKey.trim()
      : generateClientIdempotencyKey(`wallet_${userId}`);

  try {
    const data = await apiRequest<{ balance?: number }>('/api/wallet', {
      method: 'POST',
      idempotencyKey: resolvedIdempotencyKey,
      body: {
        action: 'topup',
        targetUserId: userId,
        amount,
        description: reason,
        idempotencyKey: resolvedIdempotencyKey,
      },
    });
    playWalletChime();
    return { success: true, newBalance: Number(data.balance) || 0 };
  } catch {
    // Server endpoint is the sole writer for wallet balances
  }

  return { success: false, newBalance: 0 };
}

export async function getUserWalletTransactions(userId: string): Promise<WalletTransaction[]> {
  if (!userId || userId === 'guest') return [];
  try {
    const q = query(
      collection(db, WALLET_TX_COLLECTION),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WalletTransaction, 'id'>) }));
  } catch {
    return [];
  }
}

export function subscribeUserWalletTransactions(
  userId: string,
  onUpdate: (txs: WalletTransaction[]) => void
): () => void {
  if (!userId || userId === 'guest') {
    onUpdate([]);
    return () => {};
  }

  const q = query(
    collection(db, WALLET_TX_COLLECTION),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(30)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<WalletTransaction, 'id'>),
      }));
      onUpdate(list);
    },
    () => {
      onUpdate([]);
    }
  );
}
