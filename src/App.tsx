import React, { useEffect, useMemo, useState } from 'react';
import { App as NativeApp } from '@capacitor/app';
import { Crown, ExternalLink, X } from 'lucide-react';
import { AppTab, Lesson } from './types/music';
import { ALL_PLAYABLE_LESSONS } from './data/curriculum';
import { isLessonUnlockedInPath } from './data/masterySystem';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { usePwaInstall } from './hooks/usePwaInstall';
import { getStandaloneBrowserUrl } from './firebase/firebase';
import { TopNav } from './components/TopNav';
import { CurriculumView, StartLessonLaunchOptions } from './components/CurriculumView';
import { SongsLibraryView } from './components/SongsLibraryView';
import { SongCollectionView } from './components/SongCollectionView';
import { FreePlayStudio } from './components/FreePlayStudio';
import { ProfileView } from './components/ProfileView';
import { AdminView } from './components/AdminView';
import { PianoStage } from './components/PianoStage';
import { CalibrationModal } from './components/CalibrationModal';
import { FirebaseSetupModal } from './components/FirebaseSetupModal';
import { PwaInstallModal } from './components/PwaInstallModal';
import { AuthModal } from './components/AuthModal';
import { NoteCatcherGame } from './components/NoteCatcherGame';
import { LoginGate } from './components/LoginGate';
import { ProPaywall, formatDate } from './components/ProPaywall';
import { isNativeApp, isTrialBuild } from './pro/config';
import { NativeAppIcon } from './pro/nativePlugins';
import { usePro } from './pro/usePro';

