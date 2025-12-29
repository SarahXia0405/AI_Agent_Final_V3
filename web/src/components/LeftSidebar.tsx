// web/src/components/LeftSidebar.tsx
import React, { useMemo, useState } from "react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Separator } from "./ui/separator";
import { Label } from "./ui/label";
import { Input } from "./ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  LogOut,
  User as UserIcon,
  BookOpen,
  Languages,
  GraduationCap,
  Users,
  Bookmark,
  MessageSquare,
  Trash2,
  Pencil,
  Check,
  X,
} from "lucide-react";

import type {
  LearningMode,
  Language,
  SpaceType,
  GroupMember,
  User,
  SavedItem,
  SavedChat,
  Workspace,
  CourseInfo,
} from "../App";

type Props = {
  learningMode: LearningMode;
  language: Language;
  onLearningModeChange: (m: LearningMode) => void;
  onLanguageChange: (l: Language) => void;

  spaceType: SpaceType;
  groupMembers: GroupMember[];

  user: User | null;
  onLogin: (u: User | null) => void;
  onLogout: () => void;
  isLoggedIn: boolean;

  onEditProfile?: () => void;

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
  onLoadChat: (c: SavedChat) => void;
  onDeleteSavedChat: (id: string) => void;
  onRenameSavedChat?: (id: string, newTitle: string) => void;

  currentWorkspaceId: string;
  workspaces: Workspace[];

  selectedCourse: string;
  availableCourses: CourseInfo[];
};

const LEARNING_MODE_OPTIONS: Array<{ value: LearningMode; label: string }> = [
  { value: "general", label: "General" },
  { value: "concept", label: "Concept" },
  { value: "socratic", label: "Socratic" },
  { value: "exam", label: "Exam" },
  { value: "assignment", label: "Assignment" },
  { value: "summary", label: "Summary" },
];

const LANGUAGE_OPTIONS: Array<{ value: Language; label: string }> = [
  { value: "auto", label: "Auto" },
  { value: "en", label: "English" },
  { value: "zh", label: "中文" },
];

function formatWhen(d: Date) {
  try {
    return new Date(d).toLocaleString();
  } catch {
    return "";
  }
}

