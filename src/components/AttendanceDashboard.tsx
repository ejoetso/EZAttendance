import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  RefreshCw, 
  TrendingUp, 
  GraduationCap, 
  MapPin, 
  Download, 
  BookOpen, 
  Calendar,
  Activity,
  FileSpreadsheet,
  X,
  Search
} from 'lucide-react';
import * as XLSX from 'xlsx';

export const AttendanceDashboard: React.FC<{ adminPassword?: string }> = ({ adminPassword }) => {
  const [stats, setStats] = useState<any>(null);
  const [activeSessions, setActiveSessions] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  
  // Selected session for viewing current class attendance modal
  const [selectedClassSession, setSelectedClassSession] = useState<any | null>(null);
  const [classAttendanceRecords, setClassAttendanceRecords] = useState<any[]>([]);
  const [loadingClassRecords, setLoadingClassRecords] = useState(false);
  const [classSearchTerm, setClassSearchTerm] = useState('');

  const fetchDashboardData = async () => {
    try {
      const pwd = adminPassword || '';
      const [schedulesRes, activeRes] = await Promise.all([
        fetch('/api/admin/schedules', { headers: { 'x-admin-password': pwd } }),
        fetch('/api/active-sessions')
      ]);

      const schedulesData = await schedulesRes.json();
      const activeData = await activeRes.json();

      setSchedules(Array.isArray(schedulesData) ? schedulesData : []);
      const allowedCodes = new Set((Array.isArray(schedulesData) ? schedulesData : []).map((schedule: any) => schedule.courseCode));
      setActiveSessions(Array.isArray(activeData) ? activeData.filter((session: any) => allowedCodes.has(session.courseCode)) : []);

      // Fetch admin records and stats
      const recordsRes = await fetch('/api/admin/records', {
        headers: { 'x-admin-password': pwd }
      });
      if (recordsRes.ok) {
        const recData = await recordsRes.json();
        setRecords(Array.isArray(recData) ? recData : []);
      }

      const statsRes = await fetch('/api/admin/stats', {
        headers: { 'x-admin-password': pwd }
      });
      if (statsRes.ok) {
        const stData = await statsRes.json();
        setStats(stData);
      }

      setLastUpdated(new Date());
    } catch (err) {
      console.error('Error fetching attendance figures:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
    const interval = setInterval(fetchDashboardData, 10000); // refresh every 10 seconds
    return () => clearInterval(interval);
  }, [adminPassword]);

  const openClassAttendanceModal = async (session: any) => {
    setSelectedClassSession(session);
    setLoadingClassRecords(true);
    setClassSearchTerm('');
    try {
      const dateStr = session.sessionDate || new Date().toISOString().split('T')[0];
      const res = await fetch(`/api/attendance-list?courseCode=${session.courseCode}&sessionDate=${dateStr}`);
      if (res.ok) {
        const data = await res.json();
        setClassAttendanceRecords(Array.isArray(data) ? data : []);
      } else {
        // Fallback to filtering records array
        const filtered = records.filter(
          r => r.courseCode === session.courseCode
        );
        setClassAttendanceRecords(filtered);
      }
    } catch (err) {
      console.error(err);
      const filtered = records.filter(r => r.courseCode === session.courseCode);
      setClassAttendanceRecords(filtered);
    } finally {
      setLoadingClassRecords(false);
    }
  };

  const exportToXLS = (dataToExport: any[], filenamePrefix: string) => {
    if (!dataToExport || dataToExport.length === 0) {
      alert('No attendance data available to export.');
      return;
    }

    const formattedData = dataToExport.map((r, idx) => ({
      '#': idx + 1,
      'Student ID': r.studentId || r.id || 'N/A',
      'Full Name': r.fullName || 'N/A',
      'Course Code': r.courseCode || selectedClassSession?.courseCode || 'N/A',
      'Course Name': selectedClassSession?.courseName || 'N/A',
      'Session Date': r.sessionDate || new Date().toISOString().split('T')[0],
      'Clock-In Time': r.timestamp ? new Date(r.timestamp).toLocaleString() : 'N/A',
      'Status': r.isLate ? `LATE (${r.lateMinutes || 0}m)` : 'ON-TIME',
      'Verification': r.isFlagged ? `FLAGGED: ${r.flagReason || 'IP Cluster'}` : 'VERIFIED',
      'IP Address': r.ipAddress || 'N/A'
    }));

    const worksheet = XLSX.utils.json_to_sheet(formattedData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Attendance Records');

    // Generate filename with date
    const dateStr = new Date().toISOString().split('T')[0];
    XLSX.writeFile(workbook, `${filenamePrefix}_${dateStr}.xlsx`);
  };

  const todayStr = new Date().toISOString().split('T')[0];
  const todayRecords = records.filter(r => r.sessionDate === todayStr || (r.timestamp && r.timestamp.startsWith(todayStr)));

  const totalToday = todayRecords.length > 0 ? todayRecords.length : (stats?.total || 0);
  const onTimeToday = todayRecords.filter(r => !r.isLate).length;
  const lateToday = todayRecords.filter(r => r.isLate).length;
  const flaggedToday = todayRecords.filter(r => r.isFlagged).length;

  const filteredClassRecords = classAttendanceRecords.filter(r => 
    (r.fullName && r.fullName.toLowerCase().includes(classSearchTerm.toLowerCase())) ||
    (r.studentId && r.studentId.toLowerCase().includes(classSearchTerm.toLowerCase()))
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-zinc-900 via-zinc-800 to-indigo-950 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-zinc-800 relative overflow-hidden">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="px-3 py-1 bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 rounded-full text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Live Monitor
              </span>
              <span className="text-zinc-400 text-xs font-medium">
                Auto-refreshed: {lastUpdated.toLocaleTimeString()}
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              Current Class Attendance Dashboard
            </h1>
            <p className="text-zinc-400 text-sm max-w-2xl">
              Real-time attendance figures, active session monitors, student clock-in breakdown, and instant class report exports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={fetchDashboardData}
              className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-2xl border border-zinc-700 text-xs font-bold transition-all flex items-center gap-2 shadow-sm"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              onClick={() => exportToXLS(records.length > 0 ? records : todayRecords, 'All_Classes_Attendance')}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl text-xs font-bold transition-all flex items-center gap-2 shadow-lg shadow-indigo-600/30"
            >
              <FileSpreadsheet size={16} />
              Export All to XLS
            </button>
          </div>
        </div>
      </div>

      {/* Key Figures Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white p-6 rounded-3xl border border-zinc-200 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <div className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl">
              <Users size={24} />
            </div>
            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full flex items-center gap-1">
              <TrendingUp size={12} /> Active
            </span>
          </div>
          <div className="mt-4 space-y-1">
            <p className="text-3xl font-black text-zinc-900">{totalToday}</p>
            <p className="text-xs font-semibold text-zinc-500">Total Attendance Today</p>
          </div>
          <div className="mt-3 pt-3 border-t border-zinc-100 text-[11px] text-zinc-400 flex items-center justify-between">
            <span>System Records</span>
            <span className="font-bold text-zinc-700">{records.length} Total</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-zinc-200 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
              <CheckCircle2 size={24} />
            </div>
            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full">
              {totalToday > 0 ? `${Math.round((onTimeToday / Math.max(1, totalToday)) * 100)}%` : '100%'}
            </span>
          </div>
          <div className="mt-4 space-y-1">
            <p className="text-3xl font-black text-zinc-900">{onTimeToday}</p>
            <p className="text-xs font-semibold text-zinc-500">On-Time Clock-Ins</p>
          </div>
          <div className="mt-3 pt-3 border-t border-zinc-100 text-[11px] text-zinc-400 flex items-center justify-between">
            <span>Status</span>
            <span className="font-bold text-emerald-600">Punctual</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-zinc-200 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl">
              <Clock size={24} />
            </div>
            <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full">
              {lateToday} Late
            </span>
          </div>
          <div className="mt-4 space-y-1">
            <p className="text-3xl font-black text-zinc-900">{lateToday}</p>
            <p className="text-xs font-semibold text-zinc-500">Late Arrivals</p>
          </div>
          <div className="mt-3 pt-3 border-t border-zinc-100 text-[11px] text-zinc-400 flex items-center justify-between">
            <span>Threshold</span>
            <span className="font-bold text-amber-600">&gt; Start Time</span>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-zinc-200 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <div className="p-3 bg-sky-50 text-sky-600 rounded-2xl">
              <BookOpen size={24} />
            </div>
            <span className="text-xs font-bold text-sky-600 bg-sky-50 px-2.5 py-1 rounded-full">
              {activeSessions.length} Open
            </span>
          </div>
          <div className="mt-4 space-y-1">
            <p className="text-3xl font-black text-zinc-900">{activeSessions.length}</p>
            <p className="text-xs font-semibold text-zinc-500">Active Classes Now</p>
          </div>
          <div className="mt-3 pt-3 border-t border-zinc-100 text-[11px] text-zinc-400 flex items-center justify-between">
            <span>Scheduled Courses</span>
            <span className="font-bold text-zinc-700">{schedules.length} Total</span>
          </div>
        </div>
      </div>

      {/* Active Classes Grid Section */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-zinc-200 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-100 pb-5">
          <div>
            <h2 className="text-xl font-extrabold text-zinc-900 flex items-center gap-2">
              <Activity className="text-indigo-600" size={20} />
              Current Class Attendance Sessions
            </h2>
            <p className="text-xs text-zinc-500 mt-1">
              Select any class below to inspect real-time attendance or export student records directly to XLS.
            </p>
          </div>

          <div className="text-xs font-bold text-indigo-600 bg-indigo-50 px-3 py-1.5 rounded-full self-start sm:self-auto">
            {activeSessions.length > 0 ? `${activeSessions.length} Classes Active` : 'All Courses Overview'}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {schedules.map((schedule) => {
            const isActive = activeSessions.some(a => a.courseCode === schedule.courseCode);
            const classCount = records.filter(r => r.courseCode === schedule.courseCode).length;

            return (
              <div 
                key={schedule.id || schedule.courseCode}
                className={`p-5 rounded-2xl border transition-all ${
                  isActive 
                    ? 'border-indigo-300 bg-gradient-to-b from-indigo-50/50 to-white shadow-sm ring-2 ring-indigo-500/20' 
                    : 'border-zinc-200 bg-zinc-50/50 hover:bg-white hover:border-zinc-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className={`inline-block px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                      isActive ? 'bg-indigo-600 text-white' : 'bg-zinc-200 text-zinc-700'
                    }`}>
                      {schedule.courseCode}
                    </span>
                    <h3 className="font-bold text-zinc-900 text-base mt-2 line-clamp-1">
                      {schedule.courseName}
                    </h3>
                  </div>

                  {isActive ? (
                    <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                      LIVE
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium text-zinc-400 bg-zinc-100 px-2 py-0.5 rounded-full">
                      {schedule.dayOfWeek}
                    </span>
                  )}
                </div>

                <div className="mt-4 space-y-2 text-xs text-zinc-600">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-zinc-500">
                      <Clock size={14} className="text-zinc-400" /> Time
                    </span>
                    <span className="font-bold text-zinc-800">{schedule.startTime} - {schedule.endTime}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-zinc-500">
                      <MapPin size={14} className="text-zinc-400" /> Campus
                    </span>
                    <span className="font-semibold text-zinc-700">{schedule.campusName}</span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
                    <span className="flex items-center gap-1.5 text-zinc-500 font-medium">
                      <GraduationCap size={14} className="text-zinc-400" /> Attendance Figure
                    </span>
                    <span className="font-black text-indigo-600 text-sm">{classCount} Clocked-In</span>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => openClassAttendanceModal(schedule)}
                    className="w-full py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                  >
                    <Users size={14} /> Display Records
                  </button>
                  <button
                    onClick={() => {
                      const classRecs = records.filter(r => r.courseCode === schedule.courseCode);
                      exportToXLS(classRecs.length > 0 ? classRecs : [{ courseCode: schedule.courseCode }], `${schedule.courseCode}_Attendance`);
                    }}
                    className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <FileSpreadsheet size={14} /> Export XLS
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Breakdown Figures: Course Distribution & Recent Clock-ins */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Course Attendance Breakdown Figures */}
        <div className="bg-white p-6 rounded-3xl border border-zinc-200 shadow-sm space-y-6">
          <h2 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
            <GraduationCap className="text-indigo-600" size={20} />
            Course Attendance Figures Breakdown
          </h2>

          <div className="space-y-4">
            {schedules.map((schedule) => {
              const count = records.filter(r => r.courseCode === schedule.courseCode).length;
              const maxCount = Math.max(1, Math.max(...schedules.map(s => records.filter(r => r.courseCode === s.courseCode).length)));
              const percentage = Math.round((count / maxCount) * 100);

              return (
                <div key={schedule.courseCode} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-zinc-800">
                      {schedule.courseCode} - <span className="font-medium text-zinc-500">{schedule.courseName}</span>
                    </span>
                    <span className="font-black text-indigo-600">{count} Records</span>
                  </div>
                  <div className="w-full bg-zinc-100 rounded-full h-3 overflow-hidden">
                    <div 
                      className="bg-indigo-600 h-full rounded-full transition-all duration-500" 
                      style={{ width: `${Math.max(5, percentage)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Clock-In Feed */}
        <div className="bg-white p-6 rounded-3xl border border-zinc-200 shadow-sm space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
              <Activity className="text-emerald-600" size={20} />
              Live Clock-In Activity Stream
            </h2>
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 bg-zinc-100 px-2.5 py-1 rounded-full">
              Latest {Math.min(6, records.length)} Logs
            </span>
          </div>

          <div className="space-y-3">
            {records.slice(0, 6).map((rec, idx) => (
              <div 
                key={rec.id || idx}
                className="p-3.5 bg-zinc-50 rounded-2xl border border-zinc-150 flex items-center justify-between gap-4 text-xs hover:bg-zinc-100/80 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-zinc-900 text-white font-bold flex items-center justify-center text-xs shadow-sm">
                    {rec.fullName ? rec.fullName[0] : 'S'}
                  </div>
                  <div>
                    <p className="font-bold text-zinc-900">{rec.fullName || 'Student'}</p>
                    <p className="text-[11px] text-zinc-500 font-mono">{rec.studentId} • <span className="font-semibold text-indigo-600">{rec.courseCode}</span></p>
                  </div>
                </div>

                <div className="text-right">
                  <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                    rec.isLate ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                  }`}>
                    {rec.isLate ? `Late (${rec.lateMinutes || 0}m)` : 'On-Time'}
                  </span>
                  <p className="text-[10px] text-zinc-400 mt-0.5">
                    {rec.timestamp ? new Date(rec.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}
                  </p>
                </div>
              </div>
            ))}

            {records.length === 0 && (
              <div className="p-8 text-center text-zinc-400 text-xs font-medium">
                No clock-in activity recorded yet for today.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Class Attendance Display & Export Modal */}
      {selectedClassSession && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-4xl w-full border border-zinc-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="p-6 bg-zinc-900 text-white flex items-center justify-between border-b border-zinc-800">
              <div className="space-y-1">
                <span className="px-2.5 py-0.5 bg-indigo-500 text-white text-[10px] font-black rounded uppercase tracking-wider">
                  {selectedClassSession.courseCode}
                </span>
                <h3 className="text-xl font-extrabold text-white">
                  {selectedClassSession.courseName} - Attendance Record
                </h3>
                <p className="text-xs text-zinc-400">
                  Campus: {selectedClassSession.campusName} | Session Time: {selectedClassSession.startTime} - {selectedClassSession.endTime}
                </p>
              </div>

              <button
                onClick={() => setSelectedClassSession(null)}
                className="p-2 hover:bg-zinc-800 rounded-full text-zinc-400 hover:text-white transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Controls Bar */}
            <div className="p-4 bg-zinc-50 border-b border-zinc-200 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="relative w-full sm:w-72">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Search student or ID..."
                  value={classSearchTerm}
                  onChange={(e) => setClassSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-white border border-zinc-200 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-zinc-900"
                />
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto">
                <span className="text-xs font-bold text-zinc-600">
                  {filteredClassRecords.length} Student(s) Clocked-In
                </span>
                <button
                  onClick={() => exportToXLS(filteredClassRecords, `${selectedClassSession.courseCode}_Attendance_Record`)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm"
                >
                  <FileSpreadsheet size={15} />
                  Export to XLS
                </button>
              </div>
            </div>

            {/* Attendance Table */}
            <div className="flex-1 overflow-y-auto p-6">
              {loadingClassRecords ? (
                <div className="py-12 text-center text-zinc-400 space-y-2">
                  <RefreshCw className="animate-spin mx-auto text-indigo-600" size={28} />
                  <p className="text-xs font-medium">Loading current class attendance records...</p>
                </div>
              ) : filteredClassRecords.length > 0 ? (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 text-zinc-400 font-bold uppercase tracking-wider text-[10px]">
                      <th className="py-3 px-4">#</th>
                      <th className="py-3 px-4">Student ID</th>
                      <th className="py-3 px-4">Student Name</th>
                      <th className="py-3 px-4">Clock-In Time</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">IP Address</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {filteredClassRecords.map((r, i) => (
                      <tr key={i} className="hover:bg-zinc-50 transition-colors">
                        <td className="py-3.5 px-4 font-mono text-zinc-400">{i + 1}</td>
                        <td className="py-3.5 px-4 font-mono font-bold text-zinc-900">{r.studentId}</td>
                        <td className="py-3.5 px-4 font-bold text-zinc-800">{r.fullName}</td>
                        <td className="py-3.5 px-4 text-zinc-600 font-mono">
                          {r.timestamp ? new Date(r.timestamp).toLocaleString() : 'N/A'}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${
                            r.isLate ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {r.isLate ? `Late (${r.lateMinutes || 0}m)` : 'On-Time'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-zinc-500 text-[11px]">{r.ipAddress || '127.0.0.1'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="py-16 text-center text-zinc-400 space-y-3">
                  <GraduationCap className="mx-auto text-zinc-300" size={40} />
                  <p className="text-sm font-semibold text-zinc-600">No attendance records found for this class session yet.</p>
                  <p className="text-xs text-zinc-400">Students can clock-in using the Student screen during class hours.</p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-zinc-50 border-t border-zinc-200 flex justify-end">
              <button
                onClick={() => setSelectedClassSession(null)}
                className="px-5 py-2 bg-zinc-900 text-white rounded-xl text-xs font-bold hover:bg-zinc-800 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
