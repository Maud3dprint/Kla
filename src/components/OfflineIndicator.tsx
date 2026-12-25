import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-3 left-3 z-50 flex items-center gap-2 rounded-lg bg-[#1E293B] border border-[#0284C7]/60 px-3 py-1.5 text-xs font-medium text-[#F1F5F9] shadow-xl">
      <WifiOff className="w-3.5 h-3.5 text-[#38BDF8]" />
      <span>Mode hors ligne — Sons en cache actifs</span>
    </div>
  );
};
