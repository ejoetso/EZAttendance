import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { 
  BarChart3, 
  Users, 
  AlertTriangle, 
  FileText, 
  Search, 
  Download, 
  Filter, 
  RefreshCw, 
  ExternalLink,
  CheckCircle2,
  Play,
  Square,
  Timer,
  Globe,
  ArrowUpDown,
  Plus,
  QrCode,
  X,
  Eye,
  FileSpreadsheet,
  Pencil,
  Trash2,
  ClipboardPaste
} from 'lucide-react';
import { format } from 'date-fns';
import { QRCodeSVG } from 'qrcode.react';
import { KnowledgeGraph } from './KnowledgeGraph';
import { useAppUrl } from '../lib/appConfig';

export const AdminDashboard: React.FC<{ adminPassword?: string; currentUser?: any }> = ({ adminPassword, currentUser }) => {
  const appUrl = useAppUrl();
  const studentAccessUrl = `${appUrl}/?view=student`;
  const [stats, setStats] = useState<any>(null);
  const [records, setRecords] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [drillDownNode, setDrillDownNode] = useState<{ id: string; name: string; type: string } | null>(null);
  const [editingRecord, setEditingRecord] = useState<any>(null);
  const [dbStatus, setDbStatus] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);
  const [showQR, setShowQR] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>({ key: 'timestamp', direction: 'desc' });
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [isAddingSchedule, setIsAddingSchedule] = useState(false);
  const [showBulkScheduleModal, setShowBulkScheduleModal] = useState(false);
  const [bulkScheduleText, setBulkScheduleText] = useState('');
  const [bulkImporting, setBulkImporting] = useState(false);
  const [bulkImportResult, setBulkImportResult] = useState<any>(null);
  const [editingSchedule, setEditingSchedule] = useState<any>(null);
  const [educators, setEducators] = useState<any[]>([]);
  const [editingEducator, setEditingEducator] = useState<any>(null);
  const [showEducatorModal, setShowEducatorModal] = useState(false);
  const [educatorForm, setEducatorForm] = useState({ username: '', displayName: '', password: '', isActive: true, assignedCourses: [] as string[] });
  const [firestoreHistory, setFirestoreHistory] = useState<any[]>([]);
  const [loadingFirestore, setLoadingFirestore] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [showFirestoreModal, setShowFirestoreModal] = useState(false);
  const [newSchedule, setNewSchedule] = useState({
    courseCode: '',
    courseName: '',
    dayOfWeek: 'Monday',
    startTime: '09:00',
    endTime: '12:00',
    timezone: 'Australia/Perth',
    campusName: 'Perth Campus'
  });

  const checkDbStatus = async () => {
    const headers = { 'x-admin-password': adminPassword || '' };
    try {
      const res = await fetch('/api/admin/db-check', { headers });
      const data = await res.json();
      setDbStatus(data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchFirestoreHistory = async () => {
    setLoadingFirestore(true);
    setShowFirestoreModal(true);
    const headers = { 'x-admin-password': adminPassword || '' };
    try {
      const res = await fetch('/api/admin/firestore-history', { headers });
      const data = await res.json();
      if (data.records) {
        setFirestoreHistory(data.records);
      } else if (data.error) {
        alert(`Firestore Error: ${data.error}\n\n${data.details || ''}`);
      }
    } catch (err) {
      alert('Failed to fetch Firestore history');
    } finally {
      setLoadingFirestore(false);
    }
  };

  const handleMigration = async () => {
    if (!confirm('This will extract all records from Firestore and save them to your local SQLite database. Duplicates will be skipped. Proceed?')) return;
    
    setMigrating(true);
    const headers = { 
      'Content-Type': 'application/json',
      'x-admin-password': adminPassword || '' 
    };
    try {
      const res = await fetch('/api/admin/migrate-from-firestore', { method: 'POST', headers });
      const data = await res.json();
      if (data.success) {
        alert(`Migration successful!\n\n- Migrated: ${data.migratedCount}\n- Skipped (Duplicates): ${data.skippedCount}\n- Total Cloud Records: ${data.totalFound}`);
        fetchData();
        checkDbStatus();
      } else {
        alert(`Migration failed: ${data.error}`);
      }
    } catch (err) {
      alert('Network error during migration');
    } finally {
      setMigrating(false);
    }
  };

  const handleManualSync = async () => {
    setSyncing(true);
    const headers = { 
      'Content-Type': 'application/json',
      'x-admin-password': adminPassword || '' 
    };
    try {
      const res = await fetch('/api/admin/db-sync', { method: 'POST', headers });
      const data = await res.json();
      if (data.success) {
        alert(`Sync successful! ${data.syncedCount} records migrated.`);
        checkDbStatus();
        fetchData();
      } else {
        alert(`Sync failed: ${data.error}`);
      }
    } catch (err) {
      alert('Network error during sync');
    } finally {
      setSyncing(false);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    const headers = { 'x-admin-password': adminPassword || '' };
    try {
      const [statsRes, recordsRes, schedulesRes] = await Promise.all([
        fetch('/api/admin/stats', { headers }),
        fetch('/api/admin/records', { headers }),
        fetch('/api/admin/schedules', { headers })
      ]);
      const statsData = await statsRes.json();
      const recordsData = await recordsRes.json();
      const schedulesData = await schedulesRes.json();
      
      setStats(statsData);
      setRecords(recordsData);
      setSchedules(schedulesData);
      setHasMore(recordsData.length === 500);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const loadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const headers = { 'x-admin-password': adminPassword || '' };
    const lastRecord = records[records.length - 1];
    const lastTimestamp = lastRecord?.timestamp;
    
    try {
      const res = await fetch(`/api/admin/records?lastTimestamp=${encodeURIComponent(lastTimestamp)}`, { headers });
      const newRecords = await res.json();
      if (newRecords.length < 500) {
        setHasMore(false);
      }
      setRecords(prev => [...prev, ...newRecords]);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingMore(false);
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
    // 3D Graph Drill Down Filter
    if (drillDownNode) {
      const type = drillDownNode.type;
      const val = drillDownNode.name.toLowerCase();
      
      if (type === 'student') {
        if (r.fullName.toLowerCase() !== val && r.studentId.toLowerCase() !== drillDownNode.id.toLowerCase()) return false;
      } else if (type === 'course') {
        if (r.courseCode.toLowerCase() !== val) return false;
      } else if (type === 'campus') {
        if (r.campusName.toLowerCase() !== val) return false;
      } else if (type === 'ip') {
        if (r.ipAddress.toLowerCase() !== val) return false;
      } else if (type === 'date') {
        if (r.sessionDate !== drillDownNode.name) return false;
      }
    }

    // Category Filter
    const matchesCategory = 
      filter === 'all' || 
      (filter === 'flagged' && r.isFlagged === 1) || 
      (filter === 'clean' && r.isFlagged === 0) || 
      (filter === 'late' && r.isLate === 1);
    
    // Search Filter
    const searchLower = searchTerm.toLowerCase();
    const matchesSearch = 
      r.fullName.toLowerCase().includes(searchLower) || 
      r.studentId.toLowerCase().includes(searchLower) || 
      r.courseCode.toLowerCase().includes(searchLower);

    // Date Filter
    const matchesDate = !dateFilter || r.sessionDate === dateFilter;

    return matchesCategory && matchesSearch && matchesDate;
  });

  const sortedRecords = React.useMemo(() => {
    let sortableRecords = [...filteredRecords];
    if (sortConfig !== null) {
      sortableRecords.sort((a, b) => {
        let aValue = a[sortConfig.key];
        let bValue = b[sortConfig.key];
        
        if (sortConfig.key === 'fullName') {
          aValue = a.fullName.toLowerCase();
          bValue = b.fullName.toLowerCase();
        }
        
        if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return sortableRecords;
  }, [filteredRecords, sortConfig]);

  const requestSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const updateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await fetch('/api/admin/update-record', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-admin-password': adminPassword || ''
        },
        body: JSON.stringify(editingRecord)
      });
      setEditingRecord(null);
      fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  const deleteRecord = async (id: number) => {
    if (!confirm('Are you sure you want to delete this record?')) return;
    try {
      await fetch(`/api/admin/records/${id}`, {
        method: 'DELETE',
        headers: { 'x-admin-password': adminPassword || '' }
      });
      fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const schedule = editingSchedule || newSchedule;
      const res = await fetch(editingSchedule ? `/api/admin/schedules/${editingSchedule.id}` : '/api/admin/schedules', {
        method: editingSchedule ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-password': adminPassword || ''
        },
        body: JSON.stringify(schedule)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to save course schedule');
      setIsAddingSchedule(false);
      setEditingSchedule(null);
      setNewSchedule({
        courseCode: '',
        courseName: '',
        dayOfWeek: 'Monday',
        startTime: '09:00',
        endTime: '12:00',
        timezone: 'Australia/Perth',
        campusName: 'Perth Campus'
      });
      fetchData();
    } catch (err: any) {
      alert(err.message || 'Unable to save course schedule');
    }
  };

  useEffect(() => {
    fetchData();
    checkDbStatus();
    if (currentUser?.role === 'superuser') fetchEducators();
    const syncTimer = window.setInterval(fetchData, 10000);
    return () => window.clearInterval(syncTimer);
  }, [adminPassword]);

  const fetchEducators = async () => {
    try {
      const res = await fetch('/api/superuser/educators', { headers: { 'x-admin-password': adminPassword || '' } });
      if (res.ok) setEducators(await res.json());
    } catch (error) {
      console.error(error);
    }
  };

  const openEducatorEditor = (educator?: any) => {
    setEditingEducator(educator || null);
    setEducatorForm(educator ? {
      username: educator.username,
      displayName: educator.displayName,
      password: '',
      isActive: Boolean(educator.isActive),
      assignedCourses: educator.assignedCourses || []
    } : { username: '', displayName: '', password: '', isActive: true, assignedCourses: [] });
    setShowEducatorModal(true);
  };

  const saveEducator = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const res = await fetch(editingEducator ? `/api/superuser/educators/${editingEducator.id}` : '/api/superuser/educators', {
        method: editingEducator ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-password': adminPassword || '' },
        body: JSON.stringify(educatorForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to save educator');
      setShowEducatorModal(false);
      fetchEducators();
    } catch (error: any) {
      alert(error.message || 'Unable to save educator');
    }
  };

  const removeEducator = async (educator: any) => {
    if (!confirm(`Remove educator login ${educator.username}? Attendance records will be preserved.`)) return;
    const res = await fetch(`/api/superuser/educators/${educator.id}`, {
      method: 'DELETE', headers: { 'x-admin-password': adminPassword || '' }
    });
    if (res.ok) fetchEducators();
    else alert((await res.json()).error || 'Unable to remove educator');
  };

  const deleteSchedule = async (schedule: any) => {
    if (!confirm(`Remove ${schedule.courseCode} and its schedule? Existing attendance records will be preserved.`)) return;
    try {
      const res = await fetch(`/api/admin/schedules/${schedule.id}`, {
        method: 'DELETE',
        headers: { 'x-admin-password': adminPassword || '' }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to remove course schedule');
      fetchData();
    } catch (err: any) {
      alert(err.message || 'Unable to remove course schedule');
    }
  };

  const parseDelimitedLine = (line: string, delimiter: string) => {
    const values: string[] = [];
    let value = '';
    let quoted = false;
    for (let index = 0; index < line.length; index++) {
      const character = line[index];
      if (character === '"') {
        if (quoted && line[index + 1] === '"') { value += '"'; index++; }
        else quoted = !quoted;
      } else if (character === delimiter && !quoted) {
        values.push(value.trim()); value = '';
      } else value += character;
    }
    values.push(value.trim());
    return values;
  };

  const parseBulkSchedules = (text: string) => {
    const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (!lines.length) return [];
    const delimiter = lines.some(line => line.includes('\t')) ? '\t' : ',';
    const rows = lines.map(line => parseDelimitedLine(line, delimiter));
    const normalizedHeaders = rows[0].map(value => value.toLowerCase().replace(/[^a-z]/g, ''));
    const aliases: Record<string, string> = { coursecode: 'courseCode', code: 'courseCode', coursename: 'courseName', name: 'courseName', dayofweek: 'dayOfWeek', day: 'dayOfWeek', starttime: 'startTime', start: 'startTime', endtime: 'endTime', end: 'endTime', timezone: 'timezone', campusname: 'campusName', campus: 'campusName' };
    const hasHeaders = normalizedHeaders.some(header => aliases[header] === 'courseCode');
    const defaultFields = ['courseCode', 'courseName', 'dayOfWeek', 'startTime', 'endTime', 'timezone', 'campusName'];
    const fields = hasHeaders ? normalizedHeaders.map(header => aliases[header] || header) : defaultFields;
    return rows.slice(hasHeaders ? 1 : 0).map(row => {
      const schedule: Record<string, string> = { timezone: 'Australia/Perth' };
      fields.forEach((field, index) => { if (defaultFields.includes(field) && row[index] !== undefined && row[index] !== '') schedule[field] = row[index]; });
      return schedule;
    });
  };

  const importBulkSchedules = async (event: React.FormEvent) => {
    event.preventDefault();
    const schedulesToImport = parseBulkSchedules(bulkScheduleText);
    if (!schedulesToImport.length) return alert('Paste at least one course schedule row.');
    setBulkImporting(true);
    setBulkImportResult(null);
    try {
      const res = await fetch('/api/admin/schedules/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-password': adminPassword || '' },
        body: JSON.stringify({ schedules: schedulesToImport })
      });
      const data = await res.json();
      setBulkImportResult(data);
      if (!res.ok) return;
      fetchData();
      if (currentUser?.role === 'superuser') fetchEducators();
    } catch (error: any) {
      setBulkImportResult({ error: error.message || 'Bulk import failed' });
    } finally {
      setBulkImporting(false);
    }
  };

  const scheduleDraft = editingSchedule || newSchedule;
  const updateScheduleDraft = (changes: Record<string, string>) => {
    if (editingSchedule) setEditingSchedule({ ...editingSchedule, ...changes });
    else setNewSchedule({ ...newSchedule, ...changes });
  };

  const handleExportXLS = () => {
    if (!sortedRecords || sortedRecords.length === 0) {
      alert('No attendance records available to export.');
      return;
    }

    const dataToExport = sortedRecords.map((r, idx) => ({
      '#': idx + 1,
      'Student ID': r.studentId,
      'Full Name': r.fullName,
      'Course Code': r.courseCode,
      'Session Date': r.sessionDate,
      'Clock-In Time': r.timestamp ? new Date(r.timestamp).toLocaleString() : 'N/A',
      'Timezone': r.timezoneUsed || 'N/A',
      'IP Address': r.ipAddress || 'N/A',
      'Status': r.isLate ? `LATE (${r.lateMinutes || 0}m)` : 'ON-TIME',
      'Verification': r.isFlagged ? `FLAGGED: ${r.flagReason || 'IP Cluster'}` : 'VERIFIED'
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Attendance Records');
    
    const dateStr = new Date().toISOString().split('T')[0];
    XLSX.writeFile(workbook, `Attendance_Records_${dateStr}.xlsx`);
  };

  return (
    <div className="mx-auto max-w-7xl px-5 py-10 space-y-8 min-h-screen sm:px-8">
      <header className="flex justify-between items-end">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900">EzAttendance</h1>
          <p className="text-zinc-500">{currentUser?.displayName} · {currentUser?.role === 'superuser' ? 'Superuser overview' : 'Educator class management'}</p>
        </div>
        <div className="flex gap-3">
          <button 
            onClick={() => setShowQR(true)}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-zinc-200 text-zinc-700 rounded-lg font-medium hover:bg-zinc-50 transition-colors shadow-sm"
          >
            <QrCode size={18} /> Show QR Code
          </button>
          <button 
            onClick={fetchData}
            className="p-2 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 transition-colors"
          >
            <RefreshCw size={20} className={loading ? "animate-spin" : ""} />
          </button>
          <button 
            onClick={handleExportXLS}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-700 text-white rounded-lg font-bold hover:bg-emerald-800 transition-colors shadow-sm text-xs"
          >
            <FileSpreadsheet size={18} /> Export to XLS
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
          icon={<Timer className="text-orange-500" />} 
          label="Late Comers" 
          value={stats?.late || 0} 
          trend="Arrived after start"
        />
        <StatCard 
          icon={<BarChart3 className="text-emerald-500" />} 
          label="Active Courses" 
          value={stats?.byCourse?.length || 0} 
          trend="Across campuses"
        />
      </div>

      {/* Knowledge Graph Section */}
      <KnowledgeGraph 
        adminPassword={adminPassword} 
        onNodeSelect={setDrillDownNode}
        selectedDrilledNode={drillDownNode}
      />

      {/* Database Status */}
      <div className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm space-y-4">
        <div className="flex justify-between items-center">
          <h2 className="font-bold text-zinc-900 flex items-center gap-2">
            <Globe size={18} className="text-blue-500" /> Database Status
          </h2>
          <div className="flex gap-2">
            <button 
              onClick={handleManualSync}
              disabled={syncing}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition-all disabled:opacity-50"
            >
              {syncing ? <RefreshCw size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              Sync to Cloud (Manual)
            </button>
            <button 
              onClick={fetchFirestoreHistory}
              className="flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 rounded-lg text-xs font-bold hover:bg-blue-100 transition-all"
            >
              <Globe size={14} /> Check Cloud History
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4">
          <div className="p-4 bg-zinc-50 rounded-xl border border-zinc-100 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-zinc-400 uppercase">Local SQLite Database</div>
              <div className="text-lg font-bold text-zinc-900">{dbStatus?.counts?.sqliteRecords || 0} Records</div>
            </div>
            <div className="px-2 py-1 bg-emerald-100 text-emerald-600 rounded text-[10px] font-bold">CONNECTED</div>
          </div>
        </div>
      </div>

      {currentUser?.role === 'superuser' && (
        <div className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="font-bold text-zinc-900 flex items-center gap-2"><Users size={18} /> Educator Accounts</h2>
              <p className="text-xs text-zinc-500 mt-1">Create logins, assign courses, and monitor educator access status.</p>
            </div>
            <button onClick={() => openEducatorEditor()} className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700">
              <Plus size={14} /> Add Educator
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {educators.map(educator => (
              <div key={educator.id} className="p-4 bg-zinc-50 rounded-xl border border-zinc-100 flex justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-zinc-900">{educator.displayName}</span>
                    <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold ${educator.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>{educator.isActive ? 'ACTIVE' : 'DISABLED'}</span>
                  </div>
                  <p className="text-xs text-zinc-500">@{educator.username}</p>
                  <p className="text-[10px] text-zinc-400 mt-2">Courses: {educator.assignedCourses.length ? educator.assignedCourses.join(', ') : 'None assigned'}</p>
                  <p className="text-[10px] text-zinc-400">Last login: {educator.lastLoginAt ? new Date(educator.lastLoginAt).toLocaleString() : 'Never'}</p>
                </div>
                <div className="flex items-start gap-1 shrink-0">
                  <button onClick={() => openEducatorEditor(educator)} className="p-2 bg-white border border-zinc-200 rounded-lg text-zinc-500 hover:text-indigo-600"><Pencil size={14} /></button>
                  <button onClick={() => removeEducator(educator)} className="p-2 bg-white border border-zinc-200 rounded-lg text-zinc-500 hover:text-red-600"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
            {!educators.length && <p className="text-sm text-zinc-500">No educator accounts have been created.</p>}
          </div>
        </div>
      )}

      {/* Session Control */}
      <div className="grid grid-cols-1 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-bold text-zinc-900 flex items-center gap-2">
              <Timer size={18} /> Course Schedules
            </h2>
            <div className="flex items-center gap-2">
              <button onClick={() => { setBulkImportResult(null); setShowBulkScheduleModal(true); }} className="flex items-center gap-1 px-3 py-1.5 bg-white border border-zinc-200 text-zinc-700 rounded-lg text-xs font-bold hover:border-indigo-400 transition-all">
                <ClipboardPaste size={14} /> Paste Bulk
              </button>
              <button
                onClick={() => setIsAddingSchedule(true)}
                className="flex items-center gap-1 px-3 py-1.5 bg-zinc-900 text-white rounded-lg text-xs font-bold hover:bg-zinc-800 transition-all"
              >
                <Plus size={14} /> Add Schedule
              </button>
            </div>
          </div>
          <div className="space-y-3">
            {schedules.map(s => (
              <div key={s.id || s.courseCode} className="flex items-center justify-between gap-3 p-3 bg-zinc-50 rounded-xl border border-zinc-100">
                <div>
                  <div className="text-sm font-bold text-zinc-900">{s.courseCode}</div>
                  <div className="text-[10px] text-zinc-500 uppercase">{s.courseName} · {s.dayOfWeek} {s.startTime}–{s.endTime} · {s.campusName}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => setEditingSchedule({ ...s })} className="p-2 rounded-lg bg-white border border-zinc-200 text-zinc-600 hover:text-indigo-600" title="Edit course schedule"><Pencil size={14} /></button>
                  <button onClick={() => deleteSchedule(s)} className="p-2 rounded-lg bg-white border border-zinc-200 text-zinc-600 hover:text-red-600" title="Remove course schedule"><Trash2 size={14} /></button>
                  <button
                    onClick={() => toggleSession(s.courseCode, !s.isManualOpen)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      s.isManualOpen
                      ? 'bg-red-100 text-red-600 hover:bg-red-200'
                      : 'bg-emerald-100 text-emerald-600 hover:bg-emerald-200'
                    }`}
                  >
                    {s.isManualOpen ? <><Square size={14} /> Close</> : <><Play size={14} /> Open</>}
                  </button>
                </div>
              </div>
            ))}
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
              <button 
                onClick={() => setFilter('late')}
                className={`px-3 py-1 rounded-md transition-all ${filter === 'late' ? 'bg-white shadow-sm text-orange-600' : 'text-zinc-500'}`}
              >
                Late
              </button>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={14} />
              <input 
                type="date" 
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="pl-9 pr-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-zinc-900 transition-all"
              />
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
              <input 
                type="text" 
                placeholder="Search student or course..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 pr-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-zinc-900 transition-all w-64"
              />
            </div>
          </div>
        </div>

        {drillDownNode && (
          <div className="bg-indigo-50/80 border-y border-indigo-100 px-6 py-3.5 flex items-center justify-between text-xs transition-all animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
              <span className="flex h-2.5 w-2.5 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-indigo-600"></span>
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-indigo-800 font-bold uppercase tracking-wider text-[10px]">Active 2D Drill-Down:</span>
                <span className="bg-indigo-600 text-white font-bold px-2 py-0.5 rounded text-[10px] uppercase tracking-wide">
                  {drillDownNode.type}
                </span>
                <span className="text-zinc-900 font-extrabold bg-white px-2.5 py-1 rounded-lg border border-indigo-200 shadow-sm text-xs">
                  {drillDownNode.name}
                </span>
              </div>
              <span className="text-zinc-500 font-medium">
                Showing <strong className="text-indigo-600 font-bold">{filteredRecords.length}</strong> matching attendance logs
              </span>
            </div>
            <button 
              onClick={() => {
                setDrillDownNode(null);
              }}
              className="text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 bg-white border border-indigo-200 px-3 py-1.5 rounded-xl transition-all shadow-sm hover:shadow text-xs"
            >
              <X size={12} /> Clear Drill-down
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-zinc-50 text-zinc-500 text-[10px] uppercase tracking-wider font-bold">
                <th className="px-6 py-4 cursor-pointer hover:bg-zinc-100 transition-colors" onClick={() => requestSort('fullName')}>
                  <div className="flex items-center gap-1">Student <ArrowUpDown size={12} /></div>
                </th>
                <th className="px-6 py-4 cursor-pointer hover:bg-zinc-100 transition-colors" onClick={() => requestSort('courseCode')}>
                  <div className="flex items-center gap-1">Course <ArrowUpDown size={12} /></div>
                </th>
                <th className="px-6 py-4 cursor-pointer hover:bg-zinc-100 transition-colors" onClick={() => requestSort('timestamp')}>
                  <div className="flex items-center gap-1">Time (Server) <ArrowUpDown size={12} /></div>
                </th>
                <th className="px-6 py-4 cursor-pointer hover:bg-zinc-100 transition-colors" onClick={() => requestSort('ipAddress')}>
                  <div className="flex items-center gap-1">IP Address <ArrowUpDown size={12} /></div>
                </th>
                <th className="px-6 py-4 cursor-pointer hover:bg-zinc-100 transition-colors" onClick={() => requestSort('isFlagged')}>
                  <div className="flex items-center gap-1">Status <ArrowUpDown size={12} /></div>
                </th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {sortedRecords.map((record) => (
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
                    <div className="space-y-1">
                      {record.isFlagged ? (
                        <div className="flex items-center gap-1.5 text-red-600 text-xs font-medium">
                          <AlertTriangle size={14} />
                          <span>Flagged</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-emerald-600 text-xs font-medium">
                          <CheckCircle2 size={14} />
                          <span>Verified</span>
                        </div>
                      )}
                      {record.isLate ? (
                        <div className="flex items-center gap-1.5 text-orange-600 text-[10px] font-bold uppercase">
                          <Timer size={12} />
                          <span>Late ({record.lateMinutes}m)</span>
                        </div>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <button 
                        onClick={() => setEditingRecord(record)}
                        className="p-2 text-zinc-400 hover:text-zinc-900 transition-colors"
                      >
                        <FileText size={16} />
                      </button>
                      <button 
                        onClick={() => deleteRecord(record.id)}
                        className="p-2 text-zinc-400 hover:text-red-600 transition-colors"
                      >
                        <AlertTriangle size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          
          {hasMore && (
            <div className="p-6 border-t border-zinc-100 flex justify-center bg-zinc-50/30">
              <button 
                onClick={loadMore}
                disabled={loadingMore}
                className="flex items-center gap-2 px-6 py-2 bg-white border border-zinc-200 text-zinc-600 rounded-full text-sm font-bold hover:bg-zinc-50 hover:text-zinc-900 transition-all shadow-sm disabled:opacity-50"
              >
                {loadingMore ? (
                  <><RefreshCw size={16} className="animate-spin" /> Loading...</>
                ) : (
                  <>Load More Records</>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
      {showEducatorModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-zinc-200">
            <div className="p-6 border-b border-zinc-100 bg-zinc-50 flex justify-between items-center">
              <h3 className="text-lg font-bold text-zinc-900">{editingEducator ? 'Edit Educator' : 'Create Educator Login'}</h3>
              <button onClick={() => setShowEducatorModal(false)}><X size={20} /></button>
            </div>
            <form onSubmit={saveEducator} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1"><label className="text-xs font-bold text-zinc-500">USERNAME</label><input required value={educatorForm.username} onChange={e => setEducatorForm({...educatorForm, username: e.target.value})} className="w-full p-2 border rounded-lg" /></div>
                <div className="space-y-1"><label className="text-xs font-bold text-zinc-500">DISPLAY NAME</label><input required value={educatorForm.displayName} onChange={e => setEducatorForm({...educatorForm, displayName: e.target.value})} className="w-full p-2 border rounded-lg" /></div>
              </div>
              <div className="space-y-1"><label className="text-xs font-bold text-zinc-500">{editingEducator ? 'NEW PASSWORD (LEAVE BLANK TO KEEP)' : 'PASSWORD'}</label><input required={!editingEducator} minLength={8} type="password" value={educatorForm.password} onChange={e => setEducatorForm({...educatorForm, password: e.target.value})} className="w-full p-2 border rounded-lg" /></div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-500">ASSIGNED COURSES</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-3 bg-zinc-50 rounded-xl border">
                  {schedules.map(schedule => {
                    const checked = educatorForm.assignedCourses.includes(schedule.courseCode);
                    return <label key={schedule.courseCode} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={checked} onChange={() => setEducatorForm({...educatorForm, assignedCourses: checked ? educatorForm.assignedCourses.filter(code => code !== schedule.courseCode) : [...educatorForm.assignedCourses, schedule.courseCode]})} /> {schedule.courseCode}</label>;
                  })}
                </div>
              </div>
              {editingEducator && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={educatorForm.isActive} onChange={e => setEducatorForm({...educatorForm, isActive: e.target.checked})} /> Account active</label>}
              <div className="flex gap-3 pt-2"><button type="button" onClick={() => setShowEducatorModal(false)} className="flex-1 py-2 bg-zinc-100 rounded-lg font-bold">Cancel</button><button type="submit" className="flex-1 py-2 bg-indigo-600 text-white rounded-lg font-bold">Save Educator</button></div>
            </form>
          </div>
        </div>
      )}

      {showBulkScheduleModal && (
        <div className="fixed inset-0 bg-black/55 backdrop-blur-sm z-[115] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden border border-zinc-200">
            <div className="p-6 border-b border-zinc-100 bg-zinc-50 flex justify-between items-start gap-4">
              <div><h3 className="text-lg font-bold text-zinc-900 flex items-center gap-2"><ClipboardPaste size={19} /> Paste Bulk Course Schedules</h3><p className="mt-1 text-xs text-zinc-500">Copy rows directly from Excel or Google Sheets, or paste CSV data.</p></div>
              <button onClick={() => setShowBulkScheduleModal(false)} className="p-2 rounded-lg hover:bg-zinc-200"><X size={20} /></button>
            </div>
            <form onSubmit={importBulkSchedules} className="p-6 space-y-5">
              <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-xs text-indigo-900">
                <p className="font-bold">Column order</p>
                <p className="mt-1 font-mono break-words">courseCode, courseName, dayOfWeek, startTime, endTime, timezone, campusName</p>
                <p className="mt-2 text-indigo-700">Include the header row, or paste values in this exact order. Times use 24-hour HH:mm format. Timezone defaults to Australia/Perth when blank.</p>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between items-center"><label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Spreadsheet or CSV rows</label><button type="button" onClick={() => setBulkScheduleText('courseCode\tcourseName\tdayOfWeek\tstartTime\tendTime\ttimezone\tcampusName\nCS101\tIntroduction to Computing\tMonday\t09:00\t11:00\tAustralia/Perth\tMain Campus')} className="text-xs font-bold text-indigo-600 hover:text-indigo-800">Insert example</button></div>
                <textarea required rows={10} value={bulkScheduleText} onChange={event => { setBulkScheduleText(event.target.value); setBulkImportResult(null); }} placeholder={'CS101\tIntroduction to Computing\tMonday\t09:00\t11:00\tAustralia/Perth\tMain Campus'} className="w-full resize-y rounded-xl border border-zinc-200 bg-zinc-50 p-4 font-mono text-xs leading-6 outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500" />
              </div>
              {bulkImportResult && (
                <div className={`rounded-xl border p-4 text-sm ${bulkImportResult.success ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>
                  {bulkImportResult.success ? <p className="font-bold">Imported {bulkImportResult.imported} schedule(s). {bulkImportResult.skipped || 0} duplicate(s) skipped. {bulkImportResult.rejected || 0} row(s) rejected.</p> : <p className="font-bold">{bulkImportResult.error}</p>}
                  {bulkImportResult.errors?.length > 0 && <ul className="mt-2 max-h-28 overflow-y-auto space-y-1 text-xs">{bulkImportResult.errors.map((error: any) => <li key={`${error.row}-${error.error}`}>Row {error.row}: {error.error}</li>)}</ul>}
                </div>
              )}
              <div className="flex gap-3"><button type="button" onClick={() => setShowBulkScheduleModal(false)} className="flex-1 py-3 bg-zinc-100 text-zinc-700 rounded-xl font-bold">Close</button><button disabled={bulkImporting || !bulkScheduleText.trim()} type="submit" className="flex-1 py-3 bg-indigo-600 text-white rounded-xl font-bold disabled:opacity-50">{bulkImporting ? 'Importing…' : 'Validate & import'}</button></div>
            </form>
          </div>
        </div>
      )}

      {/* Add Schedule Modal */}
      {(isAddingSchedule || editingSchedule) && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-zinc-200">
            <div className="p-6 border-b border-zinc-100 bg-zinc-50">
              <h3 className="text-lg font-bold text-zinc-900">{editingSchedule ? 'Edit Course Schedule' : 'Add New Course Schedule'}</h3>
            </div>
            <form onSubmit={handleSaveSchedule} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Course Code</label>
                  <input required type="text" value={scheduleDraft.courseCode} onChange={e => updateScheduleDraft({courseCode: e.target.value})} className="w-full p-2 border border-zinc-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-zinc-900" placeholder="e.g. CS101" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Course Name</label>
                  <input required type="text" value={scheduleDraft.courseName} onChange={e => updateScheduleDraft({courseName: e.target.value})} className="w-full p-2 border border-zinc-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-zinc-900" placeholder="e.g. Intro to CS" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Day of Week</label>
                  <select value={scheduleDraft.dayOfWeek} onChange={e => updateScheduleDraft({dayOfWeek: e.target.value})} className="w-full p-2 border border-zinc-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-zinc-900">
                    {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Campus</label>
                  <input required type="text" value={scheduleDraft.campusName} onChange={e => updateScheduleDraft({campusName: e.target.value})} className="w-full p-2 border border-zinc-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-zinc-900" placeholder="e.g. Main Campus" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Start Time</label>
                  <input required type="time" value={scheduleDraft.startTime} onChange={e => updateScheduleDraft({startTime: e.target.value})} className="w-full p-2 border border-zinc-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-zinc-900" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">End Time</label>
                  <input required type="time" value={scheduleDraft.endTime} onChange={e => updateScheduleDraft({endTime: e.target.value})} className="w-full p-2 border border-zinc-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-zinc-900" />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Timezone</label>
                <select value={scheduleDraft.timezone} onChange={e => updateScheduleDraft({timezone: e.target.value})} className="w-full p-2 border border-zinc-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-zinc-900">
                  <option value="Australia/Perth">Australia/Perth (GMT+8)</option>
                  <option value="Australia/Adelaide">Australia/Adelaide (GMT+10:30)</option>
                  <option value="Australia/Sydney">Australia/Sydney (GMT+10/11)</option>
                  <option value="Asia/Singapore">Asia/Singapore (GMT+8)</option>
                </select>
              </div>
              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => { setIsAddingSchedule(false); setEditingSchedule(null); }} className="flex-1 py-2 bg-zinc-100 text-zinc-600 rounded-lg font-bold hover:bg-zinc-200 transition-all">Cancel</button>
                <button type="submit" className="flex-1 py-2 bg-zinc-900 text-white rounded-lg font-bold hover:bg-zinc-800 transition-all">{editingSchedule ? 'Save Changes' : 'Add Schedule'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingRecord && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-zinc-200">
            <div className="p-6 border-b border-zinc-100 bg-zinc-50">
              <h3 className="text-lg font-bold text-zinc-900">Edit Attendance Record</h3>
              <p className="text-xs text-zinc-500">Student: {editingRecord.fullName} ({editingRecord.studentId})</p>
            </div>
            <form onSubmit={updateRecord} className="p-6 space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Status</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 text-sm">
                    <input 
                      type="checkbox" 
                      checked={editingRecord.isFlagged === 1} 
                      onChange={e => setEditingRecord({...editingRecord, isFlagged: e.target.checked ? 1 : 0})}
                    />
                    Flagged
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input 
                      type="checkbox" 
                      checked={editingRecord.isLate === 1} 
                      onChange={e => setEditingRecord({...editingRecord, isLate: e.target.checked ? 1 : 0})}
                    />
                    Late
                  </label>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Flag Reason</label>
                <textarea 
                  value={editingRecord.flagReason || ''} 
                  onChange={e => setEditingRecord({...editingRecord, flagReason: e.target.value})}
                  className="w-full p-3 border border-zinc-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-zinc-900 h-24"
                  placeholder="Reason for flagging..."
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button 
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="flex-1 py-2 bg-zinc-100 text-zinc-600 rounded-lg font-bold hover:bg-zinc-200 transition-all"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  className="flex-1 py-2 bg-zinc-900 text-white rounded-lg font-bold hover:bg-zinc-800 transition-all"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR Code Modal for Admin */}
      {showQR && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4" onClick={() => setShowQR(false)}>
          <div 
            className="bg-white p-12 rounded-3xl shadow-2xl relative max-w-lg w-full text-center space-y-8"
            onClick={e => e.stopPropagation()}
          >
            <button 
              onClick={() => setShowQR(false)}
              className="absolute top-6 right-6 p-2 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded-full transition-colors"
            >
              <X size={24} />
            </button>
            
            <div className="space-y-3">
              <h3 className="text-3xl font-bold text-zinc-900">Student Clock-In</h3>
              <p className="text-zinc-500 text-lg">Project this QR code for students to scan and clock in.</p>
            </div>

            <div className="bg-white p-6 rounded-3xl border-2 border-zinc-100 inline-block shadow-sm">
              <QRCodeSVG 
                value={studentAccessUrl}
                size={320}
                level="H"
                includeMargin={false}
                fgColor="#18181b"
              />
            </div>
            
            <div className="text-sm font-mono text-zinc-500 break-all bg-zinc-50 p-4 rounded-xl border border-zinc-100">
              {studentAccessUrl}
            </div>
          </div>
        </div>
      )}

      {/* Firestore History Modal */}
      {showFirestoreModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-8 max-w-4xl w-full max-h-[85vh] flex flex-col space-y-6 relative animate-in fade-in zoom-in duration-300">
            <button 
              onClick={() => setShowFirestoreModal(false)}
              className="absolute top-6 right-6 p-2 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded-full transition-colors"
            >
              <X size={24} />
            </button>
            
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <h3 className="text-2xl font-bold text-zinc-900 flex items-center gap-2">
                  <Globe className="text-blue-500" /> Cloud History (Firestore)
                </h3>
                <p className="text-zinc-500">Showing last 100 records stored in the cloud</p>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={handleMigration}
                  disabled={migrating || loadingFirestore}
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition-all disabled:opacity-50"
                >
                  {migrating ? <RefreshCw size={14} className="animate-spin" /> : <Download size={14} />}
                  Extract All to Local SQLite
                </button>
                <button 
                  onClick={fetchFirestoreHistory}
                  disabled={loadingFirestore}
                  className="p-3 bg-zinc-100 rounded-xl hover:bg-zinc-200 transition-colors"
                >
                  <RefreshCw size={20} className={loadingFirestore ? "animate-spin" : ""} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto border border-zinc-100 rounded-2xl">
              {loadingFirestore ? (
                <div className="flex flex-col items-center justify-center h-64 space-y-4">
                  <RefreshCw className="animate-spin text-zinc-400" size={40} />
                  <p className="text-zinc-500 font-medium">Fetching from Cloud...</p>
                </div>
              ) : firestoreHistory.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 space-y-2">
                  <FileText className="text-zinc-300" size={64} />
                  <p className="text-zinc-500 font-medium">No records found in Firestore</p>
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-zinc-50 border-b border-zinc-100">
                    <tr>
                      <th className="px-6 py-4 text-xs font-bold text-zinc-400 uppercase tracking-wider">Student</th>
                      <th className="px-6 py-4 text-xs font-bold text-zinc-400 uppercase tracking-wider">Course</th>
                      <th className="px-6 py-4 text-xs font-bold text-zinc-400 uppercase tracking-wider">Time</th>
                      <th className="px-6 py-4 text-xs font-bold text-zinc-400 uppercase tracking-wider">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {firestoreHistory.map((r, idx) => (
                      <tr key={r.id || idx} className="hover:bg-zinc-50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="font-bold text-zinc-900">{r.fullName}</div>
                          <div className="text-xs text-zinc-500">{r.studentId}</div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm text-zinc-700">{r.courseCode}</div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm text-zinc-700">
                            {r.timestamp ? format(new Date(r.timestamp), 'MMM dd, HH:mm') : 'N/A'}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          {r.isFlagged ? (
                            <span className="px-2 py-1 bg-red-100 text-red-600 rounded-full text-[10px] font-bold">FLAGGED</span>
                          ) : (
                            <span className="px-2 py-1 bg-emerald-100 text-emerald-600 rounded-full text-[10px] font-bold">CLEAN</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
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
