import React, { useMemo, useState } from 'react';
import {
  Plus,
  Route,
  UserCheck,
  ExternalLink,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  Network,
} from 'lucide-react';
import { useBridgeQ } from '../context/BridgeQContext';
import { Modal } from '../components/ui/Modal';
import { Drawer } from '../components/ui/Drawer';
import { VerificationLabel } from '../components/ui/StatusIndicator';
import {
  Investor,
  Mentor,
  Partner,
  Relationship,
  RelationshipInteraction,
  RelationshipType,
  Startup,
} from '../types/domain';
import { formatShortDate, formatUsd } from '../utils/formatters';

type GraphEntityType =
  | 'Startup'
  | 'Investor'
  | 'Mentor'
  | 'Partner'
  | 'Programme Manager';

interface GraphNode {
  id: string;
  label: string;
  entityType: GraphEntityType;
  sublabel: string;
  sector: string;
  partnerCategory?: Partner['ecosystemCategory'];
  ownerName?: string;
  x: number;
  y: number;
}

const TYPE_COLOR: Record<GraphEntityType, string> = {
  Startup: '#3B82F6',
  Investor: '#8B5CF6',
  Mentor: '#10B981',
  Partner: '#F59E0B',
  'Programme Manager': '#06B6D4',
};

function findShortestPath(
  startId: string,
  endId: string,
  edges: Relationship[]
): { nodeIds: string[]; edgeIds: string[] } | null {
  if (!startId || !endId || startId === endId) return null;
  const adj = new Map<string, Array<{ nextId: string; edgeId: string }>>();
  edges.forEach((e) => {
    const listA = adj.get(e.sourceId) ?? [];
    listA.push({ nextId: e.targetId, edgeId: e.id });
    adj.set(e.sourceId, listA);

    const listB = adj.get(e.targetId) ?? [];
    listB.push({ nextId: e.sourceId, edgeId: e.id });
    adj.set(e.targetId, listB);
  });

  const queue: Array<{ nodeId: string; pathNodes: string[]; pathEdges: string[] }> = [
    { nodeId: startId, pathNodes: [startId], pathEdges: [] },
  ];
  const visited = new Set<string>([startId]);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const neighbors = adj.get(current.nodeId) ?? [];
    for (const nb of neighbors) {
      if (visited.has(nb.nextId)) continue;
      const nextNodes = [...current.pathNodes, nb.nextId];
      const nextEdges = [...current.pathEdges, nb.edgeId];
      if (nb.nextId === endId) {
        return { nodeIds: nextNodes, edgeIds: nextEdges };
      }
      visited.add(nb.nextId);
      queue.push({ nodeId: nb.nextId, pathNodes: nextNodes, pathEdges: nextEdges });
    }
  }
  return null;
}

