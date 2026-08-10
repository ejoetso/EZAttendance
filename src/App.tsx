import React, { useState, useEffect } from 'react';
import { StudentClockIn } from './components/StudentClockIn';
import { AdminDashboard } from './components/AdminDashboard';
import { AttendanceDashboard } from './components/AttendanceDashboard';
import { LandingPage } from './components/LandingPage';
import { LayoutDashboard, UserCircle, BarChart3, GraduationCap, LogOut } from 'lucide-react';
import { LICENSE_CONTACT_EMAIL, PUBLIC_TRIAL_LICENSE_KEY } from './lib/licensing';

export default function App() {
  const requestedView = new URLSearchParams(window.location.search).get('view');
  const [view, setView] = useState<'landing' | 'student' | 'dashboard' | 'admin'>(requestedView === 'student' ? 'student' : requestedView === 'admin' ? 'admin' : 'landing');
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [adminChallenge, setAdminChallenge] = useState({ a: 0, b: 0, result: 0 });
  const [adminAnswer, setAdminAnswer] = useState('');
  const [licenseStatus, setLicenseStatus] = useState<any>(null);
  const [showLicenseModal, setShowLicenseModal] = useState(false);
  const [licenseKey, setLicenseKey] = useState('');
  const [licenseError, setLicenseError] = useState('');
  const [activatingLicense, setActivatingLicense] = useState(false);

  useEffect(() => {
    generateAdminChallenge();
    fetch('/api/license/status').then(response => response.json()).then(setLicenseStatus).catch(console.error);
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const googleToken = fragment.get('google_token');
    if (googleToken) {
      fetch('/api/auth/me', { headers: { 'x-auth-token': googleToken } })
        .then(async response => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || 'Google sign-in failed');
          setAdminPassword(googleToken);
          setCurrentUser(data.user);
          setIsAdminAuthenticated(true);
          setView('admin');
          window.history.replaceState({}, document.title, '/?view=admin');
        })
        .catch(error => alert(error.message || 'Google sign-in failed'));
    }
  }, []);

  const openLicensedView = (target: 'student' | 'admin') => {
    if (licenseStatus?.active) setView(target);
    else setShowLicenseModal(true);
  };

  const activateLicense = async (event: React.FormEvent) => {
    event.preventDefault();
    setActivatingLicense(true);
    setLicenseError('');
    try {
      const response = await fetch('/api/license/activate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ licenseKey }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Activation failed');
      setLicenseStatus(data);
      setShowLicenseModal(false);
      setLicenseKey('');
    } catch (error: any) {
      setLicenseError(error.message || 'License activation failed');
    } finally {
      setActivatingLicense(false);
    }
  };

  const generateAdminChallenge = () => {
    const a = Math.floor(Math.random() * 20) + 10;
    const b = Math.floor(Math.random() * 20) + 10;
    setAdminChallenge({ a, b, result: a + b });
  };

  const handleAdminAccess = async () => {
    if (parseInt(adminAnswer) !== adminChallenge.result) {
      alert('Security verification failed. Incorrect calculation.');
      generateAdminChallenge();
      return;
    }
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: adminUsername, password: loginPassword })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Login failed');
      setAdminPassword(data.token);
      setCurrentUser(data.user);
      setIsAdminAuthenticated(true);
      setLoginPassword('');
    } catch (error: any) {
      alert(error.message || 'Unable to sign in');
      generateAdminChallenge();
      setAdminAnswer('');
    }
  };

  const handleLogout = async () => {
    try {
      if (adminPassword) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { 'x-auth-token': adminPassword }
        });
      }
    } finally {
      setAdminPassword('');
      setCurrentUser(null);
      setIsAdminAuthenticated(false);
      setAdminUsername('');
      setLoginPassword('');
      setAdminAnswer('');
      generateAdminChallenge();
      setView('landing');
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f6f8] font-sans text-slate-900">
      <header className="sticky top-0 z-50 border-b border-slate-200/90 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6 lg:px-10">
          <button onClick={() => setView('landing')} className="flex items-center gap-3 text-left" aria-label="EzAttendance home">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#17345c] text-white"><GraduationCap size={24} /></span>
            <span><span className="block font-serif text-xl font-bold tracking-tight text-[#102a4c]">EzAttendance</span><span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Academic attendance system</span></span>
          </button>
          <div className="flex items-center gap-2">
            {isAdminAuthenticated ? (
              <>
                <div className="hidden text-right md:block"><p className="text-sm font-bold text-[#102a4c]">{currentUser?.displayName}</p><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{currentUser?.role}</p></div>
                <button onClick={handleLogout} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700" title="Log out">
                  <LogOut size={17} /> <span className="hidden sm:inline">Log out</span>
                </button>
              </>
            ) : (
              <>
                <button onClick={() => openLicensedView('student')} className="hidden rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 sm:block">Cloud access</button>
                <button onClick={() => openLicensedView('admin')} className="rounded-lg bg-[#17345c] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#102a4c]">Educator login</button>
              </>
            )}
          </div>
        </div>
      </header>
      {/* Navigation Rail */}
      {view !== 'landing' && <nav className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-white/95 backdrop-blur-md border border-slate-200 px-3 py-2 rounded-full shadow-2xl z-50 flex items-center gap-1.5 sm:gap-2">
        <button
          onClick={() => setView('student')}
          className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-all ${
            view === 'student' ? 'bg-zinc-900 text-white shadow-sm' : 'text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <UserCircle size={18} />
          Student
        </button>
        
        <div className="w-px h-4 bg-zinc-200" />
        
        <button
          onClick={() => setView('dashboard')}
          className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-all ${
            view === 'dashboard' ? 'bg-indigo-600 text-white shadow-sm font-bold' : 'text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <BarChart3 size={18} />
          Attendance Figures
        </button>

        <div className="w-px h-4 bg-zinc-200" />

        <button
          onClick={() => setView('admin')}
          className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-all ${
            view === 'admin' ? 'bg-zinc-900 text-white shadow-sm' : 'text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <LayoutDashboard size={18} />
          Admin
        </button>
      </nav>}

      <main className={view === 'landing' ? '' : 'pb-28'}>
        {view === 'landing' ? (
          <LandingPage onStudentAccess={() => openLicensedView('student')} onStaffAccess={() => openLicensedView('admin')} />
        ) : view === 'student' ? (
          <StudentClockIn />
        ) : !isAdminAuthenticated ? (
          <div className="max-w-xl mx-auto mt-16 p-8 sm:p-10 bg-white rounded-3xl border border-slate-200 shadow-xl space-y-8 animate-in fade-in duration-200">
            <div className="text-center space-y-2">
              <LayoutDashboard size={48} className="mx-auto text-[#17345c]" />
              <h2 className="font-serif text-3xl font-bold text-[#102a4c]">Academic staff sign in</h2>
              <p className="text-zinc-500 text-sm">
                Enter the administrator password to view attendance figures and management tools
              </p>
            </div>
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Username</label>
                <input
                  type="text"
                  autoComplete="username"
                  placeholder="Educator or superuser username"
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  className="w-full p-3 border border-zinc-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Password</label>
                <input
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleAdminAccess(); }}
                  className="w-full p-3 border border-zinc-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Security Verification</label>
                <div className="flex items-center gap-4">
                  <div className="text-lg font-mono font-bold text-zinc-700 bg-zinc-50 px-4 py-2 rounded-lg border border-zinc-200">
                    {adminChallenge.a} + {adminChallenge.b} = ?
                  </div>
                  <input
                    type="number"
                    placeholder="Result"
                    value={adminAnswer}
                    onChange={(e) => setAdminAnswer(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleAdminAccess(); }}
                    className="flex-1 p-3 border border-zinc-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>
            </div>
            <button
              onClick={handleAdminAccess}
              className="w-full py-3 bg-zinc-900 text-white rounded-xl font-bold hover:bg-zinc-800 transition-all shadow-md"
            >
              Authenticate & Unlock
            </button>
            <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-slate-400"><span className="h-px flex-1 bg-slate-200" />or<span className="h-px flex-1 bg-slate-200" /></div>
            <button
              onClick={() => { window.location.href = '/api/auth/google/start'; }}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white py-3 font-bold text-slate-700 transition hover:border-[#17345c] hover:bg-slate-50"
            >
              <span className="grid h-6 w-6 place-items-center rounded-full bg-white text-base font-bold text-[#4285F4]">G</span>
              Continue with Google for a 90-day educator trial
            </button>
            <p className="text-center text-xs leading-5 text-slate-500">New verified Google accounts receive an educator workspace for 90 days. Existing accounts return to their assigned courses.</p>
          </div>
        ) : view === 'dashboard' ? (
          <AttendanceDashboard adminPassword={adminPassword} />
        ) : (
          <AdminDashboard adminPassword={adminPassword} currentUser={currentUser} />
        )}
      </main>
      {showLicenseModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl bg-white p-8 shadow-2xl sm:p-10">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#a77c22]">90-day evaluation</p>
            <h2 className="mt-3 font-serif text-3xl font-bold text-[#102a4c]">Activate EzAttendance</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">A license key starts the 90-day local evaluation on this installation. Apply for a free key or discuss commercial, educational, and collaboration use at <a className="font-bold text-[#17345c]" href={`mailto:${LICENSE_CONTACT_EMAIL}`}>{LICENSE_CONTACT_EMAIL}</a>.</p>
            <form onSubmit={activateLicense} className="mt-7 space-y-4">
              <textarea required rows={4} value={licenseKey} onChange={event => setLicenseKey(event.target.value)} placeholder="Paste your EzAttendance license key" className="w-full rounded-xl border border-slate-300 p-4 font-mono text-xs" />
              {licenseError && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{licenseError}</p>}
              <button type="button" onClick={() => setLicenseKey(PUBLIC_TRIAL_LICENSE_KEY)} className="text-sm font-bold text-[#17345c] underline underline-offset-4">Use public evaluation key</button>
              <div className="flex gap-3"><button type="button" onClick={() => setShowLicenseModal(false)} className="flex-1 rounded-xl bg-slate-100 py-3 font-bold text-slate-700">Cancel</button><button disabled={activatingLicense} className="flex-1 rounded-xl bg-[#17345c] py-3 font-bold text-white disabled:opacity-50">{activatingLicense ? 'Activating…' : 'Start 90-day trial'}</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
