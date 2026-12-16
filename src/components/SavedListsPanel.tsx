"use client";

import {
  useCallback,
  useEffect,
  useId,
  useReducer,
  useRef,
  useState,
} from "react";
import { FolderClosed, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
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
import { validateSavedListInput } from "@/domain/saved-places/saved-list-validation";
import {
  initialSavedListsState,
  savedListsReducer,
  type SavedList,
} from "@/domain/saved-places/saved-lists";
import {
  createList,
  deleteList,
  fetchLists,
  renameList,
  type ListResult,
} from "@/lib/saved-lists";

const HEADING_ID = "saved-lists-heading";

/**
 * The custom lists of the user, in the Bookmarks section of the Saved page (US-D2-01, #49):
 * create a list with a name, rename it, delete it. Deleting a list keeps its places in the bookmarks.
 * Putting places in a list is #50 and #51.
 */
export default function SavedListsPanel() {
  const [state, dispatch] = useReducer(
    savedListsReducer,
    initialSavedListsState
  );
  const [creating, setCreating] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<SavedList | null>(null);
  const newListButton = useRef<HTMLButtonElement>(null);

  const reload = useCallback(async () => {
    dispatch({ type: "load" });
    const result = await fetchLists();
    dispatch(
      result.ok
        ? { type: "loaded", lists: result.lists }
        : { type: "load-failed", message: result.message }
    );
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const focusHeading = () => document.getElementById(HEADING_ID)?.focus();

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
          onSubmit={createList}
          onDone={(list) => {
            dispatch({ type: "created", list });
            setCreating(false);
          }}
          onCancel={() => {
            setCreating(false);
            // The button is back after this render.
            setTimeout(() => newListButton.current?.focus());
          }}
          className="mb-3"
        />
      )}

      {state.status === "loading" && (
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
            onClick={() => void reload()}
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
            {state.lists.map((list) =>
              renamingId === list.id ? (
                <li key={list.id} className="px-4 py-3">
                  <ListNameForm
                    label={`New name for ${list.name}`}
                    initialName={list.name}
                    submitLabel="Save"
                    pendingLabel="Saving…"
                    onSubmit={(name) => renameList(list.id, name)}
                    onDone={(renamed) => {
                      dispatch({ type: "renamed", list: renamed });
                      setRenamingId(null);
                    }}
                    onCancel={() => setRenamingId(null)}
                  />
                </li>
              ) : (
                <li
                  key={list.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <span className="min-w-0 break-words font-medium text-slate-900">
                    {list.name}
                  </span>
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
                </li>
              )
            )}
          </ul>
        ))}

      <DeleteListDialog
        list={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={(id) => {
          dispatch({ type: "deleted", id });
          setDeleting(null);
          // The row is gone, so the focus goes to the heading, which also says the new count.
          focusHeading();
        }}
      />
    </section>
  );
}

/** The name field of a new list or of a rename, with its check (1 to 60 characters) and the answer of the API. */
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
  onDone: (list: SavedList) => void;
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

    // The same check as the API, so an empty name is told at once, with no request (AC4).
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
      onDone(result.list);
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

/** Asks before deleting a list, and says that its places stay in the bookmarks (AC3). */
function DeleteListDialog({
  list,
  onClose,
  onDeleted,
}: {
  list: SavedList | null;
  onClose: () => void;
  onDeleted: (id: string) => void;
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
    const result = await deleteList(list.id);
    setPending(false);

    if (result.ok) {
      onDeleted(list.id);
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
