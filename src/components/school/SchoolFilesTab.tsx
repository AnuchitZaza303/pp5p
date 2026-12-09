'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

interface SchoolFileItem {
  id: string;
  category: 'uploads' | 'exports' | 'documents';
  filename: string;
  original_name: string;
  size_bytes: number;
  uploaded_by: string;
  description: string;
  created_at: string;
}

interface FolderStats {
  folderPath: string;
  totalFiles: number;
  totalBytes: number;
  dbSizeBytes: number;
  byCategory: {
    uploads: { files: number; bytes: number };
    exports: { files: number; bytes: number };
    documents: { files: number; bytes: number };
  };
}

interface Props {
  schoolId: string;
  classroomId: string;
  folderName: string;
  notify: (type: 'ok' | 'err', msg: string) => void;
  onImported: () => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function SchoolFilesTab({ schoolId, classroomId, folderName, notify, onImported }: Props) {
  const [files, setFiles] = useState<SchoolFileItem[]>([]);
  const [stats, setStats] = useState<FolderStats | null>(null);
  const [category, setCategory] = useState<'documents' | 'uploads'>('documents');
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const excelImportRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/school/files?schoolId=${encodeURIComponent(schoolId)}`);
    const data = await res.json();
    setFiles(data.files || []);
    setStats(data.folderStats || null);
  }, [schoolId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    const f = fileRef.current?.files?.[0];
    if (!f) {
      notify('err', 'กรุณาเลือกไฟล์ที่ต้องการอัปโหลด');
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      notify('err', 'ขนาดไฟล์ต้องไม่เกิน 10 MB');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('schoolId', schoolId);
      fd.append('category', category);
      fd.append('description', description);
      fd.append('file', f);
      const res = await fetch('/api/school/files', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data.error || 'อัปโหลดไม่สำเร็จ');
        return;
      }
      notify('ok', `บันทึกไฟล์ "${f.name}" ลงในโฟลเดอร์ ${folderName}/${category}/ เรียบร้อย`);
      setDescription('');
      if (fileRef.current) fileRef.current.value = '';
      await load();
    } finally {
      setUploading(false);
    }
  }

  async function handleImportExcel(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) {
      notify('err', 'ขนาดไฟล์ Excel ต้องไม่เกิน 10 MB');
      if (excelImportRef.current) excelImportRef.current.value = '';
      return;
    }
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('schoolId', schoolId);
      fd.append('classroomId', classroomId);
      fd.append('file', f);
      const res = await fetch('/api/pp56/excel/import', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data.error || 'นำเข้าไฟล์ Excel ไม่สำเร็จ');
        return;
      }
      notify(
        'ok',
        `นำเข้าไฟล์ "${f.name}" สำเร็จ (เพิ่มนักเรียน ${data.importedStudents} คน, วิชา ${data.importedSubjects} วิชา) และเก็บไฟล์ใน ${folderName}/uploads/`
      );
      if (excelImportRef.current) excelImportRef.current.value = '';
      await load();
      await onImported();
    } finally {
      setImporting(false);
    }
  }

  async function handleExportExcel() {
    setExporting(true);
    try {
      const res = await fetch('/api/pp56/excel/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId, classroomId }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('err', data.error || 'ส่งออก Excel ไม่สำเร็จ');
        return;
      }
      notify('ok', `ส่งออกไฟล์ ${data.originalName} ไปยัง ${folderName}/exports/ เรียบร้อย`);
      await load();
    } finally {
      setExporting(false);
    }
  }

  async function handleDelete(f: SchoolFileItem) {
    if (!window.confirm(`ต้องการลบไฟล์ "${f.original_name}" ออกจากโฟลเดอร์โรงเรียน?`)) return;
    const res = await fetch(
      `/api/school/files/${f.id}?schoolId=${encodeURIComponent(schoolId)}`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      notify('ok', 'ลบไฟล์ออกจากโฟลเดอร์โรงเรียนเรียบร้อย');
      await load();
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl shadow-xs bg-folder-gradient text-white p-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-8">
            <span className="inline-flex items-center rounded-full bg-white/20 text-white px-3 py-1 text-xs font-medium mb-2">
              <i className="fa-solid fa-folder-tree mr-1.5 text-sky-300" />
              โฟลเดอร์จัดเก็บข้อมูลเฉพาะโรงเรียน (Isolated Folder)
            </span>
            <div className="font-mono text-xs text-sky-200 break-all mb-1">
              {stats?.folderPath || `storage/schools/${folderName}`}
            </div>
            <div className="text-xs text-white/80">
              ไฟล์ทั้งหมด (เอกสาร, อัปโหลด, ส่งออก ปพ.5-6 และฐานข้อมูล school.db) ถูกรวมไว้ในโฟลเดอร์นี้ ไม่ปะปนกับโรงเรียนอื่น
            </div>
          </div>

          <div className="md:col-span-4">
            <div className="bg-white/10 rounded-xl p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-white/80">
                  <i className="fa-solid fa-hard-drive mr-1.5" /> พื้นที่ใช้งานรวม
                </span>
                <span className="font-bold">{formatBytes(stats?.totalBytes || 0)}</span>
              </div>
              <div className="flex justify-between text-white/80">
                <span>ไฟล์เอกสาร/อัปโหลด/ส่งออก</span>
                <span className="font-semibold text-white">{stats?.totalFiles || 0} ไฟล์</span>
              </div>
              <div className="flex justify-between text-white/80">
                <span>ฐานข้อมูล (school.db)</span>
                <span className="font-semibold text-white">{formatBytes(stats?.dbSizeBytes || 0)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 flex flex-col justify-between">
          <div>
            <h6 className="font-bold text-sm text-slate-900 mb-1">
              <i className="fa-solid fa-file-excel text-emerald-600 mr-2" />
              นำเข้า / ส่งออกไฟล์ Excel ปพ.5-6 (.xlsx)
            </h6>
            <p className="text-slate-500 text-xs mb-4">
              รองรับโครงสร้างไฟล์ ปพ.5-6 (ป.6).xlsx (ขนาดไม่เกิน 10 MB) และบันทึกไฟล์ไว้ในโฟลเดอร์โรงเรียนอัตโนมัติ
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="rounded-lg border border-blue-200 bg-blue-50/50 hover:bg-blue-50 text-blue-700 px-3 py-1.5 text-xs font-semibold cursor-pointer">
              <i className="fa-solid fa-upload mr-1.5" />
              {importing ? 'กำลังนำเข้าข้อมูล...' : 'นำเข้าไฟล์ .xlsx เข้าห้องเรียนนี้'}
              <input
                ref={excelImportRef}
                type="file"
                accept=".xlsx"
                onChange={handleImportExcel}
                disabled={importing}
                className="hidden"
              />
            </label>

            <button
              onClick={handleExportExcel}
              disabled={exporting}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 text-xs font-semibold"
            >
              <i className="fa-solid fa-download mr-1.5" />
              {exporting ? 'กำลังส่งออก...' : 'สร้างและส่งออกไฟล์ ปพ.5-6 (.xlsx)'}
            </button>
          </div>
        </div>

        <form onSubmit={handleUpload} className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 flex flex-col justify-between">
          <div>
            <h6 className="font-bold text-sm text-slate-900 mb-3">
              <i className="fa-solid fa-cloud-arrow-up text-blue-600 mr-2" />
              อัปโหลดไฟล์เอกสารเข้าโฟลเดอร์โรงเรียน (ไม่เกิน 10 MB)
            </h6>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">หมวดหมู่โฟลเดอร์ย่อย</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as 'documents' | 'uploads')}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="documents">documents/ (เอกสารทั่วไป/คำสั่ง)</option>
                  <option value="uploads">uploads/ (ไฟล์ข้อมูล/แบบฟอร์ม)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">หมายเหตุไฟล์</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="เช่น รายชื่อนักเรียน / คำสั่งอนุมัติ"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>
          <div className="flex gap-2 items-center">
            <input
              ref={fileRef}
              type="file"
              className="w-full text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700"
            />
            <button
              type="submit"
              disabled={uploading}
              className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap"
            >
              {uploading ? 'กำลังอัปโหลด...' : 'อัปโหลดไฟล์'}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="py-3 px-5 border-b border-slate-100">
          <h6 className="font-bold text-sm text-slate-900">ไฟล์ทั้งหมดในโฟลเดอร์โรงเรียน ({files.length} ไฟล์)</h6>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600">
                <th className="px-4 py-3">ชื่อไฟล์</th>
                <th className="px-3 py-3">โฟลเดอร์ย่อย</th>
                <th className="px-3 py-3">รายละเอียด</th>
                <th className="px-3 py-3 text-right">ขนาด</th>
                <th className="px-3 py-3">ผู้อัปโหลด/สร้าง</th>
                <th className="px-3 py-3">วันที่</th>
                <th className="px-4 py-3 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {files.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-500">
                    ยังไม่มีไฟล์ในโฟลเดอร์นี้ ลองกด &quot;สร้างและส่งออกไฟล์ ปพ.5-6&quot; หรืออัปโหลดไฟล์ด้านบน
                  </td>
                </tr>
              ) : (
                files.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{f.original_name}</td>
                    <td className="px-3 py-2.5">
                      <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-slate-600">
                        /{f.category}/
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-500">{f.description || '-'}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{formatBytes(f.size_bytes)}</td>
                    <td className="px-3 py-2.5">{f.uploaded_by}</td>
                    <td className="px-3 py-2.5 text-slate-500">{new Date(f.created_at).toLocaleString('th-TH')}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex gap-1.5">
                        <a
                          href={`/api/school/files/${f.id}?schoolId=${encodeURIComponent(schoolId)}`}
                          className="rounded-lg border border-blue-200 hover:bg-blue-50 px-2.5 py-1 text-blue-700 font-medium"
                        >
                          <i className="fa-solid fa-download mr-1" /> ดาวน์โหลด
                        </a>
                        <button
                          onClick={() => handleDelete(f)}
                          className="rounded-lg border border-rose-200 hover:bg-rose-50 px-2.5 py-1 text-rose-600"
                        >
                          <i className="fa-solid fa-trash-can mr-1" /> ลบ
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
