// web/src/App.tsx
import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { LeftSidebar } from './components/LeftSidebar';
import { ChatArea } from './components/ChatArea';
import { RightPanel } from './components/RightPanel';
import { FloatingActionButtons } from './components/FloatingActionButtons';
import { X } from 'lucide-react';
import { Button } from './components/ui/button';
import { Toaster } from './components/ui/sonner';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  references?: string[];
  sender?: GroupMember;
}

export interface User {
  name: string;
  email: string; // we also use as user_id
}

export interface GroupMember {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  isAI?: boolean;
}

export type SpaceType = 'individual' | 'group';

export type FileType = 'syllabus' | 'lecture-slides' | 'literature-review' | 'other';

export interface UploadedFile {
  file: File;
  type: FileType;
}

export type LearningMode = 'concept' | 'socratic' | 'exam' | 'assignment' | 'summary';
export type Language = 'auto' | 'en' | 'zh';

type ResultType = 'export' | 'quiz' | 'summary' | null;

function App() {
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem('theme');
    return saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
  });

  const [user, setUser] = useState<User | null>(null);

  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content:
        "Hi! I'm Clare, your AI teaching assistant for Module 10 – Responsible AI. Upload your course materials and ask me anything.",
      timestamp: new Date(),
    },
  ]);

  const [learningMode, setLearningMode] = useState<LearningMode>('concept');
  const [language, setLanguage] = useState<Language>('auto');

  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [memoryProgress, setMemoryProgress] = useState(40);

  const [leftSidebarOpen, setLeftSidebarOpen] = useState(false);
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const [rightPanelVisible, setRightPanelVisible] = useState(true);

  const [spaceType, setSpaceType] = useState<SpaceType>('individual');

  const [exportResult, setExportResult] = useState('');
  const [resultType, setResultType] = useState<ResultType>(null);

  const [groupMembers] = useState<GroupMember[]>([
    { id: 'clare', name: 'Clare AI', email: 'clare@ai.assistant', isAI: true },
    { id: '1', name: 'Sarah Johnson', email: 'sarah.j@university.edu' },
    { id: '2', name: 'Michael Chen', email: 'michael.c@university.edu' },
    { id: '3', name: 'Emma Williams', email: 'emma.w@university.edu' },
  ]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
    localStorage.setItem('theme', isDarkMode ? 'dark' : 'light');
  }, [isDarkMode]);

  // -----------------------------
  // API helpers
  // -----------------------------
  const apiPost = async <T,>(path: string, body: any): Promise<T> => {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`${path} failed: ${res.status} ${text}`);
    }
    return res.json();
  };

  const apiGet = async <T,>(path: string): Promise<T> => {
    const res = await fetch(path, { method: 'GET' });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`${path} failed: ${res.status} ${text}`);
    }
    return res.json();
  };

  const fileTypeToDocType = (t: FileType): string => {
    // backend normalizes too, but keep consistent
    if (t === 'syllabus') return 'Syllabus';
    if (t === 'lecture-slides') return 'Lecture Slides';
    if (t === 'literature-review') return 'Literature Review / Paper';
    return 'Other';
  };

  // -----------------------------
  // Auth
  // -----------------------------
  const handleLogin = async (u: User) => {
    // use email as user_id
    const user_id = u.email.trim();
    const name = u.name.trim();

    if (!user_id || !name) {
      toast.error('Missing name/email');
      return;
    }

    try {
      await apiPost<{ ok: boolean }>('/api/login', { user_id, name });
      setUser({ name, email: user_id });
      toast.success(`Welcome, ${name}`);
      // sync memoryline
      const ml = await apiGet<{ progress_pct: number }>('/api/memoryline?user_id=' + encodeURIComponent(user_id));
      setMemoryProgress(Math.round((ml.progress_pct || 0) * 100));
    } catch (e: any) {
      toast.error(e.message || 'Login failed');
    }
  };

  const handleLogout = () => {
    setUser(null);
    toast.success('Logged out');
  };

  // -----------------------------
  // Chat
  // -----------------------------
  const handleSendMessage = async (content: string) => {
    if (!content.trim() || !user) return;

    const sender: GroupMember | undefined =
      spaceType === 'group' ? { id: user.email, name: user.name, email: user.email } : undefined;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content,
      timestamp: new Date(),
      sender,
    };

    setMessages((prev) => [...prev, userMessage]);

    const shouldAIRespond = spaceType === 'individual' || content.toLowerCase().includes('@clare');
    if (!shouldAIRespond) return;

    try {
      const resp = await apiPost<{
        reply: string;
        session_status_md: string;
        refs: { source_file?: string; section?: string }[];
        latency_ms?: number;
      }>('/api/chat', {
        user_id: user.email,
        message: content,
        learning_mode: learningMode,
        language_preference: language === 'auto' ? 'Auto' : language === 'en' ? 'English' : 'Chinese',
        doc_type: 'Syllabus',
      });

      const refs = (resp.refs || []).map((r) => {
        const a = r.source_file || 'source';
        const b = r.section || 'section';
        return `${a} — ${b}`;
      });

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: resp.reply || '(empty response)',
        timestamp: new Date(),
        references: refs,
        sender: spaceType === 'group' ? groupMembers.find((m) => m.isAI) : undefined,
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (e: any) {
      toast.error(e.message || 'Chat failed');
      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'Sorry — the server returned an error. Please retry.',
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, assistantMessage]);
    }
  };

  // -----------------------------
  // Upload
  // -----------------------------
  const handleFileUpload = (files: File[]) => {
    const newFiles: UploadedFile[] = files.map((file) => ({
      file,
      type: 'other',
    }));
    setUploadedFiles((prev) => [...prev, ...newFiles]);
  };

  const handleRemoveFile = (index: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleFileTypeChange = (index: number, type: FileType) => {
    setUploadedFiles((prev) => prev.map((f, i) => (i === index ? { ...f, type } : f)));
  };

  // Your FileUploadArea likely triggers an "Upload" confirm button.
  // If not, you can call this after user confirms in the modal.
  const uploadSingle = async (f: UploadedFile) => {
    if (!user) throw new Error('Not logged in');

    const form = new FormData();
    form.append('user_id', user.email);
    form.append('doc_type', fileTypeToDocType(f.type));
    form.append('file', f.file);

    const res = await fetch('/api/upload', { method: 'POST', body: form });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`/api/upload failed: ${res.status} ${text}`);
    }
    return res.json() as Promise<{ ok: boolean; added_chunks: number; status_md: string }>;
  };

  // If your UI already has an "Upload" button in the modal,
  // wire it to this function via FileUploadArea; otherwise keep as-is.
  const handleUploadAllPending = async () => {
    if (!user) {
      toast.error('Please log in first');
      return;
    }
    try {
      for (const f of uploadedFiles) {
        // naive: upload all; you can also only upload newly added ones
        const out = await uploadSingle(f);
        toast.success(`${f.file.name} uploaded (+${out.added_chunks} chunks)`);
      }
      const ml = await apiGet<{ progress_pct: number }>('/api/memoryline?user_id=' + encodeURIComponent(user.email));
      setMemoryProgress(Math.round((ml.progress_pct || 0) * 100));
    } catch (e: any) {
      toast.error(e.message || 'Upload failed');
    }
  };

  // -----------------------------
  // Export / Summary / Quiz
  // -----------------------------
  const handleClearConversation = () => {
    setMessages([
      {
        id: '1',
        role: 'assistant',
        content:
          "Hi! I'm Clare, your AI teaching assistant for Module 10 – Responsible AI. Upload your course materials and ask me anything.",
        timestamp: new Date(),
      },
    ]);
  };

  const handleExport = async () => {
    if (!user) return toast.error('Please log in');
    try {
      const out = await apiPost<{ markdown: string }>('/api/export', {
        user_id: user.email,
        learning_mode: learningMode,
      });
      setExportResult(out.markdown || '');
      setResultType('export');
      toast.success('Export generated');
    } catch (e: any) {
      toast.error(e.message || 'Export failed');
    }
  };

  const handleSummary = async () => {
    if (!user) return toast.error('Please log in');
    try {
      const out = await apiPost<{ markdown: string }>('/api/summary', {
        user_id: user.email,
        learning_mode: learningMode,
        language_preference: language === 'auto' ? 'Auto' : language === 'en' ? 'English' : 'Chinese',
      });
      setExportResult(out.markdown || '');
      setResultType('summary');
      toast.success('Summary generated');
    } catch (e: any) {
      toast.error(e.message || 'Summary failed');
    }
  };

  const handleQuiz = () => {
    // No backend endpoint yet; keep mock for now
    const quiz = `# Micro-Quiz (MVP)

1) What is one core principle of Responsible AI?
2) Give one example of fairness risk.
3) Explain transparency in one sentence.
`;
    setExportResult(quiz);
    setResultType('quiz');
    toast.success('Quiz generated (mock)');
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Toaster />
      <Header
        user={user}
        onMenuClick={() => setLeftSidebarOpen(!leftSidebarOpen)}
        onUserClick={() => setRightPanelOpen(!rightPanelOpen)}
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
      />

      <div className="flex-1 flex overflow-hidden">
        {leftSidebarOpen && (
          <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setLeftSidebarOpen(false)} />
        )}

        <aside
          className={`
            fixed lg:static inset-y-0 left-0 z-50
            w-80 bg-card border-r border-border
            transform transition-transform duration-300 ease-in-out
            ${leftSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
            lg:translate-x-0
            flex flex-col
            mt-16 lg:mt-0
          `}
        >
          <div className="lg:hidden p-4 border-b border-border flex justify-between items-center">
            <h3>Settings & Guide</h3>
            <Button variant="ghost" size="icon" onClick={() => setLeftSidebarOpen(false)}>
              <X className="h-5 w-5" />
            </Button>
          </div>
          <LeftSidebar
            learningMode={learningMode}
            language={language}
            onLearningModeChange={setLearningMode}
            onLanguageChange={setLanguage}
            spaceType={spaceType}
            onSpaceTypeChange={setSpaceType}
            groupMembers={groupMembers}
          />
        </aside>

        <main className="flex-1 flex flex-col min-w-0">
          <ChatArea
            messages={messages}
            onSendMessage={handleSendMessage}
            uploadedFiles={uploadedFiles}
            onFileUpload={handleFileUpload}
            onRemoveFile={handleRemoveFile}
            onFileTypeChange={handleFileTypeChange}
            memoryProgress={memoryProgress}
            isLoggedIn={!!user}
            learningMode={learningMode}
            onClearConversation={handleClearConversation}
            onLearningModeChange={setLearningMode}
            spaceType={spaceType}
          />

          {/* Optional: if you want a manual "Upload All" button for MVP */}
          {/* <div className="p-3 border-t">
            <Button onClick={handleUploadAllPending} disabled={!user || uploadedFiles.length === 0}>
              Upload all pending files
            </Button>
          </div> */}
        </main>

        {rightPanelOpen && (
          <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setRightPanelOpen(false)} />
        )}

        {rightPanelVisible && (
          <aside
            className={`
              fixed lg:static inset-y-0 right-0 z-50
              w-80 bg-card border-l border-border
              transform transition-transform duration-300 ease-in-out
              ${rightPanelOpen ? 'translate-x-0' : 'translate-x-full'}
              lg:translate-x-0
              flex flex-col
              mt-16 lg:mt-0
            `}
          >
            <div className="lg:hidden p-4 border-b border-border flex justify-between items-center">
              <h3>Account & Actions</h3>
              <Button variant="ghost" size="icon" onClick={() => setRightPanelOpen(false)}>
                <X className="h-5 w-5" />
              </Button>
            </div>
            <RightPanel
              user={user}
              onLogin={handleLogin}
              onLogout={handleLogout}
              isLoggedIn={!!user}
              onClose={() => setRightPanelVisible(false)}
              exportResult={exportResult}
              setExportResult={setExportResult}
              resultType={resultType}
              setResultType={setResultType}
              onExport={handleExport}
              onQuiz={handleQuiz}
              onSummary={handleSummary}
            />
          </aside>
        )}

        <Button
          variant="outline"
          size="icon"
          onClick={() => setRightPanelVisible(!rightPanelVisible)}
          className={`hidden lg:flex fixed top-20 z-[70] h-8 w-5 shadow-lg transition-all rounded-l-full rounded-r-none border-r-0 ${
            rightPanelVisible ? 'right-[320px]' : 'right-0'
          }`}
          title={rightPanelVisible ? 'Close panel' : 'Open panel'}
        >
          {rightPanelVisible ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
        </Button>

        {!rightPanelVisible && (
          <FloatingActionButtons
            user={user}
            isLoggedIn={!!user}
            onOpenPanel={() => setRightPanelVisible(true)}
            onExport={handleExport}
            onQuiz={handleQuiz}
            onSummary={handleSummary}
          />
        )}
      </div>
    </div>
  );
}

export default App;
