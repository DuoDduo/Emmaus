"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Button } from "./button";
import { Textarea } from "./textarea";

/** A yes-or-no question, asked in the page instead of the browser's own pop-up. */
export interface ConfirmOptions {
  title: string;
  /** One or two plain sentences: what happens, and whether it can be undone. */
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button, for things that remove or end something. */
  danger?: boolean;
}

/** A question that needs a short written answer, such as a reason. */
export interface AskOptions extends ConfirmOptions {
  label: string;
  hint?: string;
  maxLength?: number;
}

type Request = { id: number } & (
  | { type: "confirm"; options: ConfirmOptions; resolve: (ok: boolean) => void }
  | { type: "ask"; options: AskOptions; resolve: (answer: string | null) => void }
);

interface DialogApi {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  ask: (options: AskOptions) => Promise<string | null>;
}

const DialogContext = createContext<DialogApi | null>(null);

const DIALOG =
  "m-auto w-[min(28rem,calc(100vw-2rem))] rounded-card border border-line bg-surface p-0 " +
  "text-text shadow-[var(--shadow-overlay)] backdrop:bg-black/40";

/** Mount once near the root; then call useConfirm() or useAsk() anywhere below. */
export function DialogProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);
  const counter = useRef(0);

  const [api] = useState<DialogApi>(() => ({
    confirm: (options) =>
      new Promise<boolean>((resolve) =>
        setRequest({ id: ++counter.current, type: "confirm", options, resolve }),
      ),
    ask: (options) =>
      new Promise<string | null>((resolve) =>
        setRequest({ id: ++counter.current, type: "ask", options, resolve }),
      ),
  }));

  function finish(answer: string | null) {
    if (!request) return;
    if (request.type === "confirm") request.resolve(answer !== null);
    else request.resolve(answer);
    setRequest(null);
  }

  return (
    <DialogContext.Provider value={api}>
      {children}
      {request && <DialogBox key={request.id} request={request} onFinish={finish} />}
    </DialogContext.Provider>
  );
}

/** `answer` is null when cancelled; for a confirm, any string means yes. */
function DialogBox({
  request,
  onFinish,
}: {
  request: Request;
  onFinish: (answer: string | null) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [answer, setAnswer] = useState("");
  const { options } = request;
  const asking = request.type === "ask";

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!asking) return onFinish("yes");
    const text = answer.trim();
    if (text) onFinish(text);
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="app-dialog-title"
      className={DIALOG}
      onCancel={(event) => {
        event.preventDefault(); // Escape: close through React so the promise settles.
        onFinish(null);
      }}
      onClick={(event) => {
        if (event.target === ref.current) onFinish(null); // a click on the backdrop
      }}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-6">
        <h2 id="app-dialog-title" className="text-title">
          {options.title}
        </h2>
        {options.body && <p className="text-body text-text-2">{options.body}</p>}
        {request.type === "ask" && (
          <Textarea
            label={request.options.label}
            hint={request.options.hint}
            maxLength={request.options.maxLength ?? 500}
            required
            autoFocus
            rows={3}
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
          />
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => onFinish(null)}>
            {options.cancelLabel ?? "Cancel"}
          </Button>
          <Button
            type="submit"
            variant={options.danger ? "danger" : "primary"}
            autoFocus={!asking}
            disabled={asking && !answer.trim()}
          >
            {options.confirmLabel ?? "Yes"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

function useDialogs(): DialogApi {
  const api = useContext(DialogContext);
  if (!api) throw new Error("DialogProvider is missing");
  return api;
}

/** `if (await confirm({ title: "Remove Ada?", danger: true })) …` */
export const useConfirm = () => useDialogs().confirm;

/** `const reason = await ask({ title: "Decline?", label: "Reason" }); if (reason) …` */
export const useAsk = () => useDialogs().ask;
