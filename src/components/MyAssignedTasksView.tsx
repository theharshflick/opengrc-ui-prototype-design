import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardList, Upload, X } from 'lucide-react';
import type { AssignedTaskItem, ControlItem, EvidenceItem } from '../types/grc';
import { formatFileSize, resolveControlForRecord } from '../utils/testing';
import {
  EmptyState,
  FormField,
  INPUT_CLASS,
  StatusBadge,
} from './ui/DesignSystem';
import type { BadgeTone } from './ui/DesignSystem';

interface MyAssignedTasksViewProps {
  tasks: AssignedTaskItem[];
  controls: ControlItem[];
  evidenceItems?: EvidenceItem[];
  onSubmitTask: (taskId: string) => void;
  onSubmitEvidence?: (
    evidenceId: string,
    payload: { fileName: string; fileSize: string; submissionNote: string },
  ) => void;
}

type TaskFilterTab = 'All' | AssignedTaskItem['status'];

const PRIORITY_TONE: Record<AssignedTaskItem['priority'], BadgeTone> = {
  High: 'danger',
  Medium: 'warning',
  Low: 'success',
};

const TASK_STATUS_TONE: Record<AssignedTaskItem['status'], BadgeTone> = {
  Pending: 'warning',
  'In Progress': 'info',
  'Under Review': 'indigo',
  Submitted: 'success',
};

const FILTER_TABS: TaskFilterTab[] = [
  'All',
  'Pending',
  'In Progress',
  'Under Review',
  'Submitted',
];

