import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl border border-amber-500/35 bg-[#181512]/95 px-4 py-2 text-xs font-medium text-amber-200 shadow-2xl backdrop-blur-md whitespace-nowrap">
      <WifiOff className="h-3.5 w-3.5 text-amber-400 shrink-0" />
      <span>Sin conexión a internet · Disponible solo Música local</span>
    </div>
  );
};
