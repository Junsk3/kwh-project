"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  InternProfile,
  InternTask,
  PaginatedResponse,
  TaskPriority,
  TaskStatus,
} from "@/lib/types";
import { apiFetchJson } from "@/lib/db-service";
import { formatTaskStatus } from "@/lib/ui-labels";
import { KanbanBoard } from "@/components/tasks/KanbanBoard";
import { ModalShell } from "@/components/ui/ModalShell";
import { IconKanban, IconPlus, IconRefresh } from "@/components/ui/Icons";

export default function StaffTasksKanbanPage() {
  const [tasks, setTasks] = useState<InternTask[]>([]);
  const [interns, setInterns] = useState<InternProfile[]>([]);
  const [internFilter, setInternFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "positive" | "negative"; text: string } | null>(
    null
  );

  // Create / Edit task modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<InternTask | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedToInternId, setAssignedToInternId] = useState("");
  const [category, setCategory] = useState<InternTask["category"]>("Operasional");
  const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
  const [dueDate, setDueDate] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [savingTask, setSavingTask] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams({ limit: "100" });
    if (internFilter) qs.set("internId", internFilter);

    const [taskRes, dirRes] = await Promise.all([
      apiFetchJson<{ ok: boolean; data: PaginatedResponse<InternTask> }>(
        `/api/magang/tasks?${qs.toString()}`
      ),
      apiFetchJson<{ ok: boolean; interns: InternProfile[] }>("/api/staf/directory"),
    ]);

    if (taskRes.ok && taskRes.data?.data) {
      setTasks(taskRes.data.data.items);
    } else {
      setBanner({
        tone: "negative",
        text: taskRes.message || "Gagal memuat papan tugas.",
      });
    }
    if (dirRes.ok && dirRes.data?.interns) {
      setInterns(dirRes.data.interns);
    }
    setLoading(false);
  }, [internFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const assigneeMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const intern of interns) {
      map[intern.id] = `${intern.fullName} (${intern.nim})`;
    }
    return map;
  }, [interns]);

  const openCreateModal = () => {
    setEditingTask(null);
    setModalError(null);
    setTitle("");
    setDescription("");
    setAssignedToInternId(internFilter || (interns.length === 1 ? interns[0].id : ""));
    setCategory("Operasional");
    setPriority("MEDIUM");
    setDueDate("");
    setAttachmentUrl("");
    setModalOpen(true);
  };

  const openEditModal = (task: InternTask) => {
    setEditingTask(task);
    setModalError(null);
    setTitle(task.title);
    setDescription(task.description || "");
    setAssignedToInternId(task.assignedToInternId || task.assignedToId || "");
    setCategory(task.category);
    setPriority(task.priority);
    setDueDate(task.dueDate ? task.dueDate.slice(0, 10) : "");
    setAttachmentUrl(task.attachmentUrl || "");
    setModalOpen(true);
  };

  const handleMoveStatus = async (taskId: string, nextStatus: TaskStatus) => {
    const prev = tasks;
    setUpdatingTaskId(taskId);
    setBanner(null);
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
      setTasks(prev);
      setBanner({ tone: "negative", text: res.message || "Gagal memperbarui status tugas." });
      return;
    }

    if (res.data?.task) {
      setTasks((curr) =>
        curr.map((t) => (t.id === taskId ? res.data!.task! : t))
      );
    }
    setBanner({
      tone: "positive",
      text: `Status tugas diperbarui menjadi "${formatTaskStatus(nextStatus).label}".`,
    });
  };

  const handleReassignIntern = async (taskId: string, internId: string) => {
    setUpdatingTaskId(taskId);
    setBanner(null);
    const res = await apiFetchJson<{ ok: boolean; task?: InternTask; message?: string }>(
      "/api/magang/tasks",
      {
        method: "PATCH",
        body: JSON.stringify({ id: taskId, assignedToInternId: internId }),
      }
    );
    setUpdatingTaskId(null);

    if (!res.ok) {
      setBanner({
        tone: "negative",
        text: res.message || "Gagal menetapkan mahasiswa magang penanggung jawab.",
      });
      return;
    }

    if (res.data?.task) {
      setTasks((curr) =>
        curr.map((t) => (t.id === taskId ? res.data!.task! : t))
      );
    }
    const assignedLabel = assigneeMap[internId] || "mahasiswa magang terpilih";
    setBanner({
      tone: "positive",
      text: `Tugas berhasil ditugaskan ke ${assignedLabel}.`,
    });
  };

  const handleDeleteTask = async (task: InternTask) => {
    if (!window.confirm(`Hapus tugas "${task.title}"?`)) return;
    setUpdatingTaskId(task.id);
    setBanner(null);
    const res = await apiFetchJson<{ ok: boolean; message?: string }>(
      `/api/magang/tasks?id=${encodeURIComponent(task.id)}`,
      { method: "DELETE" }
    );
    setUpdatingTaskId(null);

    if (!res.ok) {
      setBanner({ tone: "negative", text: res.message || "Gagal menghapus tugas." });
      return;
    }

    setTasks((curr) => curr.filter((t) => t.id !== task.id));
    setBanner({ tone: "positive", text: res.message || "Tugas berhasil dihapus." });
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    if (!title.trim()) {
      setModalError("Judul tugas wajib diisi.");
      return;
    }
    if (!assignedToInternId) {
      setModalError("Pilih mahasiswa magang penanggung jawab agar tugas tampil di akunnya.");
      return;
    }

    setSavingTask(true);
    setBanner(null);
    const res = await apiFetchJson<{ ok: boolean; task?: InternTask; message?: string }>(
      "/api/magang/tasks",
      {
        method: editingTask ? "PATCH" : "POST",
        body: JSON.stringify({
          ...(editingTask ? { id: editingTask.id } : {}),
          title: title.trim(),
          description: description.trim(),
          assignedToInternId,
          category,
          priority,
          dueDate: dueDate || "",
          attachmentUrl: attachmentUrl.trim(),
        }),
      }
    );
    setSavingTask(false);

    if (!res.ok) {
      setModalError(res.message || "Gagal menyimpan tugas.");
      return;
    }

    setModalOpen(false);
    setEditingTask(null);
    setBanner({
      tone: "positive",
      text: editingTask
        ? "Perubahan tugas berhasil disimpan."
        : `Tugas baru berhasil didelegasikan ke ${assigneeMap[assignedToInternId] || "mahasiswa magang"}.`,
    });
    await loadData();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#131822]">
            Papan Tugas Tim Magang
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Delegasikan tugas operasional dan geser kartu antar kolom untuk memantau serta menyetujui penyelesaian pekerjaan mahasiswa magang.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter mahasiswa magang"
            value={internFilter}
            onChange={(e) => setInternFilter(e.target.value)}
            className="field !w-auto min-w-[200px]"
          >
            <option value="">Semua Mahasiswa Magang</option>
            {interns.map((intern) => (
              <option key={intern.id} value={intern.id}>
                {intern.fullName} ({intern.nim})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={loadData}
            aria-label="Segarkan papan tugas"
            className="btn-glass !px-3.5"
          >
            <IconRefresh size={16} />
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="btn-primary"
          >
            <IconPlus size={16} />
            <span>Delegasikan Tugas Baru</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            banner.tone === "positive"
              ? "border-[#6EE7B7] bg-[#DCFAE5] text-[#04250E]"
              : "border-[#FCA5A5] bg-[#FFEDEA] text-[#831C1E]"
          }`}
        >
          {banner.text}
        </div>
      )}

      {loading ? (
        <div className="surface-solid p-8 text-center text-sm font-semibold text-[#003366]">
          Memuat papan tugas tim magang...
        </div>
      ) : (
        <KanbanBoard
          tasks={tasks}
          mode="STAFF"
          assigneeMap={assigneeMap}
          internOptions={interns}
          updatingTaskId={updatingTaskId}
          onMoveStatus={handleMoveStatus}
          onReassignIntern={handleReassignIntern}
          onEditTask={openEditModal}
          onDeleteTask={handleDeleteTask}
        />
      )}

      {modalOpen && (
        <ModalShell
          onClose={() => setModalOpen(false)}
          maxWidthClass="max-w-xl"
          titleId="create-task-modal-title"
          badge={
            <span className="pill pill-brand">
              <IconKanban size={13} /> {editingTask ? "Ubah Tugas" : "Delegasi Tugas"}
            </span>
          }
          title={editingTask ? "Ubah Detail & Penanggung Jawab Tugas" : "Delegasikan Tugas Baru"}
          subtitle="Kartu tugas akan langsung tampil pada papan kerja mahasiswa magang yang dipilih."
        >
          <form onSubmit={handleSaveTask} className="space-y-4">
            {modalError && (
              <div
                role="alert"
                className="rounded-xl border border-[#FCA5A5] bg-[#FFEDEA] px-4 py-3 text-xs font-semibold text-[#831C1E]"
              >
                {modalError}
              </div>
            )}

            <div>
              <label htmlFor="task-title" className="mb-1 block text-xs font-bold text-[#1E293B]">
                Judul Tugas <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="task-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Desain Poster Seminar Kewirausahaan"
                className="field"
              />
            </div>

            <div>
              <label htmlFor="task-assignee" className="mb-1 block text-xs font-bold text-[#1E293B]">
                Penanggung Jawab (Mahasiswa Magang) <span className="text-[#B91C1C]">*</span>
              </label>
              <select
                id="task-assignee"
                required
                value={assignedToInternId}
                onChange={(e) => setAssignedToInternId(e.target.value)}
                className="field"
              >
                <option value="">Pilih mahasiswa magang...</option>
                {interns.map((intern) => (
                  <option key={intern.id} value={intern.id}>
                    {intern.fullName} ({intern.nim})
                  </option>
                ))}
              </select>
              {interns.length === 0 && (
                <p className="mt-1 text-xs text-[#B45309]">
                  Belum ada akun Mahasiswa Magang yang aktif. Setujui pengajuan akun terlebih dahulu di Antrean Approval.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="task-cat" className="mb-1 block text-xs font-bold text-[#1E293B]">
                  Kategori
                </label>
                <select
                  id="task-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as InternTask["category"])}
                  className="field"
                >
                  <option value="Operasional">Operasional</option>
                  <option value="Event">Event</option>
                  <option value="Publikasi">Publikasi</option>
                  <option value="Administrasi LPJ">Administrasi LPJ</option>
                </select>
              </div>
              <div>
                <label htmlFor="task-prio" className="mb-1 block text-xs font-bold text-[#1E293B]">
                  Prioritas
                </label>
                <select
                  id="task-prio"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="field"
                >
                  <option value="LOW">Rendah</option>
                  <option value="MEDIUM">Sedang</option>
                  <option value="HIGH">Tinggi</option>
                  <option value="URGENT">Mendesak</option>
                </select>
              </div>
              <div>
                <label htmlFor="task-due" className="mb-1 block text-xs font-bold text-[#1E293B]">
                  Tenggat Waktu
                </label>
                <input
                  id="task-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="field font-mono-num"
                />
              </div>
            </div>

            <div>
              <label htmlFor="task-desc" className="mb-1 block text-xs font-bold text-[#1E293B]">
                Instruksi & Detail Tugas
              </label>
              <textarea
                id="task-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Jelaskan kriteria hasil kerja yang diharapkan..."
                className="field"
              />
            </div>

            <div>
              <label
                htmlFor="task-attachment"
                className="mb-1 block text-xs font-bold text-[#1E293B]"
              >
                Tautan Referensi / Lampiran (Opsional)
              </label>
              <input
                id="task-attachment"
                type="url"
                value={attachmentUrl}
                onChange={(e) => setAttachmentUrl(e.target.value)}
                placeholder="https://drive.google.com/... atau tautan dokumen brief"
                className="field"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="btn-glass"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingTask || interns.length === 0}
                className="btn-primary"
              >
                {savingTask
                  ? "Menyimpan..."
                  : editingTask
                  ? "Simpan Perubahan"
                  : "Simpan & Delegasikan"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  );
}
