// web/src/components/LeftSidebar.tsx
import React, { useMemo, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Separator } from "./ui/separator";
import { Bookmark, Trash2, Edit2, Check, X as XIcon } from "lucide-react";

import type { SavedChat, Workspace } from "../App";

// 你项目里可能有 courseDirectory，也可能直接从 App 传 availableCourses（CourseInfo[]）。
// 所以这里不强依赖 CourseDirectoryItem 结构，做宽松兼容。
type AnyCourse = {
  id: string;
  name: string;
  instructor?: { name: string; email: string };
  teachingAssistant?: { name: string; email: string };
};

type Props = {
  savedChats: SavedChat[];
  onLoadChat: (chat: SavedChat) => void;
  onDeleteSavedChat: (id: string) => void;
  onRenameSavedChat: (id: string, newTitle: string) => void;

  currentWorkspaceId: string;
  workspaces: Workspace[];

  // ✅ 当前选中的课程（My Space 用它）
  selectedCourse: string;

  // ✅ 允许两种来源：CourseInfo[] 或 CourseDirectoryItem[]
  availableCourses: AnyCourse[];
};

function formatSub(ts: any) {
  if (!ts) return "";
  try {
    const d = typeof ts === "string" || typeof ts === "number" ? new Date(ts) : ts;
    return d.toLocaleString();
  } catch {
    return "";
  }
}

function gmailComposeLink(email: string, subject?: string, body?: string) {
  const to = `to=${encodeURIComponent(email)}`;
  const su = subject ? `&su=${encodeURIComponent(subject)}` : "";
  const bd = body ? `&body=${encodeURIComponent(body)}` : "";
  return `https://mail.google.com/mail/?view=cm&fs=1&${to}${su}${bd}`;
}

export function LeftSidebar({
  savedChats,
  onLoadChat,
  onDeleteSavedChat,
  onRenameSavedChat,
  currentWorkspaceId,
  workspaces,
  selectedCourse,
  availableCourses,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");

  const currentWorkspace = useMemo(
    () => workspaces.find((w) => w.id === currentWorkspaceId),
    [workspaces, currentWorkspaceId]
  );

  /**
   * ✅ 最关键：courseInfo 一定要能在 My Space 下拿到
   * 优先使用 selectedCourse（你 App 里 currentCourseId），这才是 My Space 的 source of truth
   * group workspace 再用 workspace.courseInfo 兜底
   */
  const courseInfo: AnyCourse | null = useMemo(() => {
    const selId = (selectedCourse || "").trim();
    if (selId) {
      const hit = availableCourses.find((c) => String(c.id) === selId);
      if (hit) return hit;
    }

    const wsCourse = (currentWorkspace as any)?.courseInfo as AnyCourse | undefined;
    if (wsCourse?.id) {
      const hit = availableCourses.find((c) => String(c.id) === String(wsCourse.id));
      return hit ?? wsCourse;
    }

    if (wsCourse?.name) {
      const hit = availableCourses.find((c) => c.name === wsCourse.name);
      return hit ?? wsCourse;
    }

    return null;
  }, [availableCourses, currentWorkspace, selectedCourse]);

  const sortedChats = useMemo(() => {
    return [...savedChats].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [savedChats]);

  const startRename = (chat: SavedChat) => {
    setEditingId(chat.id);
    setDraftTitle(chat.title || "");
  };

  const cancelRename = () => {
    setEditingId(null);
    setDraftTitle("");
  };

  const commitRename = (id: string) => {
    const next = draftTitle.trim();
    if (!next) return;
    onRenameSavedChat(id, next);
    cancelRename();
  };

  // ===== Display fields (safe) =====
  const instructorName = courseInfo?.instructor?.name ?? "N/A";
  const instructorEmail = courseInfo?.instructor?.email?.trim() || "";
  const taName = courseInfo?.teachingAssistant?.name ?? "N/A";
  const taEmail = courseInfo?.teachingAssistant?.email?.trim() || "";

  return (
    <div className="h-full w-full flex flex-col min-h-0">
      {/* ================= Course Info（不滚动） ================= */}
      {courseInfo ? (
        <div className="px-4 pt-4 pb-3 flex-shrink-0 space-y-2">
          <div className="font-semibold text-base">{courseInfo.name}</div>

          <div className="text-sm text-muted-foreground">
            Instructor:&nbsp;
            {instructorEmail ? (
              <a
                href={gmailComposeLink(
                  instructorEmail,
                  `[Clare] Question about ${courseInfo.name}`,
                  `Hi ${instructorName},\n\nI have a question about ${courseInfo.name}:\n\n(Write your question here)\n\nThanks,\n`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                {instructorName}
              </a>
            ) : (
              <span className="text-muted-foreground/60">{instructorName}</span>
            )}
          </div>

          <div className="text-sm text-muted-foreground">
            TA:&nbsp;
            {taEmail ? (
              <a
                href={gmailComposeLink(
                  taEmail,
                  `[Clare] Help request for ${courseInfo.name}`,
                  `Hi ${taName},\n\nI need help with ${courseInfo.name}:\n\n(Write your question here)\n\nThanks,\n`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                {taName}
              </a>
            ) : (
              <span className="text-muted-foreground/60">{taName}</span>
            )}
          </div>
        </div>
      ) : null}

      {/* ✅ Info / Saved Chat 分割线：固定 #ECECF1 */}
      <Separator className="flex-shrink-0 bg-[#ECECF1]" />

      {/* ================= Saved Chat Header（不滚动） ================= */}
      <div className="px-4 pt-4 pb-2 flex items-center gap-2 flex-shrink-0">
        <Bookmark className="h-4 w-4" />
        <h3 className="font-semibold">Saved Chat</h3>
      </div>

      <Separator className="flex-shrink-0" />

      {/* ================= Saved Chat List（唯一滚动区） ================= */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3">
        {sortedChats.length === 0 ? (
          <div className="text-sm text-muted-foreground text-center py-10">
            No saved chats yet
            <br />
            <span className="text-xs">Save conversations to view them here</span>
          </div>
        ) : (
          sortedChats.map((chat) => {
            const isEditing = editingId === chat.id;
            const sub = formatSub(chat.timestamp);

            return (
              <div key={chat.id} className="rounded-xl border bg-card px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  {/* 左侧 */}
                  <div className="flex-1 min-w-0">
                    {isEditing ? (
                      <div className="space-y-2">
                        <Input
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === "Enter") commitRename(chat.id);
                            if (e.key === "Escape") cancelRename();
                          }}
                        />
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => commitRename(chat.id)}>
                            <Check className="h-4 w-4" />
                          </Button>
                          <Button size="sm" variant="outline" onClick={cancelRename}>
                            <XIcon className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <button className="text-left w-full" onClick={() => onLoadChat(chat)}>
                        <div className="font-medium truncate">{chat.title || "Untitled chat"}</div>
                        {sub && <div className="text-xs text-muted-foreground mt-1">{sub}</div>}
                      </button>
                    )}
                  </div>

                  {/* 右侧按钮 */}
                  {!isEditing && (
                    <div className="flex gap-2 flex-shrink-0">
                      <Button variant="ghost" size="icon" onClick={() => startRename(chat)}>
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onDeleteSavedChat(chat.id)}
                        className="hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
