import React, { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        data-testid="btn-install-app"
        onClick={(e) => {
          e.currentTarget.blur();
          if (isInstallable) {
            void install();
          } else {
            setShowGuide(true);
          }
        }}
        className="flex cursor-pointer items-center gap-2 rounded-xl px-4 py-3 text-xs font-extrabold tracking-wider text-amber-100 uppercase transition-transform hover:scale-105 active:scale-95"
        style={{
          backgroundColor: 'rgba(20, 11, 40, 0.9)',
          border: '2px solid #ff2a85',
          boxShadow: '0 8px 20px rgba(255, 42, 133, 0.28)',
        }}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-pink-400" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>{isInstallable ? 'Install App' : 'Phone Install'}</span>
      </button>

      {showGuide && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div
            role="dialog"
            aria-label="Install on Phone"
            className="w-full max-w-md rounded-2xl p-6 text-left text-amber-50"
            style={{
              backgroundColor: 'rgba(20, 11, 40, 0.98)',
              border: '2px solid #00f5d4',
              boxShadow: '0 22px 54px rgba(0, 0, 0, 0.85)',
            }}
          >
            <h3 className="font-display text-3xl tracking-wider text-white">INSTALL ON PHONE</h3>
            {isIOS ? (
              <p className="mt-2 text-xs leading-relaxed text-amber-100/90">
                1. Open this app in <strong>Safari</strong> on iPhone or iPad.
                <br />
                2. Tap the <strong>Share</strong> button in the toolbar.
                <br />
                3. Tap <strong>Add to Home Screen</strong> for fullscreen offline play.
              </p>
            ) : (
              <div className="mt-2 space-y-2.5 text-xs leading-relaxed text-amber-100/90">
                <p>
                  <strong className="text-teal-300">Instant Android Install (WebAPK):</strong> Open
                  the Shared App URL in <strong>Chrome</strong> on your phone and tap{' '}
                  <strong>Menu (⋮) &rarr; Install app</strong> to install it on your home
                  screen with offline support.
                </p>
                <p>
                  <strong className="text-pink-300">Standalone .APK File:</strong> To compile a
                  sideloadable Android <code>.apk</code> from this PWA, run{' '}
                  <code>npx @bubblewrap/cli init --manifest=&lt;App-URL&gt;/manifest.webmanifest</code>{' '}
                  followed by <code>bubblewrap build</code> on a machine with Android SDK &amp; Java,
                  or upload the Shared App URL to <strong>pwabuilder.com</strong>.
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="font-display mt-5 w-full cursor-pointer rounded-xl py-2.5 text-xl tracking-wider text-[#140926] transition-transform active:scale-95"
              style={{ backgroundColor: '#00f5d4', border: '2px solid #fff8f0' }}
            >
              GOT IT
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      data-testid="offline-indicator"
      className="pointer-events-none fixed bottom-3 left-1/2 z-50 -translate-x-1/2 rounded-lg px-3 py-1.5 text-xs font-bold tracking-wider text-amber-100 uppercase"
      style={{
        backgroundColor: 'rgba(180, 83, 9, 0.94)',
        border: '1.5px solid #fde68a',
        boxShadow: '0 6px 18px rgba(0, 0, 0, 0.5)',
      }}
    >
      Offline Mode — Cached Assets Active
    </div>
  );
};
