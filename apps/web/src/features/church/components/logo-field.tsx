"use client";

import { ImageUp } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useChurchLogo } from "../api";
import { useChurch } from "../church-context";
import { ChurchMark } from "./church-mark";

/** Upload, change or remove the church's logo. It is saved as soon as it is chosen. */
export function LogoField() {
  const { church, slug } = useChurch();
  const { upload, remove } = useChurchLogo(slug);
  const picker = useRef<HTMLInputElement>(null);
  const busy = upload.isPending || remove.isPending;
  const error = upload.error ?? remove.error;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-small font-semibold">Logo</p>
      <div className="flex flex-wrap items-center gap-3">
        <ChurchMark
          name={church.name}
          logoUrl={church.logoUrl}
          brandColor={church.brandColor}
          size={64}
        />
        <input
          ref={picker}
          type="file"
          accept="image/*"
          aria-label="Choose a logo picture"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Choosing the same file again should work too.
            event.target.value = "";
            remove.reset();
            if (file) upload.mutate(file);
          }}
        />
        <Button variant="secondary" disabled={busy} onClick={() => picker.current?.click()}>
          <ImageUp size={18} aria-hidden />
          {upload.isPending ? "Uploading…" : church.logoUrl ? "Change logo" : "Upload logo"}
        </Button>
        {church.logoUrl && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              upload.reset();
              remove.mutate();
            }}
          >
            {remove.isPending ? "Removing…" : "Remove"}
          </Button>
        )}
      </div>
      {error ? (
        <ErrorText>{error.message}</ErrorText>
      ) : (
        <p role="status" className="text-small text-text-2">
          {upload.isSuccess
            ? "Logo saved. Everyone sees it now."
            : "Any picture works. A square one looks best."}
        </p>
      )}
    </div>
  );
}
