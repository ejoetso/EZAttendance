import React, { useState, useEffect } from 'react';
import { 
  BarChart3, 
  Users, 
  AlertTriangle, 
  FileText, 
  Map, 
  Search, 
  Download, 
  Filter, 
  RefreshCw, 
  ExternalLink,
  CheckCircle2,
  Play,
  Square,
  Timer,
  MessageSquare,
  Send,
  Sparkles
} from 'lucide-react';
import { format } from 'date-fns';
import { processAdminPrompt } from '../services/aiService';

export const AdminDashboard: React.FC<{ adminPassword?: string }> = ({ adminPassword }) => {
  const [stats, setStats] = useState<any>(null);
  const [records, setRecords] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  
  // AI Chat State
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResponse, setAiResponse] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const handleAiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    
    setIsAiLoading(true);
    setAiResponse('Thinking...');
    try {
      const result = await processAdminPrompt(aiPrompt, adminPassword || '');
      setAiResponse(result || 'No response from AI.');
      fetchData(); // Refresh data after AI action
    } catch (err) {
      setAiResponse('Error processing AI request.');
    } finally {
      setIsAiLoading(false);
      setAiPrompt('');
    }
  };

  const fetchData = async () => {
    setLoading(true);
    const headers = { 'x-admin-password': adminPassword || '' };
    try {
      const [statsRes, recordsRes, schedulesRes] = await Promise.all([
        fetch('/api/admin/stats', { headers }),
        fetch('/api/admin/records', { headers }),
        fetch('/api/schedules')
      ]);
      setStats(await statsRes.json());
      setRecords(await recordsRes.json());
      setSchedules(await schedulesRes.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const toggleSession = async (courseCode: string, isOpen: boolean) => {
    try {
      await fetch('/api/admin/toggle-session', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-admin-password': adminPassword || ''
        },
        body: JSON.stringify({ courseCode, isOpen, durationMinutes: 120 })
      });
      fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  const filteredRecords = records.filter(r => {
    if (filter === 'flagged') return r.isFlagged === 1;
    if (filter === 'clean') return r.isFlagged === 0;
    return true;
  });

  return (
    <div className="p-8 space-y-8 bg-zinc-50 min-h-screen">
      <header className="flex justify-between items-end">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900">Ejoe Admin Command Center</h1>
          <p className="text-zinc-500">Multi-Campus Attendance Monitoring</p>
        </div>
        <div className="flex gap-3">
          <button 
            onClick={fetchData}
            className="p-2 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 transition-colors"
          >
            <RefreshCw size={20} className={loading ? "animate-spin" : ""} />
          </button>
          <button className="flex items-center gap-2 px-4 py-2 bg-zinc-900 text-white rounded-lg font-medium hover:bg-zinc-800 transition-colors">
            <Download size={18} /> Export Data
          </button>
        </div>
      </header>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <StatCard 
          icon={<Users className="text-blue-500" />} 
          label="Total Attendance" 
          value={stats?.total || 0} 
          trend="+12% from last week"
        />
        <StatCard 
          icon={<AlertTriangle className="text-red-500" />} 
          label="Flagged Records" 
          value={stats?.flagged || 0} 
          trend="High risk detection"
          isAlert
        />
        <StatCard 
          icon={<BarChart3 className="text-emerald-500" />} 
          label="Active Courses" 
          value={stats?.byCourse?.length || 0} 
          trend="Across 2 campuses"
        />
        <StatCard 
          icon={<Map className="text-purple-500" />} 
          label="Campus Nodes" 
          value="2" 
          trend="Adelaide & Perth"
        />
      </div>

      {/* Session Control & AI Chat */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm space-y-4">
          <h2 className="font-bold text-zinc-900 flex items-center gap-2">
            <Timer size={18} /> Manual Session Control
          </h2>
          <div className="space-y-3">
            {schedules.map(s => (
              <div key={s.courseCode} className="flex items-center justify-between p-3 bg-zinc-50 rounded-xl border border-zinc-100">
                <div>
                  <div className="text-sm font-bold text-zinc-900">{s.courseCode}</div>
                  <div className="text-[10px] text-zinc-500 uppercase">{s.campusName}</div>
                </div>
                <button
                  onClick={() => toggleSession(s.courseCode, !s.isManualOpen)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    s.isManualOpen 
                    ? 'bg-red-100 text-red-600 hover:bg-red-200' 
                    : 'bg-emerald-100 text-emerald-600 hover:bg-emerald-200'
                  }`}
                >
                  {s.isManualOpen ? <><Square size={14} /> Close Session</> : <><Play size={14} /> Open Session</>}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm space-y-4">
          <h2 className="font-bold text-zinc-900 flex items-center gap-2">
            <Sparkles size={18} className="text-purple-500" /> AI Attendance Assistant
          </h2>
          <div className="space-y-4">
            <div className="bg-zinc-50 p-4 rounded-xl min-h-[100px] text-sm text-zinc-600 border border-zinc-100">
              {aiResponse || "Ask me to insert records, e.g., 'Add attendance for John Doe S99999 for DIT100 on 2025-03-20'"}
            </div>
            <form onSubmit={handleAiSubmit} className="flex gap-2">
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Type your command..."
                className="flex-1 px-4 py-2 bg-white border border-zinc-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-purple-500 transition-all"
              />
              <button
                disabled={isAiLoading}
                className="p-2 bg-purple-600 text-white rounded-xl hover:bg-purple-700 transition-colors disabled:opacity-50"
              >
                {isAiLoading ? <RefreshCw className="animate-spin" size={20} /> : <Send size={20} />}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-6 border-bottom border-zinc-100 flex justify-between items-center bg-white">
          <div className="flex items-center gap-4">
            <h2 className="font-bold text-zinc-900 flex items-center gap-2">
              <FileText size={18} /> Attendance Logs
            </h2>
            <div className="flex bg-zinc-100 p-1 rounded-lg text-xs font-medium">
              <button 
                onClick={() => setFilter('all')}
                className={`px-3 py-1 rounded-md transition-all ${filter === 'all' ? 'bg-white shadow-sm text-zinc-900' : 'text-zinc-500'}`}
              >
                All
              </button>
              <button 
                onClick={() => setFilter('flagged')}
                className={`px-3 py-1 rounded-md transition-all ${filter === 'flagged' ? 'bg-white shadow-sm text-red-600' : 'text-zinc-500'}`}
              >
                Flagged
              </button>
              <button 
                onClick={() => setFilter('clean')}
                className={`px-3 py-1 rounded-md transition-all ${filter === 'clean' ? 'bg-white shadow-sm text-emerald-600' : 'text-zinc-500'}`}
              >
                Clean
              </button>
            </div>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
            <input 
              type="text" 
              placeholder="Search student or course..." 
              className="pl-10 pr-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-zinc-900 transition-all w-64"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-zinc-50 text-zinc-500 text-[10px] uppercase tracking-wider font-bold">
                <th className="px-6 py-4">Student</th>
                <th className="px-6 py-4">Course</th>
                <th className="px-6 py-4">Time (Server)</th>
                <th className="px-6 py-4">IP Address</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredRecords.map((record) => (
                <tr key={record.id} className="hover:bg-zinc-50/50 transition-colors group">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-zinc-200 flex items-center justify-center text-xs font-bold text-zinc-600">
                        {record.fullName.charAt(0)}
                      </div>
                      <div>
                        <div className="font-medium text-zinc-900 text-sm">{record.fullName}</div>
                        <div className="text-xs text-zinc-400">{record.studentId}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="px-2 py-1 bg-zinc-100 rounded text-[10px] font-bold text-zinc-600">
                      {record.courseCode}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-sm text-zinc-600">{format(new Date(record.timestamp), 'MMM d, HH:mm')}</div>
                    <div className="text-[10px] text-zinc-400">{record.timezoneUsed}</div>
                  </td>
                  <td className="px-6 py-4">
                    <code className="text-[10px] text-zinc-500">{record.ipAddress}</code>
                  </td>
                  <td className="px-6 py-4">
                    {record.isFlagged ? (
                      <div className="flex items-center gap-1.5 text-red-600 text-xs font-medium">
                        <AlertTriangle size={14} />
                        <span>Flagged</span>
                        <div className="hidden group-hover:block absolute bg-zinc-900 text-white p-2 rounded shadow-xl z-10 w-48 -mt-16">
                          {record.flagReason}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-emerald-600 text-xs font-medium">
                        <CheckCircle2 size={14} />
                        <span>Verified</span>
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button className="p-2 text-zinc-400 hover:text-zinc-900 transition-colors">
                      <ExternalLink size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const StatCard = ({ icon, label, value, trend, isAlert }: any) => (
  <div className={`bg-white p-6 rounded-2xl border ${isAlert ? 'border-red-100 shadow-red-50/50' : 'border-zinc-200'} shadow-sm space-y-4`}>
    <div className="flex justify-between items-start">
      <div className="p-2 bg-zinc-50 rounded-lg">{icon}</div>
      <div className={`text-[10px] font-bold uppercase tracking-wider ${isAlert ? 'text-red-500' : 'text-zinc-400'}`}>
        {trend}
      </div>
    </div>
    <div>
      <div className="text-2xl font-bold text-zinc-900 tracking-tight">{value}</div>
      <div className="text-xs text-zinc-500">{label}</div>
    </div>
  </div>
);
