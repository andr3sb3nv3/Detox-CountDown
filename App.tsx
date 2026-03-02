import React, { useState, useEffect } from 'react';
import { onAuthStateChanged, User, signOut } from 'firebase/auth';
import { setDoc, doc, collection, query, where, getDocs, deleteDoc, onSnapshot, getDoc } from 'firebase/firestore';
import { Loader2, Database, AlertCircle, Copy, Check, ChevronUp, ChevronDown } from 'lucide-react';
import { auth, db } from './services/firebase';
import AuthModal from './components/AuthModal';
import PersonalCanvas from './views/PersonalCanvas';
import PersonalDevDashboard from './views/PersonalDevDashboard';
import MonthlyReflections from './views/MonthlyReflections';
import UserProfile from './views/UserProfile';
import UserOnboarding from './components/UserOnboarding';
import YearInPixels from './views/YearInPixels';
import { Language, Theme } from './types';
import { TRANSLATIONS } from './translations';
import { seedDemoUsers } from './utils/seedDemoData';
import Toast from './components/ui/Toast';
import Modal from './components/ui/Modal';

// Mock User for Demo Mode 1
const DEMO_USER = {
  uid: 'JDzx9vojl2dlKs5sg0gInEhRiHF3',
  displayName: 'Usuario Demo 1',
  email: 'demo@surreal.horizons',
  isAnonymous: false,
  photoURL: null,
  providerData: [],
  emailVerified: true,
  metadata: {
    creationTime: new Date(2024, 9, 15).toISOString(),
    lastSignInTime: new Date().toISOString()
  },
  phoneNumber: null,
  tenantId: null,
  delete: async () => {},
  getIdToken: async () => '',
  getIdTokenResult: async () => ({} as any),
  reload: async () => {},
  toJSON: () => ({}),
} as unknown as User;

// Mock User for Demo Mode 2
const DEMO_USER_2 = {
  uid: 'K9xL2vPq5mZ8jR3wT7nB4cE1aD6s', // Different ID
  displayName: 'Usuario Demo 2',
  email: 'demo2@surreal.horizons',
  isAnonymous: false,
  photoURL: null,
  providerData: [],
  emailVerified: true,
  metadata: {
    creationTime: new Date(2025, 0, 10).toISOString(),
    lastSignInTime: new Date().toISOString()
  },
  phoneNumber: null,
  tenantId: null,
  delete: async () => {},
  getIdToken: async () => '',
  getIdTokenResult: async () => ({} as any),
  reload: async () => {},
  toJSON: () => ({}),
} as unknown as User;

// Mock User for Demo Mode 3 (Perfect Streak 2025)
const DEMO_USER_3 = {
  uid: 'PerfectStreak2025',
  displayName: 'Usuario Demo 3',
  email: 'demo3@surreal.horizons',
  isAnonymous: false,
  photoURL: null,
  providerData: [],
  emailVerified: true,
  metadata: {
    creationTime: new Date(2024, 11, 31).toISOString(),
    lastSignInTime: new Date().toISOString()
  },
  phoneNumber: null,
  tenantId: null,
  delete: async () => {},
  getIdToken: async () => '',
  getIdTokenResult: async () => ({} as any),
  reload: async () => {},
  toJSON: () => ({}),
} as unknown as User;

// Mock User for Demo Mode 4 (Inconsistent)
const DEMO_USER_4 = {
  uid: 'InconsistentStreak2025',
  displayName: 'Usuario Demo 4',
  email: 'demo4@surreal.horizons',
  isAnonymous: false,
  photoURL: null,
  providerData: [],
  emailVerified: true,
  metadata: {
    creationTime: new Date(2024, 11, 31).toISOString(),
    lastSignInTime: new Date().toISOString()
  },
  phoneNumber: null,
  tenantId: null,
  delete: async () => {},
  getIdToken: async () => '',
  getIdTokenResult: async () => ({} as any),
  reload: async () => {},
  toJSON: () => ({}),
} as unknown as User;

