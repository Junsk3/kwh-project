"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { InternTask, PaginatedResponse, TaskStatus } from "@/lib/types";
import { apiFetchJson } from "@/lib/db-service";
import {
  formatIndonesianDate,
  formatTaskPriority,
  formatTaskStatus,
} from "@/lib/ui-labels";
import { useWorkspaceSession } from "@/components/layouts/SessionContext";
import { KanbanBoard } from "@/components/tasks/KanbanBoard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  IconClipboard,
  IconExternalLink,
  IconKanban,
  IconRefresh,
} from "@/components/ui/Icons";

export default function InternTasksPage() {
  const { session } = useWorkspaceSession();
  const [tasks, setTasks] = useState<InternTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"KANBAN" | "LIST">("KANBAN");
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await apiFetchJson<{ ok: boolean; data: PaginatedResponse<InternTask> }>(
      "/api/magang/tasks?limit=100"
    );
    if (!res.ok || !res.data?.data) {
      setErrorMsg(res.message || "Gagal memuat daftar tugas Anda.");
      setTasks([]);
    } else {
      setTasks(res.data.data.items);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const handleMoveStatus = async (taskId: string, nextStatus: TaskStatus) => {
    const prevTasks = tasks;
    setUpdatingTaskId(taskId);
    setErrorMsg(null);
    setNotice(null);
    setTasks((curr) =>
      curr.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t))
    );

    const res = await apiFetchJson<{ ok: boolean; task?: InternTask; message?: string }>(
      "/api/magang/tasks",
      {
        method: "PATCH",
        body: JSON.stringify({ id: taskId, status: nextStatus }),
      }
    );
    setUpdatingTaskId(null);

    if (!res.ok) {
      setTasks(prevTasks);
      setErrorMsg(res.message || "Gagal memperbarui status tugas.");
      return;
    }

    if (res.data?.task) {
      setTasks((curr) =>
        curr.map((t) => (t.id === taskId ? res.data!.task! : t))
      );
    }
    setNotice(
      `Status tugas diperbarui ke "${formatTaskStatus(nextStatus).label}".`
    );
  };

  const handleUpdateDeliverable = async (taskId: string, deliverableUrl: string) => {
    setUpdatingTaskId(taskId);
    setErrorMsg(null);
    setNotice(null);
    const res = await apiFetchJson<{ ok: boolean; task?: InternTask; message?: string }>(
      "/api/magang/tasks",
      {
        method: "PATCH",
        body: JSON.stringify({ id: taskId, deliverableUrl }),
      }
    );
    setUpdatingTaskId(null);

    if (!res.ok) {
      setErrorMsg(res.message || "Gagal menyimpan tautan hasil kerja.");
      return;
    }

    if (res.data?.task) {
      setTasks((curr) =>
        curr.map((t) => (t.id === taskId ? res.data!.task! : t))
      );
    }
    setNotice("Tautan hasil kerja berhasil disimpan.");
  };

  const todoCount = tasks.filter((t) => t.status === "TODO").length;
  const inProgressCount = tasks.filter((t) => t.status === "IN_PROGRESS").length;
  const inReviewCount = tasks.filter((t) => t.status === "IN_REVIEW").length;
  const doneCount = tasks.filter((t) => t.status === "DONE").length;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#131822]">
            Tugas Saya
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Halo, <strong className="text-[#131822]">{session?.fullName}</strong>. Geser kartu tugas di bawah ini saat progres pekerjaan Anda berpindah tahap.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            ariaLabel="Tampilan tugas"
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: "KANBAN", label: "Papan Kanban" },
              { value: "LIST", label: "Daftar Tabel" },
            ]}
          />
          <button
            type="button"
            onClick={loadTasks}
            className="btn-glass !px-3.5"
            aria-label="Muat ulang tugas"
          >
            <IconRefresh size={16} />
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Akan Dikerjakan", count: todoCount, accent: "text-[#334155]" },
          { label: "Sedang Berjalan", count: inProgressCount, accent: "text-[#0056A3]" },
          { label: "Ditinjau Pembimbing", count: inReviewCount, accent: "text-[#B45309]" },
          { label: "Selesai", count: doneCount, accent: "text-[#047857]" },
        ].map((kpi) => (
          <div key={kpi.label} className="surface-solid p-4">
            <div className="text-xs font-semibold text-[#64748B]">{kpi.label}</div>
            <div className={`mt-1 font-mono-num text-2xl font-extrabold ${kpi.accent}`}>
              {kpi.count}
            </div>
          </div>
        ))}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#FCA5A5] bg-[#FFEDEA] px-4 py-3 text-xs font-semibold text-[#831C1E]"
        >
          {errorMsg}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-[#6EE7B7] bg-[#DCFAE5] px-4 py-3 text-xs font-semibold text-[#04250E]"
        >
          {notice}
        </div>
      )}

      {loading ? (
        <div className="surface-solid p-8 text-center text-sm font-semibold text-[#003366]">
          Memuat papan tugas Anda...
        </div>
      ) : tasks.length === 0 ? (
        <div className="surface-solid p-8">
          <EmptyState
            icon={<IconKanban size={24} />}
            title="Belum Ada Tugas yang Didelegasikan"
            description="Saat staf atau pembimbing Biro Kewirausahaan menugaskan pekerjaan kepada Anda, kartu tugas akan muncul otomatis di papan ini."
            action={
              <Link href="/magang/logbook" className="btn-primary">
                <IconClipboard size={16} />
                <span>Isi Logbook Harian</span>
              </Link>
            }
          />
        </div>
      ) : viewMode === "KANBAN" ? (
        <KanbanBoard
          tasks={tasks}
          mode="INTERN"
          updatingTaskId={updatingTaskId}
          onMoveStatus={handleMoveStatus}
          onUpdateDeliverable={handleUpdateDeliverable}
        />
      ) : (
        <div className="surface-solid overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold uppercase tracking-wider text-[#475569]">
                <tr>
                  <th className="px-4 py-3.5">Tugas</th>
                  <th className="px-4 py-3.5">Prioritas</th>
                  <th className="px-4 py-3.5">Tenggat</th>
                  <th className="px-4 py-3.5">Tautan Hasil</th>
                  <th className="px-4 py-3.5">Status Progres</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {tasks.map((task) => {
                  const priorityInfo = formatTaskPriority(task.priority);
                  return (
                    <tr key={task.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-[#131822]">{task.title}</div>
                        <div className="text-xs text-[#64748B]">
                          {task.category} · Pembimbing: {task.createdBy}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`pill ${priorityInfo.pillClass}`}>
                          {priorityInfo.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#475569]">
                        {task.dueDate ? formatIndonesianDate(task.dueDate) : "-"}
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {task.deliverableUrl ? (
                          <a
                            href={task.deliverableUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#0056A3] hover:underline"
                          >
                            <IconExternalLink size={13} />
                            <span>Buka Tautan</span>
                          </a>
                        ) : (
                          <span className="text-[#94A3B8]">Belum dilampirkan</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <select
                          aria-label={`Ubah status ${task.title}`}
                          value={task.status}
                          disabled={updatingTaskId === task.id}
                          onChange={(e) =>
                            handleMoveStatus(task.id, e.target.value as TaskStatus)
                          }
                          className="field !min-h-[38px] !py-1 !text-xs max-w-[180px]"
                        >
                          <option value="TODO">Akan Dikerjakan</option>
                          <option value="IN_PROGRESS">Sedang Berjalan</option>
                          <option value="IN_REVIEW">Ditinjau Pembimbing</option>
                          <option value="DONE">Selesai</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
