"use client";

import React, { useState } from "react";
import { InternProfile, InternTask, TaskStatus } from "@/lib/types";
import {
  formatIndonesianDate,
  formatTaskPriority,
  formatTaskStatus,
} from "@/lib/ui-labels";
import {
  IconArrowLeft,
  IconArrowRight,
  IconCalendar,
  IconEdit,
  IconExternalLink,
  IconGrip,
  IconTrash,
  IconUser,
} from "@/components/ui/Icons";

const COLUMNS: {
  status: TaskStatus;
  internTitle: string;
  staffTitle: string;
  dotColor: string;
}[] = [
  {
    status: "TODO",
    internTitle: "Akan Dikerjakan",
    staffTitle: "Akan Dikerjakan",
    dotColor: "bg-[#64748B]",
  },
  {
    status: "IN_PROGRESS",
    internTitle: "Sedang Berjalan",
    staffTitle: "Sedang Berjalan",
    dotColor: "bg-[#0056A3]",
  },
  {
    status: "IN_REVIEW",
    internTitle: "Ditinjau Pembimbing",
    staffTitle: "Menunggu Review",
    dotColor: "bg-[#B45309]",
  },
  {
    status: "DONE",
    internTitle: "Selesai",
    staffTitle: "Selesai",
    dotColor: "bg-[#047857]",
  },
];

const STATUS_ORDER: TaskStatus[] = ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"];

export interface KanbanBoardProps {
  tasks: InternTask[];
  mode: "INTERN" | "STAFF";
  assigneeMap?: Record<string, string>;
  internOptions?: InternProfile[];
  updatingTaskId?: string | null;
  onMoveStatus: (taskId: string, nextStatus: TaskStatus) => Promise<void> | void;
  onUpdateDeliverable?: (taskId: string, deliverableUrl: string) => Promise<void> | void;
  onReassignIntern?: (taskId: string, internId: string) => Promise<void> | void;
  onEditTask?: (task: InternTask) => void;
  onDeleteTask?: (task: InternTask) => Promise<void> | void;
}