export default function App() {
  const [view, setView] = useState<'canvas' | 'dashboard' | 'comments' | 'profile' | 'yearPixels'>('canvas');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [currentRealUser, setCurrentRealUser] = useState<User | null>(null);
  const [isOnboarding, setIsOnboarding] = useState(false);
  
  // State for the Demo Mode: 0 = Off, 1 = Demo 1, 2 = Demo 2, 3 = Demo 3, 4 = Demo 4
  const [demoMode, setDemoMode] = useState<number>(0);
  
  // State for Pro Membership (Default to true as requested)
  const [isPro, setIsPro] = useState(true);

  // State for Shared Profile Viewing (Read Only Mode)
  const [sharedUserViewing, setSharedUserViewing] = useState<User | null>(null);
  
  // Seeding state
  const [isSeeding, setIsSeeding] = useState(false);
  const [toast, setToast] = useState<{message: string, type: 'success' | 'error'} | null>(null);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [copied, setCopied] = useState(false);

  // Dev Controls Visibility State - Default false (minimized)
  const [showDevControls, setShowDevControls] = useState(false);

  // State for Language
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('app_lang');
    return (saved === 'en' || saved === 'es') ? saved : 'es';
  });

  // State for Theme
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('app_theme');
    return (saved === 'light' || saved === 'dark' || saved === 'system') ? saved : 'system';
  });

  const handleToggleLanguage = (lang: Language) => {
    setLanguage(lang);
    localStorage.setItem('app_lang', lang);
  };

  const handleSetTheme = (newTheme: Theme) => {
    setTheme(newTheme);
    localStorage.setItem('app_theme', newTheme);
  };

  // Apply Theme Effect
  useEffect(() => {
    const applyTheme = () => {
      const root = window.document.documentElement;
      const isDark = 
        theme === 'dark' || 
        (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

      if (isDark) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    };

    applyTheme();

    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handler = () => applyTheme();
      mediaQuery.addEventListener('change', handler);
      return () => mediaQuery.removeEventListener('change', handler);
    }
  }, [theme]);
  
  const t = TRANSLATIONS[language];

  // Logic to handle Demo Mode switching and Onboarding State
  useEffect(() => {
    if (demoMode === 1) {
      // Demo 1 is ALWAYS treated as a new user starting the app
      setIsOnboarding(true);
    } else if (demoMode === 2 || demoMode === 3 || demoMode === 4) {
      // Demos 2, 3, 4 skip onboarding (Historical data views)
      setIsOnboarding(false);
    } else if (currentRealUser) {
       // If switching back to Real User, re-check DB status
       const checkRealUserStatus = async () => {
          if (!db) return;
          try {
            const prefRef = doc(db, 'users', currentRealUser.uid, 'user_settings', 'preferences');
            const prefSnap = await getDoc(prefRef);
            if (!prefSnap.exists() || !prefSnap.data().onboardingCompleted) {
              setIsOnboarding(true);
            } else {
              setIsOnboarding(false);
            }
          } catch (e) {
            console.warn("Error checking user status", e);
          }
       };
       checkRealUserStatus();
    }
  }, [demoMode, currentRealUser]);

  // Auth Listener
  useEffect(() => {
    if (auth) {
        const unsubscribe = onAuthStateChanged(auth, async (u) => {
            setCurrentRealUser(u);
            
            // Register in public directory if real user
            if (u && !u.isAnonymous && u.email && db) {
              try {
                // 1. Register Email
                await setDoc(doc(db, 'public_emails', u.email.toLowerCase()), {
                  uid: u.uid,
                  email: u.email.toLowerCase(),
                  displayName: u.displayName || 'Usuario'
                });

                // 2. Check Onboarding Status (Only if not in Demo Mode override)
                if (demoMode === 0) {
                  const prefRef = doc(db, 'users', u.uid, 'user_settings', 'preferences');
                  const prefSnap = await getDoc(prefRef);
                  
                  if (!prefSnap.exists() || !prefSnap.data().onboardingCompleted) {
                    setIsOnboarding(true);
                  } else {
                    setIsOnboarding(false);
                  }
                }

              } catch (e) {
                console.warn("Public directory or onboarding check failed:", e);
              }
            } else {
              // Guest or Demo Mode handled by side effect above
              if (demoMode === 0) setIsOnboarding(false);
            }

            setIsAuthReady(true);

            // If we are not in demo mode and a real user logs in, close modal
            if (u && demoMode === 0) {
              setIsAuthModalOpen(false);
            }
        });
        return () => unsubscribe();
    } else {
        setIsAuthReady(true);
    }
  }, [demoMode]); 

  // Real-time Pending Invites Listener
  useEffect(() => {
    if (!currentRealUser || !currentRealUser.email || demoMode !== 0 || !db) return;

    const email = currentRealUser.email.toLowerCase();
    const q = query(collection(db, 'pending_invites'), where("toEmail", "==", email));

    const unsubscribeInvites = onSnapshot(q, async (snapshot) => {
      let processedCount = 0;
      
      for (const d of snapshot.docs) {
         const invite = d.data();
         
         if (invite.fromUid) {
            try {
                // 1. Create the incoming connection (Accept Invite)
                await setDoc(doc(db, 'users', currentRealUser.uid, 'incoming_connections', invite.fromUid), {
                  ownerUid: invite.fromUid,
                  displayName: invite.fromName || 'Usuario',
                  email: invite.fromEmail || '',
                  initial: (invite.fromName || 'U')[0].toUpperCase()
                });
                
                // 2. Delete the pending invite
                await deleteDoc(d.ref);
                processedCount++;
            } catch (err) {
                console.error("Error processing invite:", err);
            }
         }
      }

      if (processedCount > 0) {
         setToast({ message: `${t.invitationProcessed} (${processedCount})`, type: 'success' });
      }
    });

    return () => unsubscribeInvites();
  }, [currentRealUser, demoMode, language]);

  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });

  const getActiveUser = () => {
    if (sharedUserViewing) return sharedUserViewing;
    switch (demoMode) {
      case 1: return DEMO_USER;
      case 2: return DEMO_USER_2;
      case 3: return DEMO_USER_3;
      case 4: return DEMO_USER_4;
      default: return currentRealUser;
    }
  };

  const activeUser = getActiveUser();

  const handleSeedData = async () => {
    setIsSeeding(true);
    const result = await seedDemoUsers();
    setIsSeeding(false);
    
    if (result.success) {
      setToast({ message: t.dbSeeded, type: 'success' });
    } else {
      if (result.error === 'permission-denied' || result.error?.includes('permission')) {
        setShowRulesModal(true);
      } else {
        setToast({ message: "Error: " + result.error, type: 'error' });
      }
    }
  };

  const handleViewSharedProfile = (uid: string, name: string, email: string) => {
    const mockSharedUser = {
      uid: uid,
      displayName: name,
      email: email,
      isAnonymous: false,
      photoURL: null,
      metadata: {},
      providerData: []
    } as unknown as User;

    setSharedUserViewing(mockSharedUser);
    setView('dashboard');
    setToast({ message: `${t.viewingProfileOf} ${name}`, type: 'success' });
  };

  const handleExitSharedView = () => {
    setSharedUserViewing(null);
    setView('profile');
  };

  // Centralized Logout Logic
  const handleLogout = async () => {
    try {
      await signOut(auth);
      // Redirect to Dashboard as requested (in Guest mode)
      setView('dashboard');
      setSharedUserViewing(null);
      setDemoMode(0); 
    } catch (error) {
      console.error("Error signing out", error);
      setToast({ message: "Error al cerrar sesión", type: 'error' });
    }
  };

  const copyRules = () => {
    const rules = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // =========================================================
    // 1. REGLA MAESTRA DE USUARIOS
    // =========================================================
    match /users/{userId}/{document=**} {
      allow read, write: if 
         userId == 'JDzx9vojl2dlKs5sg0gInEhRiHF3' || 
         userId == 'K9xL2vPq5mZ8jR3wT7nB4cE1aD6s' ||
         userId == 'PerfectStreak2025' ||
         userId == 'InconsistentStreak2025' ||
         (request.auth != null && request.auth.uid == userId);
    }

    // =========================================================
    // 2. CONEXIONES COMPARTIDAS
    // =========================================================
    match /users/{userId}/incoming_connections/{senderId} {
      allow read, write: if request.auth != null;
    }

    // =========================================================
    // 3. DIRECTORIO PÚBLICO
    // =========================================================
    match /public_emails/{email} {
      allow read, write: if request.auth != null;
    }

    // =========================================================
    // 4. INVITACIONES PENDIENTES
    // =========================================================
    match /pending_invites/{inviteId} {
      allow read, write: if request.auth != null;
    }
  }
}`;
    navigator.clipboard.writeText(rules);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!isAuthReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-10 h-10 animate-spin text-blue-500" />
          <p className="text-slate-400">...</p>
        </div>
      </div>
    );
  }

  const shouldShowOnboarding = (
    ((currentRealUser && demoMode === 0) || demoMode === 1) && 
    !sharedUserViewing && 
    isOnboarding
  );

  if (shouldShowOnboarding) {
    const targetUser = demoMode === 1 ? DEMO_USER : currentRealUser!;
    return (
      <UserOnboarding 
        user={targetUser} 
        language={language}
        onComplete={() => setIsOnboarding(false)}
      />
    );
  }

  return (
    <>
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />
      
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* Rules Help Modal */}
      {showRulesModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 animate-in zoom-in-95">
             <div className="flex items-center gap-3 mb-4 text-red-600">
               <AlertCircle size={32} />
               <h3 className="text-xl font-bold">{t.seedErrorPermissions}</h3>
             </div>
             <p className="text-slate-600 mb-4">{t.firestoreRulesHelp}</p>
             
             <div className="bg-slate-900 text-slate-300 p-4 rounded-xl text-xs font-mono overflow-auto max-h-80 relative group">
                <button onClick={copyRules} className="absolute top-2 right-2 p-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-white transition-colors flex items-center gap-2">
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? 'Copiado' : 'Copiar Reglas'}</span>
                </button>
<pre>{`rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if 
         userId == 'JDzx9vojl2dlKs5sg0gInEhRiHF3' || 
         userId == 'K9xL2vPq5mZ8jR3wT7nB4cE1aD6s' ||
         userId == 'PerfectStreak2025' ||
         userId == 'InconsistentStreak2025' ||
         (request.auth != null && request.auth.uid == userId);
    }
    match /users/{userId}/incoming_connections/{senderId} {
      allow read, write: if request.auth != null;
    }
    match /public_emails/{email} {
      allow read, write: if request.auth != null;
    }
    match /pending_invites/{inviteId} {
      allow read, write: if request.auth != null;
    }
  }
}`}</pre>
             </div>
             
             <div className="mt-6 flex justify-end">
               <button onClick={() => setShowRulesModal(false)} className="px-6 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-lg transition-colors">
                 Cerrar
               </button>
             </div>
          </div>
        </div>
      )}

      {/* Global Simulation Controls */}
      {!sharedUserViewing && (
        <div className="fixed bottom-6 left-6 z-[60] flex flex-col-reverse gap-3 items-start">
          <button 
            onClick={() => setShowDevControls(!showDevControls)}
            className="w-10 h-10 rounded-full bg-slate-800 text-white shadow-xl flex items-center justify-center hover:bg-slate-700 transition-all hover:scale-105"
            title={showDevControls ? "Minimizar Controles" : "Expandir Controles"}
          >
            {showDevControls ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
          </button>

          {showDevControls && (
            <div className="flex flex-col-reverse gap-3 animate-in slide-in-from-bottom-2 fade-in duration-300 origin-bottom items-start">
              {/* Seed Data Button - Visible in all modes for convenience */}
              <button 
                onClick={handleSeedData} 
                disabled={isSeeding}
                className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-full shadow-lg hover:bg-emerald-700 transition-all text-xs font-bold whitespace-nowrap"
              >
                {isSeeding ? <Loader2 size={14} className="animate-spin" /> : <Database size={14} />}
                {t.seedDb}
              </button>

              <div className="flex gap-2">
                  <button 
                    onClick={() => {
                        if (sharedUserViewing) setSharedUserViewing(null);
                        setDemoMode(demoMode === 1 ? 0 : 1);
                    }} 
                    className={`flex items-center gap-2 px-4 py-2 rounded-full shadow-lg transition-all text-xs font-bold whitespace-nowrap ${demoMode === 1 ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                  >
                    <div className={`w-2 h-2 rounded-full ${demoMode === 1 ? 'bg-white animate-pulse' : 'bg-slate-300'}`}></div>
                    {t.demoUser}
                  </button>
                  
                  <button 
                    onClick={() => {
                        if (sharedUserViewing) setSharedUserViewing(null);
                        setDemoMode(demoMode === 2 ? 0 : 2);
                    }} 
                    className={`flex items-center gap-2 px-4 py-2 rounded-full shadow-lg transition-all text-xs font-bold whitespace-nowrap ${demoMode === 2 ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                  >
                    <div className={`w-2 h-2 rounded-full ${demoMode === 2 ? 'bg-white animate-pulse' : 'bg-slate-300'}`}></div>
                    {t.demoUser2}
                  </button>
              </div>

              {/* Row for Demo 3 and 4 */}
              <div className="flex gap-2">
                  <button 
                    onClick={() => {
                        if (sharedUserViewing) setSharedUserViewing(null);
                        setDemoMode(demoMode === 3 ? 0 : 3);
                    }} 
                    className={`flex items-center gap-2 px-4 py-2 rounded-full shadow-lg transition-all text-xs font-bold whitespace-nowrap ${demoMode === 3 ? 'bg-fuchsia-500 text-white hover:bg-fuchsia-600' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                  >
                    <div className={`w-2 h-2 rounded-full ${demoMode === 3 ? 'bg-white animate-pulse' : 'bg-slate-300'}`}></div>
                    {t.demoUser3}
                  </button>
                  
                  <button 
                    onClick={() => {
                        if (sharedUserViewing) setSharedUserViewing(null);
                        setDemoMode(demoMode === 4 ? 0 : 4);
                    }} 
                    className={`flex items-center gap-2 px-4 py-2 rounded-full shadow-lg transition-all text-xs font-bold whitespace-nowrap ${demoMode === 4 ? 'bg-blue-500 text-white hover:bg-blue-600' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                  >
                    <div className={`w-2 h-2 rounded-full ${demoMode === 4 ? 'bg-white animate-pulse' : 'bg-slate-300'}`}></div>
                    {t.demoUser4}
                  </button>
              </div>
              
              <button
                 onClick={() => setIsPro(!isPro)}
                 className={`flex items-center gap-2 px-4 py-2 rounded-full shadow-lg transition-all text-xs font-bold whitespace-nowrap ${isPro ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white' : 'bg-slate-200 text-slate-600'}`}
              >
                 {t.simulatePro}
              </button>
            </div>
          )}
        </div>
      )}

      {view === 'canvas' && (
        <PersonalCanvas 
           onNavigateToDashboard={() => setView('dashboard')} 
           onNavigateToComments={() => setView('comments')}
           currentDate={selectedDate}
           onDateChange={setSelectedDate}
           user={activeUser}
           onAuthRequest={() => setIsAuthModalOpen(true)}
           onNavigateToProfile={() => setView('profile')}
           language={language}
           onToggleLanguage={handleToggleLanguage}
           theme={theme}
           onSetTheme={handleSetTheme}
           isPro={isPro}
           onTogglePro={() => setIsPro(!isPro)}
           showDevControls={showDevControls}
           onLogout={handleLogout}
        />
      )}
      {view === 'dashboard' && (
        <PersonalDevDashboard 
           onBack={() => sharedUserViewing ? handleExitSharedView() : setView('canvas')} 
           user={activeUser} 
           onNavigateToComments={() => setView('comments')}
           onAuthRequest={() => setIsAuthModalOpen(true)}
           onNavigateToProfile={() => setView('profile')}
           language={language}
           onToggleLanguage={handleToggleLanguage}
           theme={theme}
           onSetTheme={handleSetTheme}
           isPro={isPro}
           onTogglePro={() => setIsPro(!isPro)}
           readOnly={!!sharedUserViewing}
           viewingFriendName={sharedUserViewing?.displayName || undefined}
           onExitSharedView={handleExitSharedView}
           onLogout={handleLogout}
        />
      )}
      {view === 'comments' && (
        <MonthlyReflections 
           onBack={() => setView('canvas')} 
           user={activeUser}
           onAuthRequest={() => setIsAuthModalOpen(true)}
           onNavigateToProfile={() => setView('profile')}
           language={language}
           onToggleLanguage={handleToggleLanguage}
           theme={theme}
           onSetTheme={handleSetTheme}
           isPro={isPro}
           onTogglePro={() => setIsPro(!isPro)}
           readOnly={!!sharedUserViewing}
           viewingFriendName={sharedUserViewing?.displayName || undefined}
           onExitSharedView={handleExitSharedView}
           onLogout={handleLogout}
        />
      )}
      {view === 'profile' && activeUser && (
        <UserProfile 
           onBack={() => setView('canvas')} 
           user={activeUser}
           onAuthRequest={() => setIsAuthModalOpen(true)}
           onNavigateToProfile={() => {}} 
           language={language}
           onToggleLanguage={handleToggleLanguage}
           theme={theme}
           onSetTheme={handleSetTheme}
           isPro={isPro}
           onTogglePro={() => setIsPro(!isPro)}
           onViewSharedProfile={handleViewSharedProfile}
           onShowRules={() => setShowRulesModal(true)}
           onNavigateToYearPixels={() => setView('yearPixels')}
           onLogout={handleLogout}
        />
      )}
      {view === 'yearPixels' && (
        <YearInPixels 
           onBack={() => setView('profile')} 
           user={activeUser}
           onAuthRequest={() => setIsAuthModalOpen(true)}
           onNavigateToProfile={() => setView('profile')} 
           language={language}
           onToggleLanguage={handleToggleLanguage}
           theme={theme}
           onSetTheme={handleSetTheme}
           isPro={isPro}
           onTogglePro={() => setIsPro(!isPro)}
           onLogout={handleLogout}
        />
      )}
    </>
  );
}