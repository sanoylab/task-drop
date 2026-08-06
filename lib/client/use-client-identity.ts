"use client";

import { useEffect, useState } from "react";
import { getStoredIdentity, storeIdentity, type ClientIdentity } from "./identity";

// Shared by IdentityGate (decides whether to show the capture form) and any
// client component downstream that needs the identity value itself (e.g. a
// "Welcome, {name}" line, or the eventual submit form attaching it to a
// work item). Calling this more than once per page is fine — it's just a
// localStorage read behind a stable key, not a network call.
export function useClientIdentity() {
  const [identity, setIdentityState] = useState<ClientIdentity | null | undefined>(undefined);

  useEffect(() => {
    setIdentityState(getStoredIdentity());
  }, []);

  function setIdentity(next: ClientIdentity) {
    storeIdentity(next);
    setIdentityState(next);
  }

  return { identity, setIdentity };
}
