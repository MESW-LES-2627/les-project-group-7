"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  ChevronRight,
  FolderClosed,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { validateSavedListInput } from "@/domain/saved-places/saved-list-validation";
import type { SavedList } from "@/domain/saved-places/saved-lists";
import type { ListDeleteResult, ListResult } from "@/lib/saved-lists";
import { useSavedLists } from "./SavedListsProvider";
import SavedPlaceRow from "./SavedPlaceRow";

const HEADING_ID = "saved-lists-heading";

export default function SavedListsPanel() {
  const lists = useSavedLists();
  const [creating, setCreating] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<SavedList | null>(null);
  const [openIds, setOpenIds] = useState<string[]>([]);
  const newListButton = useRef<HTMLButtonElement>(null);

  const ensureLists = lists?.ensureLists;
  useEffect(() => {
    ensureLists?.();
  }, [ensureLists]);

  if (!lists) return null;
  const { state } = lists;
  const loading = state.status === "loading" || state.status === "idle";

  const focusHeading = () => document.getElementById(HEADING_ID)?.focus();

  function toggleOpen(listId: string) {
    if (openIds.includes(listId)) {
      setOpenIds(openIds.filter((id) => id !== listId));
    } else {
      setOpenIds([...openIds, listId]);
      lists?.loadEntries(listId);
    }
  }

  return (
    <section aria-labelledby={HEADING_ID} className="mb-6">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3
          id={HEADING_ID}
          tabIndex={-1}
          className="flex items-center gap-2 text-sm font-semibold text-slate-900 focus:outline-none"
        >
          <FolderClosed className="h-4 w-4 text-slate-500" aria-hidden="true" />
          Lists{" "}
          {state.status === "ready" && (
            <span className="font-normal text-slate-500">
              ({state.lists.length})
            </span>
          )}
        </h3>

        {state.status === "ready" && !creating && (
          <Button
            ref={newListButton}
            size="sm"
            variant="outline"
            onClick={() => {
              setRenamingId(null);
              setCreating(true);
            }}
          >
            <Plus aria-hidden="true" />
            New list
          </Button>
        )}
      </div>

      {creating && (
        <ListNameForm
          label="Name of the new list"
          submitLabel="Create list"
          pendingLabel="Creating…"
          onSubmit={lists.create}
          onDone={() => setCreating(false)}
          onCancel={() => {
            setCreating(false);

            setTimeout(() => newListButton.current?.focus());
          }}
          className="mb-3"
        />
      )}

      {loading && (
        <p
          role="status"
          className="flex items-center gap-2 py-3 text-sm text-slate-500"
        >
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading your lists…
        </p>
      )}

      {state.status === "error" && (
        <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center">
          <p className="text-sm text-slate-600">{state.message}</p>
          <Button
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={() => void lists.reload()}
          >
            Try again
          </Button>
        </div>
      )}

      {state.status === "ready" &&
        (state.lists.length === 0 ? (
          !creating && (
            <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">
              No lists yet. Make one to group your bookmarks, like “Best cafés
              in Paris”.
            </p>
          )
        ) : (
          <ul
            role="list"
            aria-label="Your lists"
            className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white"
          >
            {state.lists.map((list) => {
              if (renamingId === list.id) {
                return (
                  <li key={list.id} className="px-4 py-3">
                    <ListNameForm
                      label={`New name for ${list.name}`}
                      initialName={list.name}
                      submitLabel="Save"
                      pendingLabel="Saving…"
                      onSubmit={(name) => lists.rename(list.id, name)}
                      onDone={() => setRenamingId(null)}
                      onCancel={() => setRenamingId(null)}
                    />
                  </li>
                );
              }

              const open = openIds.includes(list.id);
              const placesId = `saved-list-${list.id}-places`;
              const entries = state.entries[list.id];

              return (
                <li key={list.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      id={`saved-list-${list.id}-toggle`}
                      aria-expanded={open}
                      aria-controls={placesId}
                      onClick={() => toggleOpen(list.id)}
                      className="flex min-w-0 items-center gap-1.5 rounded text-left font-medium text-slate-900 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                    >
                      <ChevronRight
                        className={cn(
                          "h-4 w-4 shrink-0 text-slate-500 transition-transform",
                          open && "rotate-90"
                        )}
                        aria-hidden="true"
                      />
                      <span className="break-words">{list.name}</span>
                      {entries?.status === "ready" && (
                        <span className="shrink-0 text-sm font-normal text-slate-500">
                          ({entries.entries.length})
                        </span>
                      )}
                    </button>
                    <div className="flex shrink-0 gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Rename list: ${list.name}`}
                        onClick={() => {
                          setCreating(false);
                          setRenamingId(list.id);
                        }}
                      >
                        <Pencil aria-hidden="true" />
                        Rename
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Delete list: ${list.name}`}
                        onClick={() => setDeleting(list)}
                      >
                        <Trash2 aria-hidden="true" />
                        Delete
                      </Button>
                    </div>
                  </div>

                  {open && (
                    <div id={placesId} className="mt-3">
                      <ListPlaces list={list} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ))}

      <DeleteListDialog
        list={deleting}
        onDelete={lists.remove}
        onClose={() => setDeleting(null)}
        onDeleted={() => {
          setDeleting(null);

          focusHeading();
        }}
      />
    </section>
  );
}

function ListPlaces({ list }: { list: SavedList }) {
  const lists = useSavedLists();
  const [message, setMessage] = useState("");
  if (!lists) return null;

  const entries = lists.state.entries[list.id];

  if (!entries || entries.status === "loading") {
    return (
      <p
        role="status"
        className="flex items-center gap-2 text-sm text-slate-500"
      >
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Loading the places…
      </p>
    );
  }

  if (entries.status === "error") {
    return (
      <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
        The places of this list could not be loaded.
        <Button
          size="sm"
          variant="outline"
          onClick={() => lists.loadEntries(list.id, true)}
        >
          Try again
        </Button>
      </p>
    );
  }

  if (entries.entries.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
        No places yet. Use “Add to list” on a bookmark to put it here.
      </p>
    );
  }

  return (
    <>
      <ul
        role="list"
        aria-label={`Places in ${list.name}`}
        className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        {entries.entries.map((entry) => (
          <SavedPlaceRow
            key={entry.placeId}
            place={entry.place}
            removeLabel={`Remove from ${list.name}`}
            pending={lists.isEntryPending(list.id, entry.placeId)}
            onRemove={async () => {
              setMessage("");
              const result = await lists.removePlace(list.id, entry.placeId);
              if (!result.ok) {
                setMessage(result.message);
                return;
              }
              // The row is gone: the focus goes to the button of the list, not to the top of the page
              document.getElementById(`saved-list-${list.id}-toggle`)?.focus();
            }}
          />
        ))}
      </ul>
      {message && (
        <p role="alert" className="mt-1.5 text-sm text-rose-700">
          {message}
        </p>
      )}
    </>
  );
}

function ListNameForm({
  label,
  initialName = "",
  submitLabel,
  pendingLabel,
  onSubmit,
  onDone,
  onCancel,
  className,
}: {
  label: string;
  initialName?: string;
  submitLabel: string;
  pendingLabel: string;
  onSubmit: (name: string) => Promise<ListResult>;
  onDone: () => void;
  onCancel: () => void;
  className?: string;
}) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const inputId = useId();
  const errorId = useId();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;

    const validation = validateSavedListInput({ name });
    if (!validation.ok) {
      setError(validation.errors.name ?? "Give the list a name");
      return;
    }

    setPending(true);
    setError("");
    const result = await onSubmit(validation.value.name);
    setPending(false);

    if (result.ok) {
      onDone();
    } else {
      setError(result.message);
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-busy={pending}
      className={className}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !pending) {
          event.stopPropagation();
          onCancel();
        }
      }}
    >
      <Label htmlFor={inputId}>{label}</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id={inputId}
          autoFocus
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (error) setError("");
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          placeholder="Best cafés in Paris"
          autoComplete="off"
        />
        <div className="flex shrink-0 gap-2">
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? (
              <>
                <Loader2 className="animate-spin" aria-hidden="true" />
                {pendingLabel}
              </>
            ) : (
              submitLabel
            )}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onCancel}
            disabled={pending}
          >
            Cancel
          </Button>
        </div>
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-sm text-rose-700">
          {error}
        </p>
      )}
    </form>
  );
}

function DeleteListDialog({
  list,
  onDelete,
  onClose,
  onDeleted,
}: {
  list: SavedList | null;
  onDelete: (id: string) => Promise<ListDeleteResult>;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setMessage("");
  }, [list]);

  function close() {
    if (!pending) onClose();
  }

  async function confirm() {
    if (!list) return;

    setPending(true);
    setMessage("");
    const result = await onDelete(list.id);
    setPending(false);

    if (result.ok) {
      onDeleted();
    } else {
      setMessage(result.message);
    }
  }

  return (
    <Dialog
      open={list !== null}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent aria-busy={pending} onClose={close}>
        <DialogHeader>
          <DialogTitle>Delete this list?</DialogTitle>
          <DialogDescription className="text-balance text-sm">
            <strong className="break-words">{list?.name}</strong> will be
            deleted. The places in it stay in your bookmarks.
          </DialogDescription>
        </DialogHeader>

        {message && (
          <p role="alert" className="mt-4 text-sm text-rose-700">
            {message}
          </p>
        )}

        <DialogFooter className="mt-5 flex-col-reverse gap-2 sm:flex-row">
          <Button
            autoFocus
            variant="outline"
            onClick={close}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button variant="destructive" onClick={confirm} disabled={pending}>
            {pending ? (
              <>
                <Loader2 className="animate-spin" aria-hidden="true" />
                Deleting…
              </>
            ) : (
              "Delete list"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
