"use client";

import { useEffect, useState } from "react";

interface Notification {
  id: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetch("/api/notifications")
      .then((response) => response.json())
      .then((body: { data?: Notification[] }) => setNotifications(body.data ?? []))
      .finally(() => setLoading(false));
  }, []);

  const markRead = async (id?: string) => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(id ? { id } : {}),
    });
    setNotifications((items) =>
      items.map((item) =>
        !id || item.id === id ? { ...item, read_at: new Date().toISOString() } : item
      )
    );
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Notifications</h1>
        {notifications.some((item) => !item.read_at) ? (
          <button
            type="button"
            className="text-sm font-medium text-blue-700"
            onClick={() => void markRead()}
          >
            Mark all read
          </button>
        ) : null}
      </div>
      {loading ? (
        <p className="text-sm text-slate-600">Loading notifications...</p>
      ) : notifications.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
          No notifications yet.
        </p>
      ) : (
        notifications.map((item) => (
          <article
            key={item.id}
            className="rounded-lg border border-slate-200 bg-white p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{item.title}</h2>
                <p className="mt-1 text-sm text-slate-700">{item.body}</p>
              </div>
              {!item.read_at ? (
                <button
                  type="button"
                  className="text-xs font-medium text-blue-700"
                  onClick={() => void markRead(item.id)}
                >
                  Mark read
                </button>
              ) : null}
            </div>
          </article>
        ))
      )}
    </div>
  );
}
