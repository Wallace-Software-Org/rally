import { describe, it, expect, afterEach, vi } from "vitest";
import { getProfileUrlPrefix } from "@/lib/utils/site-url";

afterEach(() => vi.unstubAllEnvs());

describe("getProfileUrlPrefix", () => {
  it("drops the scheme and ends at /profile/", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://rallytime.xyz/");
    expect(getProfileUrlPrefix()).toBe("rallytime.xyz/profile/");
  });

  it("uses the preview host when no site url is set", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("VERCEL_URL", "rally-git-dev.vercel.app");
    expect(getProfileUrlPrefix()).toBe("rally-git-dev.vercel.app/profile/");
  });
});
