import HiveAtmosphere from './HiveAtmosphere';

export default function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen flex items-center justify-center bg-app px-4 overflow-hidden">
      <HiveAtmosphere />

      <div className="relative z-10 w-full max-w-sm">
        {children}
        <p className="text-center text-xs text-gray-600 mt-6">
          Imperal Cloud · the ICNLI AI Cloud OS · © 2026 Imperal, Inc.
        </p>
      </div>
    </div>
  );
}
