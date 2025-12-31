// web/src/components/sidebar/LeftSidebar.tsx
import React, { useEffect, useMemo, useState } from "react";
import { Separator } from "../ui/separator";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

import { SavedChatSection } from "./SavedChatSection";
import { GroupMembers } from "../GroupMembers";

import { Mail, Pencil, Check, X } from "lucide-react";

import type {
  SavedChat,
  Workspace,
  LearningMode,
  Language,
  SpaceType,
  GroupMember,
  User,
  SavedItem,
} from "../../App";
import type { CourseDirectoryItem } from "../../lib/courseDirectory";

/**
 * Behavior:
 * - My Space: show "Group {groupNo}" + editable "Group {Name}"
 * - Team/Group Space: show a WHITE card with:
 *   - title: "Group Name" + editable group name (pencil)
 *   - right: Invite button
 *   - body: GroupMembers list
 *
 * Layout:
 * - TOP: Welcome + Course + Group block => non-scroll
 * - MIDDLE: Saved Chat => only scroll
 * - BOTTOM: Instructor/TA => fixed, non-scroll
 */

type Props = {
  learningMode: LearningMode;
  language: Language;
  onLearningModeChange: (m: LearningMode) => void;
  onLanguageChange: (l: Language) => void;

  spaceType: SpaceType;
  groupMembers: GroupMember[];

  user: User | null;
  onLogin: (u: any) => void;
  onLogout: () => void;
  isLoggedIn: boolean;

  onEditProfile: () => void;

  savedItems: SavedItem[];
  recentlySavedId: string | null;
  onUnsave: (id: string) => void;
  onSave: (
    content: string,
    type: "export" | "quiz" | "summary",
    saveAsChat?: boolean,
    format?: "pdf" | "text",
    workspaceId?: string
  ) => void;

  savedChats: SavedChat[];
  onLoadChat: (chat: SavedChat) => void;
  onDeleteSavedChat: (id: string) => void;
  onRenameSavedChat: (id: string, newTitle: string) => void;

  currentWorkspaceId: string;
  workspaces: Workspace[];

  selectedCourse: string;
  availableCourses: CourseDirectoryItem[];

  onInviteGroupMembers?: () => void;

  // preferred: wire to backend rename (POST /api/workspaces/{id}/rename)
  // fallback: localStorage
  onRenameGroupName?: (workspaceId: string, newName: string) => Promise<void> | void;
};

function gmailComposeLink(email: string, subject?: string, body?: string) {
  const to = `to=${encodeURIComponent(email)}`;
  const su = subject ? `&su=${encodeURIComponent(subject)}` : "";
  const bd = body ? `&body=${encodeURIComponent(body)}` : "";
  return `https://mail.google.com/mail/?view=cm&fs=1&${to}${su}${bd}`;
}

function norm(s: any) {
  return String(s ?? "").trim().toLowerCase();
}

function getUserName(u: User | null) {
  const anyU = u as any;
  return (
    anyU?.name ||
    anyU?.fullName ||
    anyU?.username ||
    anyU?.email?.split?.("@")?.[0] ||
    "there"
  );
}

