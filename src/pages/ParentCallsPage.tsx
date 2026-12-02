import { useMemo, useState } from 'react';
import { PhoneCall, PhoneOutgoing, CheckCircle2, PhoneMissed, Search } from 'lucide-react';
import { Button, Card, EmptyState, Input, Select, TableWrap, Td, Th } from '../components/ui';
import { PageHeader } from '../components/Sidebar';
import { useApp } from '../store/AppContext';
import type { CallStatus } from '../types';

function CallStatusBadge({ status }: { status: CallStatus }) {
  const map = {
    pending: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-500/20',
    calling: 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/20',
    completed: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
    'no-answer': 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
    cancelled: 'bg-slate-100 text-slate-500 ring-1 ring-inset ring-slate-400/30',
  } as const;
  const label = { pending: 'Pending', calling: 'Calling', completed: 'Completed', 'no-answer': 'No Answer', cancelled: 'Cancelled' } as const;
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${map[status]}`}>{label[status]}</span>;
}

export function ParentCallsPage() {
  const { callJobs, setCallJobStatus, addNote } = useApp();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return callJobs.filter((j) => {
      if (q && !`${j.studentName} ${j.parentName} ${j.parentPhone}`.toLowerCase().includes(q)) return false;
      if (statusFilter !== 'all' && j.status !== statusFilter) return false;
      return true;
    });
  }, [callJobs, search, statusFilter]);

  const stats = useMemo(() => ({
    pending: callJobs.filter((j) => j.status === 'pending').length,
    inProgress: callJobs.filter((j) => j.status === 'calling').length,
    completed: callJobs.filter((j) => j.status === 'completed').length,
    noAnswer: callJobs.filter((j) => j.status === 'no-answer').length,
  }), [callJobs]);

  return (
    <div className="space-y-6">
      <PageHeader title="Parent Calls" subtitle="Call-centre queue for verified absences. This is a demo — no real calls are placed." />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Card className="flex items-center gap-4 p-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-slate-600"><PhoneCall className="h-5 w-5" /></div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Pending</p>
            <p className="text-2xl font-bold text-slate-900">{stats.pending}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-4 p-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><PhoneOutgoing className="h-5 w-5" /></div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">In Progress</p>
            <p className="text-2xl font-bold text-slate-900">{stats.inProgress}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-4 p-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><CheckCircle2 className="h-5 w-5" /></div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Completed</p>
            <p className="text-2xl font-bold text-slate-900">{stats.completed}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-4 p-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-amber-50 text-amber-600"><PhoneMissed className="h-5 w-5" /></div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">No Answer</p>
            <p className="text-2xl font-bold text-slate-900">{stats.noAnswer}</p>
          </div>
        </Card>
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, parent, or phone..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div className="w-full lg:w-52">
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'all', label: 'All Statuses' },
                { value: 'pending', label: 'Pending' },
                { value: 'calling', label: 'Calling' },
                { value: 'completed', label: 'Completed' },
                { value: 'no-answer', label: 'No Answer' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState title="No call jobs found" description="Verified absences will appear here as call jobs in production." />
        ) : (
          <TableWrap>
            <thead className="bg-slate-50">
              <tr>
                <Th>Student</Th>
                <Th>Parent Phone</Th>
                <Th>Status</Th>
                <Th>Attempts</Th>
                <Th>Last Call</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((j) => (
                <tr key={j.id} className="align-top hover:bg-slate-50">
                  <Td>
                    <p className="font-medium text-slate-900">{j.studentName}</p>
                    <p className="text-xs text-slate-500">{j.className} · {j.section} · {j.parentName}</p>
                  </Td>
                  <Td className="font-mono text-xs">{j.parentPhone}</Td>
                  <Td><CallStatusBadge status={j.status} /></Td>
                  <Td>{j.attempts}</Td>
                  <Td>{j.lastCallTime ?? '—'}</Td>
                  <Td>
                    <div className="flex flex-col items-end gap-2">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button size="sm" variant="primary" onClick={() => setCallJobStatus(j.id, 'calling')} disabled={j.status === 'calling'}>
                          <PhoneOutgoing className="h-3.5 w-3.5" /> Start Call
                        </Button>
                        <Button size="sm" variant="success" onClick={() => setCallJobStatus(j.id, 'completed')} disabled={j.status !== 'calling' && j.status !== 'no-answer'}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Done
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => setCallJobStatus(j.id, 'no-answer')}>
                          No Answer
                        </Button>
                      </div>
                      <div className="flex w-full max-w-xs gap-2">
                        <Input
                          value={noteDrafts[j.id] ?? j.note}
                          onChange={(v) => setNoteDrafts((p) => ({ ...p, [j.id]: v }))}
                          placeholder="Add call note..."
                          className="py-1.5 text-xs"
                        />
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => addNote(j.id, noteDrafts[j.id] ?? j.note)}
                        >
                          Save
                        </Button>
                      </div>
                      {j.note && <p className="max-w-xs text-right text-xs italic text-slate-500">“{j.note}”</p>}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>
    </div>
  );
}