const AppShell: React.FC = () => {
  const {
    firebaseReady,
    user,
    pinSession,
    isPinUser,
    isSuperAdmin,
    pendingPinCount,
    adminPinAccounts,
    isGuest,
    guestName,
    authLoading,
    audienceMode,
    setAudienceMode,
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
    registerPinAccount,
    loginWithPin,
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
  const [launchOpts, setLaunchOpts] = useState<StartLessonLaunchOptions | undefined>(undefined);
  const [miniGameOpen, setMiniGameOpen] = useState<boolean>(false);
  const [calibrationOpen, setCalibrationOpen] = useState<boolean>(false);
  const [installOpen, setInstallOpen] = useState<boolean>(false);
  const [paywallOpen, setPaywallOpen] = useState<boolean>(false);

  // Android app: Google account required (trial builds also accept a guest).
  const hasAccess = !isNativeApp || Boolean(user) || (isTrialBuild && isGuest);
  const pro = usePro(user, {
    alwaysPro: isSuperAdmin,
    countingTime: hasAccess && !authLoading && !paywallOpen,
  });
  const locked =
    pro.gateActive && hasAccess && !authLoading && !pro.isPro && pro.freeSecondsLeft === 0;

  const showProIcon = pro.gateActive && pro.isPro;
  useEffect(() => {
    if (!isNativeApp || authLoading) return;
    NativeAppIcon.setPro({ pro: showProIcon }).catch((err) =>
      console.warn('Could not change the app icon:', err)
    );
  }, [authLoading, showProIcon]);

  // Android back button: leave the lesson or game first, then send the app to the background.
  useEffect(() => {
    if (!isNativeApp) return;
    const listener = NativeApp.addListener('backButton', () => {
      if (paywallOpen) setPaywallOpen(false);
      else if (miniGameOpen) setMiniGameOpen(false);
      else if (activeLesson) {
        setActiveLesson(null);
        setLaunchOpts(undefined);
      } else void NativeApp.minimizeApp();
    });
    return () => void listener.then((l) => l.remove());
  }, [activeLesson, miniGameOpen, paywallOpen]);

  // If Super Admin logs out while viewing Admin tab, return cleanly to Kurikulum
  useEffect(() => {
    if (activeTab === 'admin' && !isSuperAdmin) {
      setActiveTab('journey');
    }
  }, [activeTab, isSuperAdmin]);

  const nextLesson = useMemo(() => {
    if (!activeLesson) return null;
    const idx = ALL_PLAYABLE_LESSONS.findIndex((l) => l.id === activeLesson.id);
    if (idx === -1 || idx + 1 >= ALL_PLAYABLE_LESSONS.length) return null;
    const candidate = ALL_PLAYABLE_LESSONS[idx + 1];
    const access = isLessonUnlockedInPath(candidate, progressMap, unlockedLevel, freeAccessMode);
    return access.unlocked ? candidate : null;
  }, [activeLesson, freeAccessMode, progressMap, unlockedLevel]);

  const handleSelectTab = (tab: AppTab) => {
    if (tab === 'admin' && !isSuperAdmin) return;
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleStartLesson = (lesson: Lesson, opts?: StartLessonLaunchOptions) => {
    setLaunchOpts(opts);
    setActiveLesson(lesson);
  };

  if (!hasAccess) {
    if (authLoading) return null;
    return (
      <LoginGate
        error={signInBanner?.message ?? null}
        onLoginGoogle={() => loginWithGoogle()}
        onTryWithoutLogin={() => loginAsGuest()}
      />
    );
  }

  const paywall = (
    <ProPaywall
      pro={pro}
      signedIn={Boolean(user)}
      locked={locked}
      signInError={signInBanner?.message ?? null}
      onClose={() => setPaywallOpen(false)}
      onSignIn={() => void loginWithGoogle()}
      onLogout={() => void logout()}
    />
  );

  // Unmounting the rest of the app also stops the microphone and any playing notes.
  if (locked) return paywall;

  return (
    <div className="app-shell" data-theme={audienceMode}>
      {!activeLesson && (
        <TopNav
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          audienceMode={audienceMode}
          onToggleAudienceMode={() =>
            setAudienceMode(audienceMode === 'kids' ? 'adult' : 'kids')
          }
          user={user}
          isPinUser={isPinUser}
          isSuperAdmin={isSuperAdmin}
          pendingPinCount={pendingPinCount}
          isGuest={isGuest}
          guestName={guestName}
          profile={profile}
          isInstalled={pwa.isInstalled}
          isPro={showProIcon}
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
              audienceMode={audienceMode}
              onChangeAudienceMode={setAudienceMode}
              profile={profile}
              progressMap={progressMap}
              sessions={sessions}
              unlockedLevel={unlockedLevel}
              freeAccessMode={freeAccessMode}
              onToggleFreeAccess={() => void setPreference({ freeAccessMode: !freeAccessMode })}
              onStartLesson={handleStartLesson}
              onOpenCalibration={() => setCalibrationOpen(true)}
              onOpenStudio={() => handleSelectTab('studio')}
              onOpenMiniGame={() => setMiniGameOpen(true)}
            />
          )}

          {activeTab === 'songs' && (
            <SongsLibraryView
              audienceMode={audienceMode}
              progressMap={progressMap}
              unlockedLevel={unlockedLevel}
              freeAccessMode={freeAccessMode}
              onStartLesson={(lesson) => handleStartLesson(lesson)}
            />
          )}

          {activeTab === 'collection' && (
            <SongCollectionView
              audienceMode={audienceMode}
              progressMap={progressMap}
              onStartSong={(lesson, listenOnly) =>
                handleStartLesson(lesson, { autoStartDemo: listenOnly })
              }
            />
          )}

          {activeTab === 'studio' && (
            <FreePlayStudio
              micSensitivity={micSensitivity}
              progressMap={progressMap}
              onOpenCalibration={() => setCalibrationOpen(true)}
              onStartSong={(lesson) => handleStartLesson(lesson)}
            />
          )}

          {activeTab === 'profile' && pro.gateActive && !isSuperAdmin && (
            <div className="alert-banner pro-plan-row">
              <span>
                {pro.isPro ? `Paket PRO, berlaku sampai ${formatDate(pro.proUntil)}` : 'Paket FREE'}
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setPaywallOpen(true)}
              >
                {pro.isPro ? 'Perpanjang' : 'Lihat PRO'}
              </button>
            </div>
          )}

          {activeTab === 'profile' && (
            <ProfileView
              audienceMode={audienceMode}
              onChangeAudienceMode={setAudienceMode}
              unlockedLevel={unlockedLevel}
              user={user}
              pinSession={pinSession}
              isPinUser={isPinUser}
              isSuperAdmin={isSuperAdmin}
              pendingPinCount={pendingPinCount}
              isGuest={isGuest}
              guestName={guestName}
              profile={profile}
              firebaseReady={firebaseReady}
              progressMap={progressMap}
              sessions={sessions}
              micSensitivity={micSensitivity}
              onChangeMicSensitivity={(v) => void setPreference({ micSensitivity: v })}
              onLoginGoogle={() => void loginWithGoogle()}
              onOpenAuthModal={() => setAuthModalOpen(true)}
              onOpenAdmin={() => handleSelectTab('admin')}
              onLogout={() => void logout()}
              onResetGuest={resetGuestData}
              onOpenSetupGuide={openSetupGuide}
            />
          )}

          {activeTab === 'admin' && isSuperAdmin && user?.email && (
            <AdminView adminEmail={user.email} pinAccounts={adminPinAccounts} />
          )}
        </main>
      )}

      {/* Fullscreen Interactive Concert Stage Player */}
      {activeLesson && (
        <PianoStage
          lesson={activeLesson}
          audienceMode={audienceMode}
          previousProgress={progressMap[activeLesson.id]}
          initialTempoPercent={launchOpts?.suggestedTempo}
          initialPracticeMode={launchOpts?.suggestedMode}
          autoStartDemo={launchOpts?.autoStartDemo}
          initialViewMode={preferredViewMode}
          initialInputMode={preferredInputMode}
          micSensitivity={micSensitivity}
          bestPreviousScore={progressMap[activeLesson.id]?.bestScore ?? 0}
          hasNextLesson={Boolean(nextLesson)}
          isSignedIn={Boolean(user || isPinUser)}
          isGuest={isGuest}
          firebaseReady={firebaseReady}
          onExit={() => {
            setActiveLesson(null);
            setLaunchOpts(undefined);
          }}
          onCompleteSession={recordCompletedSession}
          onNextLesson={() => {
            if (nextLesson) {
              setLaunchOpts(undefined);
              setActiveLesson(nextLesson);
            }
          }}
          onOpenCalibration={() => setCalibrationOpen(true)}
          onChangeViewPreference={(m) => void setPreference({ preferredViewMode: m })}
          onChangeInputPreference={(m) => void setPreference({ preferredInputMode: m })}
          onSignInPrompt={async () => {
            setAuthModalOpen(true);
          }}
        />
      )}

      {pro.gateActive && !pro.isPro && (
        <button
          type="button"
          id="pro-pill"
          className="pro-pill"
          onClick={() => setPaywallOpen(true)}
          aria-label="Sisa waktu gratis, lihat PRO"
        >
          <Crown size={16} />
          <span className="mono">
            {Math.floor(pro.freeSecondsLeft / 60)}:
            {String(pro.freeSecondsLeft % 60).padStart(2, '0')}
          </span>
          <span>PRO</span>
        </button>
      )}

      {/* Modals */}
      {paywallOpen && paywall}

      <AuthModal
        open={authModalOpen}
        googleOnly={isNativeApp}
        audienceMode={audienceMode}
        onChangeAudienceMode={setAudienceMode}
        onLoginGoogle={async (preferredMode) => {
          await loginWithGoogle(preferredMode);
        }}
        onRegisterPin={registerPinAccount}
        onLoginPin={loginWithPin}
        onLoginGuest={(name, preferredMode) => loginAsGuest(name, preferredMode)}
        onClose={() => setAuthModalOpen(false)}
      />

      <NoteCatcherGame
        open={miniGameOpen}
        audienceMode={audienceMode}
        unlockedLevel={unlockedLevel}
        preferredInputMode={preferredInputMode}
        micSensitivity={micSensitivity}
        onClose={() => setMiniGameOpen(false)}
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