export function LeftSidebar(props: Props) {
  const {
    learningMode,
    language,
    onLearningModeChange,
    onLanguageChange,
    spaceType,
    groupMembers,
    user,
    onLogout,
    isLoggedIn,
    onEditProfile,
    savedItems,
    recentlySavedId,
    onUnsave,
    savedChats,
    onLoadChat,
    onDeleteSavedChat,
    onRenameSavedChat,
    currentWorkspaceId,
    workspaces,
    selectedCourse,
    availableCourses,
  } = props;

  const currentWorkspace = useMemo(
    () => workspaces.find((w) => w.id === currentWorkspaceId),
    [workspaces, currentWorkspaceId]
  );

  const workspaceSavedItems = useMemo(
    () => savedItems.filter((x) => x.workspaceId === currentWorkspaceId),
    [savedItems, currentWorkspaceId]
  );

  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>("");

  const beginRename = (chat: SavedChat) => {
    setRenameId(chat.id);
    setRenameDraft(chat.title);
  };

  const commitRename = () => {
    if (!renameId) return;
    const t = renameDraft.trim();
    if (!t) return;
    onRenameSavedChat?.(renameId, t);
    setRenameId(null);
    setRenameDraft("");
  };

  const cancelRename = () => {
    setRenameId(null);
    setRenameDraft("");
  };

  return (
    <div className="col min-h-0 flex-1 overflow-hidden">
      {/* Fixed top section */}
      <div className="colFixed p-4 space-y-3">
        {/* User card */}
        <Card className="p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-9 w-9 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                <UserIcon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">
                  {user?.name || "User"}
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {user?.email || ""}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {onEditProfile && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onEditProfile}
                  title="Edit profile"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              )}
              {isLoggedIn && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onLogout}
                  title="Logout"
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </Card>

        {/* Settings */}
        <Card className="p-3 space-y-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4" />
            <div className="text-sm font-medium">Learning</div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Learning Mode</Label>
            <Select
              value={learningMode}
              onValueChange={(v) => onLearningModeChange(v as LearningMode)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select mode" />
              </SelectTrigger>
              <SelectContent>
                {LEARNING_MODE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Languages className="h-4 w-4" />
              <Label className="text-xs">Language</Label>
            </div>
            <Select
              value={language}
              onValueChange={(v) => onLanguageChange(v as Language)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select language" />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Optional: course indicator (for course workspaces) */}
          {currentWorkspace?.category === "course" && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-4 w-4" />
                <Label className="text-xs">Course</Label>
              </div>
              <div className="text-xs text-muted-foreground">
                {currentWorkspace.courseName || currentWorkspace.courseInfo?.name || "Course"}
              </div>
              {currentWorkspace.courseInfo?.instructor?.name && (
                <div className="text-xs text-muted-foreground">
                  Instructor: {currentWorkspace.courseInfo.instructor.name}
                </div>
              )}
            </div>
          )}

          {spaceType === "group" && (
            <>
              <Separator />
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  <div className="text-sm font-medium">Members</div>
                </div>
                <div className="space-y-2">
                  {groupMembers.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">
                          {m.name}
                          {m.isAI ? " (AI)" : ""}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {m.email}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Scrollable content (ONLY this scrolls in LeftSidebar) */}
      <div className="colFlex min-h-0 overflow-hidden">
        <div className="panelScroll flex-1 min-h-0 p-4 space-y-4">
          {/* Saved Items */}
          <Card className="p-3">
            <div className="flex items-center gap-2 mb-2">
              <Bookmark className="h-4 w-4" />
              <div className="text-sm font-medium">Saved</div>
              <div className="ml-auto text-xs text-muted-foreground">
                {workspaceSavedItems.length}
              </div>
            </div>

            {workspaceSavedItems.length === 0 ? (
              <div className="text-xs text-muted-foreground">
                No saved items in this workspace yet.
              </div>
            ) : (
              <div className="space-y-2">
                {workspaceSavedItems.map((it) => {
                  const highlight = recentlySavedId && recentlySavedId === it.id;
                  return (
                    <div
                      key={it.id}
                      className={[
                        "rounded-md border border-border p-2",
                        highlight ? "ring-2 ring-ring/30" : "",
                      ].join(" ")}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">
                            {it.title}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {formatWhen(it.timestamp)}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            Type: {it.type}
                            {it.format ? ` · ${it.format}` : ""}
                          </div>
                        </div>

                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onUnsave(it.id)}
                          title="Remove"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Saved Chats */}
          <Card className="p-3">
            <div className="flex items-center gap-2 mb-2">
              <MessageSquare className="h-4 w-4" />
              <div className="text-sm font-medium">Saved Chats</div>
              <div className="ml-auto text-xs text-muted-foreground">
                {savedChats.length}
              </div>
            </div>

            {savedChats.length === 0 ? (
              <div className="text-xs text-muted-foreground">
                No saved chats yet.
              </div>
            ) : (
              <div className="space-y-2">
                {savedChats.map((c) => {
                  const renaming = renameId === c.id;
                  return (
                    <div
                      key={c.id}
                      className="rounded-md border border-border p-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {renaming ? (
                            <div className="space-y-2">
                              <Input
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                placeholder="Chat title"
                              />
                              <div className="flex items-center gap-2">
                                <Button
                                  size="sm"
                                  onClick={commitRename}
                                  disabled={!renameDraft.trim()}
                                  title="Save"
                                >
                                  <Check className="h-4 w-4 mr-1" />
                                  Save
                                </Button>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={cancelRename}
                                  title="Cancel"
                                >
                                  <X className="h-4 w-4 mr-1" />
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="text-xs font-medium truncate">
                                {c.title}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {formatWhen(c.timestamp)}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                Mode: {c.chatMode} · Messages: {c.messages.length}
                              </div>
                            </>
                          )}
                        </div>

                        {!renaming && (
                          <div className="flex items-center gap-1">
                            {onRenameSavedChat && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => beginRename(c)}
                                title="Rename"
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onDeleteSavedChat(c.id)}
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        )}
                      </div>

                      {!renaming && (
                        <div className="mt-2">
                          <Button
                            size="sm"
                            className="w-full"
                            onClick={() => onLoadChat(c)}
                          >
                            Open
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Small workspace debug/indicator (optional, helpful in dev) */}
          <Card className="p-3">
            <div className="text-xs text-muted-foreground">
              Workspace:{" "}
              <span className="text-foreground">
                {currentWorkspace?.name || currentWorkspaceId}
              </span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