function pickAny(obj: any, keys: string[]) {
  for (const k of keys) {
    const v = obj?.[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") return v;
  }
  return undefined;
}

export function LeftSidebar(props: Props) {
  const {
    user,
    isLoggedIn,
    spaceType,
    groupMembers,
    savedChats,
    onLoadChat,
    onDeleteSavedChat,
    onRenameSavedChat,
    currentWorkspaceId,
    workspaces,
    selectedCourse,
    availableCourses,
    onInviteGroupMembers,
    onRenameGroupName,
  } = props;

  const currentWorkspace = useMemo(
    () => workspaces.find((w) => w.id === currentWorkspaceId),
    [workspaces, currentWorkspaceId]
  );

  // --------- CourseInfo resolution (same strategy as CourseInfoSection) ---------
  const courseInfo = useMemo((): CourseDirectoryItem | null => {
    const list = Array.isArray(availableCourses) ? availableCourses : [];

    // 1) selectedCourse: may be id or name
    const selRaw = (selectedCourse || "").trim();
    const sel = norm(selRaw);
    if (sel) {
      const hit =
        list.find((c: any) => norm(c.id) === sel) ||
        list.find((c: any) => norm(c.name) === sel);
      if (hit) return hit;
    }

    // 2) workspace.courseInfo: may have id/name, sometimes includes instructor/TA already
    const wsCourse = (currentWorkspace as any)?.courseInfo as
      | { id?: string; name?: string; instructor?: any; teachingAssistant?: any }
      | undefined;

    const wsId = norm(wsCourse?.id);
    if (wsId) {
      return (list.find((c: any) => norm(c.id) === wsId) ?? (wsCourse as any)) as any;
    }

    const wsName = norm(wsCourse?.name);
    if (wsName) {
      return (list.find((c: any) => norm(c.name) === wsName) ?? (wsCourse as any)) as any;
    }

    return null;
  }, [availableCourses, currentWorkspace, selectedCourse]);

  const courseName = useMemo(() => {
    return (courseInfo as any)?.name ?? (selectedCourse || "Course");
  }, [courseInfo, selectedCourse]);

  // --------- Group number/name ---------
  const groupNo = useMemo(() => {
    const ws: any = currentWorkspace as any;
    return (
      ws?.groupNo ??
      ws?.groupNumber ??
      ws?.groupIndex ??
      ws?.group_id ??
      ws?.groupId ??
      1
    );
  }, [currentWorkspace]);

  const defaultGroupName = useMemo(() => {
    const ws: any = currentWorkspace as any;
    return pickAny(ws, ["groupName", "name", "title"]) || "My Group";
  }, [currentWorkspace]);

  const groupNameStorageKey = useMemo(
    () => `clare_group_name__${currentWorkspaceId}`,
    [currentWorkspaceId]
  );

  const [groupName, setGroupName] = useState<string>(defaultGroupName);
  const [editingGroupName, setEditingGroupName] = useState(false);
  const [draftGroupName, setDraftGroupName] = useState<string>(defaultGroupName);

  useEffect(() => {
    const stored =
      typeof window !== "undefined" ? window.localStorage.getItem(groupNameStorageKey) : null;
    const name = stored && stored.trim() ? stored : defaultGroupName;
    setGroupName(name);
    setDraftGroupName(name);
    setEditingGroupName(false);
  }, [groupNameStorageKey, defaultGroupName]);

  const saveGroupName = async () => {
    const next = (draftGroupName || "").trim() || "My Group";

    // optimistic UI
    setGroupName(next);
    setDraftGroupName(next);
    setEditingGroupName(false);

    // preferred: call provided handler (backend)
    if (onRenameGroupName) {
      try {
        await onRenameGroupName(currentWorkspaceId, next);
        return;
      } catch {
        // fallback below
      }
    }

    try {
      window.localStorage.setItem(groupNameStorageKey, next);
    } catch {
      // ignore
    }
  };

  const cancelGroupName = () => {
    setDraftGroupName(groupName);
    setEditingGroupName(false);
  };

  // --------- Contacts (fixed bottom) ---------
  const instructorName = (courseInfo as any)?.instructor?.name ?? "N/A";
  const instructorEmail = String((courseInfo as any)?.instructor?.email ?? "").trim();

  const taName = (courseInfo as any)?.teachingAssistant?.name ?? "N/A";
  const taEmail = String((courseInfo as any)?.teachingAssistant?.email ?? "").trim();

  const displayName = useMemo(() => getUserName(user), [user]);

  // Team/Group space detection
  const isTeamSpace = useMemo(() => {
    const st = String(spaceType || "").toLowerCase();
    return st === "group" || st === "team";
  }, [spaceType]);

  return (
    <div className="h-full w-full flex flex-col min-h-0 bg-white">
      {/* ================= TOP (non-scroll) ================= */}
      <div className="flex-shrink-0">
        {/* Welcome */}
        <div className="px-4 pt-6 pb-6 space-y-3">
          <div className="text-[34px] leading-tight font-semibold">
            Welcome, {displayName}!
          </div>
        </div>

        <Separator className="bg-[#ECECF1]" />

        {/* Course + Group block */}
        <div className="px-4 pt-10 pb-10 space-y-4">
          <div className="text-[30px] leading-tight font-semibold">{courseName}</div>

          {/* My Space: simple Group No + Group Name */}
          {!isTeamSpace ? (
            <div className="space-y-3">
              <div className="text-[30px] leading-tight font-semibold">
                Group {String(groupNo)}
              </div>

              <div className="flex items-center justify-between gap-2">
                {!editingGroupName ? (
                  <>
                    <div className="text-[22px] leading-tight font-medium">
                      Group {groupName}
                    </div>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                      onClick={() => setEditingGroupName(true)}
                      aria-label="Edit group name"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <div className="w-full flex items-center gap-2">
                    <Input
                      value={draftGroupName}
                      onChange={(e) => setDraftGroupName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveGroupName();
                        if (e.key === "Escape") cancelGroupName();
                      }}
                      className="h-9"
                      autoFocus
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-9 w-9"
                      onClick={saveGroupName}
                      aria-label="Save group name"
                    >
                      <Check className="w-4 h-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-9 w-9"
                      onClick={cancelGroupName}
                      aria-label="Cancel edit group name"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            // Team/Group Space: white card + "Group Name" header + pencil rename + Invite
            <div className="rounded-2xl border bg-white overflow-hidden">
              <div className="px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="text-[14px] font-semibold text-foreground whitespace-nowrap">
                    Group Name
                  </div>

                  {!editingGroupName ? (
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="text-[14px] font-medium text-muted-foreground truncate max-w-[180px]">
                        {groupName}
                      </div>
                      <button
                        type="button"
                        className="inline-flex items-center text-muted-foreground hover:text-foreground"
                        onClick={() => setEditingGroupName(true)}
                        aria-label="Edit group name"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 min-w-0">
                      <Input
                        value={draftGroupName}
                        onChange={(e) => setDraftGroupName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveGroupName();
                          if (e.key === "Escape") cancelGroupName();
                        }}
                        className="h-8 w-[180px]"
                        autoFocus
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        onClick={saveGroupName}
                        aria-label="Save group name"
                      >
                        <Check className="w-4 h-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        onClick={cancelGroupName}
                        aria-label="Cancel edit group name"
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  )}
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  className="h-9 px-3 text-[13px]"
                  onClick={onInviteGroupMembers}
                >
                  <Mail className="w-4 h-4 mr-2" />
                  Invite
                </Button>
              </div>

              <div className="px-3 pb-3">
                {/* Old GroupMembers list UI */}
                <GroupMembers members={groupMembers as any} />
              </div>
            </div>
          )}
        </div>

        <Separator className="bg-[#ECECF1]" />
      </div>

      {/* ================= MIDDLE (only scroll) ================= */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <div className="h-full min-h-0 panelScroll px-0 py-0">
          <SavedChatSection
            isLoggedIn={isLoggedIn}
            savedChats={savedChats}
            onLoadChat={onLoadChat}
            onDeleteSavedChat={onDeleteSavedChat}
            onRenameSavedChat={onRenameSavedChat}
          />
        </div>
      </div>

      {/* ================= BOTTOM (fixed, non-scroll) ================= */}
      <div className="flex-shrink-0">
        <Separator className="bg-[#ECECF1]" />
        <div className="px-4 py-4 space-y-2 text-[16px]">
          <div className="text-muted-foreground">
            Instructor:&nbsp;
            {instructorEmail ? (
              <a
                href={gmailComposeLink(
                  instructorEmail,
                  `[Clare] Question about ${courseName}`,
                  `Hi ${instructorName},\n\nI have a question about ${courseName}:\n\n(Write your question here)\n\nThanks,\n`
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

          <div className="text-muted-foreground">
            TA:&nbsp;
            {taEmail ? (
              <a
                href={gmailComposeLink(
                  taEmail,
                  `[Clare] Help request for ${courseName}`,
                  `Hi ${taName},\n\nI need help with ${courseName}:\n\n(Write your question here)\n\nThanks,\n`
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
      </div>
    </div>
  );
}
