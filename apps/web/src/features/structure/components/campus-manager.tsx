"use client";

import { useConfirm } from "@/components/ui/dialog-provider";
import { useState, type FormEvent } from "react";
import { Button, Card, CardEyebrow, Input } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useChurch } from "@/features/church/church-context";
import { useCampuses, useCreateCampus, useDeleteCampus } from "../api";

/** Campuses: everyone sees them, admins add and remove them (within the plan's limit). */
export function CampusManager() {
  const { can } = useChurch();
  const campuses = useCampuses();
  const create = useCreateCampus();
  const confirm = useConfirm();
  const remove = useDeleteCampus();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) return;
    create.mutate(
      { name: name.trim(), address: address.trim() || undefined },
      {
        onSuccess: () => {
          setName("");
          setAddress("");
        },
      },
    );
  }

  return (
    <Card className="flex flex-col gap-4">
      <CardEyebrow>Campuses</CardEyebrow>
      {campuses.data?.length === 0 && (
        <p className="text-small text-text-2">One location so far. Add campuses as you grow.</p>
      )}
      <ul className="flex flex-col gap-2">
        {campuses.data?.map((campus) => (
          <li key={campus.id} className="flex items-center justify-between gap-3">
            <span>
              <strong>{campus.name}</strong>
              {campus.address && (
                <span className="text-small text-text-2"> · {campus.address}</span>
              )}
            </span>
            {can("admin") && (
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  const ok = await confirm({
                    title: `Remove ${campus.name}?`,
                    body: "Its groups stay.",
                    confirmLabel: "Remove campus",
                    danger: true,
                  });
                  if (ok) remove.mutate(campus.id);
                }}
              >
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
      {campuses.isError && <ErrorText>{campuses.error.message}</ErrorText>}
      {can("admin") && (
        <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
          <Input
            label="Campus name"
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Input
            label="Address (optional)"
            maxLength={300}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
          <Button type="submit" disabled={create.isPending}>
            Add campus
          </Button>
        </form>
      )}
      {create.isError && <ErrorText>{create.error.message}</ErrorText>}
      {remove.isError && <ErrorText>{remove.error.message}</ErrorText>}
    </Card>
  );
}
