import React, { useMemo, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { AppTab, Lesson } from './types/music';
import { ALL_PLAYABLE_LESSONS } from './data/curriculum';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { usePwaInstall } from './hooks/usePwaInstall';
import { getStandaloneBrowserUrl } from './firebase/firebase';
import { TopNav } from './components/TopNav';
import { CurriculumView } from './components/CurriculumView';
import { SongsLibraryView } from './components/SongsLibraryView';
import { FreePlayStudio } from './components/FreePlayStudio';
import { ProfileView } from './components/ProfileView';
import { PianoStage } from './components/PianoStage';
import { CalibrationModal } from './components/CalibrationModal';
import { FirebaseSetupModal } from './components/FirebaseSetupModal';
import { PwaInstallModal } from './components/PwaInstallModal';
import { AuthModal } from './components/AuthModal';

const AppShell: React.FC = () => {
  const {
    firebaseReady,
    user,
    isGuest,
    guestName,
    profile,
    progressMap,
    sessions,
    unlockedLevel,
    freeAccessMode,
    preferredViewMode,
    preferredInputMode,
    micSensitivity,
    signInBanner,
    clearSignInBanner,
    loginWithGoogle,
    loginAsGuest,
    logout,
    resetGuestData,
    recordCompletedSession,
    setPreference,
    authModalOpen,
    setAuthModalOpen,
    openSetupGuide,
    setupGuideOpen,
    setSetupGuideOpen,
  } = useAuth();

  const pwa = usePwaInstall();

  const [activeTab, setActiveTab] = useState<AppTab>('journey');
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [calibrationOpen, setCalibrationOpen] = useState<boolean>(false);
  const [installOpen, setInstallOpen] = useState<boolean>(false);

  const nextLesson = useMemo(() => {
    if (!activeLesson) return null;
    const idx = ALL_PLAYABLE_LESSONS.findIndex((l) => l.id === activeLesson.id);
    if (idx === -1 || idx + 1 >= ALL_PLAYABLE_LESSONS.length) return null;
    return ALL_PLAYABLE_LESSONS[idx + 1];
  }, [activeLesson]);

  const handleSelectTab = (tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  return (
    <div className="app-shell">
      {!activeLesson && (
        <TopNav
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          user={user}
          isGuest={isGuest}
          guestName={guestName}
          profile={profile}
          isInstalled={pwa.isInstalled}
          onOpenAuthModal={() => setAuthModalOpen(true)}
          onOpenCalibration={() => setCalibrationOpen(true)}
          onOpenInstall={() => setInstallOpen(true)}
        />
      )}

      {!activeLesson && (
        <main className="main-container">
          {signInBanner && (
            <div role="alert" className="alert-banner warning">
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <span>{signInBanner.message}</span>
                {signInBanner.needsStandaloneBrowser && (
                  <a
                    href={getStandaloneBrowserUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary btn-sm"
                  >
                    <ExternalLink size={14} />
                    <span>Open in Browser to Sign In</span>
                  </a>
                )}
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={clearSignInBanner}
                aria-label="Tutup pesan"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {activeTab === 'journey' && (
            <CurriculumView
              profile={profile}
              progressMap={progressMap}
              unlockedLevel={unlockedLevel}
              freeAccessMode={freeAccessMode}
              onToggleFreeAccess={() => void setPreference({ freeAccessMode: !freeAccessMode })}
              onStartLesson={(lesson) => setActiveLesson(lesson)}
              onOpenCalibration={() => setCalibrationOpen(true)}
              onOpenStudio={() => handleSelectTab('studio')}
            />
          )}

          {activeTab === 'songs' && (
            <SongsLibraryView
              progressMap={progressMap}
              unlockedLevel={unlockedLevel}
              freeAccessMode={freeAccessMode}
              onStartLesson={(lesson) => setActiveLesson(lesson)}
            />
          )}

          {activeTab === 'studio' && (
            <FreePlayStudio
              micSensitivity={micSensitivity}
              progressMap={progressMap}
              onOpenCalibration={() => setCalibrationOpen(true)}
              onStartSong={(lesson) => setActiveLesson(lesson)}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              user={user}
              isGuest={isGuest}
              guestName={guestName}
              profile={profile}
              firebaseReady={firebaseReady}
              progressMap={progressMap}
              sessions={sessions}
              micSensitivity={micSensitivity}
              onChangeMicSensitivity={(v) => void setPreference({ micSensitivity: v })}
              onLoginGoogle={() => void loginWithGoogle()}
              onLoginGuest={() => setAuthModalOpen(true)}
              onLogout={() => void logout()}
              onResetGuest={resetGuestData}
              onOpenSetupGuide={openSetupGuide}
            />
          )}
        </main>
      )}

      {/* Fullscreen Interactive Concert Stage Player */}
      {activeLesson && (
        <PianoStage
          lesson={activeLesson}
          initialViewMode={preferredViewMode}
          initialInputMode={preferredInputMode}
          micSensitivity={micSensitivity}
          bestPreviousScore={progressMap[activeLesson.id]?.bestScore ?? 0}
          hasNextLesson={Boolean(nextLesson)}
          isSignedIn={Boolean(user)}
          isGuest={isGuest}
          firebaseReady={firebaseReady}
          onExit={() => setActiveLesson(null)}
          onCompleteSession={recordCompletedSession}
          onNextLesson={() => {
            if (nextLesson) setActiveLesson(nextLesson);
          }}
          onOpenCalibration={() => setCalibrationOpen(true)}
          onChangeViewPreference={(m) => void setPreference({ preferredViewMode: m })}
          onChangeInputPreference={(m) => void setPreference({ preferredInputMode: m })}
          onSignInPrompt={async () => {
            await loginWithGoogle();
          }}
        />
      )}

      {/* Modals */}
      <AuthModal
        open={authModalOpen}
        onLoginGoogle={async () => {
          await loginWithGoogle();
        }}
        onLoginGuest={(name) => loginAsGuest(name)}
        onClose={() => setAuthModalOpen(false)}
      />

      <CalibrationModal
        open={calibrationOpen}
        micSensitivity={micSensitivity}
        onChangeSensitivity={(v) => void setPreference({ micSensitivity: v })}
        onClose={() => setCalibrationOpen(false)}
      />

      <FirebaseSetupModal
        open={setupGuideOpen}
        onClose={() => setSetupGuideOpen(false)}
      />

      <PwaInstallModal
        open={installOpen}
        canNativeInstall={pwa.canNativeInstall}
        isIos={pwa.isIos}
        onTriggerInstall={pwa.triggerNativeInstall}
        onClose={() => setInstallOpen(false)}
      />
    </div>
  );
};

export const App: React.FC = () => (
  <AuthProvider>
    <AppShell />
  </AuthProvider>
);

export default App;
