import { WorkSession, WorkTaskItem } from '../types/lensa';

function ensureSingleCurrentTask(tasks: WorkTaskItem[]): WorkTaskItem[] {
  const hasActive = tasks.some((t) => t.isCurrent && !t.completed);
  if (hasActive) {
    let found = false;
    return tasks.map((t) => {
      if (t.isCurrent && !t.completed && !found) {
        found = true;
        return t;
      }
      return { ...t, isCurrent: false };
    });
  }
  const firstIncomplete = tasks.find((t) => !t.completed);
  if (!firstIncomplete) {
    return tasks.map((t) => ({ ...t, isCurrent: false }));
  }
  return tasks.map((t) => ({
    ...t,
    isCurrent: t.id === firstIncomplete.id,
  }));
}

export function getActiveWorkSession(
  sessions: WorkSession[],
  activeSessionId: string
): WorkSession | null {
  if (sessions.length === 0) return null;
  return sessions.find((s) => s.id === activeSessionId) ?? sessions[0];
}

export function createWorkSession(
  sessions: WorkSession[],
  input: {
    id: string;
    title: string;
    description: string;
    initialTaskTitle?: string;
    createdAt: string;
  }
): { sessions: WorkSession[]; created: WorkSession } {
  const trimmedTask = input.initialTaskTitle?.trim();
  const initialTasks: WorkTaskItem[] = trimmedTask
    ? [
        {
          id: `${input.id}-task-1`,
          title: trimmedTask,
          completed: false,
          isCurrent: true,
        },
      ]
    : [];

  const created: WorkSession = {
    id: input.id,
    title: input.title.trim(),
    description: input.description.trim(),
    tasks: initialTasks,
    createdAt: input.createdAt,
  };

  return {
    sessions: [created, ...sessions],
    created,
  };
}

export function deleteWorkSession(
  sessions: WorkSession[],
  sessionId: string,
  activeSessionId: string
): { sessions: WorkSession[]; nextActiveSessionId: string } {
  const remaining = sessions.filter((s) => s.id !== sessionId);
  if (remaining.length === 0) {
    return { sessions: [], nextActiveSessionId: '' };
  }
  const nextActiveSessionId =
    activeSessionId === sessionId ? remaining[0].id : activeSessionId;
  return { sessions: remaining, nextActiveSessionId };
}

export function updateWorkSessionTitle(
  sessions: WorkSession[],
  sessionId: string,
  nextTitle: string
): WorkSession[] {
  const cleaned = nextTitle.trim();
  if (!cleaned) return sessions;
  return sessions.map((session) =>
    session.id === sessionId ? { ...session, title: cleaned } : session
  );
}

export function addTaskToSession(
  sessions: WorkSession[],
  sessionId: string,
  taskId: string,
  title: string
): WorkSession[] {
  const cleaned = title.trim();
  if (!cleaned) return sessions;
  return sessions.map((session) => {
    if (session.id !== sessionId) return session;
    const hasActive = session.tasks.some((t) => t.isCurrent && !t.completed);
    const nextTask: WorkTaskItem = {
      id: taskId,
      title: cleaned,
      completed: false,
      isCurrent: !hasActive,
    };
    return {
      ...session,
      tasks: ensureSingleCurrentTask([nextTask, ...session.tasks]),
    };
  });
}

export function toggleTaskInSession(
  sessions: WorkSession[],
  sessionId: string,
  taskId: string
): WorkSession[] {
  return sessions.map((session) => {
    if (session.id !== sessionId) return session;
    const toggled = session.tasks.map((task) =>
      task.id === taskId
        ? {
            ...task,
            completed: !task.completed,
            isCurrent: !task.completed ? false : task.isCurrent,
          }
        : task
    );
    return {
      ...session,
      tasks: ensureSingleCurrentTask(toggled),
    };
  });
}

export function setCurrentTaskInSession(
  sessions: WorkSession[],
  sessionId: string,
  taskId: string
): WorkSession[] {
  return sessions.map((session) => {
    if (session.id !== sessionId) return session;
    return {
      ...session,
      tasks: session.tasks.map((task) => ({
        ...task,
        isCurrent: task.id === taskId && !task.completed,
      })),
    };
  });
}

export function deleteTaskFromSession(
  sessions: WorkSession[],
  sessionId: string,
  taskId: string
): WorkSession[] {
  return sessions.map((session) => {
    if (session.id !== sessionId) return session;
    const remaining = session.tasks.filter((t) => t.id !== taskId);
    return {
      ...session,
      tasks: ensureSingleCurrentTask(remaining),
    };
  });
}

export function getSessionProgress(session: WorkSession): {
  total: number;
  completed: number;
  remaining: number;
  percent: number;
} {
  const total = session.tasks.length;
  const completed = session.tasks.filter((t) => t.completed).length;
  const remaining = total - completed;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, remaining, percent };
}
