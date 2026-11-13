import {
  collection,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  limit,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { logFirestoreWarning, OperationType, stripUndefinedDeep } from '../firebase/errors';
import { Offer } from '../types';
import { INITIAL_OFFERS } from '../data/initialData';

const COLLECTION_NAME = 'offers';

let memoryOffers: Offer[] = [...INITIAL_OFFERS];

export function getInstantOffers(): Offer[] {
  return memoryOffers;
}

export async function getOffers(): Promise<Offer[]> {
  try {
    const snap = await Promise.race([
      getDocs(query(collection(db, COLLECTION_NAME), limit(50))),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Firestore offers fetch timeout')), 3000)
      ),
    ]);
    const offers: Offer[] = [];
    snap.forEach((d) => {
      offers.push({ id: d.id, ...d.data() } as Offer);
    });
    if (offers.length > 0) {
      memoryOffers = offers;
    }
    return memoryOffers;
  } catch {
    return memoryOffers;
  }
}

export async function createOffer(offer: Omit<Offer, 'id'>): Promise<Offer> {
  const newId = `offer-${Date.now()}`;
  const fullOffer: Offer = stripUndefinedDeep({
    ...offer,
    id: newId,
  });

  memoryOffers = [fullOffer, ...memoryOffers.filter((o) => o.id !== newId)];

  try {
    await setDoc(doc(db, COLLECTION_NAME, newId), fullOffer);
  } catch (error) {
    logFirestoreWarning(error, OperationType.CREATE, `${COLLECTION_NAME}/${newId}`);
  }
  return fullOffer;
}

export async function deleteOffer(offerId: string): Promise<void> {
  memoryOffers = memoryOffers.filter((o) => o.id !== offerId);

  try {
    await deleteDoc(doc(db, COLLECTION_NAME, offerId));
  } catch (error) {
    logFirestoreWarning(error, OperationType.DELETE, `${COLLECTION_NAME}/${offerId}`);
  }
}

export async function toggleOfferStatus(offerId: string, isActive: boolean): Promise<void> {
  memoryOffers = memoryOffers.map((o) => (o.id === offerId ? { ...o, isActive } : o));

  try {
    await updateDoc(doc(db, COLLECTION_NAME, offerId), { isActive });
  } catch (error) {
    logFirestoreWarning(error, OperationType.UPDATE, `${COLLECTION_NAME}/${offerId}`);
  }
}

export interface CouponValidationResult {
  valid: boolean;
  message: string;
  discountAmount: number;
  offer?: Offer;
}

export function validateCoupon(
  code: string,
  subtotal: number,
  availableOffers: Offer[]
): CouponValidationResult {
  const cleanCode = code.trim().toUpperCase();
  const offer =
    availableOffers.find((o) => o.code.toUpperCase() === cleanCode && o.isActive) ||
    INITIAL_OFFERS.find((o) => o.code.toUpperCase() === cleanCode && o.isActive);

  if (!offer) {
    return {
      valid: false,
      message: 'كوبون الخصم غير صالح أو منتهي الصلاحية',
      discountAmount: 0,
    };
  }

  if (offer.expiresAt && new Date(offer.expiresAt).getTime() < Date.now()) {
    return {
      valid: false,
      message: 'انتهت صلاحية هذا الكوبون',
      discountAmount: 0,
      offer,
    };
  }

  if (subtotal < offer.minOrder) {
    return {
      valid: false,
      message: `الحد الأدنى لتطبيق هذا الكوبون هو ${offer.minOrder} ج.م`,
      discountAmount: 0,
      offer,
    };
  }

  let discount = (subtotal * offer.discountPercent) / 100;
  if (offer.maxDiscount && discount > offer.maxDiscount) {
    discount = offer.maxDiscount;
  }

  return {
    valid: true,
    message: `تم تطبيق خصم ${offer.discountPercent}% بنجاح`,
    discountAmount: Math.round(discount),
    offer,
  };
}
