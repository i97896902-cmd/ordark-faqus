import React, { createContext, useContext, useState, useEffect } from 'react';

export interface DeliveryLocation {
  city: string; // 'فاقوس'
  district: string;
  label: string;
  area?: string;
  detailedAddress?: string;
}

export const FAQOUS_LOCATIONS: DeliveryLocation[] = [
  { city: 'فاقوس', district: 'شارع الدروس', label: 'فاقوس - شارع الدروس والمكتبات' },
  { city: 'فاقوس', district: 'شارع الإنتاج', label: 'فاقوس - شارع الإنتاج والسنترال' },
  { city: 'فاقوس', district: 'شارع شلتوت', label: 'فاقوس - شارع شلتوت والمحكمة' },
  { city: 'فاقوس', district: 'كفر البلاسي', label: 'فاقوس - حي كفر البلاسي' },
  { city: 'فاقوس', district: 'ميدان الساعة والمحطة', label: 'فاقوس - ميدان الساعة ومحطة القطار' },
  { city: 'فاقوس', district: 'حي المنشية', label: 'فاقوس - المنشية ومسجد العطار' },
  { city: 'فاقوس', district: 'شارع ترعة السماعنة', label: 'فاقوس - طريق ترعة السماعنة' },
  { city: 'فاقوس', district: 'شارع المستشفى العام', label: 'فاقوس - شارع المستشفى والمركز الطبي' },
  { city: 'فاقوس', district: 'حي أنيس وكفر الحوت', label: 'فاقوس - حي أنيس وكفر الحوت' },
  { city: 'فاقوس', district: 'طريق الصالحية القديمة', label: 'فاقوس - طريق الصالحية ومفارق الشرطة' },
  { city: 'فاقوس', district: 'الديدامون (مركز فاقوس)', label: 'فاقوس - قرية الديدامون' },
  { city: 'فاقوس', district: 'سنيطة الرفاعيين', label: 'فاقوس - سنيطة الرفاعيين' },
];

export const POPULAR_CITIES = FAQOUS_LOCATIONS;

interface LocationContextType {
  selectedLocation: DeliveryLocation;
  setLocation: (location: DeliveryLocation) => void;
  isLocationModalOpen: boolean;
  setIsLocationModalOpen: (open: boolean) => void;
}

const LocationContext = createContext<LocationContextType | undefined>(undefined);

export const LocationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [selectedLocation, setSelectedLocation] = useState<DeliveryLocation>(() => {
    try {
      const saved = localStorage.getItem('orderak_faqous_location');
      return saved ? JSON.parse(saved) : FAQOUS_LOCATIONS[0];
    } catch {
      return FAQOUS_LOCATIONS[0];
    }
  });

  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('orderak_faqous_location', JSON.stringify(selectedLocation));
  }, [selectedLocation]);

  const setLocation = (location: DeliveryLocation) => {
    setSelectedLocation(location);
    setIsLocationModalOpen(false);
  };

  return (
    <LocationContext.Provider
      value={{
        selectedLocation,
        setLocation,
        isLocationModalOpen,
        setIsLocationModalOpen,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
};

export const useLocation = () => {
  const context = useContext(LocationContext);
  if (!context) throw new Error('useLocation must be used within a LocationProvider');
  return context;
};
