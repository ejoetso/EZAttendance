import React, { useRef, useMemo, useState, useEffect } from 'react';
import ForceGraph2D from 'react-force-graph-2d';
import { Layers, Search, RefreshCw, X, Maximize2, ZoomIn, ZoomOut, Network } from 'lucide-react';

interface Node {
  id: string;
  name: string;
  type: 'student' | 'course' | 'campus' | 'ip' | 'date';
  val: number;
  color?: string;
  x?: number;
  y?: number;
}

interface Link {
  source: any;
  target: any;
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
  onNodeSelect?: (node: any) => void;
  selectedDrilledNode?: any;
}> = ({ adminPassword, courseCode, sessionDate, isStudentView, onNodeSelect, selectedDrilledNode }) => {
  const fgRef = useRef<any>();
  const [data, setData] = useState<GraphData>({ nodes: [], links: [] });
  const [loading, setLoading] = useState(true);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [hoverNode, setHoverNode] = useState<Node | null>(null);
  const [filterType, setFilterType] = useState<string | null>(null);
  const [dagMode, setDagMode] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Sync selectedNode when selectedDrilledNode changes externally
  useEffect(() => {
    if (selectedDrilledNode !== undefined) {
      setSelectedNode(selectedDrilledNode);
      if (selectedDrilledNode && fgRef.current) {
        setTimeout(() => {
          const node = data.nodes.find(n => n.id === selectedDrilledNode.id);
          if (node && node.x !== undefined && node.y !== undefined) {
            fgRef.current.centerAt(node.x, node.y, 1000);
            fgRef.current.zoom(2.5, 1000);
          }
        }, 150);
      }
    }
  }, [selectedDrilledNode, data.nodes]);

  const neighbors = useMemo(() => {
    const neighborMap: Record<string, Set<string>> = {};
    data.links.forEach(link => {
      const sourceId = typeof link.source === 'object' ? link.source.id : link.source;
      const targetId = typeof link.target === 'object' ? link.target.id : link.target;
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
        delete headers['x-admin-password'];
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
    const intervalTime = isStudentView ? 5000 : 15000;
    const interval = setInterval(() => fetchData(true), intervalTime);
    return () => clearInterval(interval);
  }, [courseCode, sessionDate, adminPassword, isStudentView]);

  useEffect(() => {
    if (fgRef.current) {
      fgRef.current.d3Force('charge')?.strength(-180);
      fgRef.current.d3Force('link')?.distance(80);
    }
  }, [data, dagMode]);

  const getNodeColor = (type: string, isHighlighted = true) => {
    if (!isHighlighted) return '#334155';
    switch (type) {
      case 'student': return '#6366f1'; // Indigo
      case 'course': return '#38bdf8';  // Sky
      case 'campus': return '#34d399';  // Emerald
      case 'ip': return '#f43f5e';      // Rose/Red
      case 'date': return '#a78bfa';    // Violet
      default: return '#94a3b8';
    }
  };

  const processedData = useMemo(() => {
    let nodes = data.nodes;
    let links = data.links;

    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      nodes = nodes.filter(n => n.name.toLowerCase().includes(lowerSearch));
      const nodeIds = new Set(nodes.map(n => n.id));
      links = links.filter(l => {
        const s = typeof l.source === 'object' ? l.source.id : l.source;
        const t = typeof l.target === 'object' ? l.target.id : l.target;
        return nodeIds.has(s) && nodeIds.has(t);
      });
    }

    if (filterType) {
      const typeFiltered = nodes.filter(n => n.type === filterType || 
        data.links.some(l => (l.source === n.id && data.nodes.find(node => node.id === l.target)?.type === filterType) ||
                             (l.target === n.id && data.nodes.find(node => node.id === l.source)?.type === filterType)));
      
      const nodeIds = new Set(typeFiltered.map(n => n.id));
      links = data.links.filter(l => 
        nodeIds.has(typeof l.source === 'object' ? l.source.id : l.source) &&
        nodeIds.has(typeof l.target === 'object' ? l.target.id : l.target)
      );
      nodes = typeFiltered;
    }
    
    return { nodes, links };
  }, [data, filterType, searchTerm]);

  if (loading) {
    return (
      <div className={`${isStudentView ? 'h-[300px]' : 'h-[600px]'} w-full bg-slate-950 rounded-2xl border border-zinc-800 flex flex-col items-center justify-center space-y-4 shadow-sm text-zinc-400`}>
        <RefreshCw className="animate-spin text-zinc-500" size={isStudentView ? 24 : 32} />
        <p className="text-zinc-400 text-xs font-medium">Analyzing 2D interactive relationship correlation structures...</p>
      </div>
    );
  }

  return (
    <div id="kg-2d-root" className={`relative ${isStudentView ? 'h-[400px]' : 'h-[650px]'} w-full bg-[#030712] rounded-3xl border border-zinc-800 overflow-hidden shadow-2xl group text-white`}>
      {/* Header Info */}
      <div className={`absolute ${isStudentView ? 'top-4 left-4' : 'top-6 left-6'} z-10 space-y-1 text-left pointer-events-auto`}>
        <h3 className={`${isStudentView ? 'text-sm' : 'text-xl'} font-bold text-slate-100 flex items-center gap-2`}>
          <Network size={isStudentView ? 16 : 22} className="text-indigo-400" /> 
          {isStudentView ? 'Interactive 2D Session Graph' : 'Interactive 2D Correlation Graph'}
        </h3>
        {!isStudentView && (
          <div className="relative mt-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={14} />
            <input 
              type="text"
              placeholder="Search nodes..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-1.5 bg-slate-900/80 backdrop-blur-md border border-zinc-800 rounded-xl text-xs text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 w-52 transition-all"
            />
          </div>
        )}
        {!isStudentView && <p className="text-[10px] text-zinc-400 font-medium">Click any node to drill-down attendance logs below. Drag, scroll to zoom, hover to inspect.</p>}
      </div>

      {/* Legend & Controls */}
      <div className={`absolute ${isStudentView ? 'top-4 right-4' : 'top-6 right-6'} z-10 flex flex-col items-end gap-3 pointer-events-auto`}>
        {!isStudentView && (
          <div className="bg-slate-900/90 backdrop-blur-md p-3 rounded-2xl border border-zinc-800 shadow-2xl flex flex-wrap gap-3 text-[10px] font-bold tracking-tight">
            <button 
              onClick={() => setFilterType(filterType === 'student' ? null : 'student')}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-lg transition-all ${filterType === 'student' ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" /> STUDENTS
            </button>
            <button 
              onClick={() => setFilterType(filterType === 'course' ? null : 'course')}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-lg transition-all ${filterType === 'course' ? 'bg-sky-600 text-white' : 'hover:bg-slate-800'}`}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> COURSES
            </button>
            <button 
              onClick={() => setFilterType(filterType === 'campus' ? null : 'campus')}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-lg transition-all ${filterType === 'campus' ? 'bg-emerald-600 text-white' : 'hover:bg-slate-800'}`}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> CAMPUSES
            </button>
            <button 
              onClick={() => setFilterType(filterType === 'date' ? null : 'date')}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-lg transition-all ${filterType === 'date' ? 'bg-violet-600 text-white' : 'hover:bg-slate-800'}`}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-violet-400" /> SESSIONS
            </button>
            <button 
              onClick={() => setFilterType(filterType === 'ip' ? null : 'ip')}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-lg transition-all ${filterType === 'ip' ? 'bg-rose-600 text-white' : 'hover:bg-slate-800'}`}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> IP FLAGS
            </button>
          </div>
        )}
        
        <div className="flex gap-2">
          {!isStudentView && (
            <button 
              id="btn-toggle-hierarchy"
              onClick={() => setDagMode(dagMode ? null : 'td')}
              className={`p-1.5 backdrop-blur-md border rounded-xl shadow-lg transition-all flex items-center gap-2 text-[10px] font-bold ${dagMode ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-slate-900/80 border-zinc-800 text-zinc-300 hover:bg-slate-800 hover:text-white'}`}
              title="Toggle Hierarchical View"
            >
              <Layers size={14} /> {dagMode ? 'HIERARCHY ON' : 'HIERARCHY OFF'}
            </button>
          )}
          <button 
            onClick={() => fgRef.current?.zoom(fgRef.current.zoom() * 1.3, 300)}
            className="p-1.5 bg-slate-900/80 backdrop-blur-md border border-zinc-800 rounded-xl shadow-lg hover:bg-slate-800 transition-colors text-zinc-300"
            title="Zoom In"
          >
            <ZoomIn size={isStudentView ? 14 : 18} />
          </button>
          <button 
            onClick={() => fgRef.current?.zoom(fgRef.current.zoom() / 1.3, 300)}
            className="p-1.5 bg-slate-900/80 backdrop-blur-md border border-zinc-800 rounded-xl shadow-lg hover:bg-slate-800 transition-colors text-zinc-300"
            title="Zoom Out"
          >
            <ZoomOut size={isStudentView ? 14 : 18} />
          </button>
          <button 
            id="btn-autofit"
            onClick={() => fgRef.current?.zoomToFit(400, 20)}
            className="p-1.5 bg-slate-900/80 backdrop-blur-md border border-zinc-800 rounded-xl shadow-lg hover:bg-slate-800 transition-colors text-zinc-300"
            title="Auto-Fit View"
          >
            <Maximize2 size={isStudentView ? 14 : 18} />
          </button>
          <button 
            id="btn-refresh"
            onClick={() => fetchData()}
            className="p-1.5 bg-slate-900/80 backdrop-blur-md border border-zinc-800 rounded-xl shadow-lg hover:bg-slate-800 transition-colors text-zinc-300"
            title="Refresh Data"
          >
            <RefreshCw size={isStudentView ? 14 : 18} />
          </button>
        </div>
      </div>

      <ForceGraph2D
        ref={fgRef}
        graphData={processedData}
        dagMode={dagMode as any}
        dagLevelDistance={80}
        nodeLabel={(node: any) => `${node.type.toUpperCase()}: ${node.name}`}
        backgroundColor="#030712"
        cooldownTicks={100}
        
        // Custom 2D Node Canvas Renderer
        nodeCanvasObject={(node: any, ctx: CanvasRenderingContext2D, globalScale: number) => {
          const isSelected = selectedNode && selectedNode.id === node.id;
          const isHovered = hoverNode && hoverNode.id === node.id;
          const isNeighbor = hoverNode && neighbors[hoverNode.id]?.has(node.id);
          const isHighlighted = !hoverNode || isHovered || isNeighbor || isSelected;

          const color = getNodeColor(node.type, isHighlighted);
          const baseRadius = node.type === 'course' ? 7 : (node.type === 'student' ? 5 : 6);
          const radius = isSelected || isHovered ? baseRadius * 1.4 : (isHighlighted ? baseRadius : baseRadius * 0.7);

          ctx.save();

          // Outer Glow
          if (isHovered || isSelected || node.type === 'ip') {
            ctx.beginPath();
            ctx.arc(node.x, node.y, radius + 4, 0, 2 * Math.PI, false);
            ctx.fillStyle = isSelected ? 'rgba(99, 102, 241, 0.4)' : (node.type === 'ip' ? 'rgba(244, 63, 94, 0.4)' : 'rgba(255, 255, 255, 0.2)');
            ctx.fill();
          }

          // Node Shape Drawing
          ctx.beginPath();
          if (node.type === 'course') {
            // Square shape for courses
            ctx.rect(node.x - radius, node.y - radius, radius * 2, radius * 2);
          } else if (node.type === 'date') {
            // Diamond shape for sessions
            ctx.moveTo(node.x, node.y - radius * 1.3);
            ctx.lineTo(node.x + radius * 1.3, node.y);
            ctx.lineTo(node.x, node.y + radius * 1.3);
            ctx.lineTo(node.x - radius * 1.3, node.y);
            ctx.closePath();
          } else if (node.type === 'campus') {
            // Hexagon for campuses
            for (let i = 0; i < 6; i++) {
              const angle = (Math.PI / 3) * i;
              const hx = node.x + radius * 1.2 * Math.cos(angle);
              const hy = node.y + radius * 1.2 * Math.sin(angle);
              if (i === 0) ctx.moveTo(hx, hy);
              else ctx.lineTo(hx, hy);
            }
            ctx.closePath();
          } else {
            // Circle for students & IPs
            ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI, false);
          }

          ctx.fillStyle = color;
          ctx.fill();

          ctx.lineWidth = isSelected || isHovered ? 2.5 : 1;
          ctx.strokeStyle = isSelected ? '#ffffff' : (isHovered ? '#ffffff' : 'rgba(255,255,255,0.4)');
          ctx.stroke();

          // Render Label Pill on canvas
          if (globalScale > 0.85 || isHovered || isSelected) {
            const fontSize = Math.max(10 / globalScale, 3);
            ctx.font = `${isHovered || isSelected ? 'bold' : 'normal'} ${fontSize}px sans-serif`;
            
            let labelText = node.name;
            if (labelText.length > 20) labelText = labelText.substring(0, 18) + '...';

            const textWidth = ctx.measureText(labelText).width;
            const bWidth = textWidth + 8 / globalScale;
            const bHeight = fontSize + 4 / globalScale;

            // Pill Background
            ctx.fillStyle = isSelected || isHovered ? 'rgba(15, 23, 42, 0.95)' : 'rgba(3, 7, 18, 0.75)';
            ctx.beginPath();
            ctx.roundRect(
              node.x - bWidth / 2, 
              node.y + radius + 3 / globalScale, 
              bWidth, 
              bHeight, 
              4 / globalScale
            );
            ctx.fill();
            
            ctx.lineWidth = 1 / globalScale;
            ctx.strokeStyle = color;
            ctx.stroke();

            // Text
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = isHighlighted ? '#ffffff' : '#94a3b8';
            ctx.fillText(labelText, node.x, node.y + radius + 3 / globalScale + bHeight / 2);
          }

          ctx.restore();
        }}

        onNodeHover={(node: any) => setHoverNode(node)}

        // Links
        linkWidth={(link: any) => {
          const sId = typeof link.source === 'object' ? link.source.id : link.source;
          const tId = typeof link.target === 'object' ? link.target.id : link.target;
          const isHighlighted = !hoverNode || hoverNode.id === sId || hoverNode.id === tId;
          return isHighlighted ? (link.type === 'FLAGGED_IP' ? 2.0 : 1.2) : 0.3;
        }}
        linkColor={(link: any) => {
          const sId = typeof link.source === 'object' ? link.source.id : link.source;
          const tId = typeof link.target === 'object' ? link.target.id : link.target;
          const isHighlighted = !hoverNode || hoverNode.id === sId || hoverNode.id === tId;
          if (!isHighlighted) return 'rgba(51, 65, 85, 0.2)';
          return link.type === 'FLAGGED_IP' ? '#f43f5e' : '#6366f1';
        }}
        
        // Motion Particles
        linkDirectionalParticles={(link: any) => {
          if (dagMode) return 0;
          const sId = typeof link.source === 'object' ? link.source.id : link.source;
          const tId = typeof link.target === 'object' ? link.target.id : link.target;
          const isHighlighted = !hoverNode || hoverNode.id === sId || hoverNode.id === tId;
          if (!isHighlighted) return 0;
          return link.type === 'FLAGGED_IP' ? 4 : 2;
        }}
        linkDirectionalParticleSpeed={(link: any) => (link.type === 'FLAGGED_IP' ? 0.01 : 0.005)}
        linkDirectionalParticleWidth={2}

        onNodeClick={(node: any) => {
          setSelectedNode(node);
          if (fgRef.current && node.x !== undefined && node.y !== undefined) {
            fgRef.current.centerAt(node.x, node.y, 800);
            fgRef.current.zoom(2.5, 800);
          }
          if (onNodeSelect) {
            onNodeSelect(node);
          }
        }}
      />

      {/* Selected Node Details Overlay */}
      {selectedNode && (
        <div id="detail-overlay-2d" className={`absolute ${isStudentView ? 'bottom-4 left-4 w-60' : 'bottom-6 left-6 w-72'} z-10 bg-slate-900/95 backdrop-blur-xl p-4 rounded-3xl border border-zinc-800 shadow-2xl animate-in slide-in-from-bottom-5 duration-300 text-left`}>
          <button 
            onClick={() => {
              setSelectedNode(null);
              if (onNodeSelect) onNodeSelect(null);
            }}
            className="absolute top-4 right-4 p-1.5 hover:bg-slate-800 rounded-full text-zinc-400 hover:text-white"
          >
            <X size={16} />
          </button>
          
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div 
                className={`${isStudentView ? 'w-8 h-8 rounded-xl text-sm' : 'w-10 h-10 rounded-2xl text-lg'} flex items-center justify-center text-white font-bold shadow-md`}
                style={{ backgroundColor: getNodeColor(selectedNode.type) }}
              >
                {selectedNode.type[0].toUpperCase()}
              </div>
              <div className="overflow-hidden flex-1">
                <h4 className={`${isStudentView ? 'text-sm' : 'text-base'} font-bold text-slate-100 truncate`}>{selectedNode.name}</h4>
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">{selectedNode.type}</p>
              </div>
            </div>
            
            {!isStudentView && (
              <div className="px-2.5 py-1 bg-indigo-500/10 border border-indigo-500/20 text-[10px] text-indigo-300 font-medium rounded-lg flex items-center gap-1.5 animate-pulse">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400"></span>
                Logs filtered below by this node!
              </div>
            )}
            
            <div className="p-2.5 bg-slate-950/80 rounded-xl border border-zinc-800 text-[10px] text-zinc-300 space-y-1.5 font-sans">
              <div className="font-semibold text-zinc-500 uppercase tracking-wider">Identified Relationships</div>
              <ul className="space-y-1 max-h-32 overflow-y-auto pr-1">
                {data.links
                  .filter(l => {
                    const sId = typeof l.source === 'object' ? l.source.id : l.source;
                    const tId = typeof l.target === 'object' ? l.target.id : l.target;
                    return sId === selectedNode.id || tId === selectedNode.id;
                  })
                  .map((l, i) => {
                    const sId = typeof l.source === 'object' ? l.source.id : l.source;
                    const tId = typeof l.target === 'object' ? l.target.id : l.target;
                    const otherId = sId === selectedNode.id ? tId : sId;
                    const otherNode = data.nodes.find(n => n.id === otherId);
                    return (
                      <li key={i} className="flex items-center gap-1.5">
                        <span className="w-1 h-1 rounded-full bg-zinc-600" />
                        <span className="font-bold text-slate-400">{l.type}:</span> {otherNode?.name || 'Unknown'}
                      </li>
                    );
                  })}
              </ul>
            </div>
            
            {!isStudentView && (
              <button 
                id="btn-isolate-nodes"
                onClick={() => {
                  setFilterType(selectedNode.type);
                  setSelectedNode(null);
                }}
                className="w-full py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-500 transition-colors shadow-sm"
              >
                Isolate {selectedNode.type}s
              </button>
            )}
          </div>
        </div>
      )}

      {filterType && !isStudentView && (
        <button 
          id="btn-clear-filter"
          onClick={() => setFilterType(null)}
          className="absolute bottom-6 right-6 z-10 px-4 py-2 bg-indigo-600 text-white rounded-full text-xs font-bold shadow-lg hover:bg-indigo-700 transition-colors flex items-center gap-2 pointer-events-auto"
        >
          <X size={14} /> Clear Filter ({filterType})
        </button>
      )}
    </div>
  );
};
