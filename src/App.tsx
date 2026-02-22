import React, { useState, useEffect } from 'react';
import { StudentClockIn } from './components/StudentClockIn';
import { AdminDashboard } from './components/AdminDashboard';
import { LayoutDashboard, UserCircle } from 'lucide-react';

export default function App() {
  const [view, setView] = useState<'student' | 'admin'>('student');
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [adminChallenge, setAdminChallenge] = useState({ a: 0, b: 0, result: 0 });
  const [adminAnswer, setAdminAnswer] = useState('');

  useEffect(() => {
    generateAdminChallenge();
  }, []);

  const generateAdminChallenge = () => {
    const a = Math.floor(Math.random() * 20) + 10;
    const b = Math.floor(Math.random() * 20) + 10;
    setAdminChallenge({ a, b, result: a + b });
  };

  const handleAdminAccess = () => {
    if (adminPassword !== '97807723!') {
      alert('Incorrect Password');
      return;
    }
    if (parseInt(adminAnswer) !== adminChallenge.result) {
      alert('Security verification failed. Incorrect calculation.');
      generateAdminChallenge();
      return;
    }
    setIsAdminAuthenticated(true);
  };

  return (
    <div className="min-h-screen bg-zinc-50 font-sans text-zinc-900">
      {/* Navigation Rail */}
      <nav className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-white/80 backdrop-blur-md border border-zinc-200 px-4 py-2 rounded-full shadow-2xl z-50 flex items-center gap-2">
        <button
          onClick={() => setView('student')}
          className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all ${
            view === 'student' ? 'bg-zinc-900 text-white' : 'text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <UserCircle size={18} />
          Student
        </button>
        <div className="w-px h-4 bg-zinc-200 mx-1" />
        <button
          onClick={() => setView('admin')}
          className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all ${
            view === 'admin' ? 'bg-zinc-900 text-white' : 'text-zinc-500 hover:text-zinc-900'
          }`}
        >
          <LayoutDashboard size={18} />
          Admin
        </button>
      </nav>

      <main className="pb-24">
        {view === 'student' ? (
          <StudentClockIn />
        ) : isAdminAuthenticated ? (
          <AdminDashboard adminPassword={adminPassword} />
        ) : (
          <div className="max-w-md mx-auto mt-20 p-8 bg-white rounded-2xl border border-zinc-200 shadow-xl space-y-6">
            <div className="text-center space-y-2">
              <LayoutDashboard size={48} className="mx-auto text-zinc-400" />
              <h2 className="text-2xl font-bold">Admin Login</h2>
              <p className="text-zinc-500 text-sm">Enter password to access dashboard</p>
            </div>
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Password</label>
                <input
                  type="password"
                  placeholder="Enter Password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="w-full p-3 border border-zinc-200 rounded-xl outline-none focus:ring-2 focus:ring-zinc-900"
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
                    className="flex-1 p-3 border border-zinc-200 rounded-xl outline-none focus:ring-2 focus:ring-zinc-900"
                  />
                </div>
              </div>
            </div>
            <button
              onClick={handleAdminAccess}
              className="w-full py-3 bg-zinc-900 text-white rounded-xl font-bold hover:bg-zinc-800 transition-all"
            >
              Access Dashboard
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
