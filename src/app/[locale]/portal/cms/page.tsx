"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export default function CmsPortalPage() {
  const [items, setItems] = useState<Array<{ id: string; type: string; slug: string; title: string; status: string }>>([]);
  const [type, setType] = useState("NEWS");
  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [status, setStatus] = useState("PUBLISHED");
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/v1/cms");
    if (res.ok) setItems((await res.json()).data ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v1/cms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, slug, title, body, status }),
    });
    const json = await res.json();
    setMsg(res.ok ? `Saved "${json.data.title}"` : json.error?.message || "CMS Editor role required");
    if (res.ok) {
      setSlug("");
      setTitle("");
      setBody("");
      load();
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-slate-900">CMS &amp; Editorial Portal</h1>
      <p className="mt-1 text-sm text-slate-600">Publish news, area guides, FAQs, and draft legal pages with revision history.</p>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Create / Publish Content</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={save} className="space-y-3">
              <Select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="NEWS">News</option>
                <option value="BLOG">Blog</option>
                <option value="AREA_GUIDE">Area Guide</option>
                <option value="FAQ">FAQ</option>
                <option value="LEGAL">Legal Policy (Draft)</option>
              </Select>
              <Input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="url-slug" required />
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" required />
              <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Article body..." required />
              <Select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="PUBLISHED">Publish Now</option>
                <option value="DRAFT">Save Draft</option>
                <option value="SCHEDULED">Scheduled</option>
              </Select>
              {msg && <p className="text-xs text-[#0B4F3E]">{msg}</p>}
              <Button type="submit" className="w-full">Save Content</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Published Content ({items.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {items.map((item) => (
              <div key={item.id} className="flex items-center justify-between rounded border border-slate-200 p-2.5">
                <div>
                  <p className="font-semibold text-slate-900">{item.title}</p>
                  <p className="text-slate-500">/{item.slug}</p>
                </div>
                <Badge variant="emerald">{item.type}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
