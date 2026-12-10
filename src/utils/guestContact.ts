const GUEST_CONTACT_STORAGE_KEY = 'orderak_guest_contact_v1';

export interface SavedGuestContact {
  name: string;
  phone: string;
  detailedAddress: string;
}

const EMPTY_CONTACT: SavedGuestContact = {
  name: '',
  phone: '',
  detailedAddress: '',
};

export function getSavedGuestContact(): SavedGuestContact {
  if (typeof window === 'undefined') return EMPTY_CONTACT;
  try {
    const raw = window.localStorage.getItem(GUEST_CONTACT_STORAGE_KEY);
    if (!raw) return EMPTY_CONTACT;
    const parsed = JSON.parse(raw);
    return {
      name: typeof parsed?.name === 'string' ? parsed.name : '',
      phone: typeof parsed?.phone === 'string' ? parsed.phone : '',
      detailedAddress:
        typeof parsed?.detailedAddress === 'string' ? parsed.detailedAddress : '',
    };
  } catch {
    return EMPTY_CONTACT;
  }
}

export function saveGuestContact(contact: Partial<SavedGuestContact>): void {
  if (typeof window === 'undefined') return;
  try {
    const prev = getSavedGuestContact();
    const next: SavedGuestContact = {
      name:
        typeof contact.name === 'string' && contact.name.trim()
          ? contact.name.trim()
          : prev.name,
      phone:
        typeof contact.phone === 'string' && contact.phone.trim()
          ? contact.phone.trim()
          : prev.phone,
      detailedAddress:
        typeof contact.detailedAddress === 'string' && contact.detailedAddress.trim()
          ? contact.detailedAddress.trim()
          : prev.detailedAddress,
    };
    window.localStorage.setItem(GUEST_CONTACT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}
