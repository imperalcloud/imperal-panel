'use client';
import { useState } from 'react';
import SettingsModal from './SettingsModal';

interface Props {
  legacyExtensions: any[];
  sdkApps: any[];
}

export default function ExtensionsClient({ legacyExtensions, sdkApps }: Props) {
  const [settingsApp, setSettingsApp] = useState<{ appId: string; name: string } | null>(null);

  return (
    <>
      <div className="mb-8">
        <h1 className="text-xl font-bold text-body">Extensions</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          {sdkApps.length} SDK app{sdkApps.length !== 1 ? 's' : ''} · {legacyExtensions.length} legacy extension{legacyExtensions.length !== 1 ? 's' : ''}
        </p>
      </div>

      {/* SDK Apps */}
      {sdkApps.length > 0 && (
        <div className="mb-8">
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">SDK Platform Apps</h2>
          <div className="space-y-3">
            {sdkApps.map((app: any) => (
              <div key={app.app_id} className="p-5 bg-gray-900 rounded-xl border border-gray-800 hover:border-gray-700 transition-colors">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="font-medium text-body">{app.display_name}</h3>
                    <p className="text-xs text-gray-500 mt-0.5 font-mono">{app.app_id} · {app.namespace}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs px-2 py-1 rounded-full border font-medium ${
                      app.status === 'active'
                        ? 'bg-green-900/30 text-green-400 border-green-800/40'
                        : 'bg-yellow-900/30 text-yellow-400 border-yellow-800/40'
                    }`}>{app.status}</span>
                    <button
                      onClick={() => setSettingsApp({ appId: app.app_id, name: app.display_name })}
                      className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded-lg border border-gray-700 transition-colors"
                    >
                      Settings
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Legacy Extensions */}
      {legacyExtensions.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">Legacy Extensions</h2>
          <div className="space-y-3">
            {legacyExtensions.map((ext: any) => (
              <div key={ext.id} className="p-4 bg-gray-900/50 rounded-xl border border-gray-800/50">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-medium text-gray-400">{ext.display_name}</h3>
                    <p className="text-xs text-gray-600 mt-0.5 font-mono">{ext.id} · v{ext.version}</p>
                  </div>
                  <span className="text-xs text-gray-600 border border-gray-800 px-2 py-1 rounded-full">Legacy</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty state */}
      {sdkApps.length === 0 && legacyExtensions.length === 0 && (
        <div className="text-center py-12 text-gray-600">
          <p>No extensions or apps registered yet</p>
        </div>
      )}

      {/* Settings Modal */}
      {settingsApp && (
        <SettingsModal
          appId={settingsApp.appId}
          appName={settingsApp.name}
          onClose={() => setSettingsApp(null)}
        />
      )}
    </>
  );
}
