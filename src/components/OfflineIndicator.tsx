import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-16 sm:bottom-6 end-4 z-50 flex items-center gap-2 rounded-[14px] bg-warning/95 backdrop-blur-md px-4 py-2.5 text-xs font-bold text-white  border border-sand animate-bounce">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>أنت غير متصل بالإنترنت — يتم استخدام البيانات المحفوظة للتطبيق</span>
    </div>
  );
};
