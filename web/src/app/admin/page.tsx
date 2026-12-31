"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import { Table } from "@/components/ui/Table";
import { apiFetch } from "@/lib/api";
import { errorMessage } from "@/lib/lending";

interface AuditEvent {
  seq: number;
  eventId: string;
  service: string;
  action: string;
  actorId: string | null;
  correlationId: string;
  occurredAt: string;
  payload: Record<string, unknown>;
  prevHash: string;
  hash: string;
}

interface VerifyResult {
  valid: boolean;
  checked: number;
  brokenAtSeq: number | null;
}

const PAGE_SIZE = 25;
const shortId = (id: string | null) => (id ? id.slice(0, 8) : "-");
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "medium" });

export default function AdminPage() {
  const latest = useRef(0);
  const [page, setPage] = useState(0);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [result, setResult] = useState<VerifyResult | null>(null);

  const load = useCallback(async (pageNo: number) => {
    const id = ++latest.current;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<{ events: AuditEvent[] }>(
        `/api/audit/events?limit=${PAGE_SIZE}&offset=${pageNo * PAGE_SIZE}`,
      );
      if (id === latest.current) setEvents(res.events);
    } catch (error) {
      if (id === latest.current) {
        setEvents([]);
        setLoadError(errorMessage(error));
      }
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(page);
  }, [page, load]);

  async function verify() {
    setVerifying(true);
    setVerifyError(null);
    try {
      setResult(await apiFetch<VerifyResult>("/api/audit/verify"));
    } catch (error) {
      setResult(null);
      setVerifyError(errorMessage(error));
    } finally {
      setVerifying(false);
    }
  }

  const broken = result && !result.valid ? result.brokenAtSeq : null;

  return (
    <>
      <PageHeader
        title="Audit log"
        subtitle="Every important action is recorded here. Each entry is linked to the one before it, so a change to history can be detected."
      />

      <Card className="mb-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={verifying} aria-busy={verifying} onClick={verify}>
            {verifying ? "Checking..." : "Verify the chain"}
          </Button>
          <Button variant="danger" disabled={loading} onClick={() => void load(page)}>
            Refresh
          </Button>
        </div>
        {result && result.valid && (
          <p role="status" className="mt-3 rounded-md bg-accent px-3 py-2 text-sm text-brand">
            The chain is intact. {result.checked} entries were checked.
          </p>
        )}
        {result && !result.valid && (
          <p role="alert" className="mt-3 rounded-md bg-warn-bg px-3 py-2 text-sm text-warn">
            History was changed. The chain breaks at entry #{result.brokenAtSeq ?? "?"}.
          </p>
        )}
        {verifyError && (
          <p role="alert" className="mt-3 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
            {verifyError}
          </p>
        )}
      </Card>

      <Card>
        {loading ? (
          <p className="text-sm">Loading...</p>
        ) : loadError ? (
          <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
            {loadError}
          </p>
        ) : events.length === 0 ? (
          <p className="text-sm">{page === 0 ? "No audit entries yet." : "No older entries."}</p>
        ) : (
          <Table
            headers={["#", "Time", "Service", "Action", "Actor", "Correlation", "Hash", "Details"]}
            rows={events.map((e) => [
              <span key="s" className="flex items-center gap-2">
                {e.seq}
                {broken === e.seq && <Badge tone="warn">Broken here</Badge>}
              </span>,
              when(e.occurredAt),
              e.service,
              e.action,
              <span key="a" title={e.actorId ?? ""}>
                {shortId(e.actorId)}
              </span>,
              <span key="c" title={e.correlationId}>
                {shortId(e.correlationId)}
              </span>,
              <span key="h" title={e.hash}>
                {e.hash.slice(0, 10)}
              </span>,
              <details key="d">
                <summary className="cursor-pointer text-brand underline">View</summary>
                <pre className="mt-1 whitespace-pre-wrap text-xs">{JSON.stringify(e.payload, null, 2)}</pre>
              </details>,
            ])}
          />
        )}
        <div className="mt-4 flex items-center gap-3">
          <Button variant="danger" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>
            Newer
          </Button>
          <span className="text-sm">Page {page + 1}, newest first</span>
          <Button variant="danger" disabled={events.length < PAGE_SIZE || loading} onClick={() => setPage(page + 1)}>
            Older
          </Button>
        </div>
      </Card>
    </>
  );
}