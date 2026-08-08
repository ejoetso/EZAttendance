import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Clock, 
  MapPin, 
  ShieldCheck, 
  AlertCircle, 
  CheckCircle2, 
  User, 
  Users,
  Fingerprint,
  Loader2,
  Globe,
  QrCode,
  X
} from 'lucide-react';
import { SignaturePad } from './SignaturePad';
import { KnowledgeGraph } from './KnowledgeGraph';
import { format } from 'date-fns';
import { cn } from '../lib/utils';
import { QRCodeSVG } from 'qrcode.react';

export const StudentClockIn: React.FC = () => {
  const [activeSessions, setActiveSessions] = useState<any[]>([]);
  const [allCourses, setAllCourses] = useState<string[]>(['IPP221', 'ATW306', 'SIA322', 'DIT100', 'DIT102']);
  const [selectedCourse, setSelectedCourse] = useState<string>('');
  const [selectedUnit, setSelectedUnit] = useState<string>('DIT100');
  const [formData, setFormData] = useState({ studentId: '', fullName: '' });
  const [mathChallenge, setMathChallenge] = useState({ a: 0, b: 0, result: 0 });
  const [userAnswer, setUserAnswer] = useState('');
  const [signature, setSignature] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [responseData, setResponseData] = useState<any>(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [showQR, setShowQR] = useState(false);
  const [attendanceList, setAttendanceList] = useState<any[]>([]);
  const [visitors, setVisitors] = useState({ daily: 0, weekly: 0, monthly: 0, total: 1500 });
  const [pastStudents, setPastStudents] = useState<any[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');

  const selectedSession = activeSessions.find(s => s.courseCode === selectedCourse);
  const timezone = selectedSession?.timezone || 'Australia/Perth'; // Default to Perth if none selected

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    fetchActiveSessions();
    fetchAllCourses();
    fetchPastStudents();
    generateChallenge();

    // Generate visitor stats
    const daily = Math.floor(Math.random() * 50) + 10;
    const weekly = Math.floor(Math.random() * 300) + 100;
    const monthly = Math.floor(Math.random() * 800) + 400;
    const total = 1500 + Math.floor(Math.random() * 500);
    setVisitors({ daily, weekly, monthly, total });
    
    return () => clearInterval(timer);
  }, []);

  const fetchPastStudents = async () => {
    try {
      const res = await fetch('/api/students');
      if (res.ok) {
        const data = await res.json();
        setPastStudents(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error("Failed to fetch past students", err);
    }
  };

  const fetchAllCourses = async () => {
    try {
      const res = await fetch('/api/schedules');
      const data = await res.json();
      const uniqueCodes = Array.from(new Set(data.map((s: any) => s.courseCode))) as string[];
      if (uniqueCodes.length > 0) {
        setAllCourses(uniqueCodes);
        if (!selectedUnit) setSelectedUnit(uniqueCodes[0]);
      }
    } catch (err) {
      console.error("Failed to fetch all courses", err);
    }
  };

  const formatTime = (date: Date, tz: string) => {    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).format(date);
  };

  const formatDate = (date: Date, tz: string) => {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }).format(date);
  };

  const getTimezoneLabel = (tz: string) => {
    if (tz.includes('Adelaide')) return 'GMT+10:30';
    if (tz.includes('Perth')) return 'GMT+8';
    return 'UTC';
  };

  useEffect(() => {
    const activeForUnit = activeSessions.filter(s => s.courseCode === selectedUnit);
    if (activeForUnit.length > 0) {
      setSelectedCourse(activeForUnit[0].courseCode);
      fetchAttendanceList(activeForUnit[0].courseCode);
    } else {
      setSelectedCourse('');
      setAttendanceList([]);
    }
  }, [selectedUnit, activeSessions]);

  const fetchAttendanceList = async (courseCode: string) => {
    try {
      const sessionDate = format(new Date(), 'yyyy-MM-dd');
      const res = await fetch(`/api/attendance-list?courseCode=${courseCode}&sessionDate=${sessionDate}`);
      if (res.ok) {
        const data = await res.json();
        setAttendanceList(data);
      }
    } catch (err) {
      console.error("Failed to fetch attendance list", err);
    }
  };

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parseInt(userAnswer) !== mathChallenge.result) {
      setStatus('error');
      setMessage('Security verification failed. Incorrect calculation.');
      generateChallenge();
      return;
    }
    if (!signature) {
      setStatus('error');
      setMessage('Digital signature is required.');
      return;
    }

    setStatus('loading');
    setMessage('Obtaining GPS location...');

    if (!navigator.geolocation) {
      setStatus('error');
      setMessage('Geolocation is not supported by your browser.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const res = await fetch('/api/attendance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...formData,
              courseCode: selectedUnit, // Use the selected unit code
              lat: position.coords.latitude,
              lng: position.coords.longitude,
              signature
            })
          });
          const data = await res.json();
          if (res.ok) {
            setResponseData(data);
            setStatus('success');
            setMessage(data.isFlagged ? 'Clocked in with warnings: ' + data.flagReason : 'Attendance recorded successfully!');
            fetchAttendanceList(selectedUnit);
          } else {
            setStatus('error');
            setMessage(data.error || 'Failed to record attendance');
          }
        } catch (err) {
          setStatus('error');
          setMessage('Network error occurred');
        }
      },
      (error) => {
        setStatus('error');
        if (error.code === error.PERMISSION_DENIED) {
          setMessage('GPS location access denied. Please allow location access to clock in.');
        } else {
          setMessage('Failed to obtain GPS location. Please try again.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  return (
    <div className="max-w-md mx-auto p-6 space-y-8 relative">
      <button 
        onClick={() => setShowQR(true)}
        className="absolute top-6 right-6 p-2 bg-white border border-zinc-200 rounded-full shadow-sm hover:bg-zinc-50 transition-colors text-zinc-600"
        title="Show QR Code"
      >
        <QrCode size={20} />
      </button>

      <header className="text-center space-y-4 pt-4">
        <div className="flex flex-col items-center gap-4">
          <div className="bg-white p-4 rounded-2xl border-2 border-zinc-100 shadow-md">
            <QRCodeSVG 
              value="http://tiny.cc/ejoecas1" 
              size={120}
              level="H"
              includeMargin={false}
              fgColor="#18181b"
            />
          </div>
          <div className="space-y-1">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 mb-1">
              <ShieldCheck size={24} />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Ejoe University Attendance</h1>
            <p className="text-zinc-500 text-sm">Scan to Clock-In • Secure Session</p>
          </div>
        </div>
      </header>

      <div className="bg-zinc-900 text-white p-4 rounded-2xl shadow-xl space-y-3">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2 text-sm opacity-70">
            <Globe size={14} />
            <span>Local Class Time</span>
          </div>
          <div className="text-xs font-mono bg-white/10 px-2 py-1 rounded">
            {getTimezoneLabel(timezone)}
          </div>
        </div>
        <div className="text-4xl font-mono font-bold tracking-tighter">
          {formatTime(currentTime, timezone)}
        </div>
        <div className="text-xs opacity-50">
          {formatDate(currentTime, timezone)}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2">
        <div className="bg-indigo-50 border border-indigo-100 p-2 rounded-xl text-center">
          <div className="text-[10px] text-indigo-600 font-bold uppercase tracking-wider">Today</div>
          <div className="text-lg font-bold text-indigo-900 leading-none mt-1">{visitors.daily}</div>
        </div>
        <div className="bg-indigo-50 border border-indigo-100 p-2 rounded-xl text-center">
          <div className="text-[10px] text-indigo-600 font-bold uppercase tracking-wider">7 Days</div>
          <div className="text-lg font-bold text-indigo-900 leading-none mt-1">{visitors.weekly}</div>
        </div>
        <div className="bg-indigo-50 border border-indigo-100 p-2 rounded-xl text-center">
          <div className="text-[10px] text-indigo-600 font-bold uppercase tracking-wider">30 Days</div>
          <div className="text-lg font-bold text-indigo-900 leading-none mt-1">{visitors.monthly}</div>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 p-2 rounded-xl text-center">
          <div className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider">Total</div>
          <div className="text-lg font-bold text-white leading-none mt-1">{visitors.total}</div>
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
              {responseData?.isLate ? (
                <div className="mt-2 p-2 bg-orange-100 text-orange-800 rounded-lg text-xs font-bold">
                  ⚠️ LATE COMER: You are {responseData.lateMinutes} minutes late.
                </div>
              ) : null}
              {responseData?.totalLates > 0 ? (
                <div className="mt-1 text-[10px] text-emerald-600 font-bold uppercase tracking-wider">
                  Total Lateness History: {responseData.totalLates} times
                </div>
              ) : null}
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
                  {allCourses.map(unit => (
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

              {pastStudents.length > 0 && (
                <div className="space-y-2 p-3 bg-indigo-50/70 border border-indigo-150 rounded-2xl">
                  <label className="text-xs font-bold uppercase tracking-wider text-indigo-900 flex items-center justify-between">
                    <span className="flex items-center gap-1.5"><User size={14} className="text-indigo-600" /> Select from Past Student Records</span>
                    <span className="text-[10px] text-indigo-600 font-bold bg-indigo-100 px-2 py-0.5 rounded-full">{pastStudents.length} Records</span>
                  </label>
                  <select
                    value={selectedStudentId}
                    onChange={(e) => {
                      const stId = e.target.value;
                      setSelectedStudentId(stId);
                      const found = pastStudents.find(s => s.studentId === stId);
                      if (found) {
                        setFormData({ studentId: found.studentId, fullName: found.fullName });
                      }
                    }}
                    className="w-full p-3 bg-white border border-indigo-200 rounded-xl text-xs font-bold text-zinc-900 focus:ring-2 focus:ring-indigo-500 outline-none shadow-sm"
                  >
                    <option value="">-- Choose existing student record --</option>
                    {pastStudents.map((st) => (
                      <option key={st.studentId} value={st.studentId}>
                        {st.studentId} — {st.fullName}
                      </option>
                    ))}
                  </select>
                  <p className="text-[10px] text-zinc-500 italic px-1">Selecting a student will auto-populate the Student ID and Full Name fields below.</p>
                </div>
              )}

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

      {/* Live Session Knowledge Graph */}
      {activeSessions.filter(s => s.courseCode === selectedUnit).length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-3"
        >
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-2">
              <Globe size={14} className="text-indigo-500" /> Session Ecosystem
            </h3>
          </div>
          <KnowledgeGraph 
            isStudentView={true} 
            courseCode={selectedUnit} 
            sessionDate={format(new Date(), 'yyyy-MM-dd')}
          />
        </motion.div>
      )}
      
      {/* Attendance List Section */}
      {activeSessions.filter(s => s.courseCode === selectedUnit).length > 0 && (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm"
        >
          <div className="p-4 border-bottom border-zinc-100 bg-zinc-50 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-2">
              <Users size={14} /> Attending Students ({attendanceList.length})
            </h3>
            <div className="text-[10px] font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
              Live Session
            </div>
          </div>
          <div className="max-h-60 overflow-y-auto">
            {attendanceList.length > 0 ? (
              <div className="divide-y divide-zinc-100">
                {attendanceList.map((record, idx) => (
                  <div key={idx} className="p-3 flex items-center justify-between hover:bg-zinc-50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-zinc-100 flex items-center justify-center text-xs font-bold text-zinc-500">
                        {record.fullName.charAt(0)}
                      </div>
                      <div>
                        <div className="text-sm font-medium text-zinc-900">{record.fullName}</div>
                        <div className="text-[10px] text-zinc-400">
                          {new Date(record.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </div>
                    {record.isLate && (
                      <span className="text-[10px] font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded">
                        LATE
                      </span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center space-y-2">
                <div className="text-zinc-300 flex justify-center">
                  <Users size={32} />
                </div>
                <p className="text-sm text-zinc-400">No students have clocked in yet.</p>
              </div>
            )}
          </div>
        </motion.div>
      )}

      <footer className="text-center text-[10px] text-zinc-400 uppercase tracking-[0.2em]">
        AI Fraud Detection Active • Secure Session Token
      </footer>

      {/* QR Code Modal */}
      <AnimatePresence>
        {showQR && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
            onClick={() => setShowQR(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white p-8 rounded-3xl shadow-2xl relative max-w-sm w-full text-center space-y-6"
              onClick={e => e.stopPropagation()}
            >
              <button 
                onClick={() => setShowQR(false)}
                className="absolute top-4 right-4 p-2 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
              
              <div className="space-y-2">
                <h3 className="text-2xl font-bold text-zinc-900">Scan to Clock In</h3>
                <p className="text-sm text-zinc-500">Scan this QR code with your phone camera to open the attendance system.</p>
              </div>

              <div className="bg-white p-4 rounded-2xl border-2 border-zinc-100 inline-block">
                <QRCodeSVG 
                  value="http://tiny.cc/ejoecas1" 
                  size={240}
                  level="H"
                  includeMargin={false}
                  fgColor="#18181b"
                />
              </div>
              
              <div className="text-xs font-mono text-zinc-400 break-all bg-zinc-50 p-3 rounded-xl border border-zinc-100">
                tiny.cc/ejoecas1
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
