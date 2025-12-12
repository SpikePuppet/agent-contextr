import type { GuardRule } from "@flyyer/robotstxt";

// This is pulled from the robots-txt package we use, we just need it in the code so we can use types
export type Guard = {
  isIndexableBy: (
    path: string,
    userAgent?: string | null | undefined
  ) => GuardRule | undefined;
  isAllowedBy: (
    path: string,
    userAgent?: string | null | undefined
  ) => GuardRule | undefined;
  isDisallowAll: (userAgent: string | undefined | null) => boolean;
};