export function MyAssignedTasksView({
  tasks,
  controls,
  evidenceItems = [],
  onSubmitTask,
  onSubmitEvidence,
}: MyAssignedTasksViewProps) {
  const [statusFilter, setStatusFilter] = useState<TaskFilterTab>('All');
  const [activeEvidenceTask, setActiveEvidenceTask] =
    useState<AssignedTaskItem | null>(null);
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState('');
  const [submissionNote, setSubmissionNote] = useState('');
  const [formErrors, setFormErrors] = useState<{
    fileName?: string;
    submissionNote?: string;
  }>({});

  const filteredTasks = useMemo(
    () =>
      statusFilter === 'All'
        ? tasks
        : tasks.filter((t) => t.status === statusFilter),
    [tasks, statusFilter],
  );

  const activeEvidenceRecord = useMemo(
    () =>
      activeEvidenceTask?.evidenceId
        ? evidenceItems.find((e) => e.id === activeEvidenceTask.evidenceId) ??
          null
        : null,
    [activeEvidenceTask, evidenceItems],
  );

  useEffect(() => {
    if (!activeEvidenceTask) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveEvidenceTask(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeEvidenceTask]);

  const openInlineEvidenceModal = (task: AssignedTaskItem) => {
    const linked = task.evidenceId
      ? evidenceItems.find((e) => e.id === task.evidenceId)
      : undefined;
    setFileName(linked?.fileName ?? '');
    setFileSize(linked?.fileSize ?? '');
    setSubmissionNote(linked?.submissionNote ?? '');
    setFormErrors({});
    setActiveEvidenceTask(task);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setFileSize(formatFileSize(file.size));
    if (formErrors.fileName) {
      setFormErrors((prev) => ({ ...prev, fileName: undefined }));
    }
  };

  const handleInlineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEvidenceTask?.evidenceId || !onSubmitEvidence) return;
    const nextErrors: { fileName?: string; submissionNote?: string } = {};
    if (!fileName.trim()) {
      nextErrors.fileName = 'Select a file or enter a file name.';
    }
    if (!submissionNote.trim()) {
      nextErrors.submissionNote = 'Add a short note describing this submission.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }
    onSubmitEvidence(activeEvidenceTask.evidenceId, {
      fileName: fileName.trim(),
      fileSize: fileSize.trim() || '—',
      submissionNote: submissionNote.trim(),
    });
    setActiveEvidenceTask(null);
  };

  const handleSubmitTask = (task: AssignedTaskItem) => {
    if (task.status !== 'Pending' && task.status !== 'In Progress') return;
    if (task.evidenceId && onSubmitEvidence) {
      openInlineEvidenceModal(task);
      return;
    }
    onSubmitTask(task.id);
  };

  const pendingCount = tasks.filter(
    (t) => t.status === 'Pending' || t.status === 'In Progress',
  ).length;

  return (
    <div className="space-y-5">
      {/* Status filter toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E7ECE9] bg-white p-3 sm:gap-3 sm:p-4">
        <div className="no-scrollbar flex w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-xl bg-[#F3F6F4] p-1 sm:w-auto sm:flex-wrap">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                statusFilter === tab
                  ? 'bg-white text-[#141F1A] shadow-sm'
                  : 'text-[#52615A] hover:text-[#141F1A]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[12.5px] text-[#6C7B74] tabular-nums sm:text-[13px]">
          <span>{filteredTasks.length} assigned</span>
          <span className="text-[#C5D0CA]" aria-hidden="true">
            ·
          </span>
          <span className="font-medium text-[#118253]">
            {pendingCount} action needed
          </span>
        </div>
      </div>

      {/* Scoped tasks table (zero horizontal scroll + mobile stacked cards) */}
      <section className="overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)]">
        <div className="flex flex-wrap items-baseline justify-between gap-1.5 border-b border-[#ECEFED] px-4 py-3.5 sm:gap-2 sm:px-5 sm:py-4">
          <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[#141F1A] sm:text-[16.5px]">
            Assigned to You
          </h2>
          <p className="text-[12px] text-[#6C7B74] tabular-nums sm:text-[12.5px]">
            Only tasks assigned to your contributor preview
          </p>
        </div>

        <div key={statusFilter} className="animate-tab-enter">
        {filteredTasks.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No tasks in this status"
            description="No assigned tasks match the selected filter. Switch back to All to review your current queue."
            actionLabel="Show All Tasks"
            onAction={() => setStatusFilter('All')}
          />
        ) : (
          <>
            {/* Desktop & Tablet Table — zero horizontal scroll */}
            <div className="hidden overflow-x-auto subtle-scroll md:block">
              <table className="w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#ECEFED] bg-[#F7F9F8] text-[11px] font-semibold text-[#5C6B64]">
                    <th className="w-[35%] py-2.5 pl-4 pr-2 lg:w-[33%]">
                      Task Name
                    </th>
                    <th className="hidden px-2 py-2.5 lg:table-cell lg:w-[19%]">
                      Related Project
                    </th>
                    <th className="w-[13%] px-1.5 py-2.5 lg:w-[10%]">
                      Priority
                    </th>
                    <th className="w-[15%] px-1.5 py-2.5 lg:w-[12%]">
                      Status
                    </th>
                    <th className="w-[15%] px-1.5 py-2.5 text-right lg:w-[11%]">
                      Due Date
                    </th>
                    <th className="w-[22%] py-2.5 pl-1.5 pr-4 text-right lg:w-[15%]">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0] text-[12.5px]">
                  {filteredTasks.map((task) => {
                    const canSubmit =
                      task.status === 'Pending' ||
                      task.status === 'In Progress';
                    const liveControl = resolveControlForRecord(
                      controls,
                      task.controlId,
                      task.controlCode,
                    );
                    const displayControlCode =
                      liveControl?.code ?? task.controlCode;

                    return (
                      <tr
                        key={task.id}
                        className="align-middle transition-colors hover:bg-[#F6FAF8]"
                      >
                        <td className="min-w-0 py-3 pl-4 pr-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="shrink-0 font-mono text-[11.5px] font-semibold text-[#118253] tabular-nums">
                              {task.referenceCode}
                            </span>
                            <span
                              title={task.title}
                              className="truncate font-medium text-[#141F1A]"
                            >
                              {task.title}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-[#6C7B74]">
                            {task.taskType}
                            <span
                              className="mx-1.5 text-[#C1CCC6]"
                              aria-hidden="true"
                            >
                              ·
                            </span>
                            <span className="font-mono">
                              {displayControlCode}
                            </span>
                            <span className="lg:hidden">
                              <span
                                className="mx-1.5 text-[#C1CCC6]"
                                aria-hidden="true"
                              >
                                ·
                              </span>
                              {task.relatedProject}
                            </span>
                          </p>
                        </td>
                        <td className="hidden min-w-0 px-2 py-3 text-[12.5px] text-[#37463F] lg:table-cell">
                          <span
                            title={task.relatedProject}
                            className="block truncate"
                          >
                            {task.relatedProject}
                          </span>
                        </td>
                        <td className="px-1.5 py-3">
                          <StatusBadge
                            label={task.priority}
                            tone={PRIORITY_TONE[task.priority]}
                          />
                        </td>
                        <td className="px-1.5 py-3">
                          <StatusBadge
                            label={task.status}
                            tone={TASK_STATUS_TONE[task.status]}
                          />
                        </td>
                        <td className="whitespace-nowrap px-1.5 py-3 text-right font-mono text-[11.5px] text-[#52615A] tabular-nums">
                          {task.dueDate}
                        </td>
                        <td className="py-3 pl-1.5 pr-4 text-right">
                          {canSubmit ? (
                            <button
                              type="button"
                              onClick={() => handleSubmitTask(task)}
                              className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-[#118253] px-2.5 py-1.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
                            >
                              <Upload
                                className="h-3.5 w-3.5 shrink-0"
                                strokeWidth={2.2}
                              />
                              <span>
                                {task.evidenceId
                                  ? 'Submit Evidence'
                                  : 'Submit Update'}
                              </span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center justify-end gap-1 whitespace-nowrap text-[11.5px] font-medium text-[#6C7B74]">
                              {task.status === 'Submitted' && (
                                <CheckCircle2
                                  className="h-3.5 w-3.5 shrink-0 text-[#118253]"
                                  strokeWidth={2.2}
                                />
                              )}
                              <span>
                                {task.status === 'Submitted'
                                  ? 'Submitted'
                                  : 'Awaiting review'}
                              </span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="divide-y divide-[#EEF2F0] md:hidden">
              {filteredTasks.map((task) => {
                const canSubmit =
                  task.status === 'Pending' || task.status === 'In Progress';
                const liveControl = resolveControlForRecord(
                  controls,
                  task.controlId,
                  task.controlCode,
                );
                const displayControlCode =
                  liveControl?.code ?? task.controlCode;

                return (
                  <article key={task.id} className="space-y-2.5 px-4 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11.5px] font-semibold text-[#118253] tabular-nums">
                        {task.referenceCode}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge
                          label={task.priority}
                          tone={PRIORITY_TONE[task.priority]}
                        />
                        <StatusBadge
                          label={task.status}
                          tone={TASK_STATUS_TONE[task.status]}
                        />
                      </div>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium leading-snug text-[#141F1A]">
                        {task.title}
                      </p>
                      <p className="mt-1 text-[11.5px] text-[#6C7B74]">
                        {task.taskType}
                        <span
                          className="mx-1.5 text-[#C1CCC6]"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                        <span className="font-mono">{displayControlCode}</span>
                        <span
                          className="mx-1.5 text-[#C1CCC6]"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                        {task.relatedProject}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <span className="font-mono text-[11.5px] text-[#52615A] tabular-nums">
                        Due {task.dueDate}
                      </span>
                      {canSubmit ? (
                        <button
                          type="button"
                          onClick={() => handleSubmitTask(task)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#118253] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#0C6842]"
                        >
                          <Upload className="h-3.5 w-3.5" strokeWidth={2.2} />
                          {task.evidenceId
                            ? 'Submit Evidence'
                            : 'Submit Update'}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#6C7B74]">
                          {task.status === 'Submitted' && (
                            <CheckCircle2
                              className="h-3.5 w-3.5 text-[#118253]"
                              strokeWidth={2.2}
                            />
                          )}
                          {task.status === 'Submitted'
                            ? 'Submitted'
                            : 'Awaiting review'}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
        </div>
      </section>

      {activeEvidenceTask && (
        <div
          className="animate-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-[#141F1A]/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="my-actions-submit-title"
          onClick={() => setActiveEvidenceTask(null)}
        >
          <div
            className="animate-modal-enter flex max-h-[90dvh] w-full max-w-[520px] flex-col overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#ECEFED] px-5 py-4">
              <div className="min-w-0">
                <p className="font-mono text-[11.5px] font-semibold text-[#118253]">
                  {activeEvidenceTask.referenceCode}
                  {activeEvidenceRecord ? ` · ${activeEvidenceRecord.controlCode}` : ''}
                </p>
                <h2
                  id="my-actions-submit-title"
                  className="mt-0.5 text-[16px] font-semibold tracking-[-0.015em] text-[#141F1A]"
                >
                  Submit Evidence (Demo Preview)
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#5C6B64]">
                  {activeEvidenceTask.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveEvidenceTask(null)}
                aria-label="Close submission dialog"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#5C6B64] hover:bg-[#F3F6F4] hover:text-[#141F1A]"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>

            <form
              noValidate
              onSubmit={handleInlineSubmit}
              className="subtle-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="my-action-file-picker"
                  className="block text-[13px] font-medium text-[#2A3831]"
                >
                  Select file (simulated metadata only)
                </label>
                <input
                  id="my-action-file-picker"
                  type="file"
                  onChange={handleFileChange}
                  className="block w-full rounded-xl border border-dashed border-[#C7D3CC] bg-[#FAFBFB] px-3 py-2 text-[12.5px] text-[#37463F] file:mr-3 file:rounded-lg file:border-0 file:bg-[#ECF7F1] file:px-3 file:py-1.5 file:text-[12px] file:font-semibold file:text-[#0B6B42] hover:file:bg-[#D9F1E4]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <FormField
                    id="my-action-filename"
                    label="File name"
                    error={formErrors.fileName}
                  >
                    <input
                      id="my-action-filename"
                      type="text"
                      value={fileName}
                      onChange={(e) => {
                        setFileName(e.target.value);
                        if (formErrors.fileName) {
                          setFormErrors((prev) => ({
                            ...prev,
                            fileName: undefined,
                          }));
                        }
                      }}
                      placeholder="e.g. bridge-letter-2026.pdf"
                      className={`${INPUT_CLASS} font-mono text-[12.5px]`}
                    />
                  </FormField>
                </div>
                <FormField id="my-action-filesize" label="File size">
                  <input
                    id="my-action-filesize"
                    type="text"
                    value={fileSize}
                    onChange={(e) => setFileSize(e.target.value)}
                    placeholder="e.g. 420 KB"
                    className={`${INPUT_CLASS} font-mono text-[12.5px]`}
                  />
                </FormField>
              </div>

              <FormField
                id="my-action-note"
                label="Submission note (required)"
                error={formErrors.submissionNote}
              >
                <textarea
                  id="my-action-note"
                  rows={3}
                  value={submissionNote}
                  onChange={(e) => {
                    setSubmissionNote(e.target.value);
                    if (formErrors.submissionNote) {
                      setFormErrors((prev) => ({
                        ...prev,
                        submissionNote: undefined,
                      }));
                    }
                  }}
                  placeholder="Describe the attached artifact or action taken..."
                  className={`${INPUT_CLASS} h-auto py-2.5`}
                />
              </FormField>

              <p className="text-[11.5px] text-[#6C7B74]">
                Frontend prototype only — no file is uploaded to a server or stored in a database.
              </p>

              <div className="flex items-center justify-end gap-2 border-t border-[#ECEFED] pt-3">
                <button
                  type="button"
                  onClick={() => setActiveEvidenceTask(null)}
                  className="rounded-xl border border-[#DFE6E2] bg-white px-4 py-2 text-[13px] font-medium text-[#2A3831] hover:bg-[#F3F6F4]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#118253] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0C6842]"
                >
                  Submit Evidence
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
