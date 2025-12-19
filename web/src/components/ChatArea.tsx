import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { FileType, Message, UploadedFile, LearningMode, SpaceType } from '../App';
import { Button } from './ui/button';

type Props = {
  messages: Message[];
  onSendMessage: (content: string) => void;

  uploadedFiles: UploadedFile[];
  onFileUpload: (files: File[]) => void;
  onRemoveFile: (index: number) => void;
  onFileTypeChange: (index: number, type: FileType) => void;

  // ✅ 新增：真正触发上传
  onUploadSingle: (index: number) => void;
  onUploadAllPending: () => void;

  memoryProgress: number;
  isLoggedIn: boolean;

  learningMode: LearningMode;
  onClearConversation: () => void;
  onLearningModeChange: (m: LearningMode) => void;

  spaceType: SpaceType;
};

const FILE_TYPE_OPTIONS: Array<{ value: FileType; label: string }> = [
  { value: 'syllabus', label: 'Syllabus' },
  { value: 'lecture-slides', label: 'Lecture Slides' },
  { value: 'literature-review', label: 'Literature Review / Paper' },
  { value: 'other', label: 'Other' },
];

export function ChatArea(props: Props) {
  const {
    messages,
    onSendMessage,
    uploadedFiles,
    onFileUpload,
    onRemoveFile,
    onFileTypeChange,
    onUploadSingle,
    onUploadAllPending,
    memoryProgress,
    learningMode,
    onClearConversation,
  } = props;

  const [input, setInput] = useState('');
  const [showFileTypeModal, setShowFileTypeModal] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const pendingFileIndexes = useMemo(() => {
    return uploadedFiles
      .map((f, i) => ({ f, i }))
      .filter(x => !x.f.uploaded)
      .map(x => x.i);
  }, [uploadedFiles]);

  // 有 pending 文件就自动打开选择类型弹窗
  useEffect(() => {
    if (pendingFileIndexes.length > 0) {
      setShowFileTypeModal(true);
    }
  }, [pendingFileIndexes.length]);

  const handlePickFiles = () => {
    fileInputRef.current?.click();
  };

  const handleFilesChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length) onFileUpload(files);
    e.target.value = ''; // 允许再次选同一个文件
  };

  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setInput('');
  };

  return (
    <div className="flex-1 flex flex-col min-w-0">
      {/* Top bar inside chat area */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-background">
        <div className="flex items-center gap-3">
          <div className="text-sm text-muted-foreground">
            Mode: <span className="font-medium text-foreground">{learningMode}</span>
          </div>
          <div className="text-sm text-muted-foreground">
            Memory: <span className="font-medium text-foreground">{memoryProgress}%</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={onClearConversation}>
            Clear
          </Button>
          <Button variant="outline" onClick={() => setShowFileTypeModal(true)} disabled={uploadedFiles.length === 0}>
            Files
          </Button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-auto px-4 py-4 space-y-4">
        {messages.map(m => (
          <div key={m.id} className={`max-w-3xl ${m.role === 'user' ? 'ml-auto' : 'mr-auto'}`}>
            <div
              className={`rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm border ${
                m.role === 'user'
                  ? 'bg-primary text-primary-foreground border-primary/30'
                  : 'bg-card text-card-foreground border-border'
              }`}
            >
              {m.content}
            </div>

            {m.references && m.references.length > 0 && (
              <div className="mt-2 text-xs text-muted-foreground">
                <div className="font-medium mb-1">References</div>
                <ul className="list-disc pl-5 space-y-1">
                  {m.references.map((r, idx) => (
                    <li key={`${m.id}-ref-${idx}`}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Composer + Upload area */}
      <div className="border-t border-border bg-background p-4 space-y-3">
        {/* Course Materials box */}
        <div className="rounded-xl border border-dashed border-border p-4 bg-card">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Course Materials</div>
              <div className="text-xs text-muted-foreground">Upload .pdf / .docx / .pptx</div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={handlePickFiles}>
                Add files
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                multiple
                accept=".pdf,.docx,.pptx"
                onChange={handleFilesChosen}
              />
            </div>
          </div>

          {uploadedFiles.length > 0 && (
            <div className="mt-3 space-y-2">
              {uploadedFiles.map((f, idx) => (
                <div key={`${f.file.name}-${idx}`} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-sm truncate">{f.file.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {Math.round(f.file.size / 1024 / 1024 * 10) / 10} MB · Type: {f.type}{' '}
                      {f.uploaded ? `· Uploaded (+${f.uploadedChunks ?? 0} chunks)` : '· Pending'}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => onRemoveFile(idx)}>
                      Remove
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Input */}
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <textarea
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Ask Clare anything about the course..."
              className="w-full min-h-[44px] max-h-[180px] rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/30 resize-none"
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
            />
          </div>
          <Button onClick={handleSend} className="rounded-xl">
            Send
          </Button>
        </div>
      </div>

      {/* File Type Modal */}
      {showFileTypeModal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-card border border-border shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div>
                <div className="text-base font-semibold">Select File Types</div>
                <div className="text-sm text-muted-foreground">
                  Select a type for each file, then click Upload. This ensures `doc_type` is correct.
                </div>
              </div>
              <Button variant="outline" onClick={() => setShowFileTypeModal(false)}>
                Close
              </Button>
            </div>

            <div className="p-5 space-y-3 max-h-[60vh] overflow-auto">
              {uploadedFiles.length === 0 && (
                <div className="text-sm text-muted-foreground">No files yet.</div>
              )}

              {uploadedFiles.map((f, idx) => (
                <div key={`modal-${f.file.name}-${idx}`} className="rounded-xl border border-border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{f.file.name}</div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {Math.round(f.file.size / 1024 / 1024 * 10) / 10} MB · {f.uploaded ? 'Uploaded' : 'Pending'}
                        {f.uploaded ? ` (+${f.uploadedChunks ?? 0} chunks)` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {!f.uploaded && (
                        <Button onClick={() => onUploadSingle(idx)} className="rounded-xl">
                          Upload
                        </Button>
                      )}
                      <Button variant="outline" onClick={() => onRemoveFile(idx)} className="rounded-xl">
                        Remove
                      </Button>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-3">
                    <div className="text-sm text-muted-foreground w-24">File Type</div>
                    <select
                      value={f.type}
                      onChange={e => onFileTypeChange(idx, e.target.value as FileType)}
                      className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/30"
                      disabled={!!f.uploaded}
                    >
                      {FILE_TYPE_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-5 py-4 border-t border-border flex items-center justify-between">
              <div className="text-sm text-muted-foreground">
                Pending files: <span className="font-medium text-foreground">{pendingFileIndexes.length}</span>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={() => setShowFileTypeModal(false)}>
                  Cancel
                </Button>
                <Button onClick={onUploadAllPending} disabled={pendingFileIndexes.length === 0}>
                  Upload All Pending
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
