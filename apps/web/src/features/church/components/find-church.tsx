"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonStyles, Card, EmptyState, Input } from "@/components/ui";
import { ErrorText, LoadingRows } from "@/components/ui/spinner-text";
import { useMe } from "@/features/auth/api";
import { useAuth } from "@/features/auth/use-auth";
import { useDebounced } from "@/lib/use-debounced";
import { useChurchSearch } from "../api";
import { ChurchResult } from "./church-result";

/**
 * Joining a church as an individual: search for it by name, then ask to join.
 * Anyone can search; signing in comes when they pick their church. Only churches
 * with a public page are listed; private churches join by invitation link.
 */
export function FindChurch() {
  const { session } = useAuth();
  const me = useMe();
  const [query, setQuery] = useState("");
  const settled = useDebounced(query);
  const results = useChurchSearch(settled);
  const typedEnough = settled.trim().length >= 2;

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Card className="flex flex-col gap-4">
        <Input
          label="Your church's name"
          type="search"
          placeholder="For example: Grace Chapel"
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          hint="Type at least two letters."
        />
        {!session && (
          <p className="text-small text-text-2">
            You will create your Emmaus account (or sign in) when you choose your church.{" "}
            <Link href="/sign-in?next=%2Fjoin" className="font-semibold">
              Sign in first
            </Link>
          </p>
        )}
      </Card>

      {typedEnough && results.isPending && <LoadingRows rows={3} label="Searching…" />}
      {results.isError && <ErrorText>{results.error.message}</ErrorText>}
      {typedEnough && results.data?.length === 0 && (
        <EmptyState
          title="No church found by that name"
          description={
            "Check the spelling, or try part of the name. Some churches are private: " +
            "ask a leader there for an invitation link."
          }
          action={
            <Link href="/register" className={buttonStyles("secondary")}>
              Register your church instead
            </Link>
          }
        />
      )}
      {results.data && results.data.length > 0 && (
        <ul className="flex flex-col gap-3">
          {results.data.map((church) => (
            <li key={church.id}>
              <ChurchResult
                church={church}
                signedIn={Boolean(session)}
                mine={me.data?.churches.find((mine) => mine.id === church.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
