import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Clock, 
  MapPin, 
  ShieldCheck, 
  AlertCircle, 
  CheckCircle2, 
  User, 
  Fingerprint,
  Loader2,
  Globe
} from 'lucide-react';
import { SignaturePad } from './SignaturePad';
import { format } from 'date-fns';
import { cn } from '../lib/utils';

export const StudentClockIn: React.FC = () => {
  const [activeSessions, setActiveSessions] = useState<any[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<string>('');
  const [selectedUnit, setSelectedUnit] = useState<string>('DIT100');
  const [formData, setFormData] = useState({ studentId: '', fullName: '' });
  const [mathChallenge, setMathChallenge] = useState({ a: 0, b: 0, result: 0 });
  const [userAnswer, setUserAnswer] = useState('');
  const [signature, setSignature] = useState('');
  const [location, setLocation] = useState<{ lat: number, lng: number } | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    fetchActiveSessions();
    getUserLocation();
    generateChallenge();
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const activeForUnit = activeSessions.filter(s => s.courseCode === selectedUnit);
    if (activeForUnit.length > 0) {
      setSelectedCourse(activeForUnit[0].courseCode);
    } else {
      setSelectedCourse('');
    }
  }, [selectedUnit, activeSessions]);

  const generateChallenge = () => {
    const a = Math.floor(Math.random() * 10) + 1;
    const b = Math.floor(Math.random() * 10) + 1;
    setMathChallenge({ a, b, result: a + b });
  };

  const fetchActiveSessions = async () => {
    try {
      const res = await fetch('/api/active-sessions');
      const data = await res.json();
      setActiveSessions(data);
      if (data.length > 0) setSelectedCourse(data[0].courseCode);
    } catch (err) {
      console.error("Failed to fetch sessions", err);
    }
  };

  const getUserLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        (err) => console.error("Location error", err)
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parseInt(userAnswer) !== mathChallenge.result) {
      setStatus('error');
      setMessage('Security verification failed. Incorrect calculation.');
      generateChallenge();
      return;
    }
    if (!location) {
      setStatus('error');
      setMessage('Location access is required for clock-in.');
      return;
    }
    if (!signature) {
      setStatus('error');
      setMessage('Digital signature is required.');
      return;
    }

    setStatus('loading');
    try {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          courseCode: selectedUnit, // Use the selected unit code
          lat: location.lat,
          lng: location.lng,
          signature
        })
      });
      const data = await res.json();
      if (res.ok) {
        setStatus('success');
        setMessage(data.isFlagged ? 'Clocked in with warnings: ' + data.flagReason : 'Attendance recorded successfully!');
      } else {
        setStatus('error');
        setMessage(data.error || 'Failed to record attendance');
      }
    } catch (err) {
      setStatus('error');
      setMessage('Network error occurred');
    }
  };

  return (
    <div className="max-w-md mx-auto p-6 space-y-8">
      <header className="text-center space-y-2">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 mb-2">
          <ShieldCheck size={32} />
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-zinc-900">Ejoe University AI Attendance</h1>
        <p className="text-zinc-500">Secure Multi-Campus Clock-In</p>
      </header>

      <div className="bg-zinc-900 text-white p-4 rounded-2xl shadow-xl space-y-3">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2 text-sm opacity-70">
            <Globe size={14} />
            <span>Server Time</span>
          </div>
          <div className="text-xs font-mono bg-white/10 px-2 py-1 rounded">UTC+0</div>
        </div>
        <div className="text-4xl font-mono font-bold tracking-tighter">
          {format(currentTime, 'HH:mm:ss')}
        </div>
        <div className="text-xs opacity-50">
          {format(currentTime, 'EEEE, MMMM do yyyy')}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {status === 'success' ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-emerald-50 border border-emerald-200 p-6 rounded-2xl text-center space-y-4"
          >
            <CheckCircle2 className="mx-auto text-emerald-500" size={48} />
            <div className="space-y-1">
              <h3 className="font-bold text-emerald-900 text-lg">Success!</h3>
              <p className="text-emerald-700 text-sm">{message}</p>
            </div>
            <button 
              onClick={() => setStatus('idle')}
              className="w-full py-2 bg-emerald-600 text-white rounded-xl font-medium hover:bg-emerald-700 transition-colors"
            >
              Done
            </button>
          </motion.div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-2">
                  <ShieldCheck size={14} /> Unit Code Selection
                </label>
                <select
                  value={selectedUnit}
                  onChange={(e) => setSelectedUnit(e.target.value)}
                  className="w-full p-3 bg-white border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                >
                  {['IPP221', 'ATW306', 'SIA322', 'DIT100', 'DIT102'].map(unit => (
                    <option key={unit} value={unit}>{unit}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-2">
                  <Clock size={14} /> Active Session
                </label>
                {activeSessions.filter(s => s.courseCode === selectedUnit).length > 0 ? (
                  <select
                    value={selectedCourse}
                    onChange={(e) => setSelectedCourse(e.target.value)}
                    className="w-full p-3 bg-white border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  >
                    {activeSessions.filter(s => s.courseCode === selectedUnit).map(s => (
                      <option key={s.courseCode} value={s.courseCode}>
                        {s.courseCode} - {s.courseName} ({s.timezone.split('/')[1]})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-sm flex items-start gap-3">
                    <AlertCircle className="shrink-0 mt-0.5" size={18} />
                    <p>No active sessions detected for {selectedUnit}. Please check your schedule.</p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-2">
                    <Fingerprint size={14} /> Student ID
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="S12345"
                    value={formData.studentId}
                    onChange={(e) => setFormData({ ...formData, studentId: e.target.value })}
                    className="w-full p-3 bg-white border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-2">
                    <User size={14} /> Full Name
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="John Smith"
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    className="w-full p-3 bg-white border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-2">
                  <MapPin size={14} /> Campus Location
                </label>
                <div className={cn(
                  "p-3 rounded-xl border text-sm flex items-center justify-between",
                  location ? "bg-zinc-50 border-zinc-200 text-zinc-600" : "bg-red-50 border-red-200 text-red-600"
                )}>
                  <div className="flex flex-col">
                    <span className="font-medium">
                      {location ? (
                        activeSessions.find(s => s.courseCode === selectedCourse)?.campusName || "Detecting Campus..."
                      ) : "Location Access Required"}
                    </span>
                    <span className="text-[10px] opacity-50">
                      {location ? `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}` : "Please enable GPS"}
                    </span>
                  </div>
                  {location && <CheckCircle2 size={16} className="text-emerald-500" />}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Digital Signature</label>
                <SignaturePad onSave={setSignature} />
              </div>

              <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-2xl space-y-3">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-2">
                  <ShieldCheck size={14} /> Security Verification
                </label>
                <div className="flex items-center gap-4">
                  <div className="text-lg font-mono font-bold text-zinc-700 bg-white px-4 py-2 rounded-lg border border-zinc-200">
                    {mathChallenge.a} + {mathChallenge.b} = ?
                  </div>
                  <input
                    required
                    type="number"
                    placeholder="Result"
                    value={userAnswer}
                    onChange={(e) => setUserAnswer(e.target.value)}
                    className="flex-1 p-3 bg-white border border-zinc-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  />
                </div>
              </div>
            </div>

            {status === 'error' && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-center gap-2">
                <AlertCircle size={14} /> {message}
              </div>
            )}

            <button
              disabled={status === 'loading' || activeSessions.length === 0}
              className="w-full py-4 bg-zinc-900 text-white rounded-2xl font-bold shadow-lg hover:bg-zinc-800 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {status === 'loading' ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
              Clock In Now
            </button>
          </form>
        )}
      </AnimatePresence>

      <footer className="text-center text-[10px] text-zinc-400 uppercase tracking-[0.2em]">
        AI Fraud Detection Active • Secure Session Token
      </footer>
    </div>
  );
};