export const NetworkGraphPage: React.FC = () => {
  const {
    activeOrgId,
    activeOrg,
    orgStartups,
    orgInvestors,
    orgMentors,
    orgPartners,
    orgContacts,
    orgRelationships,
    addRelationship,
    addRelationshipInteraction,
    verifyDirectoryRecord,
    setActivePage,
    setSelectedStartupId,
    setSelectedInvestorId,
    currentUser,
  } = useBridgeQ();

  // Filters
  const [entityTypeFilter, setEntityTypeFilter] = useState<string>('ALL');
  const [sectorFilter, setSectorFilter] = useState<string>('ALL');
  const [strengthFilter, setStrengthFilter] = useState<string>('ALL');
  const [ownerFilter, setOwnerFilter] = useState<string>('ALL');
  const [relTypeFilter, setRelTypeFilter] = useState<string>('ALL');

  // Selection & Modals
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRel, setEditingRel] = useState<Relationship | null>(null);

  // Warm Intro Route Finder
  const [routeFromId, setRouteFromId] = useState<string>('');
  const [routeToId, setRouteToId] = useState<string>('');

  // Inline Interaction Log
  const [interactionRelId, setInteractionRelId] = useState<string | null>(null);
  const [intDate, setIntDate] = useState(new Date().toISOString().slice(0, 10));
  const [intType, setIntType] = useState<RelationshipInteraction['type']>('Meeting');
  const [intParticipants, setIntParticipants] = useState('');
  const [intSummary, setIntSummary] = useState('');

  // Add/Edit Relationship Form
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [relType, setRelType] = useState<RelationshipType>('Warm Intro Path');
  const [strength, setStrength] = useState<'Strong' | 'Moderate' | 'Exploratory'>('Moderate');
  const [introducedBy, setIntroducedBy] = useState(currentUser.name);
  const [relationshipOwner, setRelationshipOwner] = useState(currentUser.name);
  const [lastInteractionDate, setLastInteractionDate] = useState(new Date().toISOString().slice(0, 10));
  const [warmIntroRoute, setWarmIntroRoute] = useState('');
  const [sharedConnectionsText, setSharedConnectionsText] = useState('');
  const [relSector, setRelSector] = useState('');
  const [notes, setNotes] = useState('');

  // Collect Programme Managers dynamically
  const programmeManagers = useMemo(() => {
    const names = new Set<string>();
    if (activeOrg?.programmeLead) names.add(activeOrg.programmeLead);
    orgStartups.forEach((s) => s.assignedProgrammeManager && names.add(s.assignedProgrammeManager));
    orgRelationships.forEach((r) => r.relationshipOwner && names.add(r.relationshipOwner));
    return Array.from(names);
  }, [activeOrg?.programmeLead, orgStartups, orgRelationships]);

  // Build All Nodes
  const allNodes = useMemo<GraphNode[]>(() => {
    const all: GraphNode[] = [];
    const layoutRing = (
      items: Array<Omit<GraphNode, 'x' | 'y'>>,
      cx: number,
      cy: number,
      rx: number,
      ry: number
    ) => {
      items.forEach((item, idx) => {
        const angle = (idx / Math.max(items.length, 1)) * Math.PI * 2 - Math.PI / 2;
        all.push({
          ...item,
          x: Math.round(cx + Math.cos(angle) * rx),
          y: Math.round(cy + Math.sin(angle) * ry),
        });
      });
    };

    layoutRing(
      orgStartups.map((s) => ({
        id: s.id,
        label: s.name,
        entityType: 'Startup' as const,
        sublabel: `${s.stage} · ${s.sector}`,
        sector: s.sector,
        ownerName: s.assignedProgrammeManager,
      })),
      260,
      270,
      155,
      140
    );

    layoutRing(
      orgInvestors.map((i) => ({
        id: i.id,
        label: i.name.replace(' (Illustrative)', ''),
        entityType: 'Investor' as const,
        sublabel: i.firmType,
        sector: i.preferredSectors[0] ?? 'Multi-sector',
        ownerName: i.contactPerson,
      })),
      710,
      270,
      155,
      140
    );

    layoutRing(
      orgMentors.map((m) => ({
        id: m.id,
        label: m.name,
        entityType: 'Mentor' as const,
        sublabel: m.affiliation,
        sector: m.expertise[0] ?? 'Advisory',
        ownerName: m.assignedProgrammeManager,
      })),
      485,
      85,
      115,
      36
    );

    layoutRing(
      orgPartners.map((p) => ({
        id: p.id,
        label: p.name.replace(' (Illustrative)', ''),
        entityType: 'Partner' as const,
        sublabel: `${p.ecosystemCategory}`,
        sector: p.sectorFocus,
        partnerCategory: p.ecosystemCategory,
        ownerName: p.assignedProgrammeManager,
      })),
      485,
      465,
      165,
      40
    );

    layoutRing(
      programmeManagers.map((pm) => ({
        id: `pm-${pm.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        label: pm,
        entityType: 'Programme Manager' as const,
        sublabel: 'Programme Team Owner',
        sector: 'All Sectors',
        ownerName: pm,
      })),
      485,
      270,
      55,
      55
    );

    return all;
  }, [orgStartups, orgInvestors, orgMentors, orgPartners, programmeManagers]);

  // Combine stored relationships + implicit programme manager stewardship links for rich visual routing
  const effectiveEdges = useMemo<Array<Relationship & { isImplicitOwner?: boolean }>>(() => {
    const pmNodesByName = new Map<string, string>();
    allNodes
      .filter((n) => n.entityType === 'Programme Manager')
      .forEach((n) => pmNodesByName.set(n.label, n.id));

    const implicit: Array<Relationship & { isImplicitOwner?: boolean }> = [];
    orgStartups.forEach((s) => {
      const pmId = pmNodesByName.get(s.assignedProgrammeManager);
      if (pmId) {
        implicit.push({
          id: `implicit-pm-${s.id}`,
          organisationId: activeOrgId,
          sourceType: 'Programme Manager',
          sourceId: pmId,
          targetType: 'Startup',
          targetId: s.id,
          relationshipType: 'Program Support',
          strength: 'Strong',
          introducedBy: s.assignedProgrammeManager,
          relationshipOwner: s.assignedProgrammeManager,
          lastInteractionDate: s.lastVerifiedDate,
          warmIntroRoute: `${s.assignedProgrammeManager} → ${s.name}`,
          sharedConnections: [],
          interactions: [],
          sector: s.sector,
          notes: `Assigned programme manager for ${s.name}.`,
          verificationStatus: 'verified',
          createdAt: s.createdAt,
          updatedAt: s.updatedAt,
          createdBy: s.createdBy,
          updatedBy: s.updatedBy,
          recordStatus: 'active',
          isImplicitOwner: true,
        });
      }
    });

    return [...orgRelationships, ...implicit];
  }, [allNodes, orgStartups, orgRelationships, activeOrgId]);

  const availableSectors = useMemo(() => {
    const set = new Set<string>();
    allNodes.forEach((n) => {
      if (n.sector && n.sector !== 'All Sectors') set.add(n.sector);
    });
    orgRelationships.forEach((r) => r.sector && set.add(r.sector));
    return Array.from(set).sort();
  }, [allNodes, orgRelationships]);

  const availableOwners = useMemo(() => {
    const set = new Set<string>(programmeManagers);
    orgRelationships.forEach((r) => r.relationshipOwner && set.add(r.relationshipOwner));
    return Array.from(set).sort();
  }, [programmeManagers, orgRelationships]);

  // Apply Filters
  const visibleNodes = useMemo(() => {
    return allNodes.filter((n) => {
      if (entityTypeFilter !== 'ALL') {
        if (
          [
            'Incubator & Accelerator',
            'Government Institution',
            'Strategic Partner',
            'Resource Provider & Pilot Host',
          ].includes(entityTypeFilter)
        ) {
          if (n.entityType !== 'Partner' || n.partnerCategory !== entityTypeFilter) return false;
        } else if (n.entityType !== entityTypeFilter) {
          return false;
        }
      }
      if (sectorFilter !== 'ALL' && n.entityType !== 'Programme Manager') {
        if (n.entityType === 'Investor') {
          const inv = orgInvestors.find((i) => i.id === n.id);
          if (inv && !inv.preferredSectors.includes(sectorFilter)) return false;
        } else if (!n.sector.toLowerCase().includes(sectorFilter.toLowerCase())) {
          return false;
        }
      }
      if (ownerFilter !== 'ALL') {
        const ownsEdge = effectiveEdges.some(
          (e) => e.relationshipOwner === ownerFilter && (e.sourceId === n.id || e.targetId === n.id)
        );
        if (n.ownerName !== ownerFilter && !ownsEdge) return false;
      }
      return true;
    });
  }, [allNodes, entityTypeFilter, sectorFilter, ownerFilter, orgInvestors, effectiveEdges]);

  const visibleNodeIds = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const filteredEdges = useMemo(() => {
    return effectiveEdges.filter((e) => {
      if (!visibleNodeIds.has(e.sourceId) || !visibleNodeIds.has(e.targetId)) return false;
      if (strengthFilter !== 'ALL' && e.strength !== strengthFilter) return false;
      if (ownerFilter !== 'ALL' && e.relationshipOwner !== ownerFilter) return false;
      if (relTypeFilter !== 'ALL' && e.relationshipType !== relTypeFilter) return false;
      return true;
    });
  }, [effectiveEdges, visibleNodeIds, strengthFilter, ownerFilter, relTypeFilter]);

  // Warm Intro Route Finder result
  const activeRoute = useMemo(() => {
    if (!routeFromId || !routeToId) return null;
    return findShortestPath(routeFromId, routeToId, filteredEdges);
  }, [routeFromId, routeToId, filteredEdges]);

  const highlightedEdgeIds = useMemo(() => new Set(activeRoute?.edgeIds ?? []), [activeRoute]);
  const highlightedNodeIds = useMemo(() => new Set(activeRoute?.nodeIds ?? []), [activeRoute]);

  const selectedNode = useMemo(
    () => visibleNodes.find((n) => n.id === selectedNodeId) ?? visibleNodes[0] ?? null,
    [visibleNodes, selectedNodeId]
  );

  const connectedEdges = useMemo(() => {
    if (!selectedNode) return [];
    return filteredEdges.filter((e) => e.sourceId === selectedNode.id || e.targetId === selectedNode.id);
  }, [filteredEdges, selectedNode]);

  // Compute shared connections dynamically between selectedNode and any other connected node
  const getSharedConnections = (otherNodeId: string): string[] => {
    if (!selectedNode) return [];
    const neighborsOfSelected = new Set<string>();
    effectiveEdges.forEach((e) => {
      if (e.sourceId === selectedNode.id) neighborsOfSelected.add(e.targetId);
      if (e.targetId === selectedNode.id) neighborsOfSelected.add(e.sourceId);
    });
    const shared: string[] = [];
    effectiveEdges.forEach((e) => {
      const nb = e.sourceId === otherNodeId ? e.targetId : e.targetId === otherNodeId ? e.sourceId : null;
      if (nb && nb !== selectedNode.id && nb !== otherNodeId && neighborsOfSelected.has(nb)) {
        const node = allNodes.find((n) => n.id === nb);
        if (node && !shared.includes(node.label)) shared.push(node.label);
      }
    });
    return shared;
  };

  // Profile Entity Lookup for Drawer
  const selectedEntityProfile = useMemo(() => {
    if (!selectedNode) return null;
    if (selectedNode.entityType === 'Startup') {
      return { kind: 'Startup' as const, record: orgStartups.find((s) => s.id === selectedNode.id) };
    }
    if (selectedNode.entityType === 'Investor') {
      return { kind: 'Investor' as const, record: orgInvestors.find((i) => i.id === selectedNode.id) };
    }
    if (selectedNode.entityType === 'Mentor') {
      return { kind: 'Mentor' as const, record: orgMentors.find((m) => m.id === selectedNode.id) };
    }
    if (selectedNode.entityType === 'Partner') {
      return { kind: 'Partner' as const, record: orgPartners.find((p) => p.id === selectedNode.id) };
    }
    return { kind: 'Programme Manager' as const, name: selectedNode.label };
  }, [selectedNode, orgStartups, orgInvestors, orgMentors, orgPartners]);

  const openModal = (rel?: Relationship) => {
    setEditingRel(rel ?? null);
    setSourceId(rel?.sourceId ?? allNodes[0]?.id ?? '');
    setTargetId(rel?.targetId ?? allNodes[1]?.id ?? allNodes[0]?.id ?? '');
    setRelType(rel?.relationshipType ?? 'Warm Intro Path');
    setStrength(rel?.strength ?? 'Moderate');
    setIntroducedBy(rel?.introducedBy ?? currentUser.name);
    setRelationshipOwner(rel?.relationshipOwner ?? currentUser.name);
    setLastInteractionDate(rel?.lastInteractionDate ?? new Date().toISOString().slice(0, 10));
    setWarmIntroRoute(rel?.warmIntroRoute ?? '');
    setSharedConnectionsText((rel?.sharedConnections ?? []).join(', '));
    setRelSector(rel?.sector ?? '');
    setNotes(rel?.notes ?? '');
    setModalOpen(true);
  };

  const handleSaveRel = async (e: React.FormEvent) => {
    e.preventDefault();
    const src = allNodes.find((n) => n.id === sourceId);
    const tgt = allNodes.find((n) => n.id === targetId);
    if (!src || !tgt || src.id === tgt.id) return;
    await addRelationship({
      id: editingRel?.id,
      organisationId: activeOrgId,
      sourceType: src.entityType,
      sourceId: src.id,
      targetType: tgt.entityType,
      targetId: tgt.id,
      relationshipType: relType,
      strength,
      introducedBy: introducedBy.trim() || currentUser.name,
      relationshipOwner: relationshipOwner.trim() || currentUser.name,
      lastInteractionDate: lastInteractionDate || new Date().toISOString().slice(0, 10),
      warmIntroRoute: warmIntroRoute.trim() || `${relationshipOwner} → ${src.label} → ${tgt.label}`,
      sharedConnections: sharedConnectionsText.split(',').map((x) => x.trim()).filter(Boolean),
      interactions: editingRel?.interactions ?? [],
      sector: relSector.trim() || src.sector,
      notes: notes.trim() || `${relType} established in ecosystem map.`,
      verificationStatus: editingRel?.verificationStatus ?? 'verified',
      recordStatus: 'active',
    });
    setModalOpen(false);
  };

  const handleLogInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!interactionRelId || !intSummary.trim()) return;
    await addRelationshipInteraction(interactionRelId, {
      date: intDate,
      type: intType,
      participants: intParticipants.trim() || currentUser.name,
      summary: intSummary.trim(),
    });
    setInteractionRelId(null);
    setIntSummary('');
    setIntParticipants('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400">Phase 1 · MAP · Relationship Intelligence & Warm Intro Routes</div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 mt-1">Network Graph</h1>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Relationship</span>
        </button>
      </div>

      {/* Multi-Facet Filter Bar + Warm Intro Route Finder */}
      <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Organisation / Entity Type</label>
            <select
              value={entityTypeFilter}
              onChange={(e) => setEntityTypeFilter(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-800 text-slate-200"
            >
              <option value="ALL">All Ecosystem Entities</option>
              <option value="Startup">Startups</option>
              <option value="Investor">Investors</option>
              <option value="Mentor">Mentors & Advisors</option>
              <option value="Partner">All Partners & Institutions</option>
              <option value="Incubator & Accelerator">Incubators & Accelerators</option>
              <option value="Government Institution">Government Institutions</option>
              <option value="Strategic Partner">Strategic Partners</option>
              <option value="Resource Provider & Pilot Host">Resource Providers & Pilot Hosts</option>
              <option value="Programme Manager">Programme Managers</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Sector</label>
            <select
              value={sectorFilter}
              onChange={(e) => setSectorFilter(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-800 text-slate-200"
            >
              <option value="ALL">All Sectors</option>
              {availableSectors.map((sec) => (
                <option key={sec} value={sec}>{sec}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Relationship Strength</label>
            <select
              value={strengthFilter}
              onChange={(e) => setStrengthFilter(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-800 text-slate-200"
            >
              <option value="ALL">All Strengths</option>
              <option value="Strong">Strong</option>
              <option value="Moderate">Moderate</option>
              <option value="Exploratory">Exploratory</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Connection Owner</label>
            <select
              value={ownerFilter}
              onChange={(e) => setOwnerFilter(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-800 text-slate-200"
            >
              <option value="ALL">All Owners</option>
              {availableOwners.map((own) => (
                <option key={own} value={own}>{own}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Link Type</label>
            <select
              value={relTypeFilter}
              onChange={(e) => setRelTypeFilter(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-800 text-slate-200"
            >
              <option value="ALL">All Link Types</option>
              <option value="Mentor-of">Mentor-of</option>
              <option value="Pilot Partner">Pilot Partner</option>
              <option value="Co-investor">Co-investor</option>
              <option value="Warm Intro Path">Warm Intro Path</option>
              <option value="Advisory">Advisory</option>
              <option value="Program Support">Program Support</option>
              <option value="Government Grant / Sandbox">Government Grant / Sandbox</option>
            </select>
          </div>
        </div>

        {/* Warm Intro Route Finder */}
        <div className="pt-3 border-t border-slate-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-slate-300 font-medium">
              <Route className="w-3.5 h-3.5 text-indigo-400" />
              <span>Warm Intro Route Finder:</span>
            </span>
            <select
              value={routeFromId}
              onChange={(e) => setRouteFromId(e.target.value)}
              aria-label="Warm intro start node"
              className="h-8 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-800 text-slate-200"
            >
              <option value="">Select Source...</option>
              {visibleNodes.map((n) => (
                <option key={n.id} value={n.id}>[{n.entityType}] {n.label}</option>
              ))}
            </select>
            <span className="text-slate-500">→</span>
            <select
              value={routeToId}
              onChange={(e) => setRouteToId(e.target.value)}
              aria-label="Warm intro target node"
              className="h-8 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-800 text-slate-200"
            >
              <option value="">Select Target...</option>
              {visibleNodes.map((n) => (
                <option key={n.id} value={n.id}>[{n.entityType}] {n.label}</option>
              ))}
            </select>
            {(routeFromId || routeToId) && (
              <button
                type="button"
                onClick={() => {
                  setRouteFromId('');
                  setRouteToId('');
                }}
                className="text-[11px] text-slate-400 hover:text-slate-200 px-2"
              >
                Clear
              </button>
            )}
          </div>
          <div className="text-xs font-mono">
            {routeFromId && routeToId ? (
              activeRoute ? (
                <span className="text-emerald-400">
                  Route ({activeRoute.edgeIds.length} hops):{' '}
                  {activeRoute.nodeIds
                    .map((id) => allNodes.find((n) => n.id === id)?.label ?? id)
                    .join(' → ')}
                </span>
              ) : (
                <span className="text-amber-400">No mapped warm route under current filters.</span>
              )
            ) : (
              <span className="text-slate-500">Select two nodes to highlight shortest verified path.</span>
            )}
          </div>
        </div>
      </div>

      {/* Graph + Node Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 bg-[#111726] border border-slate-800/90 rounded-xl p-4 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80 text-xs">
            <div className="flex flex-wrap items-center gap-4 text-slate-300">
              {(['Startup', 'Investor', 'Mentor', 'Partner', 'Programme Manager'] as const).map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: TYPE_COLOR[t] }} />
                  <span>{t}</span>
                </span>
              ))}
            </div>
            <span className="text-slate-400 font-mono tabular-nums">
              {visibleNodes.length} nodes · {filteredEdges.length} links
            </span>
          </div>

          <div className="flex-1 min-h-[500px] mt-2 overflow-hidden">
            <svg viewBox="0 0 960 540" className="w-full h-full select-none">
              <defs>
                <pattern id="bq-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                  <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#1E293B" strokeWidth="0.6" />
                </pattern>
              </defs>
              <rect width="960" height="540" fill="url(#bq-grid)" rx="8" />

              {/* Edges */}
              {filteredEdges.map((edge) => {
                const s = visibleNodes.find((n) => n.id === edge.sourceId);
                const t = visibleNodes.find((n) => n.id === edge.targetId);
                if (!s || !t) return null;
                const isOnRoute = highlightedEdgeIds.has(edge.id);
                const isSelected =
                  isOnRoute || (selectedNode && (selectedNode.id === s.id || selectedNode.id === t.id));
                const mx = (s.x + t.x) / 2;
                const my = (s.y + t.y) / 2;
                return (
                  <g key={edge.id}>
                    <line
                      x1={s.x}
                      y1={s.y}
                      x2={t.x}
                      y2={t.y}
                      stroke={isOnRoute ? '#34D399' : isSelected ? '#818CF8' : '#334155'}
                      strokeWidth={isOnRoute ? 3 : isSelected ? 2 : 1.2}
                      strokeDasharray={edge.strength === 'Exploratory' || edge.isImplicitOwner ? '4 4' : undefined}
                      opacity={isOnRoute ? 1 : isSelected ? 0.92 : 0.5}
                    />
                    {isSelected && (
                      <text
                        x={mx}
                        y={my - 5}
                        textAnchor="middle"
                        fill={isOnRoute ? '#6EE7B7' : '#CBD5E1'}
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {edge.relationshipType}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Nodes */}
              {visibleNodes.map((node) => {
                const active = selectedNode?.id === node.id;
                const onRoute = highlightedNodeIds.has(node.id);
                const color = TYPE_COLOR[node.entityType];
                const shortLabel = node.label.length > 21 ? `${node.label.slice(0, 19)}…` : node.label;
                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    onClick={() => setSelectedNodeId(node.id)}
                    className="cursor-pointer"
                  >
                    <circle
                      r={active || onRoute ? 18 : 13}
                      fill="#0F172A"
                      stroke={onRoute ? '#34D399' : color}
                      strokeWidth={active || onRoute ? 3 : 2}
                    />
                    <circle r={active ? 6 : 4.5} fill={onRoute ? '#34D399' : color} />
                    <text
                      y={27}
                      textAnchor="middle"
                      fill={active || onRoute ? '#F8FAFC' : '#CBD5E1'}
                      fontSize="11"
                      fontWeight={active ? 600 : 500}
                    >
                      {shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Relationship Intelligence Inspector */}
        <div className="bg-[#111726] border border-slate-800/90 rounded-xl p-5 flex flex-col max-h-[600px]">
          {selectedNode ? (
            <>
              <div className="flex items-start justify-between gap-2 pb-4 border-b border-slate-800">
                <div className="min-w-0">
                  <div className="text-xs font-mono" style={{ color: TYPE_COLOR[selectedNode.entityType] }}>
                    {selectedNode.entityType}
                  </div>
                  <h2 className="text-base font-semibold text-slate-100 mt-1 truncate">{selectedNode.label}</h2>
                  <p className="text-xs text-slate-400 mt-0.5 truncate">{selectedNode.sublabel}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setProfileDrawerOpen(true)}
                  className="h-8 px-2.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-[11px] font-medium text-slate-200 inline-flex items-center gap-1 shrink-0"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Open Profile</span>
                </button>
              </div>

              <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1">
                <div className="text-xs font-medium text-slate-300 flex items-center justify-between">
                  <span>Mapped Connections ({connectedEdges.length})</span>
                  <span className="text-[11px] text-slate-500">Click node to pivot</span>
                </div>

                {connectedEdges.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No relationships match the active filters. Click “Add Relationship” to map a connection.
                  </p>
                ) : (
                  connectedEdges.map((edge) => {
                    const otherId = edge.sourceId === selectedNode.id ? edge.targetId : edge.sourceId;
                    const other = allNodes.find((n) => n.id === otherId);
                    const computedShared = getSharedConnections(otherId);
                    const mergedShared = Array.from(new Set([...(edge.sharedConnections ?? []), ...computedShared]));
                    const isRealEdge = !edge.isImplicitOwner;

                    return (
                      <div key={edge.id} className="p-3.5 rounded-lg bg-[#0D1322] border border-slate-800 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-indigo-300">{edge.relationshipType}</span>
                          <div className="flex items-center gap-1.5">
                            <VerificationLabel status={edge.verificationStatus} />
                            {isRealEdge && (
                              <button
                                type="button"
                                onClick={() => openModal(edge)}
                                className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100"
                                title="Edit relationship"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedNodeId(otherId)}
                          className="text-xs font-semibold text-slate-100 hover:text-blue-400 text-left block"
                        >
                          {other?.label ?? otherId}
                        </button>

                        <p className="text-[11px] text-slate-400 leading-relaxed">{edge.notes}</p>

                        <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] pt-1 border-t border-slate-800/70">
                          <div>
                            <span className="text-slate-500">Strength: </span>
                            <span className="text-slate-200">{edge.strength}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">Owner: </span>
                            <span className="text-slate-200">{edge.relationshipOwner || 'Unassigned'}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">Introduced by: </span>
                            <span className="text-slate-200">{edge.introducedBy || '—'}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">Last touch: </span>
                            <span className="font-mono text-slate-300">{formatShortDate(edge.lastInteractionDate)}</span>
                          </div>
                        </div>

                        {edge.warmIntroRoute && (
                          <div className="text-[11px] text-slate-300 bg-[#0B0F19] px-2.5 py-1.5 rounded border border-slate-800/80">
                            <span className="text-slate-500">Intro Route: </span>
                            <span className="font-mono text-[10px] text-emerald-300">{edge.warmIntroRoute}</span>
                          </div>
                        )}

                        {mergedShared.length > 0 && (
                          <div className="text-[11px] text-slate-400">
                            <span className="text-slate-500">Shared connections: </span>
                            {mergedShared.join(' · ')}
                          </div>
                        )}

                        {isRealEdge && (
                          <div className="pt-1.5 border-t border-slate-800/70 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-slate-400">
                                Meetings / Touchpoints ({edge.interactions?.length ?? 0})
                              </span>
                              <div className="flex items-center gap-2">
                                {edge.verificationStatus !== 'verified' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      verifyDirectoryRecord('relationships', edge.id, edge.relationshipType)
                                    }
                                    className="text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Verify</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInteractionRelId((prev) => (prev === edge.id ? null : edge.id))
                                  }
                                  className="text-blue-400 hover:text-blue-300 inline-flex items-center gap-1"
                                >
                                  <CalendarPlus className="w-3 h-3" />
                                  <span>+ Log Touchpoint</span>
                                </button>
                              </div>
                            </div>

                            {(edge.interactions ?? []).slice(0, 2).map((int) => (
                              <div key={int.id} className="text-[11px] text-slate-400 bg-[#0B0F19] px-2 py-1 rounded">
                                <span className="font-mono text-slate-500">{int.date}</span> ·{' '}
                                <span className="text-slate-300">{int.type}:</span> {int.summary}
                              </div>
                            ))}

                            {interactionRelId === edge.id && (
                              <form onSubmit={handleLogInteraction} className="p-2.5 rounded bg-[#0B0F19] border border-slate-700 space-y-2">
                                <div className="grid grid-cols-2 gap-2">
                                  <input
                                    type="date"
                                    value={intDate}
                                    onChange={(e) => setIntDate(e.target.value)}
                                    className="h-7 px-2 rounded bg-[#111726] border border-slate-700 text-[11px] text-slate-200 font-mono"
                                  />
                                  <select
                                    value={intType}
                                    onChange={(e) => setIntType(e.target.value as RelationshipInteraction['type'])}
                                    className="h-7 px-2 rounded bg-[#111726] border border-slate-700 text-[11px] text-slate-200"
                                  >
                                    <option value="Meeting">Meeting</option>
                                    <option value="Call">Call</option>
                                    <option value="Email">Email</option>
                                    <option value="Intro">Intro</option>
                                    <option value="Site Visit">Site Visit</option>
                                  </select>
                                </div>
                                <input
                                  value={intParticipants}
                                  onChange={(e) => setIntParticipants(e.target.value)}
                                  placeholder="Participants..."
                                  className="w-full h-7 px-2 rounded bg-[#111726] border border-slate-700 text-[11px] text-slate-200"
                                />
                                <input
                                  required
                                  value={intSummary}
                                  onChange={(e) => setIntSummary(e.target.value)}
                                  placeholder="Interaction summary..."
                                  className="w-full h-7 px-2 rounded bg-[#111726] border border-slate-700 text-[11px] text-slate-200"
                                />
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setInteractionRelId(null)}
                                    className="px-2 py-1 text-[11px] text-slate-400"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="submit"
                                    className="px-2.5 py-1 rounded bg-indigo-600 text-[11px] text-white font-medium"
                                  >
                                    Save
                                  </button>
                                </div>
                              </form>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-400 py-8 text-center">Select a node on the graph to inspect links.</div>
          )}
        </div>
      </div>

      {/* Entity Profile Drawer on Node Click */}
      <Drawer
        open={profileDrawerOpen && Boolean(selectedEntityProfile)}
        onClose={() => setProfileDrawerOpen(false)}
        title={selectedNode?.label ?? 'Entity Profile'}
        subtitle={selectedNode ? `${selectedNode.entityType} · ${selectedNode.sublabel}` : ''}
      >
        {selectedEntityProfile?.kind === 'Startup' && selectedEntityProfile.record && (
          <StartupProfileSummary
            startup={selectedEntityProfile.record}
            contacts={orgContacts.filter((c) => c.entityId === selectedEntityProfile.record!.id)}
            onOpenReadiness={() => {
              setSelectedStartupId(selectedEntityProfile.record!.id);
              setProfileDrawerOpen(false);
              setActivePage('startup-readiness');
            }}
            onOpenDirectory={() => {
              setProfileDrawerOpen(false);
              setActivePage('ecosystem-directory');
            }}
          />
        )}

        {selectedEntityProfile?.kind === 'Investor' && selectedEntityProfile.record && (
          <InvestorProfileSummary
            investor={selectedEntityProfile.record}
            contacts={orgContacts.filter((c) => c.entityId === selectedEntityProfile.record!.id)}
            onOpenInvestors={() => {
              setSelectedInvestorId(selectedEntityProfile.record!.id);
              setProfileDrawerOpen(false);
              setActivePage('investor-intelligence');
            }}
          />
        )}

        {selectedEntityProfile?.kind === 'Mentor' && selectedEntityProfile.record && (
          <MentorProfileSummary mentor={selectedEntityProfile.record} />
        )}

        {selectedEntityProfile?.kind === 'Partner' && selectedEntityProfile.record && (
          <PartnerProfileSummary partner={selectedEntityProfile.record} />
        )}

        {selectedEntityProfile?.kind === 'Programme Manager' && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-lg bg-[#0D1322] border border-slate-800 space-y-2">
              <div className="flex items-center gap-2 text-cyan-300 font-medium">
                <UserCheck className="w-4 h-4" />
                <span>Programme Manager Ownership</span>
              </div>
              <p className="text-slate-300">
                {selectedEntityProfile.name} manages startup portfolios and warm investor relationships for{' '}
                {activeOrg?.name}.
              </p>
            </div>
            <div>
              <div className="font-semibold text-slate-200 mb-2">Assigned Startups</div>
              <div className="space-y-2">
                {orgStartups
                  .filter((s) => s.assignedProgrammeManager === selectedEntityProfile.name)
                  .map((s) => (
                    <div key={s.id} className="p-3 rounded-lg bg-[#0D1322] border border-slate-800 flex items-center justify-between">
                      <div>
                        <div className="font-medium text-slate-100">{s.name}</div>
                        <div className="text-slate-400">{s.stage} · {s.sector}</div>
                      </div>
                      <span className="font-mono text-slate-200">{s.readinessScore}/100</span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Add / Edit Relationship Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRel ? 'Edit Ecosystem Relationship' : 'Add Ecosystem Relationship'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveRel} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Source Entity</label>
              <select
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              >
                {allNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    [{n.entityType}] {n.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Target Entity</label>
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              >
                {allNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    [{n.entityType}] {n.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Relationship Type</label>
              <select
                value={relType}
                onChange={(e) => setRelType(e.target.value as RelationshipType)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              >
                <option value="Warm Intro Path">Warm Intro Path</option>
                <option value="Mentor-of">Mentor-of</option>
                <option value="Pilot Partner">Pilot Partner</option>
                <option value="Co-investor">Co-investor</option>
                <option value="Advisory">Advisory</option>
                <option value="Program Support">Program Support</option>
                <option value="Government Grant / Sandbox">Government Grant / Sandbox</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Strength</label>
              <select
                value={strength}
                onChange={(e) => setStrength(e.target.value as 'Strong' | 'Moderate' | 'Exploratory')}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              >
                <option value="Strong">Strong</option>
                <option value="Moderate">Moderate</option>
                <option value="Exploratory">Exploratory</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Last Interaction Date</label>
              <input
                type="date"
                value={lastInteractionDate}
                onChange={(e) => setLastInteractionDate(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Introduced By</label>
              <input
                value={introducedBy}
                onChange={(e) => setIntroducedBy(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Relationship Owner (Team Member)</label>
              <input
                value={relationshipOwner}
                onChange={(e) => setRelationshipOwner(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Potential Warm Intro Route</label>
              <input
                value={warmIntroRoute}
                onChange={(e) => setWarmIntroRoute(e.target.value)}
                placeholder="e.g. Tariq → Rami Khoury → Mazen Darwish"
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Shared Connections (comma separated)</label>
              <input
                value={sharedConnectionsText}
                onChange={(e) => setSharedConnectionsText(e.target.value)}
                placeholder="e.g. Qatar Gulf Seed Fund, Lusail MedTech"
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 mb-1">Evidence / Relationship Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full p-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
              placeholder="Document the basis and history for this connection..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button type="button" onClick={() => setModalOpen(false)} className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300">
              Cancel
            </button>
            <button type="submit" className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium">
              Save Relationship
            </button>
          </div>
        </form>
      </Modal>
      {false && <Network />}
    </div>
  );
};

const StartupProfileSummary: React.FC<{
  startup: Startup;
  contacts: Array<{ id: string; fullName: string; roleTitle: string; email: string }>;
  onOpenReadiness: () => void;
  onOpenDirectory: () => void;
}> = ({ startup, contacts, onOpenReadiness, onOpenDirectory }) => (
  <div className="space-y-4 text-xs">
    <div className="flex items-center justify-between">
      <VerificationLabel status={startup.verificationStatus} />
      <span className="font-mono text-slate-400">Verified {formatShortDate(startup.lastVerifiedDate)}</span>
    </div>
    <p className="text-slate-300 leading-relaxed">{startup.summary}</p>
    <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-[#0D1322] border border-slate-800">
      <div><div className="text-slate-500">Founders</div><div className="text-slate-100 mt-0.5">{startup.founders.join(', ') || '—'}</div></div>
      <div><div className="text-slate-500">Programme Manager</div><div className="text-slate-100 mt-0.5">{startup.assignedProgrammeManager}</div></div>
      <div><div className="text-slate-500">Target Raise</div><div className="font-mono text-slate-100 mt-0.5">{formatUsd(startup.targetRaiseUsd)}</div></div>
      <div><div className="text-slate-500">Readiness Score</div><div className="font-mono text-slate-100 mt-0.5">{startup.readinessScore}/100</div></div>
      <div><div className="text-slate-500">ARR</div><div className="font-mono text-slate-100 mt-0.5">{formatUsd(startup.arrUsd)}</div></div>
      <div><div className="text-slate-500">Monthly Burn</div><div className="font-mono text-slate-100 mt-0.5">{formatUsd(startup.monthlyBurnUsd)}</div></div>
    </div>
    <div className="space-y-1.5">
      <div className="font-semibold text-slate-200">Product & Traction</div>
      <div className="text-slate-300">{startup.product || '—'}</div>
      <div className="text-slate-400">{startup.traction || '—'}</div>
    </div>
    {contacts.length > 0 && (
      <div className="space-y-1.5">
        <div className="font-semibold text-slate-200">Linked Contacts</div>
        {contacts.map((c) => (
          <div key={c.id} className="p-2.5 rounded bg-[#0D1322] border border-slate-800">
            <div className="font-medium text-slate-100">{c.fullName} · {c.roleTitle}</div>
            <div className="font-mono text-[11px] text-slate-400">{c.email}</div>
          </div>
        ))}
      </div>
    )}
    <div className="flex gap-2 pt-2 border-t border-slate-800">
      <button type="button" onClick={onOpenReadiness} className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium">
        Open Readiness Passport
      </button>
      <button type="button" onClick={onOpenDirectory} className="h-9 px-3.5 rounded-lg border border-slate-700 text-slate-200">
        View in Directory
      </button>
    </div>
  </div>
);

const InvestorProfileSummary: React.FC<{
  investor: Investor;
  contacts: Array<{ id: string; fullName: string; roleTitle: string; email: string }>;
  onOpenInvestors: () => void;
}> = ({ investor, contacts, onOpenInvestors }) => (
  <div className="space-y-4 text-xs">
    <div className="flex items-center justify-between">
      <VerificationLabel status={investor.verificationStatus} />
      <span className="font-mono text-slate-400">Verified {formatShortDate(investor.lastVerifiedDate)}</span>
    </div>
    <p className="text-slate-300 leading-relaxed">{investor.investmentThesis || investor.notes}</p>
    <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-[#0D1322] border border-slate-800">
      <div><div className="text-slate-500">Firm</div><div className="text-slate-100 mt-0.5">{investor.firm}</div></div>
      <div><div className="text-slate-500">Ticket Range</div><div className="font-mono text-slate-100 mt-0.5">{formatUsd(investor.ticketMinUsd)}–{formatUsd(investor.ticketMaxUsd)}</div></div>
      <div><div className="text-slate-500">Available Capacity</div><div className="font-mono text-slate-100 mt-0.5">{formatUsd(investor.availableCapacityUsd)}</div></div>
      <div><div className="text-slate-500">Stages</div><div className="text-slate-100 mt-0.5">{investor.investmentStages.join(', ')}</div></div>
      <div className="col-span-2"><div className="text-slate-500">Preferred Sectors</div><div className="text-slate-100 mt-0.5">{investor.preferredSectors.join(' · ') || '—'}</div></div>
      <div className="col-span-2"><div className="text-slate-500">Intro Preferences</div><div className="text-slate-300 mt-0.5">{investor.introductionPreferences}</div></div>
    </div>
    {contacts.length > 0 && (
      <div className="space-y-1.5">
        <div className="font-semibold text-slate-200">Contacts</div>
        {contacts.map((c) => (
          <div key={c.id} className="p-2.5 rounded bg-[#0D1322] border border-slate-800">
            <div className="font-medium text-slate-100">{c.fullName} · {c.roleTitle}</div>
            <div className="font-mono text-[11px] text-slate-400">{c.email}</div>
          </div>
        ))}
      </div>
    )}
    <button type="button" onClick={onOpenInvestors} className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium">
      Open Investor Intelligence
    </button>
  </div>
);

const MentorProfileSummary: React.FC<{ mentor: Mentor }> = ({ mentor }) => (
  <div className="space-y-4 text-xs">
    <div className="flex items-center justify-between">
      <VerificationLabel status={mentor.verificationStatus} />
      <span className="font-mono text-slate-400">Verified {formatShortDate(mentor.lastVerifiedDate)}</span>
    </div>
    <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-[#0D1322] border border-slate-800">
      <div><div className="text-slate-500">Affiliation</div><div className="text-slate-100 mt-0.5">{mentor.affiliation}</div></div>
      <div><div className="text-slate-500">Monthly Capacity</div><div className="font-mono text-slate-100 mt-0.5">{mentor.availabilityHoursPerMonth} hrs/mo</div></div>
      <div className="col-span-2"><div className="text-slate-500">Expertise</div><div className="text-slate-100 mt-0.5">{mentor.expertise.join(' · ')}</div></div>
    </div>
    {mentor.notes && <p className="text-slate-300 leading-relaxed">{mentor.notes}</p>}
  </div>
);

const PartnerProfileSummary: React.FC<{ partner: Partner }> = ({ partner }) => (
  <div className="space-y-4 text-xs">
    <div className="flex items-center justify-between">
      <VerificationLabel status={partner.verificationStatus} />
      <span className="font-mono text-slate-400">Verified {formatShortDate(partner.lastVerifiedDate)}</span>
    </div>
    <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-[#0D1322] border border-slate-800">
      <div><div className="text-slate-500">Category</div><div className="text-slate-100 mt-0.5">{partner.ecosystemCategory}</div></div>
      <div><div className="text-slate-500">Sector Focus</div><div className="text-slate-100 mt-0.5">{partner.sectorFocus}</div></div>
      <div className="col-span-2"><div className="text-slate-500">Mandate / Services</div><div className="text-slate-200 mt-0.5">{partner.servicesOrMandate || partner.notes || '—'}</div></div>
    </div>
  </div>
);
