import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { LeftSidebar } from './components/LeftSidebar';
import { ChatArea } from './components/ChatArea';
import { RightPanel } from './components/RightPanel';
import { FloatingActionButtons } from './components/FloatingActionButtons';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './components/ui/button';
import { Toaster } from './components/ui/sonner';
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
  email: string;
  user_id: string; // IMPORTANT: server session key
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
  uploaded?: boolean;
  uploadedChunks?: number;
}

export type LearningMode = 'concept' | 'socratic' | 'exam' | 'assignment' | 'summary';
export type Language = 'auto' | 'en' | 'zh';

// ----------------------------
// API helpers (same-origin)
// ----------------------------
async function apiPostJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`POST ${path} failed: ${res.status} ${txt}`);
  }
  return res.json();
}

async function apiPostForm<T>(path: string, formData: FormData): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`POST ${path} failed: ${res.status} ${txt}`);
  }
  return res.json();
}

// FE FileType -> BE doc_type mapping
function mapFileTypeToDocType(t: FileType): string {
  switch (t) {
    case 'syllabus':
      return 'Syllabus';
    case 'lecture-slides':
      return 'Lecture Slides';
    case 'literature-review':
      return 'Literature Review / Paper';
    default:
      return 'Other';
  }
}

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
        "Hi! I'm Clare, your AI teaching assistant for Module 10 – Responsible AI. Upload your syllabus/notes and ask me anything.",
      timestamp: new Date(),
    },
  ]);

  const [learningMode, setLearningMode] = useState<LearningMode>('concept');
  const [language, setLanguage] = useState<Language>('auto');
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [memoryProgress, setMemoryProgress] = useState(36);

  const [leftSidebarOpen, setLeftSidebarOpen] = useState(false);
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const [rightPanelVisible, setRightPanelVisible] = useState(true);

  const [spaceType, setSpaceType] = useState<SpaceType>('individual');

  const [exportResult, setExportResult] = useState('');
  const [resultType, setResultType] = useState<'export' | 'quiz' | 'summary' | null>(null);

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

  // ----------------------------
  // Login: call backend /api/login
  // ----------------------------
  const handleLogin = async (name: string, email: string) => {
    // Use email as stable user_id for MVP
    const user_id = email.trim().toLowerCase();

    try {
      const resp = await apiPostJson<{ ok: boolean; user: { name: string; user_id: string } }>(
        '/api/login',
        { name, user_id }
      );

      if (!resp.ok) throw new Error('login failed');

      setUser({ name: resp.user.name, email, user_id: resp.user.user_id });
      toast.success(`Welcome, ${resp.user.name}!`);
    } catch (e: any) {
      console.error(e);
      toast.error(`Login failed: ${e?.message || 'unknown error'}`);
    }
  };

  const handleLogout = () => {
    setUser(null);
    toast.success('Logged out successfully');
  };

  // ----------------------------
  // Upload: call backend /api/upload
  // ----------------------------
  const uploadOneFile = async (f: UploadedFile) => {
    if (!user) throw new Error('not logged in');

    const form = new FormData();
    form.append('user_id', user.user_id);
    form.append('doc_type', mapFileTypeToDocType(f.type));
    form.append('file', f.file);

    const resp = await apiPostForm<{ ok: boolean; added_chunks: number; status_md: string }>(
      '/api/upload',
      form
    );

    return resp;
  };

  // When FileUploadArea fires onFileUpload(files), we add them + immediately upload them (type default other).
  // If you want strict "must choose type before upload", then your FileUploadArea should call onFileTypeChange first.
  const handleFileUpload = async (files: File[]) => {
    if (!user) {
      toast.error('Please log in first');
      return;
    }

    const newFiles: UploadedFile[] = files.map((file) => ({
      file,
      type: 'other',
      uploaded: false,
    }));

    // Optimistic add
    setUploadedFiles((prev) => [...prev, ...newFiles]);

    // Upload sequentially to reduce memory spikes
    for (const uf of newFiles) {
      try {
        toast.message(`Uploading: ${uf.file.name}`);
        const r = await uploadOneFile(uf);

        setUploadedFiles((prev) =>
          prev.map((x) =>
            x.file === uf.file
              ? { ...x, uploaded: true, uploadedChunks: r.added_chunks }
              : x
          )
        );
        toast.success(`Uploaded ${uf.file.name} (+${r.added_chunks} chunks)`);
      } catch (e: any) {
        console.error(e);
        toast.error(`Upload failed: ${uf.file.name} — ${e?.message || 'unknown error'}`);
      }
    }
  };

  // If user changes file type AFTER selecting, re-upload with correct doc_type (important for syllabus)
  const handleFileTypeChange = async (index: number, type: FileType) => {
    setUploadedFiles((prev) =>
      prev.map((file, i) => (i === index ? { ...file, type } : file))
    );

    if (!user) return;

    // Re-upload this file with the new type (this is what fixes: "doc_type=Other" bug)
    const target = uploadedFiles[index];
    if (!target) return;

    try {
      toast.message(`Re-uploading as ${type}: ${target.file.name}`);
      const r = await uploadOneFile({ ...target, type });
      setUploadedFiles((prev) =>
        prev.map((x, i) =>
          i === index ? { ...x, uploaded: true, uploadedChunks: r.added_chunks } : x
        )
      );
      toast.success(`Updated type and uploaded (+${r.added_chunks} chunks)`);
    } catch (e: any) {
      console.error(e);
      toast.error(`Re-upload failed: ${e?.message || 'unknown error'}`);
    }
  };

  const handleRemoveFile = (index: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  // ----------------------------
  // Chat: call backend /api/chat
  // ----------------------------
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
      const resp = await apiPostJson<{
        reply: string;
        session_status_md: string;
        refs: { source_file?: string; section?: string }[];
        latency_ms?: number;
      }>('/api/chat', {
        user_id: user.user_id,
        message: content,
        learning_mode: learningMode,
        language_preference: language === 'auto' ? 'Auto' : language === 'en' ? 'English' : 'Chinese',
        doc_type: 'Syllabus',
      });

      const refs = (resp.refs || [])
        .map((r) => [r.source_file, r.section].filter(Boolean).join(' — '))
        .filter(Boolean);

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: resp.reply || '(empty reply)',
        timestamp: new Date(),
        references: refs.length ? refs : undefined,
        sender: spaceType === 'group' ? groupMembers.find((m) => m.isAI) : undefined,
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (e: any) {
      console.error(e);
      toast.error(`Chat failed: ${e?.message || 'unknown error'}`);
    }
  };

  const handleClearConversation = () => {
    setMessages([
      {
        id: '1',
        role: 'assistant',
        content:
          "Hi! I'm Clare, your AI teaching assistant for Module 10 – Responsible AI. Upload your syllabus/notes and ask me anything.",
        timestamp: new Date(),
      },
    ]);
  };

  // Your existing mock export/quiz/summary can stay. (Optional: wire them to /api/export /api/summary later.)
  const handleExport = () => {
    const result = `# Conversation Export
Date: ${new Date().toLocaleDateString()}
Student: ${user?.name || ''}

(Placeholder export; wire to /api/export if needed.)`;
    setExportResult(result);
    setResultType('export');
    toast.success('Conversation exported!');
  };

  const handleQuiz = () => {
    const quiz = `# Micro-Quiz (Placeholder)
(You can wire to backend later.)`;
    setExportResult(quiz);
    setResultType('quiz');
    toast.success('Quiz generated!');
  };

  const handleSummary = () => {
    const summary = `# Summary (Placeholder)
(You can wire to backend /api/summary later.)`;
    setExportResult(summary);
    setResultType('summary');
    toast.success('Summary generated!');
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
              <h3>Account</h3>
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
