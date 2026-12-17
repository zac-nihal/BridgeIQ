import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { useBridgeQ } from '../context/BridgeQContext';
import { Modal } from '../components/ui/Modal';
import { SemanticStatusText } from '../components/ui/StatusIndicator';
import { Milestone, OperatingPhase } from '../types/domain';
import { formatShortDate } from '../utils/formatters';

const PHASES: Array<{ phase: OperatingPhase; title: string; window: string }> = [
  { phase: 'MAP', title: 'Phase 1 · MAP', window: 'Days 1–30 · Ecosystem & Readiness Passports' },
  { phase: 'CONNECT', title: 'Phase 2 · CONNECT', window: 'Days 31–60 · Matching & Approved Introductions' },
  { phase: 'PROVE', title: 'Phase 3 · PROVE', window: 'Days 61–90 · Cliff Watch & Impact Reporting' },
];

export const ActionPlanPage: React.FC = () => {
  const { activeOrgId, orgMilestones, upsertMilestone, currentUser } = useBridgeQ();

  const [modalOpen, setModalOpen] = useState(false);
  const [phase, setPhase] = useState<OperatingPhase>('MAP');
  const [dayWindow, setDayWindow] = useState('Days 16–30');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [owner, setOwner] = useState(currentUser.name);
  const [dueDate, setDueDate] = useState('2026-12-15');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await upsertMilestone({
      organisationId: activeOrgId,
      phase,
      dayWindow,
      title: title.trim(),
      description: description.trim() || 'Programme milestone tracked in 90-day operating cadence.',
      owner: owner.trim() || currentUser.name,
      dueDate,
      status: 'Not Started',
      recordStatus: 'active',
    });
    setModalOpen(false);
    setTitle('');
    setDescription('');
  };

  const cycleStatus = async (m: Milestone, nextStatus: Milestone['status']) => {
    await upsertMilestone({ ...m, status: nextStatus });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400">Programme Execution Cadence · Days 1–90</div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 mt-1">90-Day Action Plan</h1>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Milestone</span>
        </button>
      </div>

      <div className="space-y-5">
        {PHASES.map(({ phase: p, title: pTitle, window: pWindow }) => {
          const items = orgMilestones.filter((m) => m.phase === p);
          const completed = items.filter((m) => m.status === 'Completed').length;
          const pct = items.length > 0 ? Math.round((completed / items.length) * 100) : 0;

          return (
            <div key={p} className="bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-100">{pTitle}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{pWindow}</div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="w-32 h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="font-mono text-xs text-slate-300 tabular-nums">
                    {completed}/{items.length} ({pct}%)
                  </span>
                </div>
              </div>

              <div className="divide-y divide-slate-800/70">
                {items.length === 0 ? (
                  <div className="p-6 text-xs text-slate-400 text-center">No milestones in this phase yet.</div>
                ) : (
                  items.map((m) => (
                    <div key={m.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono text-indigo-400">{m.dayWindow}</span>
                          <span className="text-slate-600">·</span>
                          <SemanticStatusText
                            tone={
                              m.status === 'Completed'
                                ? 'nominal'
                                : m.status === 'At Risk'
                                ? 'critical'
                                : m.status === 'In Progress'
                                ? 'accent'
                                : 'neutral'
                            }
                            label={m.status}
                          />
                          {m.linkedEntityCountLabel && (
                            <>
                              <span className="text-slate-600">·</span>
                              <span className="text-slate-400 font-mono">{m.linkedEntityCountLabel}</span>
                            </>
                          )}
                        </div>
                        <div className="text-sm font-semibold text-slate-100">{m.title}</div>
                        <p className="text-xs text-slate-400">{m.description}</p>
                        <div className="text-[11px] text-slate-500">
                          Owner: {m.owner} · Due {formatShortDate(m.dueDate)}
                        </div>
                      </div>

                      <select
                        value={m.status}
                        onChange={(e) => cycleStatus(m, e.target.value as Milestone['status'])}
                        aria-label={`Status for ${m.title}`}
                        className="h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-slate-200 shrink-0"
                      >
                        <option value="Not Started">Not Started</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                        <option value="At Risk">At Risk</option>
                      </select>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add 90-Day Action Plan Milestone">
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Phase</label>
              <select value={phase} onChange={(e) => setPhase(e.target.value as OperatingPhase)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100">
                <option value="MAP">MAP (Days 1–30)</option>
                <option value="CONNECT">CONNECT (Days 31–60)</option>
                <option value="PROVE">PROVE (Days 61–90)</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Day Window</label>
              <input value={dayWindow} onChange={(e) => setDayWindow(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
            </div>
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Milestone Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Description</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full p-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Owner</label>
              <input value={owner} onChange={(e) => setOwner(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Due Date</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button type="button" onClick={() => setModalOpen(false)} className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300">Cancel</button>
            <button type="submit" className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium">Save Milestone</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