export function KanbanBoard({
  tasks,
  mode,
  assigneeMap = {},
  internOptions = [],
  updatingTaskId = null,
  onMoveStatus,
  onUpdateDeliverable,
  onReassignIntern,
  onEditTask,
  onDeleteTask,
}: KanbanBoardProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [draftLink, setDraftLink] = useState<string>("");

  const handleDragStart = (e: React.DragEvent<HTMLElement>, taskId: string) => {
    setDraggingId(taskId);
    e.dataTransfer.setData("text/plain", taskId);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent<HTMLElement>, colStatus: TaskStatus) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverCol !== colStatus) {
      setDragOverCol(colStatus);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLElement>, colStatus: TaskStatus) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null) && dragOverCol === colStatus) {
      setDragOverCol(null);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLElement>, targetStatus: TaskStatus) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData("text/plain") || draggingId;
    setDraggingId(null);
    setDragOverCol(null);
    if (!taskId) return;

    const currentTask = tasks.find((t) => t.id === taskId);
    if (!currentTask || currentTask.status === targetStatus) return;

    await onMoveStatus(taskId, targetStatus);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverCol(null);
  };

  const openDeliverableEditor = (task: InternTask) => {
    setEditingLinkId(task.id);
    setDraftLink(task.deliverableUrl || "");
  };

  const saveDeliverable = async (taskId: string) => {
    if (!onUpdateDeliverable) return;
    await onUpdateDeliverable(taskId, draftLink.trim());
    setEditingLinkId(null);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs text-[#475569]">
        <span className="font-medium">
          Geser kartu tugas ke kolom status berikutnya untuk memperbarui progres secara langsung, atau gunakan tombol panah pada kartu.
        </span>
        <span className="font-mono-num font-bold text-[#003366]">
          Total {tasks.length} tugas
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 items-start">
        {COLUMNS.map((col) => {
          const colTasks = tasks.filter((t) => t.status === col.status);
          const isDropTarget = dragOverCol === col.status && draggingId !== null;
          const colTitle = mode === "INTERN" ? col.internTitle : col.staffTitle;

          return (
            <section
              key={col.status}
              aria-label={`Kolom ${colTitle}`}
              onDragOver={(e) => handleDragOver(e, col.status)}
              onDragLeave={(e) => handleDragLeave(e, col.status)}
              onDrop={(e) => handleDrop(e, col.status)}
              className={`kanban-col flex min-h-[340px] min-w-0 flex-col p-3 ${
                isDropTarget ? "kanban-col-active" : ""
              }`}
            >
              <div className="mb-3 flex items-center justify-between gap-2 pb-2.5 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${col.dotColor}`} />
                  <h2 className="truncate text-sm font-bold text-[#131822]">
                    {colTitle}
                  </h2>
                </div>
                <span className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-white border border-[#CBD5E1] px-2 font-mono-num text-xs font-bold text-[#003366]">
                  {colTasks.length}
                </span>
              </div>

              <div className="flex flex-1 flex-col gap-3 min-w-0">
                {colTasks.map((task) => {
                  const priorityInfo = formatTaskPriority(task.priority);
                  const currentIdx = STATUS_ORDER.indexOf(task.status);
                  const prevStatus = currentIdx > 0 ? STATUS_ORDER[currentIdx - 1] : null;
                  const nextStatus =
                    currentIdx < STATUS_ORDER.length - 1
                      ? STATUS_ORDER[currentIdx + 1]
                      : null;
                  const isDragging = draggingId === task.id;
                  const isBusy = updatingTaskId === task.id;

                  const resolvedAssigneeId =
                    task.assignedToInternId || task.assignedToId || "";
                  const assigneeLabel = task.assignedToName
                    ? task.assignedToNim
                      ? `${task.assignedToName} (${task.assignedToNim})`
                      : task.assignedToName
                    : resolvedAssigneeId && assigneeMap[resolvedAssigneeId]
                    ? assigneeMap[resolvedAssigneeId]
                    : null;

                  return (
                    <article
                      key={task.id}
                      draggable={!isBusy}
                      onDragStart={(e) => handleDragStart(e, task.id)}
                      onDragEnd={handleDragEnd}
                      className={`kanban-card min-w-0 overflow-hidden p-3.5 cursor-grab active:cursor-grabbing ${
                        isDragging ? "kanban-card-dragging" : ""
                      } ${isBusy ? "opacity-60 pointer-events-none" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className={`pill ${priorityInfo.pillClass}`}>
                            {priorityInfo.label}
                          </span>
                          <span className="pill pill-neutral">{task.category}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {mode === "STAFF" && onEditTask && (
                            <button
                              type="button"
                              onClick={() => onEditTask(task)}
                              aria-label={`Ubah tugas ${task.title}`}
                              title="Ubah tugas"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#475569] hover:bg-[#F1F5F9] hover:text-[#003366]"
                            >
                              <IconEdit size={14} />
                            </button>
                          )}
                          {mode === "STAFF" && onDeleteTask && (
                            <button
                              type="button"
                              onClick={() => onDeleteTask(task)}
                              aria-label={`Hapus tugas ${task.title}`}
                              title="Hapus tugas"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#64748B] hover:bg-[#FFEDEA] hover:text-[#B91C1C]"
                            >
                              <IconTrash size={14} />
                            </button>
                          )}
                          <span
                            className="inline-flex h-7 w-5 items-center justify-center text-[#94A3B8]"
                            title="Geser kartu ke kolom lain"
                            aria-hidden="true"
                          >
                            <IconGrip size={15} />
                          </span>
                        </div>
                      </div>

                      {isDragging && (
                        <div className="mt-2 inline-flex rounded-md bg-[#EBF3FC] px-2 py-0.5 text-xs font-bold text-[#0056A3]">
                          Sedang digeser...
                        </div>
                      )}

                      <h3 className="mt-2.5 break-words text-sm font-bold leading-snug text-[#131822]">
                        {task.title}
                      </h3>

                      {task.description && (
                        <p className="mt-1.5 line-clamp-3 break-words text-xs leading-relaxed text-[#475569]">
                          {task.description}
                        </p>
                      )}

                      <div className="mt-3 space-y-2 text-xs text-[#475569]">
                        {mode === "STAFF" && (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <IconUser
                                size={14}
                                className={`shrink-0 ${
                                  assigneeLabel ? "text-[#0056A3]" : "text-[#B45309]"
                                }`}
                              />
                              <span
                                className={`truncate font-semibold ${
                                  assigneeLabel ? "text-[#1E293B]" : "text-[#B45309]"
                                }`}
                              >
                                {assigneeLabel || "Belum ditugaskan"}
                              </span>
                            </div>

                            {onReassignIntern && internOptions.length > 0 && !assigneeLabel && (
                              <select
                                aria-label={`Tugaskan ${task.title} ke mahasiswa magang`}
                                value=""
                                disabled={isBusy}
                                onChange={(e) => {
                                  if (e.target.value) {
                                    onReassignIntern(task.id, e.target.value);
                                  }
                                }}
                                className="w-full min-h-[34px] rounded-lg border border-[#FCD34D] bg-[#FFFBEB] px-2 text-xs font-semibold text-[#92400E]"
                              >
                                <option value="">+ Pilih mahasiswa magang...</option>
                                {internOptions.map((intern) => (
                                  <option key={intern.id} value={intern.id}>
                                    {intern.fullName} ({intern.nim})
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        )}
                        {mode === "INTERN" && task.createdBy && (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <IconUser size={14} className="shrink-0 text-[#64748B]" />
                            <span className="truncate">
                              Pembimbing: <strong className="text-[#1E293B]">{task.createdBy}</strong>
                            </span>
                          </div>
                        )}
                        {task.dueDate && (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <IconCalendar size={14} className="shrink-0 text-[#64748B]" />
                            <span className="truncate">
                              Tenggat: {formatIndonesianDate(task.dueDate)}
                            </span>
                          </div>
                        )}
                        {task.attachmentUrl && (
                          <a
                            href={task.attachmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 min-w-0 truncate text-xs font-semibold text-[#0056A3] hover:underline"
                          >
                            <IconExternalLink size={13} className="shrink-0" />
                            <span className="truncate">Buka Referensi Tugas</span>
                          </a>
                        )}
                      </div>

                      {/* Deliverable link section */}
                      {(task.deliverableUrl || onUpdateDeliverable) && (
                        <div className="mt-3 border-t border-[#F1F5F9] pt-2.5">
                          {editingLinkId === task.id ? (
                            <div className="space-y-2">
                              <input
                                type="url"
                                value={draftLink}
                                onChange={(e) => setDraftLink(e.target.value)}
                                placeholder="https://drive.google.com/..."
                                className="field !min-h-[38px] !text-xs"
                                aria-label="Tautan hasil kerja"
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => saveDeliverable(task.id)}
                                  className="btn-primary !min-h-[36px] !px-3 !text-xs flex-1"
                                >
                                  Simpan
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingLinkId(null)}
                                  className="btn-glass !min-h-[36px] !px-2.5 !text-xs"
                                >
                                  Batal
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2 min-w-0">
                              {task.deliverableUrl ? (
                                <a
                                  href={task.deliverableUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 min-w-0 truncate text-xs font-semibold text-[#0056A3] hover:underline"
                                >
                                  <IconExternalLink size={13} className="shrink-0" />
                                  <span className="truncate">Lihat Tautan Hasil</span>
                                </a>
                              ) : (
                                <span className="truncate text-xs text-[#64748B]">
                                  Belum ada tautan hasil
                                </span>
                              )}
                              {onUpdateDeliverable && (
                                <button
                                  type="button"
                                  onClick={() => openDeliverableEditor(task)}
                                  className="shrink-0 text-xs font-semibold text-[#003366] hover:underline"
                                >
                                  {task.deliverableUrl ? "Ubah" : "Lampirkan"}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Compact responsive card footer: guaranteed zero horizontal overflow */}
                      <div className="mt-3 flex items-center gap-1.5 border-t border-[#E2E8F0] pt-2.5 min-w-0">
                        <button
                          type="button"
                          disabled={!prevStatus || isBusy}
                          onClick={() => prevStatus && onMoveStatus(task.id, prevStatus)}
                          aria-label={
                            prevStatus
                              ? `Geser mundur ke ${formatTaskStatus(prevStatus).label}`
                              : "Sudah di kolom awal"
                          }
                          title={
                            prevStatus
                              ? `Mundur ke ${formatTaskStatus(prevStatus).label}`
                              : "Sudah di kolom awal"
                          }
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-[#1E293B] hover:border-[#003366] hover:text-[#003366] disabled:opacity-35"
                        >
                          <IconArrowLeft size={15} />
                        </button>

                        <select
                          aria-label={`Ubah status tugas ${task.title}`}
                          value={task.status}
                          disabled={isBusy}
                          onChange={(e) =>
                            onMoveStatus(task.id, e.target.value as TaskStatus)
                          }
                          className="h-9 min-w-0 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-2 text-xs font-semibold text-[#003366]"
                        >
                          {COLUMNS.map((c) => (
                            <option key={c.status} value={c.status}>
                              {mode === "INTERN" ? c.internTitle : c.staffTitle}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={!nextStatus || isBusy}
                          onClick={() => nextStatus && onMoveStatus(task.id, nextStatus)}
                          aria-label={
                            nextStatus
                              ? `Geser lanjut ke ${formatTaskStatus(nextStatus).label}`
                              : "Sudah di kolom akhir"
                          }
                          title={
                            nextStatus
                              ? `Lanjut ke ${formatTaskStatus(nextStatus).label}`
                              : "Sudah di kolom akhir"
                          }
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#93C5FD] bg-[#EBF3FC] text-[#003366] hover:border-[#003366] disabled:opacity-35"
                        >
                          <IconArrowRight size={15} />
                        </button>
                      </div>
                    </article>
                  );
                })}

                {isDropTarget ? (
                  <div className="flex min-h-[84px] items-center justify-center rounded-xl border-2 border-dashed border-[#0056A3] bg-white/80 p-4 text-center text-xs font-bold text-[#0056A3]">
                    Lepaskan kartu di area ini
                  </div>
                ) : colTasks.length === 0 ? (
                  <div className="flex min-h-[92px] items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-white/60 p-4 text-center text-xs text-[#64748B]">
                    Belum ada tugas pada kolom ini.
                  </div>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
