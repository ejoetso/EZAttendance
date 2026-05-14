import React, { useRef, useMemo, useState, useEffect } from 'react';
import ForceGraph2D from 'react-force-graph-2d';
import { Layers, Search, RefreshCw, X, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';

interface Node {
  id: string;
  name: string;
  type: 'student' | 'course' | 'campus' | 'ip';
  val: number;
  color?: string;
}

interface Link {
  source: string;
  target: string;
  type: string;
}

interface GraphData {
  nodes: Node[];
  links: Link[];
}

export const KnowledgeGraph: React.FC<{ 
  adminPassword?: string;
  courseCode?: string;
  sessionDate?: string;
  isStudentView?: boolean;
}> = ({ adminPassword, courseCode, sessionDate, isStudentView }) => {
  const fgRef = useRef<any>();
  const [data, setData] = useState<GraphData>({ nodes: [], links: [] });
  const [loading, setLoading] = useState(true);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [hoverNode, setHoverNode] = useState<Node | null>(null);
  const [filterType, setFilterType] = useState<string | null>(null);

  const neighbors = useMemo(() => {
    const neighborMap: Record<string, Set<string>> = {};
    data.links.forEach(link => {
      const sourceId = typeof link.source === 'object' ? (link.source as any).id : link.source;
      const targetId = typeof link.target === 'object' ? (link.target as any).id : link.target;
      if (!neighborMap[sourceId]) neighborMap[sourceId] = new Set();
      if (!neighborMap[targetId]) neighborMap[targetId] = new Set();
      neighborMap[sourceId].add(targetId);
      neighborMap[targetId].add(sourceId);
    });
    return neighborMap;
  }, [data.links]);

  const fetchData = async (isAutoRefresh = false) => {
    if (!isAutoRefresh) setLoading(true);
    try {
      let url = '/api/admin/graph-data';
      const headers: any = { 'x-admin-password': adminPassword || '' };

      if (isStudentView && courseCode && sessionDate) {
        url = `/api/session-graph?courseCode=${courseCode}&sessionDate=${sessionDate}`;
        delete headers['x-admin-password']; // Public-ish endpoint
      }

      const res = await fetch(url, { headers });
      const graphData = await res.json();
      setData(graphData);
    } catch (err) {
      console.error("Failed to fetch graph data:", err);
    } finally {
      if (!isAutoRefresh) setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    
    // Auto-refresh interval
    const intervalTime = isStudentView ? 5000 : 15000;
    const interval = setInterval(() => fetchData(true), intervalTime);
    
    return () => clearInterval(interval);
  }, [courseCode, sessionDate, adminPassword, isStudentView]);

  const [dagMode, setDagMode] = useState<string | null>(null);

  useEffect(() => {
    if (fgRef.current) {
      // Professional layout tuning
      fgRef.current.d3Force('charge').strength(-200);
      fgRef.current.d3Force('link').distance(70);
      fgRef.current.d3Force('center').strength(0.05);
      fgRef.current.d3Force('collision', (node: any) => 30); // Prevent overlapping
    }
  }, [data, dagMode]);

  const getNodeColor = (type: string, isHighlighted = true) => {
    if (!isHighlighted) return '#f1f5f9'; // Faded out
    switch (type) {
      case 'student': return '#4F46E5'; // indigo
      case 'course': return '#0EA5E9';  // sky
      case 'campus': return '#10B981';  // emerald
      case 'ip': return '#F43F5E';      // rose
      case 'date': return '#8B5CF6';    // violet
      default: return '#94a3b8';
    }
  };

  const [searchTerm, setSearchTerm] = useState('');

  const processedData = useMemo(() => {
    let nodes = data.nodes;
    let links = data.links;

    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      nodes = nodes.filter(n => n.name.toLowerCase().includes(lowerSearch));
      const nodeIds = new Set(nodes.map(n => n.id));
      links = links.filter(l => {
        const s = typeof l.source === 'object' ? (l.source as any).id : l.source;
        const t = typeof l.target === 'object' ? (l.target as any).id : l.target;
        return nodeIds.has(s) && nodeIds.has(t);
      });
    }

    if (filterType) {
      const typeFiltered = nodes.filter(n => n.type === filterType || 
        data.links.some(l => (l.source === n.id && data.nodes.find(node => node.id === l.target)?.type === filterType) ||
                            (l.target === n.id && data.nodes.find(node => node.id === l.source)?.type === filterType)));
      
      const nodeIds = new Set(typeFiltered.map(n => n.id));
      links = data.links.filter(l => 
        nodeIds.has(typeof l.source === 'object' ? (l.source as any).id : l.source) &&
        nodeIds.has(typeof l.target === 'object' ? (l.target as any).id : l.target)
      );
      nodes = typeFiltered;
    }
    
    return { nodes, links };
  }, [data, filterType, searchTerm]);

  if (loading) {
    return (
      <div className={`${isStudentView ? 'h-[300px]' : 'h-[600px]'} w-full bg-white rounded-2xl border border-zinc-200 flex flex-col items-center justify-center space-y-4 shadow-sm`}>
        <RefreshCw className="animate-spin text-zinc-400" size={isStudentView ? 24 : 32} />
        <p className="text-zinc-500 text-xs font-medium">Analyzing activity patterns...</p>
      </div>
    );
  }

  return (
    <div className={`relative ${isStudentView ? 'h-[400px]' : 'h-[700px]'} w-full bg-white rounded-3xl border border-zinc-200 overflow-hidden shadow-xl group`}>
      {/* Header Info */}
      <div className={`absolute ${isStudentView ? 'top-4 left-4' : 'top-6 left-6'} z-10 space-y-1`}>
        <h3 className={`${isStudentView ? 'text-sm' : 'text-xl'} font-bold text-zinc-900 flex items-center gap-2`}>
          <Layers size={isStudentView ? 14 : 20} className="text-indigo-500" /> 
          {isStudentView ? 'Live Session Graph' : 'Student Activity Knowledge Graph'}
        </h3>
        {!isStudentView && !isStudentView && (
          <div className="relative mt-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={14} />
            <input 
              type="text"
              placeholder="Search nodes..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-1.5 bg-zinc-50 border border-zinc-100 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 w-48 transition-all"
            />
          </div>
        )}
        {!isStudentView && <p className="text-[10px] text-zinc-500 font-medium">Relational visualization of attendance and connections</p>}
      </div>

      {/* Legend & Controls */}
      <div className={`absolute ${isStudentView ? 'top-4 right-4' : 'top-6 right-6'} z-10 flex flex-col items-end gap-3`}>
        {!isStudentView && (
          <div className="bg-white/90 backdrop-blur-md p-3 rounded-2xl border border-zinc-100 shadow-lg flex gap-4 text-[10px] font-bold tracking-tight">
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-500" /> STUDENTS</div>
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> COURSES</div>
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> CAMPUSES</div>
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-purple-500" /> SESSIONS</div>
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-red-500" /> IP FLAGS</div>
          </div>
        )}
        
        <div className="flex gap-2">
          {!isStudentView && (
            <button 
              onClick={() => setDagMode(dagMode ? null : 'td')}
              className={`p-1.5 backdrop-blur-md border rounded-xl shadow-lg transition-all flex items-center gap-2 text-[10px] font-bold ${dagMode ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-white/90 border-zinc-100 text-zinc-600 hover:bg-zinc-50'}`}
              title="Toggle Hierarchical View"
            >
              <Layers size={14} /> {dagMode ? 'HIERARCHY ON' : 'HIERARCHY OFF'}
            </button>
          )}
          <button 
            onClick={() => fgRef.current?.zoomToFit(400)}
            className="p-1.5 bg-white/90 backdrop-blur-md border border-zinc-100 rounded-xl shadow-lg hover:bg-zinc-50 transition-colors text-zinc-600"
            title="Auto-Fit"
          >
            <Maximize2 size={isStudentView ? 14 : 18} />
          </button>
          <button 
            onClick={fetchData}
            className="p-1.5 bg-white/90 backdrop-blur-md border border-zinc-100 rounded-xl shadow-lg hover:bg-zinc-50 transition-colors text-zinc-600"
            title="Refresh"
          >
            <RefreshCw size={isStudentView ? 14 : 18} />
          </button>
        </div>
      </div>

      <ForceGraph2D
        ref={fgRef}
        graphData={processedData}
        dagMode={dagMode as any}
        dagLevelDistance={100}
        nodeLabel={(node: any) => `${node.type.toUpperCase()}: ${node.name}`}
        nodeColor={(node: any) => {
          const isHighlighted = !hoverNode || hoverNode.id === node.id || neighbors[hoverNode.id]?.has(node.id);
          return getNodeColor(node.type, isHighlighted);
        }}
        nodeRelSize={6}
        linkDirectionalParticles={2}
        linkDirectionalParticleSpeed={(d: any) => (d.type === 'FLAGGED_IP' ? 0.01 : 0.005)}
        linkDirectionalParticleWidth={(link: any) => {
          const isHighlighted = !hoverNode || 
            (typeof link.source === 'object' ? (link.source as any).id : link.source) === hoverNode.id || 
            (typeof link.target === 'object' ? (link.target as any).id : link.target) === hoverNode.id;
          return isHighlighted ? 2.5 : 1;
        }}
        linkDirectionalArrowLength={3.5}
        linkDirectionalArrowRelPos={1}
        linkCurvature={0.25}
        onNodeHover={(node: any) => setHoverNode(node)}
        onRenderFramePre={(ctx, globalScale) => {
          // Draw professional grid background
          const gridSize = 50;
          const { width, height } = fgRef.current?.getGraphBbox() || { width: 2000, height: 2000 };
          
          ctx.beginPath();
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 1 / globalScale;
          
          for (let x = -width; x <= width; x += gridSize) {
            ctx.moveTo(x, -height);
            ctx.lineTo(x, height);
          }
          for (let y = -height; y <= height; y += gridSize) {
            ctx.moveTo(-width, y);
            ctx.lineTo(width, y);
          }
          ctx.stroke();
        }}
        nodeCanvasObject={(node: any, ctx, globalScale) => {
          const label = node.name;
          const fontSize = 11 / globalScale;
          const isHighlighted = !hoverNode || hoverNode.id === node.id || neighbors[hoverNode.id]?.has(node.id);
          const color = getNodeColor(node.type, isHighlighted);
          const t = Date.now() / 1000;
          
          ctx.beginPath();
          let pulseScale = 1;
          let opacity = isHighlighted ? 0.12 : 0.03;
          
          if (isHighlighted) {
            if (node.type === 'student') {
              pulseScale = 1 + Math.sin(t * 3.5) * 0.15;
              opacity = 0.15 + Math.sin(t * 3.5) * 0.05;
            } else if (node.type === 'ip') {
              pulseScale = 1.2 + Math.sin(t * 6) * 0.2;
              opacity = 0.25 + Math.sin(t * 6) * 0.15;
            } else if (node.type === 'date') {
              pulseScale = 1 + Math.sin(t * 1.2) * 0.1;
            }
          }

          const radius = (node.val || 5) / globalScale + 1.5;
          
          // Outer Pulse Glow
          if (isHighlighted) {
            ctx.arc(node.x, node.y, radius * pulseScale * 2.2, 0, 2 * Math.PI, false);
            ctx.fillStyle = `${color}${Math.floor(opacity * 255).toString(16).padStart(2, '0')}`;
            ctx.fill();
          }

          // Node shadow for depth
          ctx.beginPath();
          ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI, false);
          if (isHighlighted) {
            ctx.shadowBlur = 8 / globalScale;
            ctx.shadowColor = 'rgba(0,0,0,0.15)';
          }
          ctx.fillStyle = color;
          ctx.fill();
          ctx.shadowBlur = 0;

          // Inner Detail / Icon placeholder
          ctx.beginPath();
          ctx.arc(node.x, node.y, radius * 0.8, 0, 2 * Math.PI, false);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
          ctx.fill();

          // Labels
          const isFaded = hoverNode && !isHighlighted;
          if (globalScale > 1.4 || isStudentView || (hoverNode && (node.id === hoverNode.id || neighbors[hoverNode.id]?.has(node.id)))) {
            ctx.font = `${isHighlighted ? '600' : '500'} ${fontSize}px "Inter", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            
            ctx.fillStyle = isHighlighted ? 'rgba(15, 23, 42, 0.9)' : 'rgba(15, 23, 42, 0.3)';
            ctx.fillText(label, node.x, node.y + radius + (4 / globalScale));
          }
        }}
        onNodeClick={(node: any) => {
          setSelectedNode(node);
          fgRef.current.centerAt(node.x, node.y, 1000);
          fgRef.current.zoom(2.5, 1000);
        }}
        linkColor={(link: any) => {
          const isHighlighted = !hoverNode || 
            (typeof link.source === 'object' ? (link.source as any).id : link.source) === hoverNode.id || 
            (typeof link.target === 'object' ? (link.target as any).id : link.target) === hoverNode.id;
          
          if (!isHighlighted) return '#f3f4f6'; // very faint zinc-100
          return link.type === 'FLAGGED_IP' ? '#fee2e2' : '#e2e8f0';
        }}
        backgroundColor="white"
      />

      {/* Detail Overlay */}
      {selectedNode && (
        <div className={`absolute ${isStudentView ? 'bottom-4 left-4 w-60' : 'bottom-6 left-6 w-72'} z-10 bg-white/95 backdrop-blur-xl p-4 rounded-3xl border border-zinc-200 shadow-2xl animate-in slide-in-from-bottom-5 duration-300`}>
          <button 
            onClick={() => setSelectedNode(null)}
            className="absolute top-4 right-4 p-1.5 hover:bg-zinc-100 rounded-full text-zinc-400"
          >
            <X size={16} />
          </button>
          
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div 
                className={`${isStudentView ? 'w-8 h-8 rounded-xl text-sm' : 'w-10 h-10 rounded-2xl text-lg'} flex items-center justify-center text-white font-bold`}
                style={{ backgroundColor: getNodeColor(selectedNode.type) }}
              >
                {selectedNode.type[0].toUpperCase()}
              </div>
              <div className="overflow-hidden">
                <h4 className={`${isStudentView ? 'text-sm' : 'text-base'} font-bold text-zinc-900 truncate`}>{selectedNode.name}</h4>
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">{selectedNode.type}</p>
              </div>
            </div>
            
            <div className="p-2 bg-zinc-50 rounded-xl border border-zinc-100 text-[10px] text-zinc-600 space-y-1.5">
              <div className="font-medium opacity-50 uppercase tracking-wider">Identified Relationships</div>
              <ul className="space-y-1">
                {data.links
                  .filter(l => (typeof l.source === 'object' ? (l.source as any).id : l.source) === selectedNode.id || 
                               (typeof l.target === 'object' ? (l.target as any).id : l.target) === selectedNode.id)
                  .map((l, i) => {
                    const isSource = (typeof l.source === 'object' ? (l.source as any).id : l.source) === selectedNode.id;
                    const otherId = isSource ? (typeof l.target === 'object' ? (l.target as any).id : l.target) : (typeof l.source === 'object' ? (l.source as any).id : l.source);
                    const otherNode = data.nodes.find(n => n.id === otherId);
                    return (
                      <li key={i} className="flex items-center gap-1.5">
                        <span className="w-1 h-1 rounded-full bg-zinc-300" />
                        <span className="font-bold">{l.type}:</span> {otherNode?.name || 'Unknown'}
                      </li>
                    );
                  })}
              </ul>
            </div>
            
            {!isStudentView && (
              <button 
                onClick={() => {
                  setFilterType(selectedNode.type);
                  setSelectedNode(null);
                }}
                className="w-full py-2 bg-zinc-900 text-white rounded-xl text-xs font-bold hover:bg-zinc-800 transition-colors"
              >
                Isolate {selectedNode.type}s
              </button>
            )}
          </div>
        </div>
      )}

      {filterType && !isStudentView && (
        <button 
          onClick={() => setFilterType(null)}
          className="absolute bottom-6 right-6 z-10 px-4 py-2 bg-indigo-600 text-white rounded-full text-xs font-bold shadow-lg hover:bg-indigo-700 transition-colors flex items-center gap-2"
        >
          <X size={14} /> Clear Filter ({filterType})
        </button>
      )}
    </div>
  );
};
